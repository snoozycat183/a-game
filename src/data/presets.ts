import { BetaFlagOption, ClaudeConfig, ClaudeModelOption, ClaudeToolDefinition, Preset } from '../types/claude';

export const CLAUDE_MODELS: ClaudeModelOption[] = [
  {
    id: 'claude-sonnet-4-20250514',
    label: 'Claude Sonnet 4',
    family: 'Sonnet',
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsThinking: true,
    description: 'Balanced speed, coding precision, and deep reasoning.',
  },
  {
    id: 'claude-opus-4-20250514',
    label: 'Claude Opus 4',
    family: 'Opus',
    contextWindow: 200000,
    maxOutputTokens: 32000,
    supportsThinking: true,
    description: 'Highest capability for complex architecture and long-horizon tasks.',
  },
  {
    id: 'claude-3-7-sonnet-20250219',
    label: 'Claude 3.7 Sonnet',
    family: 'Sonnet',
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsThinking: true,
    description: 'Hybrid reasoning model with configurable thinking budgets.',
  },
  {
    id: 'claude-3-5-sonnet-20241022',
    label: 'Claude 3.5 Sonnet',
    family: 'Sonnet',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    supportsThinking: false,
    description: 'Reliable general-purpose model for writing, analysis, and code.',
  },
  {
    id: 'claude-3-5-haiku-20241022',
    label: 'Claude 3.5 Haiku',
    family: 'Haiku',
    contextWindow: 200000,
    maxOutputTokens: 8192,
    supportsThinking: false,
    description: 'Fast, low-latency model ideal for extraction and quick iterations.',
  },
];

export const BETA_FLAGS: BetaFlagOption[] = [
  {
    id: 'prompt-caching-2024-07-31',
    label: 'Prompt Caching',
    description: 'Reuse long system prompts and context blocks across turns.',
  },
  {
    id: 'token-efficient-tools-2025-02-19',
    label: 'Token-Efficient Tools',
    description: 'Reduce output token overhead on structured tool calls.',
  },
  {
    id: 'output-128k-2025-02-19',
    label: 'Extended Output (128k)',
    description: 'Allow larger output token caps on compatible models.',
  },
  {
    id: 'interleaved-thinking-2025-05-14',
    label: 'Interleaved Thinking',
    description: 'Permit thinking blocks between tool call turns.',
  },
];

export const TOOL_TEMPLATES: Omit<ClaudeToolDefinition, 'id' | 'enabled'>[] = [
  {
    name: 'get_weather',
    description: 'Get the current weather conditions for a city or postal location.',
    inputSchemaJson: JSON.stringify(
      {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'City and country, e.g. London, UK',
          },
          unit: {
            type: 'string',
            enum: ['celsius', 'fahrenheit'],
            description: 'Temperature unit',
          },
        },
        required: ['location'],
      },
      null,
      2
    ),
  },
  {
    name: 'search_docs',
    description: 'Search internal documentation and return relevant article snippets.',
    inputSchemaJson: JSON.stringify(
      {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search phrase or keywords',
          },
          limit: {
            type: 'integer',
            description: 'Maximum number of results to return',
            default: 5,
          },
        },
        required: ['query'],
      },
      null,
      2
    ),
  },
  {
    name: 'extract_contact_record',
    description: 'Extract structured contact details from raw text into normalized fields.',
    inputSchemaJson: JSON.stringify(
      {
        type: 'object',
        properties: {
          full_name: { type: 'string' },
          email: { type: 'string' },
          company: { type: 'string' },
          role: { type: 'string' },
          follow_up_date: { type: 'string', description: 'ISO 8601 date if present' },
        },
        required: ['full_name'],
      },
      null,
      2
    ),
  },
];

export const DEFAULT_CONFIG: ClaudeConfig = {
  model: 'claude-sonnet-4-20250514',
  useCustomModel: false,
  customModelId: '',
  systemPrompt:
    'You are a clear, concise, and helpful assistant. Tailor your tone to be {{tone}} and answer for a {{audience}}.',
  variables: {
    tone: 'direct and practical',
    audience: 'software builder',
  },
  maxTokens: 2048,
  temperature: 0.7,
  topPEnabled: false,
  topP: 0.95,
  topKEnabled: false,
  topK: 40,
  stopSequences: [],
  stream: true,
  thinkingEnabled: false,
  thinkingBudgetTokens: 2048,
  assistantPrefill: '',
  tools: [],
  toolChoiceMode: 'auto',
  toolChoiceName: '',
  anthropicVersion: '2023-06-01',
  betaFlags: [],
  metadataUserId: '',
};

const NOW_ISO = new Date().toISOString();

export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: 'preset-general',
    name: 'General Assistant',
    category: 'Starter',
    description: 'Balanced default setup with tone and audience template variables.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: { ...DEFAULT_CONFIG },
  },
  {
    id: 'preset-code-review',
    name: 'Code Reviewer',
    category: 'Engineering',
    description: 'Low-temperature reviewer focused on correctness, edge cases, and clarity.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: {
      ...DEFAULT_CONFIG,
      model: 'claude-sonnet-4-20250514',
      temperature: 0.2,
      maxTokens: 4096,
      systemPrompt:
        'You are a senior {{language}} engineer performing a focused code review. Prioritize bugs, security risks, edge cases, and maintainability. Skip style nitpicks unless they hurt readability. Return concrete fixes with brief rationale.',
      variables: {
        language: 'TypeScript',
      },
    },
  },
  {
    id: 'preset-json-extractor',
    name: 'Strict JSON Extractor',
    category: 'Structured Output',
    description: 'Uses assistant prefill "{" and zero temperature for reliable JSON output.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: {
      ...DEFAULT_CONFIG,
      model: 'claude-3-5-haiku-20241022',
      temperature: 0,
      maxTokens: 1024,
      systemPrompt:
        'Extract structured data matching this schema: {{schema}}. Output only valid JSON with no markdown fences and no surrounding commentary.',
      variables: {
        schema: '{ "summary": string, "key_points": string[], "sentiment": "positive" | "neutral" | "negative" }',
      },
      assistantPrefill: '{',
    },
  },
  {
    id: 'preset-deep-reasoner',
    name: 'Deep Reasoner',
    category: 'Reasoning',
    description: 'Extended thinking enabled with a 4,096-token reasoning budget.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: {
      ...DEFAULT_CONFIG,
      model: 'claude-3-7-sonnet-20250219',
      maxTokens: 8192,
      thinkingEnabled: true,
      thinkingBudgetTokens: 4096,
      systemPrompt:
        'Work through the problem methodically. Question assumptions, compare trade-offs, verify calculations, and then present a concise, well-structured conclusion.',
      variables: {},
    },
  },
  {
    id: 'preset-tool-agent',
    name: 'Tool-Calling Agent',
    category: 'Agents',
    description: 'Configured with two example tool schemas to test structured tool_use turns.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: {
      ...DEFAULT_CONFIG,
      model: 'claude-sonnet-4-20250514',
      temperature: 0.3,
      maxTokens: 2048,
      systemPrompt:
        'Use the available tools whenever real-time lookup or structured extraction is needed. If no tool applies, answer directly.',
      variables: {},
      tools: [
        {
          id: 'tool-weather-default',
          ...TOOL_TEMPLATES[0],
          enabled: true,
        },
        {
          id: 'tool-docs-default',
          ...TOOL_TEMPLATES[1],
          enabled: true,
        },
      ],
      toolChoiceMode: 'auto',
    },
  },
  {
    id: 'preset-editorial',
    name: 'Editorial Writer',
    category: 'Writing',
    description: 'Higher warmth and vivid clarity for essays, memos, and product copy.',
    isBuiltIn: true,
    updatedAt: NOW_ISO,
    config: {
      ...DEFAULT_CONFIG,
      model: 'claude-opus-4-20250514',
      temperature: 0.85,
      maxTokens: 3000,
      systemPrompt:
        'You are an editorial writer drafting in a {{voice}} voice. Favor concrete verbs, short sentences, clear structure, and avoid filler phrases or cliches.',
      variables: {
        voice: 'crisp, thoughtful, and understated',
      },
    },
  },
];

export function getActiveModelId(config: ClaudeConfig): string {
  return config.useCustomModel && config.customModelId.trim()
    ? config.customModelId.trim()
    : config.model;
}

export function getModelOption(modelId: string): ClaudeModelOption | undefined {
  return CLAUDE_MODELS.find((m) => m.id === modelId);
}
