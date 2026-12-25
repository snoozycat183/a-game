import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ALLOWED_ANTHROPIC_VERSIONS = new Set(['2023-06-01']);
const ALLOWED_BETA_FLAGS = new Set([
  'prompt-caching-2024-07-31',
  'token-efficient-tools-2025-02-19',
  'output-128k-2025-02-19',
  'interleaved-thinking-2025-05-14',
]);
const ALLOWED_IMAGE_MEDIA_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const MODEL_ID_REGEX = /^[a-zA-Z0-9._:-]{3,100}$/;
const TOOL_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

interface SanitizedPayload {
  body: Record<string, unknown>;
  stream: boolean;
  anthropicVersion: string;
  betaFlags: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeContentBlock(block: unknown): Record<string, unknown> | null {
  if (!isPlainObject(block) || typeof block.type !== 'string') {
    return null;
  }

  switch (block.type) {
    case 'text':
      if (typeof block.text !== 'string') return null;
      return { type: 'text', text: block.text };

    case 'image': {
      if (!isPlainObject(block.source)) return null;
      const { type, media_type, data } = block.source;
      if (
        type !== 'base64' ||
        typeof media_type !== 'string' ||
        !ALLOWED_IMAGE_MEDIA_TYPES.has(media_type) ||
        typeof data !== 'string' ||
        data.length === 0
      ) {
        return null;
      }
      return {
        type: 'image',
        source: { type: 'base64', media_type, data },
      };
    }

    case 'thinking':
      if (typeof block.thinking !== 'string') return null;
      return typeof block.signature === 'string'
        ? { type: 'thinking', thinking: block.thinking, signature: block.signature }
        : { type: 'thinking', thinking: block.thinking };

    case 'tool_use':
      if (
        typeof block.id !== 'string' ||
        typeof block.name !== 'string' ||
        !TOOL_NAME_REGEX.test(block.name) ||
        !isPlainObject(block.input)
      ) {
        return null;
      }
      return {
        type: 'tool_use',
        id: block.id,
        name: block.name,
        input: block.input,
      };

    case 'tool_result':
      if (typeof block.tool_use_id !== 'string') return null;
      return {
        type: 'tool_result',
        tool_use_id: block.tool_use_id,
        content: typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? ''),
        ...(typeof block.is_error === 'boolean' ? { is_error: block.is_error } : {}),
      };

    default:
      return null;
  }
}

function sanitizeMessagesRequest(raw: unknown): { data?: SanitizedPayload; error?: string } {
  if (!isPlainObject(raw)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const model = typeof raw.model === 'string' ? raw.model.trim() : '';
  if (!MODEL_ID_REGEX.test(model)) {
    return { error: 'Invalid model identifier.' };
  }

  const maxTokensRaw = Number(raw.max_tokens);
  if (!Number.isFinite(maxTokensRaw) || maxTokensRaw < 1) {
    return { error: 'max_tokens must be a positive number.' };
  }
  const max_tokens = Math.min(128000, Math.round(maxTokensRaw));

  if (!Array.isArray(raw.messages) || raw.messages.length === 0 || raw.messages.length > 200) {
    return { error: 'messages must be a non-empty array.' };
  }

  const messages: Array<{ role: 'user' | 'assistant'; content: string | Record<string, unknown>[] }> = [];
  for (const msg of raw.messages) {
    if (!isPlainObject(msg) || (msg.role !== 'user' && msg.role !== 'assistant')) {
      return { error: 'Each message must have role "user" or "assistant".' };
    }
    if (typeof msg.content === 'string') {
      messages.push({ role: msg.role, content: msg.content });
    } else if (Array.isArray(msg.content)) {
      const blocks: Record<string, unknown>[] = [];
      for (const block of msg.content) {
        const sanitized = sanitizeContentBlock(block);
        if (!sanitized) {
          return { error: 'Message contains an invalid content block.' };
        }
        blocks.push(sanitized);
      }
      if (blocks.length === 0) {
        return { error: 'Message content array cannot be empty.' };
      }
      messages.push({ role: msg.role, content: blocks });
    } else {
      return { error: 'Message content must be a string or an array of content blocks.' };
    }
  }

  const body: Record<string, unknown> = {
    model,
    max_tokens,
    messages,
  };

  if (typeof raw.system === 'string' && raw.system.trim().length > 0) {
    if (raw.system.length > 200000) {
      return { error: 'System prompt exceeds maximum allowed length.' };
    }
    body.system = raw.system;
  }

  let thinkingEnabled = false;
  if (isPlainObject(raw.thinking) && raw.thinking.type === 'enabled') {
    const budget = Number(raw.thinking.budget_tokens);
    if (!Number.isFinite(budget) || budget < 1024) {
      return { error: 'thinking.budget_tokens must be at least 1024.' };
    }
    const clampedBudget = Math.min(Math.round(budget), Math.max(1024, max_tokens - 1));
    if (max_tokens <= 1024) {
      return { error: 'max_tokens must be greater than 1024 when Extended Thinking is enabled.' };
    }
    body.thinking = { type: 'enabled', budget_tokens: clampedBudget };
    thinkingEnabled = true;
  }

  if (!thinkingEnabled && raw.temperature !== undefined && raw.temperature !== null) {
    const temp = Number(raw.temperature);
    if (!Number.isFinite(temp) || temp < 0 || temp > 1) {
      return { error: 'temperature must be between 0 and 1.' };
    }
    body.temperature = Number(temp.toFixed(3));
  }

  if (!thinkingEnabled && raw.top_p !== undefined && raw.top_p !== null) {
    const topP = Number(raw.top_p);
    if (!Number.isFinite(topP) || topP < 0 || topP > 1) {
      return { error: 'top_p must be between 0 and 1.' };
    }
    body.top_p = Number(topP.toFixed(3));
  }

  if (!thinkingEnabled && raw.top_k !== undefined && raw.top_k !== null) {
    const topK = Number(raw.top_k);
    if (!Number.isFinite(topK) || topK < 1 || topK > 500) {
      return { error: 'top_k must be between 1 and 500.' };
    }
    body.top_k = Math.round(topK);
  }

  if (Array.isArray(raw.stop_sequences) && raw.stop_sequences.length > 0) {
    const sequences = raw.stop_sequences
      .filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 200)
      .slice(0, 16);
    if (sequences.length > 0) {
      body.stop_sequences = sequences;
    }
  }

  if (Array.isArray(raw.tools) && raw.tools.length > 0) {
    const tools: Record<string, unknown>[] = [];
    for (const tool of raw.tools.slice(0, 32)) {
      if (!isPlainObject(tool)) {
        return { error: 'Each tool definition must be an object.' };
      }
      if (typeof tool.name !== 'string' || !TOOL_NAME_REGEX.test(tool.name)) {
        return { error: 'Tool names must match [a-zA-Z0-9_-]{1,64}.' };
      }
      if (!isPlainObject(tool.input_schema)) {
        return { error: `Tool "${tool.name}" must have a valid JSON object input_schema.` };
      }
      tools.push({
        name: tool.name,
        description: typeof tool.description === 'string' ? tool.description.slice(0, 4000) : '',
        input_schema: tool.input_schema,
      });
    }
    body.tools = tools;

    if (isPlainObject(raw.tool_choice) && typeof raw.tool_choice.type === 'string') {
      const choiceType = raw.tool_choice.type;
      if (choiceType === 'auto' || choiceType === 'any' || choiceType === 'none') {
        body.tool_choice = { type: choiceType };
      } else if (
        choiceType === 'tool' &&
        typeof raw.tool_choice.name === 'string' &&
        TOOL_NAME_REGEX.test(raw.tool_choice.name)
      ) {
        body.tool_choice = { type: 'tool', name: raw.tool_choice.name };
      }
    }
  }

  if (isPlainObject(raw.metadata) && typeof raw.metadata.user_id === 'string') {
    const userId = raw.metadata.user_id.trim().slice(0, 256);
    if (userId.length > 0) {
      body.metadata = { user_id: userId };
    }
  }

  const stream = raw.stream === true;
  if (stream) {
    body.stream = true;
  }

  const requestedVersion =
    typeof raw.anthropic_version === 'string' ? raw.anthropic_version.trim() : '2023-06-01';
  const anthropicVersion = ALLOWED_ANTHROPIC_VERSIONS.has(requestedVersion)
    ? requestedVersion
    : '2023-06-01';

  const betaFlags: string[] = [];
  if (Array.isArray(raw.anthropic_beta)) {
    for (const flag of raw.anthropic_beta) {
      if (typeof flag === 'string' && ALLOWED_BETA_FLAGS.has(flag) && !betaFlags.includes(flag)) {
        betaFlags.push(flag);
      }
    }
  }

  return { data: { body, stream, anthropicVersion, betaFlags } };
}

function formatUpstreamError(status: number, rawText: string): string {
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.error?.message && typeof parsed.error.message === 'string') {
      return parsed.error.message;
    }
  } catch {
    // fallback below
  }
  if (status === 401) return 'Authentication failed. Check your ANTHROPIC_API_KEY secret.';
  if (status === 404) return 'The selected Claude model was not found or is not available to your key.';
  if (status === 429) return 'Rate limit reached on the Claude API. Please wait a moment and try again.';
  if (status === 529) return 'The Claude API is temporarily overloaded. Please try again shortly.';
  return `Anthropic API returned status ${status}.`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/status', (_req: Request, res: Response) => {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    res.json({
      configured: Boolean(apiKey),
      envVarName: 'ANTHROPIC_API_KEY',
    });
  });

  app.post('/api/messages', async (req: Request, res: Response) => {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'ANTHROPIC_API_KEY is not configured on the server. Add it in Settings -> Secrets to send live requests.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { data, error } = sanitizeMessagesRequest(req.body);
    if (error || !data) {
      res.status(400).json({ error: error || 'Invalid request payload.' });
      return;
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': data.anthropicVersion,
    };
    if (data.betaFlags.length > 0) {
      headers['anthropic-beta'] = data.betaFlags.join(',');
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const startTime = Date.now();
    try {
      const upstream = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(data.body),
        signal: abortController.signal,
      });

      if (!upstream.ok) {
        const rawErr = await upstream.text();
        res.status(upstream.status).json({
          error: formatUpstreamError(upstream.status, rawErr),
          status: upstream.status,
        });
        return;
      }

      if (data.stream) {
        if (!upstream.body) {
          res.status(502).json({ error: 'Empty stream returned by Anthropic API.' });
          return;
        }
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        const reader = upstream.body.getReader();
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              res.write(Buffer.from(value));
            }
          }
        } catch (streamErr) {
          if ((streamErr as Error)?.name !== 'AbortError') {
            res.write(
              `event: error\ndata: ${JSON.stringify({ error: { message: 'Stream interrupted.' } })}\n\n`
            );
          }
        } finally {
          res.end();
        }
        return;
      }

      const json = (await upstream.json()) as Record<string, unknown>;
      const latencyMs = Date.now() - startTime;
      res.json({ ...json, _meta: { latency_ms: latencyMs } });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (!res.headersSent) {
          res.status(499).json({ error: 'Request cancelled.' });
        }
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Failed to reach the Anthropic API. Please try again.',
        });
      }
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Claude Studio server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
