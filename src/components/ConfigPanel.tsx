import React, { useState } from 'react';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BETA_FLAGS,
  CLAUDE_MODELS,
  TOOL_TEMPLATES,
  getActiveModelId,
  getModelOption,
} from '../data/presets';
import { ClaudeConfig, ClaudeToolDefinition, ConfigTab, ToolChoiceMode } from '../types/claude';
import { extractTemplateVariables, parseToolSchema } from '../utils/payloadBuilder';

interface ConfigPanelProps {
  config: ClaudeConfig;
  activeTab: ConfigTab;
  onChangeTab: (tab: ConfigTab) => void;
  onChangeConfig: (updater: (prev: ClaudeConfig) => ClaudeConfig) => void;
  onResetDefaults: () => void;
  composerText: string;
  onCloseMobile?: () => void;
}

const TABS: Array<{ id: ConfigTab; label: string }> = [
  { id: 'model', label: 'Model' },
  { id: 'prompt', label: 'Prompt' },
  { id: 'tools', label: 'Tools' },
  { id: 'advanced', label: 'Advanced' },
];

export function ConfigPanel({
  config,
  activeTab,
  onChangeTab,
  onChangeConfig,
  onResetDefaults,
  composerText,
  onCloseMobile,
}: ConfigPanelProps) {
  const [stopInput, setStopInput] = useState('');
  const [customVarInput, setCustomVarInput] = useState('');
  const [monoPrompt, setMonoPrompt] = useState(false);

  const activeModelId = getActiveModelId(config);
  const selectedModel = getModelOption(activeModelId);
  const maxAllowedTokens = selectedModel?.maxOutputTokens ?? 64000;

  const detectedVars = extractTemplateVariables([config.systemPrompt, composerText]);
  const enabledTools = config.tools.filter((t) => t.enabled);

  const handleAddStopSequence = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = stopInput;
    if (!cleaned || config.stopSequences.includes(cleaned)) return;
    onChangeConfig((prev) => ({
      ...prev,
      stopSequences: [...prev.stopSequences, cleaned].slice(0, 16),
    }));
    setStopInput('');
  };

  const handleAddTool = (template?: Omit<ClaudeToolDefinition, 'id' | 'enabled'>) => {
    const tool: ClaudeToolDefinition = template
      ? {
          id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...template,
          enabled: true,
        }
      : {
          id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `custom_tool_${config.tools.length + 1}`,
          description: 'Describe when Claude should call this tool.',
          inputSchemaJson: JSON.stringify(
            {
              type: 'object',
              properties: {
                input: { type: 'string', description: 'Primary input value' },
              },
              required: ['input'],
            },
            null,
            2
          ),
          enabled: true,
        };
    onChangeConfig((prev) => ({ ...prev, tools: [...prev.tools, tool] }));
  };

  const handleUpdateTool = (id: string, patch: Partial<ClaudeToolDefinition>) => {
    onChangeConfig((prev) => ({
      ...prev,
      tools: prev.tools.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const handleRemoveTool = (id: string) => {
    onChangeConfig((prev) => ({
      ...prev,
      tools: prev.tools.filter((t) => t.id !== id),
    }));
  };

  const handleInsertVariable = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customVarInput.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!clean) return;
    onChangeConfig((prev) => ({
      ...prev,
      systemPrompt: prev.systemPrompt
        ? `${prev.systemPrompt}${prev.systemPrompt.endsWith(' ') ? '' : ' '}{{${clean}}}`
        : `{{${clean}}}`,
      variables: {
        ...prev.variables,
        [clean]: prev.variables[clean] ?? '',
      },
    }));
    setCustomVarInput('');
  };

  return (
    <aside className="h-full w-full flex flex-col bg-slate-50 dark:bg-[#0F172A] border-l border-slate-200 dark:border-slate-800">
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Customize API</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onResetDefaults}
              title="Reset parameters to defaults"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close customize panel"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white xl:hidden cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`py-1.5 px-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#0B1120] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {activeTab === 'model' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="model-select" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Model
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      useCustomModel: !prev.useCustomModel,
                      customModelId: prev.customModelId || prev.model,
                    }))
                  }
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  {config.useCustomModel ? 'Use list' : 'Custom ID'}
                </button>
              </div>

              {config.useCustomModel ? (
                <input
                  id="model-select"
                  type="text"
                  value={config.customModelId}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, customModelId: e.target.value }))
                  }
                  placeholder="e.g. claude-sonnet-4-20250514"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              ) : (
                <select
                  id="model-select"
                  value={config.model}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const opt = getModelOption(nextId);
                    onChangeConfig((prev) => ({
                      ...prev,
                      model: nextId,
                      maxTokens: opt ? Math.min(prev.maxTokens, opt.maxOutputTokens) : prev.maxTokens,
                      thinkingEnabled: opt && !opt.supportsThinking ? false : prev.thinkingEnabled,
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100"
                >
                  {CLAUDE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.family})
                    </option>
                  ))}
                </select>
              )}

              {selectedModel && !config.useCustomModel && (
                <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <p>{selectedModel.description}</p>
                  <p className="font-mono tabular-nums text-[11px]">
                    {(selectedModel.contextWindow / 1000).toFixed(0)}k context ·{' '}
                    {(selectedModel.maxOutputTokens / 1000).toFixed(0)}k max output
                  </p>
                </div>
              )}
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="max-tokens-input" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Max tokens
                </label>
                <input
                  id="max-tokens-input"
                  type="number"
                  min={1}
                  max={maxAllowedTokens}
                  value={config.maxTokens}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(maxAllowedTokens, Number(e.target.value) || 1));
                    onChangeConfig((prev) => ({
                      ...prev,
                      maxTokens: next,
                      thinkingBudgetTokens:
                        prev.thinkingEnabled && prev.thinkingBudgetTokens >= next
                          ? Math.max(1024, next - 1)
                          : prev.thinkingBudgetTokens,
                    }));
                  }}
                  className="w-24 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <input
                type="range"
                min={64}
                max={Math.min(maxAllowedTokens, 32000)}
                step={64}
                value={Math.min(config.maxTokens, 32000)}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  onChangeConfig((prev) => ({
                    ...prev,
                    maxTokens: next,
                    thinkingBudgetTokens:
                      prev.thinkingEnabled && prev.thinkingBudgetTokens >= next
                        ? Math.max(1024, next - 1)
                        : prev.thinkingBudgetTokens,
                  }));
                }}
                className="studio-slider"
              />
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="temp-input"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Temperature
                </label>
                <input
                  id="temp-input"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={config.thinkingEnabled}
                  value={config.temperature}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      temperature: Math.max(0, Math.min(1, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-20 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100 disabled:opacity-45"
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                disabled={config.thinkingEnabled}
                value={config.temperature}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, temperature: Number(e.target.value) }))
                }
                className="studio-slider"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {config.thinkingEnabled
                  ? 'Locked by the Claude API while extended thinking is enabled.'
                  : 'Lower values stay deterministic; higher values increase variation.'}
              </p>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-4">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Stream responses
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Display tokens progressively via SSE.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.stream}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, stream: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded accent-blue-600 cursor-pointer"
                />
              </label>

              <div className="space-y-3">
                <label className="flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      Extended thinking
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Let Claude allocate hidden reasoning tokens before answering.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.thinkingEnabled}
                    disabled={Boolean(selectedModel && !selectedModel.supportsThinking && !config.useCustomModel)}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      onChangeConfig((prev) => ({
                        ...prev,
                        thinkingEnabled: enabled,
                        maxTokens: enabled ? Math.max(prev.maxTokens, 4096) : prev.maxTokens,
                      }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded accent-blue-600 cursor-pointer disabled:opacity-40"
                  />
                </label>

                {config.thinkingEnabled && (
                  <div className="pl-1 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="thinking-budget" className="text-xs text-slate-600 dark:text-slate-400">
                        Thinking budget
                      </label>
                      <input
                        id="thinking-budget"
                        type="number"
                        min={1024}
                        max={Math.max(1024, config.maxTokens - 1)}
                        step={256}
                        value={config.thinkingBudgetTokens}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            thinkingBudgetTokens: Math.max(
                              1024,
                              Math.min(prev.maxTokens - 1, Number(e.target.value) || 1024)
                            ),
                          }))
                        }
                        className="w-24 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <input
                      type="range"
                      min={1024}
                      max={Math.max(1024, Math.min(config.maxTokens - 1, 24576))}
                      step={256}
                      value={Math.min(config.thinkingBudgetTokens, Math.max(1024, config.maxTokens - 1))}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          thinkingBudgetTokens: Number(e.target.value),
                        }))
                      }
                      className="studio-slider"
                    />
                  </div>
                )}

                {selectedModel && !selectedModel.supportsThinking && !config.useCustomModel && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Switch to Sonnet 4, Opus 4, or 3.7 Sonnet to enable extended thinking.
                  </p>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'prompt' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="system-prompt" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  System prompt
                </label>
                <button
                  type="button"
                  onClick={() => setMonoPrompt((v) => !v)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  {monoPrompt ? 'Prose font' : 'Monospace'}
                </button>
              </div>
              <textarea
                id="system-prompt"
                rows={8}
                value={config.systemPrompt}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, systemPrompt: e.target.value }))
                }
                placeholder="Set Claude's role, rules, tone, and output structure. Use {{variable}} for dynamic values."
                className={`w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-y leading-relaxed ${
                  monoPrompt ? 'font-mono text-xs' : 'text-sm'
                }`}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Use {'{{name}}'} to inject variables</span>
                <span>{config.systemPrompt.length.toLocaleString()} chars</span>
              </div>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Template variables
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {detectedVars.length} active
                </span>
              </div>

              {detectedVars.length > 0 ? (
                <div className="space-y-2.5">
                  {detectedVars.map((varName) => (
                    <div key={varName} className="space-y-1">
                      <label
                        htmlFor={`var-${varName}`}
                        className="block font-mono text-[11px] text-slate-600 dark:text-slate-400"
                      >
                        {`{{${varName}}}`}
                      </label>
                      <input
                        id={`var-${varName}`}
                        type="text"
                        value={config.variables[varName] ?? ''}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            variables: { ...prev.variables, [varName]: e.target.value },
                          }))
                        }
                        placeholder={`Value for ${varName}`}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No variables detected yet. Add a placeholder like {'{{tone}}'} in your system prompt or message.
                </p>
              )}

              <form onSubmit={handleInsertVariable} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={customVarInput}
                  onChange={(e) => setCustomVarInput(e.target.value)}
                  placeholder="Add variable name..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!customVarInput.trim()}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Insert
                </button>
              </form>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-2">
              <label htmlFor="assistant-prefill" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Assistant prefill
              </label>
              <textarea
                id="assistant-prefill"
                rows={3}
                disabled={config.thinkingEnabled}
                value={config.assistantPrefill}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, assistantPrefill: e.target.value }))
                }
                placeholder='Optional starting text, e.g. "{" to force JSON output.'
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 disabled:opacity-45"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {config.thinkingEnabled
                  ? 'Assistant prefill is unavailable when extended thinking is active.'
                  : 'Starts Claude’s reply with this exact prefix to guide format.'}
              </p>
            </section>
          </>
        )}

        {activeTab === 'tools' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tool choice
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {enabledTools.length} enabled
                </span>
              </div>
              <select
                value={config.toolChoiceMode}
                disabled={enabledTools.length === 0}
                onChange={(e) => {
                  const mode = e.target.value as ToolChoiceMode;
                  onChangeConfig((prev) => ({
                    ...prev,
                    toolChoiceMode: mode,
                    toolChoiceName:
                      mode === 'tool' && !prev.toolChoiceName && enabledTools[0]
                        ? enabledTools[0].name
                        : prev.toolChoiceName,
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100 disabled:opacity-45"
              >
                <option value="auto">Auto (let Claude decide)</option>
                <option value="any">Any (must call a tool)</option>
                <option value="tool">Specific tool</option>
                <option value="none">None (disable calls)</option>
              </select>

              {config.toolChoiceMode === 'tool' && enabledTools.length > 0 && (
                <select
                  value={config.toolChoiceName}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, toolChoiceName: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100"
                >
                  {enabledTools.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Defined tools
                </h3>
                <button
                  type="button"
                  onClick={() => handleAddTool()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add blank</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TOOL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => handleAddTool(tpl)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    + {tpl.name}
                  </button>
                ))}
              </div>

              {config.tools.length === 0 ? (
                <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                  No tools configured. Add a template above or create a custom JSON schema to test function calling.
                </p>
              ) : (
                <div className="space-y-3">
                  {config.tools.map((tool) => {
                    const { error } = parseToolSchema(tool);
                    return (
                      <div
                        key={tool.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tool.enabled}
                              onChange={(e) =>
                                handleUpdateTool(tool.id, { enabled: e.target.checked })
                              }
                              className="h-4 w-4 rounded accent-blue-600 cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={tool.name}
                              onChange={(e) =>
                                handleUpdateTool(tool.id, { name: e.target.value })
                              }
                              className="min-w-0 flex-1 bg-transparent font-mono text-xs font-medium text-slate-900 dark:text-slate-100 border-b border-transparent focus:border-blue-600"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveTool(tool.id)}
                            aria-label={`Remove ${tool.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={tool.description}
                          onChange={(e) =>
                            handleUpdateTool(tool.id, { description: e.target.value })
                          }
                          placeholder="Tool description"
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-800 dark:text-slate-200"
                        />

                        <textarea
                          rows={5}
                          value={tool.inputSchemaJson}
                          onChange={(e) =>
                            handleUpdateTool(tool.id, { inputSchemaJson: e.target.value })
                          }
                          spellCheck={false}
                          className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/50 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200"
                        />

                        {error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'advanced' && (
          <>
            <section className="space-y-4">
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Top P sampling
                  </span>
                  <input
                    type="checkbox"
                    disabled={config.thinkingEnabled}
                    checked={config.topPEnabled}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, topPEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-blue-600 cursor-pointer disabled:opacity-40"
                  />
                </label>
                {config.topPEnabled && !config.thinkingEnabled && (
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={config.topP}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({ ...prev, topP: Number(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                    <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 w-10 text-right">
                      {config.topP.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Top K sampling
                  </span>
                  <input
                    type="checkbox"
                    disabled={config.thinkingEnabled}
                    checked={config.topKEnabled}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, topKEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-blue-600 cursor-pointer disabled:opacity-40"
                  />
                </label>
                {config.topKEnabled && !config.thinkingEnabled && (
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={1}
                      max={500}
                      step={1}
                      value={config.topK}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({ ...prev, topK: Number(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                    <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 w-10 text-right">
                      {config.topK}
                    </span>
                  </div>
                )}
              </div>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-2.5">
              <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Stop sequences
              </h3>
              <form onSubmit={handleAddStopSequence} className="flex items-center gap-2">
                <input
                  type="text"
                  value={stopInput}
                  onChange={(e) => setStopInput(e.target.value)}
                  placeholder='e.g. END or "</answer>"'
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!stopInput}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Add
                </button>
              </form>
              {config.stopSequences.length > 0 && (
                <div className="space-y-1">
                  {config.stopSequences.map((seq, idx) => (
                    <div
                      key={`${seq}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700"
                    >
                      <span className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                        {seq}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            stopSequences: prev.stopSequences.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Remove stop sequence ${seq}`}
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="api-version" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  API version header
                </label>
                <select
                  id="api-version"
                  value={config.anthropicVersion}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, anthropicVersion: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="2023-06-01">2023-06-01</option>
                </select>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Beta headers
                </div>
                <div className="space-y-2">
                  {BETA_FLAGS.map((flag) => {
                    const checked = config.betaFlags.includes(flag.id);
                    return (
                      <label key={flag.id} className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              betaFlags: e.target.checked
                                ? [...prev.betaFlags, flag.id]
                                : prev.betaFlags.filter((f) => f !== flag.id),
                            }))
                          }
                          className="mt-0.5 h-4 w-4 rounded accent-blue-600 cursor-pointer shrink-0"
                        />
                        <div>
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {flag.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {flag.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </section>

            <hr className="border-slate-200 dark:border-slate-800" />

            <section className="space-y-1.5">
              <label htmlFor="metadata-user-id" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Metadata user ID
              </label>
              <input
                id="metadata-user-id"
                type="text"
                value={config.metadataUserId}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, metadataUserId: e.target.value }))
                }
                placeholder="Optional external user identifier"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
