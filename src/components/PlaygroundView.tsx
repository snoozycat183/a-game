import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  ImagePlus,
  PanelLeft,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { getActiveModelId } from '../data/presets';
import {
  ChatMessage,
  ClaudeConfig,
  ImageContentBlock,
  ServerStatus,
  ToolUseContentBlock,
} from '../types/claude';
import { MarkdownRenderer } from './MarkdownRenderer';

interface PlaygroundViewProps {
  presetName: string;
  config: ClaudeConfig;
  messages: ChatMessage[];
  composerText: string;
  attachedImages: ImageContentBlock[];
  isGenerating: boolean;
  serverStatus: ServerStatus;
  schemaErrors: string[];
  onChangeComposerText: (text: string) => void;
  onAttachImages: (images: ImageContentBlock[]) => void;
  onRemoveImage: (idx: number) => void;
  onSend: () => void;
  onSendToolResult: (toolUse: ToolUseContentBlock, content: string, isError: boolean) => void;
  onStop: () => void;
  onRetryLast: () => void;
  onDeleteMessage: (id: string) => void;
  onOpenPresetsMobile: () => void;
  onOpenConfigMobile: () => void;
  onOpenInspector: () => void;
}

const STARTER_PROMPTS = [
  'Draft a clean TypeScript helper that retries failed fetch calls with exponential backoff.',
  'Compare SQLite, PostgreSQL, and Firestore for a small multi-user web app.',
  'Review my rollout plan and call out the top three operational risks.',
];

function ThinkingAccordion({ thinking }: { thinking: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <span>Reasoning trace</span>
        </span>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {thinking.length.toLocaleString()} chars
        </span>
      </button>
      {open && (
        <div className="px-3.5 py-3 border-t border-slate-200 dark:border-slate-700/80 text-xs leading-relaxed font-mono whitespace-pre-wrap text-slate-600 dark:text-slate-400 max-h-64 overflow-y-auto studio-scroll">
          {thinking}
        </div>
      )}
    </div>
  );
}

function ToolUseBlock({
  block,
  hasResult,
  isGenerating,
  onSubmitResult,
}: {
  block: ToolUseContentBlock;
  hasResult: boolean;
  isGenerating: boolean;
  onSubmitResult: (toolUse: ToolUseContentBlock, content: string, isError: boolean) => void;
}) {
  const [resultText, setResultText] = useState('{"status": "ok", "result": "Sample tool response"}');
  const [isError, setIsError] = useState(false);
  const [expanded, setExpanded] = useState(!hasResult);

  return (
    <div className="my-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Tool call</span>
          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
            {block.name}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400 shrink-0 truncate max-w-[140px]">
          {block.id}
        </span>
      </div>
      <pre className="px-3.5 py-2.5 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto studio-scroll">
        {JSON.stringify(block.input, null, 2)}
      </pre>
      {!hasResult && (
        <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] space-y-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {expanded ? 'Hide tool_result reply' : 'Send tool_result reply'}
          </button>
          {expanded && (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={resultText}
                onChange={(e) => setResultText(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isError}
                    onChange={(e) => setIsError(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-red-600"
                  />
                  <span>Mark as error</span>
                </label>
                <button
                  type="button"
                  disabled={isGenerating || !resultText.trim()}
                  onClick={() => onSubmitResult(block, resultText, isError)}
                  className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                >
                  Send tool result
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PlaygroundView({
  presetName,
  config,
  messages,
  composerText,
  attachedImages,
  isGenerating,
  serverStatus,
  schemaErrors,
  onChangeComposerText,
  onAttachImages,
  onRemoveImage,
  onSend,
  onSendToolResult,
  onStop,
  onRetryLast,
  onDeleteMessage,
  onOpenPresetsMobile,
  onOpenConfigMobile,
  onOpenInspector,
}: PlaygroundViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const activeModelId = getActiveModelId(config);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: isGenerating ? 'auto' : 'smooth' });
  }, [messages, isGenerating]);

  const answeredToolIds = new Set<string>();
  for (const m of messages) {
    for (const b of m.content) {
      if (b.type === 'tool_result') {
        answeredToolIds.add(b.tool_use_id);
      }
    }
  }

  const handleCopyMessage = (msg: ChatMessage) => {
    const text = msg.content
      .map((b) => {
        if (b.type === 'text') return b.text;
        if (b.type === 'tool_use') return JSON.stringify(b.input, null, 2);
        if (b.type === 'tool_result') return b.content;
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
    const loaded: ImageContentBlock[] = [];

    for (const file of files.slice(0, 4)) {
      if (!allowedTypes.has(file.type) || file.size > 4.5 * 1024 * 1024) continue;
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.readAsDataURL(file);
      });
      loaded.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: file.type as ImageContentBlock['source']['media_type'],
          data: base64,
        },
        fileName: file.name,
      });
    }

    if (loaded.length > 0) {
      onAttachImages(loaded);
    }
    e.target.value = '';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isGenerating && (composerText.trim() || attachedImages.length > 0)) {
        onSend();
      }
    }
  };

  const lastMessage = messages[messages.length - 1];
  const activeToolCount = config.tools.filter((t) => t.enabled).length;

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0B1120] min-w-0">
      {/* Compact Workspace Toolbar */}
      <div className="px-4 md:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenPresetsMobile}
            aria-label="Open presets"
            className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {presetName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono truncate">{activeModelId}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline tabular-nums shrink-0">
                {config.thinkingEnabled
                  ? `Thinking ${config.thinkingBudgetTokens.toLocaleString()}`
                  : `Temp ${config.temperature.toFixed(2)}`}
              </span>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <span className="hidden md:inline tabular-nums shrink-0">
                {config.maxTokens.toLocaleString()} max
              </span>
              {activeToolCount > 0 && (
                <>
                  <span aria-hidden="true" className="hidden md:inline">·</span>
                  <span className="hidden md:inline tabular-nums shrink-0">
                    {activeToolCount} tool{activeToolCount === 1 ? '' : 's'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenInspector}
            className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            View code
          </button>
          <button
            type="button"
            onClick={onOpenConfigMobile}
            className="xl:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
        </div>
      </div>

      {/* Inline server API key guidance */}
      {!serverStatus.configured && (
        <div className="px-4 md:px-6 py-2.5 border-b border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span>
            Add <code className="font-mono font-medium">ANTHROPIC_API_KEY</code> in Settings → Secrets to send live Claude requests. Prompt customization, presets, and code export work immediately.
          </span>
        </div>
      )}

      {schemaErrors.length > 0 && (
        <div className="px-4 md:px-6 py-2 border-b border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 shrink-0">
          {schemaErrors[0]}
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto studio-scroll">
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 md:py-8">
          {messages.length === 0 ? (
            <div className="py-10 md:py-16 space-y-8">
              <div className="space-y-3">
                <h1
                  className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Shape your Claude API setup
                </h1>
                <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-400 max-w-xl">
                  Adjust models, system prompt variables, reasoning budgets, assistant prefills, and tool schemas on the right, then test live or copy the exact request code.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Try a prompt
                </div>
                <div className="grid gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onChangeComposerText(prompt)}
                      className="text-left px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0F172A] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-sm text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const hasOnlyToolResults =
                  isUser && msg.content.length > 0 && msg.content.every((b) => b.type === 'tool_result');

                return (
                  <article
                    key={msg.id}
                    className={`group rounded-lg ${
                      isUser
                        ? 'px-4 py-3.5 bg-slate-50 dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800'
                        : 'px-1 py-1'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {isUser ? (hasOnlyToolResults ? 'Tool result' : 'You') : 'Claude'}
                        </span>
                        {!isUser && msg.model && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono truncate">{msg.model}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          aria-label="Copy message"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          aria-label="Delete message"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {msg.content.map((block, idx) => {
                        if (block.type === 'thinking') {
                          return <ThinkingAccordion key={`th-${idx}`} thinking={block.thinking} />;
                        }
                        if (block.type === 'image') {
                          return (
                            <div key={`im-${idx}`} className="my-2 inline-block">
                              <img
                                src={`data:${block.source.media_type};base64,${block.source.data}`}
                                alt={block.fileName || 'Attached image'}
                                className="max-h-56 rounded-lg border border-slate-200 dark:border-slate-700 object-contain"
                              />
                            </div>
                          );
                        }
                        if (block.type === 'tool_use') {
                          return (
                            <ToolUseBlock
                              key={`tu-${block.id}`}
                              block={block}
                              hasResult={answeredToolIds.has(block.id)}
                              isGenerating={isGenerating}
                              onSubmitResult={onSendToolResult}
                            />
                          );
                        }
                        if (block.type === 'tool_result') {
                          return (
                            <div key={`tr-${idx}`} className="space-y-1">
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {block.is_error ? 'Error result' : 'Result'} for {block.tool_use_id}
                              </div>
                              <pre className="p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                                {block.content}
                              </pre>
                            </div>
                          );
                        }
                        if (block.type === 'text') {
                          return isUser ? (
                            <div
                              key={`tx-${idx}`}
                              className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words"
                            >
                              {block.text}
                            </div>
                          ) : (
                            <MarkdownRenderer key={`tx-${idx}`} content={block.text} />
                          );
                        }
                        return null;
                      })}

                      {msg.error && (
                        <div className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-300">
                          {msg.error}
                        </div>
                      )}
                    </div>

                    {!isUser && (msg.usage || msg.latencyMs !== undefined || msg.stopReason) && (
                      <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {msg.usage && (
                          <>
                            <span>{msg.usage.inputTokens.toLocaleString()} in</span>
                            <span aria-hidden="true">·</span>
                            <span>{msg.usage.outputTokens.toLocaleString()} out</span>
                          </>
                        )}
                        {msg.latencyMs !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{(msg.latencyMs / 1000).toFixed(2)}s</span>
                          </>
                        )}
                        {msg.stopReason && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>stop: {msg.stopReason}</span>
                          </>
                        )}
                        {lastMessage?.id === msg.id && !isGenerating && (
                          <button
                            type="button"
                            onClick={onRetryLast}
                            className="ml-auto inline-flex items-center gap-1 font-sans text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}

              {isGenerating && lastMessage?.role === 'user' && (
                <div className="px-1 py-2 text-sm text-slate-500 dark:text-slate-400">
                  Waiting for Claude...
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-3 md:p-4 shrink-0">
        <div className="max-w-3xl mx-auto space-y-2">
          {attachedImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachedImages.map((img, idx) => (
                <div
                  key={`${img.fileName || 'img'}-${idx}`}
                  className="relative rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800"
                >
                  <img
                    src={`data:${img.source.media_type};base64,${img.source.data}`}
                    alt={img.fileName || 'Preview'}
                    className="h-14 w-14 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveImage(idx)}
                    aria-label="Remove image"
                    className="absolute top-0.5 right-0.5 p-0.5 rounded bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0F172A] focus-within:border-blue-600 dark:focus-within:border-blue-500 transition-colors p-2.5">
            <textarea
              rows={2}
              value={composerText}
              onChange={(e) => onChangeComposerText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Write a message to Claude... (Supports {{variables}})"
              className="w-full bg-transparent text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none max-h-48"
            />
            <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Attach image</span>
                </button>
                <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                  Ctrl/⌘ + Enter to send
                </span>
              </div>

              {isGenerating ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!composerText.trim() && attachedImages.length === 0}
                  onClick={onSend}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
