import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="my-3 rounded-lg border border-slate-200 dark:border-slate-700/80 overflow-hidden bg-slate-50 dark:bg-[#0F172A]">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-800/60">
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 studio-scroll">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let index = 0;

  // Pattern for inline code, bold, italic, strikethrough, links
  const tokenRegex =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*]+\*)|(\[[^\]]+\]\(([^)]+)\))/;

  while (remaining.length > 0) {
    const match = tokenRegex.exec(remaining);
    if (!match) {
      nodes.push(<React.Fragment key={`${keyPrefix}-t-${index++}`}>{remaining}</React.Fragment>);
      break;
    }

    if (match.index > 0) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-p-${index++}`}>
          {remaining.slice(0, match.index)}
        </React.Fragment>
      );
    }

    const token = match[0];
    if (match[1]) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${index++}`}
          className="px-1.5 py-0.5 rounded text-[13px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (match[2]) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${index++}`} className="font-semibold text-slate-900 dark:text-white">
          {renderInline(token.slice(2, -2), `${keyPrefix}-bi-${index}`)}
        </strong>
      );
    } else if (match[3]) {
      nodes.push(
        <del key={`${keyPrefix}-s-${index++}`} className="line-through opacity-75">
          {renderInline(token.slice(2, -2), `${keyPrefix}-si-${index}`)}
        </del>
      );
    } else if (match[4]) {
      nodes.push(
        <em key={`${keyPrefix}-i-${index++}`} className="italic">
          {renderInline(token.slice(1, -1), `${keyPrefix}-ii-${index}`)}
        </em>
      );
    } else if (match[5] && match[6]) {
      const labelMatch = /^\[([^\]]+)\]/.exec(token);
      const label = labelMatch ? labelMatch[1] : match[6];
      const href = match[6].trim();
      if (isSafeUrl(href)) {
        nodes.push(
          <a
            key={`${keyPrefix}-a-${index++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-300"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(<React.Fragment key={`${keyPrefix}-u-${index++}`}>{label}</React.Fragment>);
      }
    }

    remaining = remaining.slice(match.index + token.length);
  }

  return nodes;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const elements: React.ReactNode[] = [];
  const lines = content.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = /^```(\w*)\s*$/.exec(line);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      elements.push(<CodeBlock key={`cb-${i}`} language={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(---|\*\*\*|___)\s*$/.test(line.trim())) {
      elements.push(
        <hr key={`hr-${i}`} className="my-4 border-t border-slate-200 dark:border-slate-700/80" />
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClasses: Record<number, string> = {
        1: 'text-xl font-semibold text-slate-900 dark:text-white mt-5 mb-2 tracking-tight',
        2: 'text-lg font-semibold text-slate-900 dark:text-white mt-4 mb-2 tracking-tight',
        3: 'text-base font-semibold text-slate-900 dark:text-white mt-3.5 mb-1.5',
        4: 'text-sm font-semibold text-slate-900 dark:text-white mt-3 mb-1',
      };
      elements.push(
        <h3 key={`h-${i}`} className={headingClasses[level]}>
          {renderInline(text, `hi-${i}`)}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 text-[15px] leading-relaxed"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
              {renderInline(ql, `bqi-${i}-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*[-:]+\s*(\|\s*[-:]+\s*)+\|?\s*$/.test(lines[i + 1])) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim().length > 0) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/80"
        >
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/80">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3.5 py-2 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap"
                  >
                    {renderInline(h, `th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60">
              {rows.map((r, ri) => (
                <tr key={ri} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  {headers.map((_, ci) => (
                    <td key={ci} className="px-3.5 py-2 text-slate-700 dark:text-slate-300 tabular-nums">
                      {renderInline(r[ci] || '', `td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="my-2.5 space-y-1.5 pl-5 list-disc text-slate-800 dark:text-slate-200">
          {items.map((item, idx) => (
            <li key={idx} className="text-[15px] leading-relaxed pl-0.5">
              {renderInline(item, `uli-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={`ol-${i}`} className="my-2.5 space-y-1.5 pl-5 list-decimal text-slate-800 dark:text-slate-200">
          {items.map((item, idx) => (
            <li key={idx} className="text-[15px] leading-relaxed pl-0.5">
              {renderInline(item, `oli-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (group consecutive plain lines)
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !/^>/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(---|\*\*\*|___)\s*$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    elements.push(
      <p key={`p-${i}`} className="my-2.5 text-[15px] leading-[1.65] text-slate-800 dark:text-slate-200 first:mt-0 last:mb-0">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, `pi-${i}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="min-w-0 break-words">{elements}</div>;
}
