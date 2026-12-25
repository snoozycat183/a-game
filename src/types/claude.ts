export type ViewMode = 'playground' | 'compare' | 'inspector' | 'history';
export type ConfigTab = 'model' | 'prompt' | 'tools' | 'advanced';
export type ToolChoiceMode = 'auto' | 'any' | 'none' | 'tool';

export interface ClaudeModelOption {
  id: string;
  label: string;
  family: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsThinking: boolean;
  description: string;
}

export interface ClaudeToolDefinition {
  id: string;
  name: string;
  description: string;
  inputSchemaJson: string;
  enabled: boolean;
}

export interface ClaudeConfig {
  model: string;
  useCustomModel: boolean;
  customModelId: string;
  systemPrompt: string;
  variables: Record<string, string>;
  maxTokens: number;
  temperature: number;
  topPEnabled: boolean;
  topP: number;
  topKEnabled: boolean;
  topK: number;
  stopSequences: string[];
  stream: boolean;
  thinkingEnabled: boolean;
  thinkingBudgetTokens: number;
  assistantPrefill: string;
  tools: ClaudeToolDefinition[];
  toolChoiceMode: ToolChoiceMode;
  toolChoiceName: string;
  anthropicVersion: string;
  betaFlags: string[];
  metadataUserId: string;
}

export interface Preset {
  id: string;
  name: string;
  category: string;
  description: string;
  isBuiltIn?: boolean;
  config: ClaudeConfig;
  updatedAt: string;
}

export interface TextContentBlock {
  type: 'text';
  text: string;
}

export interface ImageContentBlock {
  type: 'image';
  source: {
    type: 'base64';
    media_type: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
    data: string;
  };
  fileName?: string;
}

export interface ThinkingContentBlock {
  type: 'thinking';
  thinking: string;
  signature?: string;
}

export interface ToolUseContentBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultContentBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export type ContentBlock =
  | TextContentBlock
  | ImageContentBlock
  | ThinkingContentBlock
  | ToolUseContentBlock
  | ToolResultContentBlock;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: ContentBlock[];
  createdAt: string;
  model?: string;
  usage?: TokenUsage;
  latencyMs?: number;
  stopReason?: string | null;
  error?: string;
}

export interface HistoryRun {
  id: string;
  title: string;
  presetName: string;
  model: string;
  messages: ChatMessage[];
  configSnapshot: ClaudeConfig;
  totalInputTokens: number;
  totalOutputTokens: number;
  updatedAt: string;
}

export interface BetaFlagOption {
  id: string;
  label: string;
  description: string;
}

export interface ServerStatus {
  configured: boolean;
  envVarName: string;
}
