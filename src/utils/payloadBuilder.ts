import { getActiveModelId } from '../data/presets';
import { ChatMessage, ClaudeConfig, ClaudeToolDefinition } from '../types/claude';

const VAR_REGEX = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;

export function extractTemplateVariables(texts: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    let match: RegExpExecArray | null;
    VAR_REGEX.lastIndex = 0;
    while ((match = VAR_REGEX.exec(text)) !== null) {
      const name = match[1];
      if (!seen.has(name)) {
        seen.add(name);
        result.push(name);
      }
    }
  }
  return result;
}

export function interpolateVariables(text: string, variables: Record<string, string>): string {
  if (!text) return '';
  return text.replace(VAR_REGEX, (full, key: string) => {
    const val = variables[key];
    return val !== undefined && val !== '' ? val : full;
  });
}

export function parseToolSchema(tool: ClaudeToolDefinition): {
  schema?: Record<string, unknown>;
  error?: string;
} {
  try {
    const parsed = JSON.parse(tool.inputSchemaJson);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { error: `Tool "${tool.name}" schema must be a JSON object.` };
    }
    return { schema: parsed as Record<string, unknown> };
  } catch {
    return { error: `Tool "${tool.name}" has invalid JSON in input_schema.` };
  }
}

export interface BuiltRequest {
  apiPayload: Record<string, unknown>;
  proxyPayload: Record<string, unknown>;
  schemaErrors: string[];
}

export function buildClaudeRequest(
  config: ClaudeConfig,
  messages: ChatMessage[],
  options?: { overrideMessages?: Array<{ role: 'user' | 'assistant'; content: string }> }
): BuiltRequest {
  const schemaErrors: string[] = [];
  const model = getActiveModelId(config);
  const resolvedSystem = interpolateVariables(config.systemPrompt.trim(), config.variables);

  const apiMessages: Array<{ role: 'user' | 'assistant'; content: string | Record<string, unknown>[] }> = [];

  if (options?.overrideMessages) {
    for (const m of options.overrideMessages) {
      apiMessages.push({
        role: m.role,
        content: interpolateVariables(m.content, config.variables),
      });
    }
  } else {
    for (const msg of messages) {
      if (msg.error && msg.content.length === 0) continue;
      const blocks: Record<string, unknown>[] = [];
      for (const b of msg.content) {
        if (b.type === 'text') {
          if (b.text.length > 0) {
            blocks.push({
              type: 'text',
              text: msg.role === 'user' ? interpolateVariables(b.text, config.variables) : b.text,
            });
          }
        } else if (b.type === 'image') {
          blocks.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: b.source.media_type,
              data: b.source.data,
            },
          });
        } else if (b.type === 'thinking') {
          blocks.push(
            b.signature
              ? { type: 'thinking', thinking: b.thinking, signature: b.signature }
              : { type: 'thinking', thinking: b.thinking }
          );
        } else if (b.type === 'tool_use') {
          blocks.push({
            type: 'tool_use',
            id: b.id,
            name: b.name,
            input: b.input,
          });
        } else if (b.type === 'tool_result') {
          blocks.push({
            type: 'tool_result',
            tool_use_id: b.tool_use_id,
            content: b.content,
            ...(b.is_error ? { is_error: true } : {}),
          });
        }
      }
      if (blocks.length === 1 && blocks[0].type === 'text') {
        apiMessages.push({ role: msg.role, content: String(blocks[0].text) });
      } else if (blocks.length > 0) {
        apiMessages.push({ role: msg.role, content: blocks });
      }
    }
  }

  const prefill = config.assistantPrefill.trim();
  if (
    prefill.length > 0 &&
    !config.thinkingEnabled &&
    apiMessages.length > 0 &&
    apiMessages[apiMessages.length - 1].role === 'user'
  ) {
    apiMessages.push({ role: 'assistant', content: prefill });
  }

  const apiPayload: Record<string, unknown> = {
    model,
    max_tokens: config.maxTokens,
  };

  if (resolvedSystem.length > 0) {
    apiPayload.system = resolvedSystem;
  }

  if (config.thinkingEnabled) {
    const safeMax = Math.max(1025, config.maxTokens);
    apiPayload.max_tokens = safeMax;
    const budget = Math.min(Math.max(1024, config.thinkingBudgetTokens), safeMax - 1);
    apiPayload.thinking = { type: 'enabled', budget_tokens: budget };
  } else {
    apiPayload.temperature = Number(config.temperature.toFixed(2));
    if (config.topPEnabled) {
      apiPayload.top_p = Number(config.topP.toFixed(2));
    }
    if (config.topKEnabled) {
      apiPayload.top_k = Math.round(config.topK);
    }
  }

  const cleanStops = config.stopSequences.map((s) => s).filter((s) => s.length > 0);
  if (cleanStops.length > 0) {
    apiPayload.stop_sequences = cleanStops;
  }

  const enabledTools = config.tools.filter((t) => t.enabled);
  if (enabledTools.length > 0) {
    const parsedTools: Record<string, unknown>[] = [];
    for (const tool of enabledTools) {
      const { schema, error } = parseToolSchema(tool);
      if (error) {
        schemaErrors.push(error);
      } else if (schema) {
        parsedTools.push({
          name: tool.name.trim(),
          description: tool.description.trim(),
          input_schema: schema,
        });
      }
    }
    if (parsedTools.length > 0) {
      apiPayload.tools = parsedTools;
      if (config.toolChoiceMode === 'tool' && config.toolChoiceName) {
        apiPayload.tool_choice = { type: 'tool', name: config.toolChoiceName };
      } else if (config.toolChoiceMode !== 'auto') {
        apiPayload.tool_choice = { type: config.toolChoiceMode };
      }
    }
  }

  if (config.metadataUserId.trim().length > 0) {
    apiPayload.metadata = { user_id: config.metadataUserId.trim() };
  }

  if (config.stream) {
    apiPayload.stream = true;
  }

  apiPayload.messages =
    apiMessages.length > 0
      ? apiMessages
      : [{ role: 'user', content: 'Hello, Claude! What can you help me with today?' }];

  const proxyPayload: Record<string, unknown> = {
    ...apiPayload,
    anthropic_version: config.anthropicVersion,
    anthropic_beta: config.betaFlags,
  };

  return { apiPayload, proxyPayload, schemaErrors };
}

function redactImagesForDisplay(payload: Record<string, unknown>): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
  if (Array.isArray(cloned.messages)) {
    for (const msg of cloned.messages) {
      if (Array.isArray(msg?.content)) {
        for (const block of msg.content) {
          if (block?.type === 'image' && block?.source?.data && block.source.data.length > 64) {
            block.source.data = `${block.source.data.slice(0, 32)}...<base64 truncated>`;
          }
        }
      }
    }
  }
  return cloned;
}

export function generateCurlSnippet(config: ClaudeConfig, apiPayload: Record<string, unknown>): string {
  const display = redactImagesForDisplay(apiPayload);
  const json = JSON.stringify(display, null, 2).replace(/'/g, `'\\''`);
  const headers = [
    `  -H "content-type: application/json"`,
    `  -H "x-api-key: $ANTHROPIC_API_KEY"`,
    `  -H "anthropic-version: ${config.anthropicVersion}"`,
  ];
  if (config.betaFlags.length > 0) {
    headers.push(`  -H "anthropic-beta: ${config.betaFlags.join(',')}"`);
  }
  return `curl https://api.anthropic.com/v1/messages \\\n${headers.join(' \\\n')} \\\n  -d '${json}'`;
}

export function generateTypeScriptSnippet(
  config: ClaudeConfig,
  apiPayload: Record<string, unknown>
): string {
  const display = redactImagesForDisplay(apiPayload);
  const bodyObj = { ...display };
  const usesStream = Boolean(bodyObj.stream);
  delete bodyObj.stream;

  const clientOpts =
    config.betaFlags.length > 0
      ? `\n  defaultHeaders: { "anthropic-beta": "${config.betaFlags.join(',')}" },`
      : '';

  const formattedBody = JSON.stringify(bodyObj, null, 2);

  if (usesStream) {
    return `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,${clientOpts}
});

const stream = await client.messages.stream(${formattedBody});

for await (const event of stream) {
  if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
    process.stdout.write(event.delta.text);
  }
}

const finalMessage = await stream.finalMessage();
console.log("\\nUsage:", finalMessage.usage);`;
  }

  return `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,${clientOpts}
});

const response = await client.messages.create(${formattedBody});
console.log(response.content);`;
}

export function generatePythonSnippet(
  config: ClaudeConfig,
  apiPayload: Record<string, unknown>
): string {
  const display = redactImagesForDisplay(apiPayload);
  const bodyObj = { ...display };
  const usesStream = Boolean(bodyObj.stream);
  delete bodyObj.stream;

  const pyJson = JSON.stringify(bodyObj, null, 2)
    .replace(/\btrue\b/g, 'True')
    .replace(/\bfalse\b/g, 'False')
    .replace(/\bnull\b/g, 'None');

  const extraHeaders =
    config.betaFlags.length > 0
      ? `\n    default_headers={"anthropic-beta": "${config.betaFlags.join(',')}"},`
      : '';

  if (usesStream) {
    return `import os
import anthropic

client = anthropic.Anthropic(
    api_key=os.environ.get("ANTHROPIC_API_KEY"),${extraHeaders}
)

payload = ${pyJson}

with client.messages.stream(**payload) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
    message = stream.get_final_message()

print("\\nUsage:", message.usage)`;
  }

  return `import os
import anthropic

client = anthropic.Anthropic(
    api_key=os.environ.get("ANTHROPIC_API_KEY"),${extraHeaders}
)

payload = ${pyJson}

response = client.messages.create(**payload)
print(response.content)`;
}

export function formatReadablePayload(apiPayload: Record<string, unknown>): string {
  return JSON.stringify(redactImagesForDisplay(apiPayload), null, 2);
}
