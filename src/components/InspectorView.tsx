import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ChatMessage, ClaudeConfig } from '../types/claude';
import {
  buildClaudeRequest,
  formatReadablePayload,
  generateCurlSnippet,
  generatePythonSnippet,
  generateTypeScriptSnippet,
} from '../utils/payloadBuilder';

type InspectorTab = 'json' | 'curl' | 'typescript' | 'python' | 'response';

interface InspectorViewProps {
  config: ClaudeConfig;
  messages: ChatMessage[];
  lastRawResponse: unknown;
}

const TABS: Array<{ id: InspectorTab; label: string; ext: string }> = [
  { id: 'json', label: 'JSON Payload', ext: 'json' },
  { id: 'curl', label: 'cURL', ext: 'sh' },
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'response', label: 'Last Response', ext: 'json' },
];

export function InspectorView({ config, messages, lastRawResponse }: InspectorViewProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('json');
  const [copied, setCopied] = useState(false);

  const built = useMemo(() => buildClaudeRequest(config, messages), [config, messages]);

  const codeContent = useMemo(() => {
    switch (activeTab) {
      case 'json':
        return formatReadablePayload(built.apiPayload);
      case 'curl':
        return generateCurlSnippet(config, built.apiPayload);
      case 'typescript':
        return generateTypeScriptSnippet(config, built.apiPayload);
      case 'python':
        return generatePythonSnippet(config, built.apiPayload);
      case 'response':
        return lastRawResponse
          ? JSON.stringify(lastRawResponse, null, 2)
          : '// Send a live message in the Playground to inspect the raw API response here.';
    }
  }, [activeTab, built.apiPayload, config, lastRawResponse]);

  const handleCopy = () => {
    navigator.clipboard.writeText(codeContent).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  const handleDownload = () => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    const blob = new Blob([codeContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `claude-request.${tabMeta?.ext || 'txt'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto studio-scroll bg-white dark:bg-[#0B1120]">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Request inspector &amp; code export
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Live output of your exact Anthropic Messages API request after variable interpolation, tool schemas, and parameter rules.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy snippet'}</span>
            </button>
          </div>
        </div>

        {built.schemaErrors.length > 0 && (
          <div className="px-4 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300">
            {built.schemaErrors.join(' ')}
          </div>
        )}

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-[#0F172A]">
          <div className="px-3 pt-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1 right-1 h-[2px] bg-blue-600 dark:bg-blue-500"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <pre className="p-4 md:p-5 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 studio-scroll max-h-[68vh]">
            <code>{codeContent}</code>
          </pre>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Endpoint</div>
            <div className="mt-1 font-mono text-slate-900 dark:text-slate-100">/v1/messages</div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">API version</div>
            <div className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {config.anthropicVersion}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Enabled tools</div>
            <div className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {config.tools.filter((t) => t.enabled).length}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Beta headers</div>
            <div className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {config.betaFlags.length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
