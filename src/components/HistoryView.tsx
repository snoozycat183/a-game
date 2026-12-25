import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { HistoryRun } from '../types/claude';
import { formatRelativeTime } from '../utils/storage';

interface HistoryViewProps {
  runs: HistoryRun[];
  onOpenRun: (run: HistoryRun) => void;
  onDeleteRun: (id: string) => void;
  onClearAll: () => void;
  onStartChat: () => void;
}

export function HistoryView({
  runs,
  onOpenRun,
  onDeleteRun,
  onClearAll,
  onStartChat,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.presetName.toLowerCase().includes(q) ||
        r.model.toLowerCase().includes(q)
    );
  }, [runs, query]);

  return (
    <div className="h-full overflow-y-auto studio-scroll bg-white dark:bg-[#0B1120]">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Saved runs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Previous playground conversations and their exact configuration snapshots are saved locally in this browser.
            </p>
          </div>
          {runs.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear history
            </button>
          )}
        </div>

        {runs.length === 0 ? (
          <div className="py-16 px-6 text-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F172A] space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                No saved conversations yet
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Runs you complete in the Playground will automatically appear here so you can reopen or inspect them later.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartChat}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
            >
              Open Playground
            </button>
          </div>
        ) : (
          <>
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, preset, or model..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Conversation</th>
                    <th className="px-4 py-2.5 hidden sm:table-cell">Model</th>
                    <th className="px-4 py-2.5 text-right hidden md:table-cell">Messages</th>
                    <th className="px-4 py-2.5 text-right hidden md:table-cell">Tokens</th>
                    <th className="px-4 py-2.5 text-right">Updated</th>
                    <th className="px-4 py-2.5 text-right w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filtered.map((run) => (
                    <tr
                      key={run.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3 max-w-xs">
                        <button
                          type="button"
                          onClick={() => onOpenRun(run)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate max-w-[260px]">
                            {run.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {run.presetName}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                        {run.model}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 hidden md:table-cell">
                        {run.messages.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 hidden md:table-cell">
                        {(run.totalInputTokens + run.totalOutputTokens).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(run.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenRun(run)}
                            aria-label={`Open ${run.title}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRun(run.id)}
                            aria-label={`Delete ${run.title}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No runs match &ldquo;{query}&rdquo;.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
