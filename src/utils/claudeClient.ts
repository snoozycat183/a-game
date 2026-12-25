import { ContentBlock, ServerStatus, TokenUsage } from '../types/claude';

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) {
      return { configured: false, envVarName: 'ANTHROPIC_API_KEY' };
    }
    const data = (await res.json()) as ServerStatus;
    return {
      configured: Boolean(data.configured),
      envVarName: data.envVarName || 'ANTHROPIC_API_KEY',
    };
  } catch {
    return { configured: false, envVarName: 'ANTHROPIC_API_KEY' };
  }
}

export interface StreamCallbacks {
  onUpdate: (blocks: ContentBlock[], usage: TokenUsage, stopReason: string | null) => void;
  onRawEvent?: (event: unknown) => void;
}

export interface ClaudeCallResult {
  content: ContentBlock[];
  usage: TokenUsage;
  stopReason: string | null;
  model: string;
  latencyMs: number;
  rawResponse: unknown;
}

function parseJsonSafe(str: string): Record<string, unknown> {
  if (!str.trim()) return {};
  try {
    const parsed = JSON.parse(str);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return { _raw: str };
  }
}

export async function sendClaudeMessage(
  proxyPayload: Record<string, unknown>,
  options: {
    stream: boolean;
    prefillText?: string;
    signal?: AbortSignal;
    callbacks?: StreamCallbacks;
  }
): Promise<ClaudeCallResult> {
  const startTime = performance.now();
  const res = await fetch('/api/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(proxyPayload),
    signal: options.signal,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson?.error) message = errJson.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  if (!options.stream) {
    const json = (await res.json()) as {
      content?: ContentBlock[];
      usage?: {
        input_tokens?: number;
        output_tokens?: number;
        cache_read_input_tokens?: number;
        cache_creation_input_tokens?: number;
      };
      stop_reason?: string | null;
      model?: string;
      _meta?: { latency_ms?: number };
    };

    const rawBlocks = Array.isArray(json.content) ? json.content : [];
    const content = applyPrefillToBlocks(rawBlocks, options.prefillText);
    const usage: TokenUsage = {
      inputTokens: json.usage?.input_tokens ?? 0,
      outputTokens: json.usage?.output_tokens ?? 0,
      cacheReadTokens: json.usage?.cache_read_input_tokens,
      cacheCreationTokens: json.usage?.cache_creation_input_tokens,
    };

    return {
      content,
      usage,
      stopReason: json.stop_reason ?? null,
      model: json.model || String(proxyPayload.model || ''),
      latencyMs: json._meta?.latency_ms ?? Math.round(performance.now() - startTime),
      rawResponse: json,
    };
  }

  if (!res.body) {
    throw new Error('Streaming response body was empty.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const blocks: ContentBlock[] = [];
  const toolJsonBuffers = new Map<number, string>();
  const usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
  let stopReason: string | null = null;
  let model = String(proxyPayload.model || '');
  const events: unknown[] = [];

  const emitUpdate = () => {
    options.callbacks?.onUpdate(
      applyPrefillToBlocks(blocks, options.prefillText),
      { ...usage },
      stopReason
    );
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const lines = part.split('\n');
      let eventData = '';
      for (const line of lines) {
        if (line.startsWith('data:')) {
          eventData += line.slice(5).trim();
        }
      }
      if (!eventData || eventData === '[DONE]') continue;

      let event: Record<string, unknown>;
      try {
        event = JSON.parse(eventData) as Record<string, unknown>;
      } catch {
        continue;
      }

      events.push(event);
      options.callbacks?.onRawEvent?.(event);

      const type = event.type;
      if (type === 'error') {
        const errObj = event.error as { message?: string } | undefined;
        throw new Error(errObj?.message || 'An error occurred during streaming.');
      }

      if (type === 'message_start') {
        const msg = event.message as
          | {
              model?: string;
              usage?: {
                input_tokens?: number;
                output_tokens?: number;
                cache_read_input_tokens?: number;
                cache_creation_input_tokens?: number;
              };
            }
          | undefined;
        if (msg?.model) model = msg.model;
        if (msg?.usage) {
          usage.inputTokens = msg.usage.input_tokens ?? usage.inputTokens;
          usage.outputTokens = msg.usage.output_tokens ?? usage.outputTokens;
          usage.cacheReadTokens = msg.usage.cache_read_input_tokens;
          usage.cacheCreationTokens = msg.usage.cache_creation_input_tokens;
        }
        emitUpdate();
      } else if (type === 'content_block_start') {
        const idx = Number(event.index);
        const cb = event.content_block as Record<string, unknown> | undefined;
        if (cb?.type === 'text') {
          blocks[idx] = { type: 'text', text: String(cb.text || '') };
        } else if (cb?.type === 'thinking') {
          blocks[idx] = {
            type: 'thinking',
            thinking: String(cb.thinking || ''),
            signature: typeof cb.signature === 'string' ? cb.signature : undefined,
          };
        } else if (cb?.type === 'tool_use') {
          blocks[idx] = {
            type: 'tool_use',
            id: String(cb.id || `tool_${idx}`),
            name: String(cb.name || ''),
            input: (cb.input as Record<string, unknown>) || {},
          };
          toolJsonBuffers.set(idx, '');
        }
        emitUpdate();
      } else if (type === 'content_block_delta') {
        const idx = Number(event.index);
        const delta = event.delta as Record<string, unknown> | undefined;
        if (!delta) continue;
        const current = blocks[idx];

        if (delta.type === 'text_delta' && current?.type === 'text') {
          blocks[idx] = { ...current, text: current.text + String(delta.text || '') };
        } else if (delta.type === 'thinking_delta' && current?.type === 'thinking') {
          blocks[idx] = {
            ...current,
            thinking: current.thinking + String(delta.thinking || ''),
          };
        } else if (delta.type === 'signature_delta' && current?.type === 'thinking') {
          blocks[idx] = {
            ...current,
            signature: (current.signature || '') + String(delta.signature || ''),
          };
        } else if (delta.type === 'input_json_delta' && current?.type === 'tool_use') {
          const next = (toolJsonBuffers.get(idx) || '') + String(delta.partial_json || '');
          toolJsonBuffers.set(idx, next);
          blocks[idx] = {
            ...current,
            input: parseJsonSafe(next),
          };
        }
        emitUpdate();
      } else if (type === 'content_block_stop') {
        const idx = Number(event.index);
        const current = blocks[idx];
        const rawJson = toolJsonBuffers.get(idx);
        if (current?.type === 'tool_use' && rawJson) {
          blocks[idx] = { ...current, input: parseJsonSafe(rawJson) };
          emitUpdate();
        }
      } else if (type === 'message_delta') {
        const delta = event.delta as { stop_reason?: string | null } | undefined;
        if (delta?.stop_reason !== undefined) {
          stopReason = delta.stop_reason;
        }
        const deltaUsage = event.usage as { output_tokens?: number } | undefined;
        if (deltaUsage?.output_tokens !== undefined) {
          usage.outputTokens = deltaUsage.output_tokens;
        }
        emitUpdate();
      }
    }
  }

  const finalBlocks = applyPrefillToBlocks(
    blocks.filter(Boolean),
    options.prefillText
  );

  return {
    content: finalBlocks,
    usage,
    stopReason,
    model,
    latencyMs: Math.round(performance.now() - startTime),
    rawResponse: {
      model,
      stop_reason: stopReason,
      usage,
      content: finalBlocks,
      stream_events_count: events.length,
    },
  };
}

function applyPrefillToBlocks(blocks: ContentBlock[], prefill?: string): ContentBlock[] {
  const cleanPrefill = prefill?.trim() || '';
  if (!cleanPrefill) return blocks;
  const firstTextIdx = blocks.findIndex((b) => b.type === 'text');
  if (firstTextIdx === -1) {
    return [{ type: 'text', text: cleanPrefill }, ...blocks];
  }
  const cloned = [...blocks];
  const block = cloned[firstTextIdx];
  if (block.type === 'text') {
    cloned[firstTextIdx] = { type: 'text', text: cleanPrefill + block.text };
  }
  return cloned;
}
