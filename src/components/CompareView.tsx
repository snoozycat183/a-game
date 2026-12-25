import { useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { CLAUDE_MODELS, getActiveModelId } from '../data/presets';
import { ClaudeConfig, ContentBlock, Preset, ServerStatus, TokenUsage } from '../types/claude';
import { sendClaudeMessage } from '../utils/claudeClient';
import { buildClaudeRequest } from '../utils/payloadBuilder';
import { MarkdownRenderer } from './MarkdownRenderer';

interface CompareViewProps {
  activeConfig: ClaudeConfig;
  presets: Preset[];
  serverStatus: ServerStatus;
  onApplyConfigB: (config: ClaudeConfig) => void;
}

interface CompareResult {
  content: ContentBlock[];
  usage?: TokenUsage;
  latencyMs?: number;
  error?: string;
  running: boolean;
}

function extractText(blocks: ContentBlock[]): string {
  return blocks
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
    .map((b) => b.text)
    .join('\n\n');
}

export function CompareView({
  activeConfig,
  presets,
  serverStatus,
  onApplyConfigB,
}: CompareViewProps) {
  const [prompt, setPrompt] = useState(
    'Explain when to use event sourcing versus simple CRUD in three concise points.'
  );
  const [selectedPresetBId, setSelectedPresetBId] = useState(presets[1]?.id || presets[0]?.id || '');
  const [configB, setConfigB] = useState<ClaudeConfig>(() => ({
    ...(presets[1]?.config || activeConfig),
  }));

  const [resultA, setResultA] = useState<CompareResult>({ content: [], running: false });
  const [resultB, setResultB] = useState<CompareResult>({ content: [], running: false });
  const abortRef = useRef<AbortController | null>(null);

  const isRunning = resultA.running || resultB.running;

  const handleSelectPresetB = (presetId: string) => {
    setSelectedPresetBId(presetId);
    const found = presets.find((p) => p.id === presetId);
    if (found) {
      setConfigB({ ...found.config });
    }
  };

  const handleRunCompare = async () => {
    if (!prompt.trim() || isRunning) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setResultA({ content: [], running: true });
    setResultB({ content: [], running: true });

    const runSide = async (
      cfg: ClaudeConfig,
      setState: React.Dispatch<React.SetStateAction<CompareResult>>
    ) => {
      const built = buildClaudeRequest(cfg, [], {
        overrideMessages: [{ role: 'user', content: prompt.trim() }],
      });
      if (built.schemaErrors.length > 0) {
        setState({ content: [], running: false, error: built.schemaErrors[0] });
        return;
      }
      try {
        const res = await sendClaudeMessage(built.proxyPayload, {
          stream: cfg.stream,
          prefillText: cfg.assistantPrefill,
          signal: controller.signal,
          callbacks: {
            onUpdate: (blocks, usage) => {
              setState({ content: blocks, usage, running: true });
            },
          },
        });
        setState({
          content: res.content,
          usage: res.usage,
          latencyMs: res.latencyMs,
          running: false,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          setState((prev) => ({ ...prev, running: false }));
          return;
        }
        setState({
          content: [],
          running: false,
          error: (err as Error)?.message || 'Request failed.',
        });
      }
    };

    await Promise.all([runSide(activeConfig, setResultA), runSide(configB, setResultB)]);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setResultA((prev) => ({ ...prev, running: false }));
    setResultB((prev) => ({ ...prev, running: false }));
  };

  return (
    <div className="h-full overflow-y-auto studio-scroll bg-white dark:bg-[#0B1120]">
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Compare configurations
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Run one prompt against your active setup (A) and a second profile or parameter override (B) side by side.
          </p>
        </div>

        {!serverStatus.configured && (
          <div className="px-4 py-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200">
            Configure <code className="font-mono font-medium">ANTHROPIC_API_KEY</code> in Settings → Secrets to run live comparisons.
          </div>
        )}

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0F172A] p-4 space-y-3">
          <label htmlFor="compare-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Shared prompt
          </label>
          <textarea
            id="compare-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter a prompt to test across both configurations..."
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-y"
          />
          <div className="flex items-center justify-end gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop both</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!prompt.trim()}
                onClick={handleRunCompare}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run comparison</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* Config A */}
          <section className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  A. Active configuration
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeConfig.thinkingEnabled
                    ? `Thinking ${activeConfig.thinkingBudgetTokens}`
                    : `Temp ${activeConfig.temperature.toFixed(2)}`}
                </span>
              </div>
              <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {getActiveModelId(activeConfig)} · {activeConfig.maxTokens.toLocaleString()} max tokens
              </div>
            </div>

            <div className="flex-1 p-4 min-h-[240px]">
              {resultA.error ? (
                <p className="text-sm text-red-700 dark:text-red-400">{resultA.error}</p>
              ) : extractText(resultA.content) ? (
                <MarkdownRenderer content={extractText(resultA.content)} />
              ) : resultA.running ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Generating...</p>
              ) : (
                <p className="text-sm text-slate-400 dark:text-slate-500">
                  Response for configuration A will appear here.
                </p>
              )}
            </div>

            {(resultA.usage || resultA.latencyMs !== undefined) && (
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-2">
                {resultA.usage && (
                  <span>
                    {resultA.usage.inputTokens.toLocaleString()} in · {resultA.usage.outputTokens.toLocaleString()} out
                  </span>
                )}
                {resultA.latencyMs !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{(resultA.latencyMs / 1000).toFixed(2)}s</span>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Config B */}
          <section className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  B. Challenger configuration
                </h2>
                <button
                  type="button"
                  onClick={() => onApplyConfigB(configB)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Use in Playground
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={selectedPresetBId}
                  onChange={(e) => handleSelectPresetB(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] text-xs text-slate-900 dark:text-slate-100"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={configB.model}
                  onChange={(e) =>
                    setConfigB((prev) => ({
                      ...prev,
                      model: e.target.value,
                      useCustomModel: false,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] text-xs text-slate-900 dark:text-slate-100"
                >
                  {CLAUDE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]">
                  <span className="text-[11px] text-slate-500">Temp</span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.1}
                    disabled={configB.thinkingEnabled}
                    value={configB.temperature}
                    onChange={(e) =>
                      setConfigB((prev) => ({
                        ...prev,
                        temperature: Math.max(0, Math.min(1, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full bg-transparent font-mono text-xs text-right tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 p-4 min-h-[240px]">
              {resultB.error ? (
                <p className="text-sm text-red-700 dark:text-red-400">{resultB.error}</p>
              ) : extractText(resultB.content) ? (
                <MarkdownRenderer content={extractText(resultB.content)} />
              ) : resultB.running ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Generating...</p>
              ) : (
                <p className="text-sm text-slate-400 dark:text-slate-500">
                  Response for configuration B will appear here.
                </p>
              )}
            </div>

            {(resultB.usage || resultB.latencyMs !== undefined) && (
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-2">
                {resultB.usage && (
                  <span>
                    {resultB.usage.inputTokens.toLocaleString()} in · {resultB.usage.outputTokens.toLocaleString()} out
                  </span>
                )}
                {resultB.latencyMs !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{(resultB.latencyMs / 1000).toFixed(2)}s</span>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
