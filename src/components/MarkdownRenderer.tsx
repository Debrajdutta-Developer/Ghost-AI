import { Fragment, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  parseMarkdown,
  parseMathTokens,
  type InlineNode,
  type MarkdownBlock,
} from '../lib/markdown/parse-markdown';

interface MarkdownRendererProps {
  content: string;
}

function MathExpression({ latex, block = false }: { latex: string; block?: boolean }) {
  const tokens = useMemo(() => parseMathTokens(latex), [latex]);

  const rendered = tokens.map((token, idx) => {
    if (token.type === 'text') {
      return <Fragment key={idx}>{token.value}</Fragment>;
    }
    if (token.type === 'sup') {
      return (
        <sup key={idx} className="text-[0.72em] leading-none">
          {token.value}
        </sup>
      );
    }
    if (token.type === 'sub') {
      return (
        <sub key={idx} className="text-[0.72em] leading-none">
          {token.value}
        </sub>
      );
    }
    return (
      <span
        key={idx}
        className="inline-flex flex-col items-center align-middle mx-1 leading-tight text-[0.9em]"
      >
        <span className="border-b border-current px-1 pb-0.5">{token.num}</span>
        <span className="px-1 pt-0.5">{token.den}</span>
      </span>
    );
  });

  if (block) {
    return (
      <div
        role="math"
        aria-label={latex}
        className="my-4 overflow-x-auto rounded-2xl bg-slate-100/80 dark:bg-[#1A1E27] border border-slate-200/80 dark:border-slate-800/80 px-4 py-3.5 text-center font-mono text-[15px] text-slate-900 dark:text-slate-100"
      >
        <span className="inline-block whitespace-nowrap">{rendered}</span>
      </div>
    );
  }

  return (
    <span
      role="math"
      aria-label={latex}
      className="font-mono text-[0.92em] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100"
    >
      {rendered}
    </span>
  );
}

function InlineNodes({ nodes }: { nodes: InlineNode[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case 'text':
            return <Fragment key={index}>{node.text}</Fragment>;
          case 'strong':
            return (
              <strong key={index} className="font-semibold text-slate-900 dark:text-slate-50">
                <InlineNodes nodes={node.children} />
              </strong>
            );
          case 'em':
            return (
              <em key={index} className="italic">
                <InlineNodes nodes={node.children} />
              </em>
            );
          case 'code':
            return (
              <code
                key={index}
                className="font-mono text-[0.875em] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 break-words"
              >
                {node.code}
              </code>
            );
          case 'math_inline':
            return <MathExpression key={index} latex={node.latex} />;
          case 'link':
            return (
              <a
                key={index}
                href={node.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-300"
              >
                {node.label}
              </a>
            );
        }
      })}
    </>
  );
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts.
    }
  };

  return (
    <div className="my-4 rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-slate-50 dark:bg-[#171A21]">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-100/90 dark:bg-[#1E222B] border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-mono lowercase">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language} code`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors cursor-pointer whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-800 dark:text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderBlock(block: MarkdownBlock, key: number) {
  switch (block.type) {
    case 'heading': {
      const cls =
        block.level === 1
          ? 'text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 mt-5 mb-2.5'
          : block.level === 2
            ? 'text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 mt-5 mb-2'
            : block.level === 3
              ? 'text-base font-semibold text-slate-900 dark:text-slate-100 mt-4 mb-2'
              : 'text-sm font-semibold text-slate-800 dark:text-slate-200 mt-4 mb-1.5';
      const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4';
      return (
        <Tag key={key} className={cls}>
          <InlineNodes nodes={block.children} />
        </Tag>
      );
    }
    case 'paragraph':
      return (
        <p key={key} className="my-2.5 text-[15px] leading-7 text-slate-700 dark:text-slate-200/95">
          <InlineNodes nodes={block.children} />
        </p>
      );
    case 'code_block':
      return <CodeBlock key={key} language={block.language} code={block.code} />;
    case 'math_block':
      return <MathExpression key={key} latex={block.latex} block />;
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      const listCls = block.ordered
        ? 'my-3 pl-5 list-decimal space-y-1.5 text-[15px] leading-7 text-slate-700 dark:text-slate-200/95'
        : 'my-3 pl-5 list-disc space-y-1.5 text-[15px] leading-7 text-slate-700 dark:text-slate-200/95';
      return (
        <ListTag key={key} className={listCls}>
          {block.items.map((item, idx) => (
            <li key={idx} className="pl-1">
              <InlineNodes nodes={item} />
            </li>
          ))}
        </ListTag>
      );
    }
    case 'table':
      return (
        <div
          key={key}
          className="my-4 w-full overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800"
        >
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-slate-100/80 dark:bg-[#1E222B]">
              <tr>
                {block.headers.map((header, idx) => (
                  <th
                    key={idx}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap"
                  >
                    <InlineNodes nodes={header} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 bg-white dark:bg-[#161920]">
              {block.rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, cellIdx) => (
                    <td
                      key={cellIdx}
                      className="px-4 py-2.5 text-slate-700 dark:text-slate-300 align-top tabular-nums"
                    >
                      <InlineNodes nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-3 rounded-2xl bg-slate-100/80 dark:bg-[#1C2029] px-4 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
        >
          <InlineNodes nodes={block.children} />
        </blockquote>
      );
    case 'hr':
      return <hr key={key} className="my-5 border-slate-200 dark:border-slate-800" />;
  }
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);

  return (
    <div className="min-w-0 break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      {blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}
