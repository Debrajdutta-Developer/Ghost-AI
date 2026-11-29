/**
 * Pure, zero-dependency, XSS-safe Markdown + mathematical notation parser.
 *
 * Produces a structured AST rendered strictly via React elements (never raw HTML
 * injection). Restricts link protocols to http:// and https:// only.
 */

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'code'; code: string }
  | { type: 'math_inline'; latex: string }
  | { type: 'link'; label: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'code_block'; language: string; code: string }
  | { type: 'math_block'; latex: string }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][] }
  | { type: 'blockquote'; children: InlineNode[] }
  | { type: 'hr' };

export type MathToken =
  | { type: 'text'; value: string }
  | { type: 'sup'; value: string }
  | { type: 'sub'; value: string }
  | { type: 'frac'; num: string; den: string };

const LATEX_SYMBOLS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\\left(?![a-zA-Z])|\\right(?![a-zA-Z])/g, ''],
  [/\\(?:text|mathrm|mathbf|mathcal)\{([^{}]+)\}/g, '$1'],
  [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
  [/\\sum(?![a-zA-Z])/g, '∑'],
  [/\\prod(?![a-zA-Z])/g, '∏'],
  [/\\int(?![a-zA-Z])/g, '∫'],
  [/\\infty(?![a-zA-Z])/g, '∞'],
  [/\\approx(?![a-zA-Z])/g, '≈'],
  [/\\neq(?![a-zA-Z])|\\ne(?![a-zA-Z])/g, '≠'],
  [/\\leq(?![a-zA-Z])|\\le(?![a-zA-Z])/g, '≤'],
  [/\\geq(?![a-zA-Z])|\\ge(?![a-zA-Z])/g, '≥'],
  [/\\pm(?![a-zA-Z])/g, '±'],
  [/\\times(?![a-zA-Z])/g, '×'],
  [/\\cdot(?![a-zA-Z])/g, '·'],
  [/\\to(?![a-zA-Z])|\\rightarrow(?![a-zA-Z])/g, '→'],
  [/\\leftarrow(?![a-zA-Z])/g, '←'],
  [/\\Rightarrow(?![a-zA-Z])/g, '⇒'],
  [/\\in(?![a-zA-Z])/g, '∈'],
  [/\\notin(?![a-zA-Z])/g, '∉'],
  [/\\subset(?![a-zA-Z])/g, '⊂'],
  [/\\subseteq(?![a-zA-Z])/g, '⊆'],
  [/\\forall(?![a-zA-Z])/g, '∀'],
  [/\\exists(?![a-zA-Z])/g, '∃'],
  [/\\partial(?![a-zA-Z])/g, '∂'],
  [/\\nabla(?![a-zA-Z])/g, '∇'],
  [/\\alpha(?![a-zA-Z])/g, 'α'],
  [/\\beta(?![a-zA-Z])/g, 'β'],
  [/\\gamma(?![a-zA-Z])/g, 'γ'],
  [/\\delta(?![a-zA-Z])/g, 'δ'],
  [/\\Delta(?![a-zA-Z])/g, 'Δ'],
  [/\\epsilon(?![a-zA-Z])|\\varepsilon(?![a-zA-Z])/g, 'ε'],
  [/\\theta(?![a-zA-Z])/g, 'θ'],
  [/\\Theta(?![a-zA-Z])/g, 'Θ'],
  [/\\lambda(?![a-zA-Z])/g, 'λ'],
  [/\\Lambda(?![a-zA-Z])/g, 'Λ'],
  [/\\mu(?![a-zA-Z])/g, 'μ'],
  [/\\pi(?![a-zA-Z])/g, 'π'],
  [/\\Pi(?![a-zA-Z])/g, 'Π'],
  [/\\sigma(?![a-zA-Z])/g, 'σ'],
  [/\\Sigma(?![a-zA-Z])/g, 'Σ'],
  [/\\tau(?![a-zA-Z])/g, 'τ'],
  [/\\phi(?![a-zA-Z])|\\varphi(?![a-zA-Z])/g, 'φ'],
  [/\\omega(?![a-zA-Z])/g, 'ω'],
  [/\\Omega(?![a-zA-Z])/g, 'Ω'],
  [/\\,/g, ' '],
  [/\\;/g, ' '],
  [/\\quad(?![a-zA-Z])/g, '  '],
];

export function normalizeLatexSymbols(input: string): string {
  let out = input.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Tokenizes simple LaTeX math expressions into fractions, superscripts, subscripts,
 * and normalized Unicode symbols for safe React rendering.
 */
export function parseMathTokens(rawLatex: string): MathToken[] {
  const src = normalizeLatexSymbols(rawLatex);
  const tokens: MathToken[] = [];
  let buffer = '';
  let i = 0;

  const flushBuffer = () => {
    if (buffer) {
      tokens.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  const readGroup = (start: number): { content: string; nextIndex: number } | null => {
    if (src[start] !== '{') {
      return null;
    }
    let depth = 0;
    let idx = start;
    while (idx < src.length) {
      if (src[idx] === '{') depth += 1;
      else if (src[idx] === '}') {
        depth -= 1;
        if (depth === 0) {
          return {
            content: src.slice(start + 1, idx),
            nextIndex: idx + 1,
          };
        }
      }
      idx += 1;
    }
    return null;
  };

  while (i < src.length) {
    if (src.startsWith('\\frac', i)) {
      const afterCmd = i + 5;
      const numGroup = readGroup(afterCmd);
      if (numGroup) {
        const denGroup = readGroup(numGroup.nextIndex);
        if (denGroup) {
          flushBuffer();
          tokens.push({
            type: 'frac',
            num: normalizeLatexSymbols(numGroup.content),
            den: normalizeLatexSymbols(denGroup.content),
          });
          i = denGroup.nextIndex;
          continue;
        }
      }
    }

    if ((src[i] === '^' || src[i] === '_') && i + 1 < src.length) {
      const tokenType = src[i] === '^' ? 'sup' : 'sub';
      if (src[i + 1] === '{') {
        const group = readGroup(i + 1);
        if (group) {
          flushBuffer();
          tokens.push({ type: tokenType, value: normalizeLatexSymbols(group.content) });
          i = group.nextIndex;
          continue;
        }
      } else {
        flushBuffer();
        tokens.push({ type: tokenType, value: src[i + 1] });
        i += 2;
        continue;
      }
    }

    buffer += src[i];
    i += 1;
  }

  flushBuffer();
  return tokens;
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseInlineMarkdown(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let remaining = input;

  const pushText = (text: string) => {
    if (!text) return;
    const prev = nodes[nodes.length - 1];
    if (prev && prev.type === 'text') {
      prev.text += text;
    } else {
      nodes.push({ type: 'text', text });
    }
  };

  // Match inline code, inline math ($...$ or \(...\)), safe markdown links, bold, or italic.
  const tokenRegex =
    /`([^`\n]+)`|\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$|\\\((.+?)\\\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*\n]+)\*/;

  while (remaining.length > 0) {
    const match = tokenRegex.exec(remaining);
    if (!match || match.index === undefined) {
      pushText(remaining);
      break;
    }

    if (match.index > 0) {
      pushText(remaining.slice(0, match.index));
    }

    if (match[1] !== undefined) {
      nodes.push({ type: 'code', code: match[1] });
    } else if (match[2] !== undefined) {
      nodes.push({ type: 'math_inline', latex: match[2] });
    } else if (match[3] !== undefined) {
      nodes.push({ type: 'math_inline', latex: match[3] });
    } else if (match[4] !== undefined && match[5] !== undefined) {
      if (isSafeHttpUrl(match[5])) {
        nodes.push({ type: 'link', label: match[4], href: match[5].trim() });
      } else {
        pushText(match[4]);
      }
    } else if (match[6] !== undefined) {
      nodes.push({ type: 'strong', children: parseInlineMarkdown(match[6]) });
    } else if (match[7] !== undefined) {
      nodes.push({ type: 'em', children: parseInlineMarkdown(match[7]) });
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) {
    return false;
  }
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({
        type: 'code_block',
        language,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // Display math block $$...$$ or \[...\]
    if (trimmed.startsWith('$$')) {
      const singleLine = trimmed.match(/^\$\$(.+)\$\$$/);
      if (singleLine) {
        blocks.push({ type: 'math_block', latex: singleLine[1].trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i += 1;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const endRest = lines[i].trim().slice(0, -2).trim();
        if (endRest) mathLines.push(endRest);
        i += 1;
      }
      blocks.push({ type: 'math_block', latex: mathLines.join('\n').trim() });
      continue;
    }

    if (trimmed.startsWith('\\[')) {
      const singleLine = trimmed.match(/^\\\[(.+)\\\]$/);
      if (singleLine) {
        blocks.push({ type: 'math_block', latex: singleLine[1].trim() });
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().endsWith('\\]')) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'math_block', latex: mathLines.join('\n').trim() });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings (# to ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      blocks.push({
        type: 'heading',
        level,
        children: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        children: parseInlineMarkdown(quoteLines.join(' ')),
      });
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed).map((cell) => parseInlineMarkdown(cell));
      i += 2;
      const rows: InlineNode[][][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
        const rowCells = splitTableRow(lines[i]).map((cell) => parseInlineMarkdown(cell));
        rows.push(rowCells);
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(parseInlineMarkdown(lines[i].replace(/^\s*[-*+]\s+/, '').trim()));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(parseInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, '').trim()));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const candidate = lines[i].trim();
      if (
        !candidate ||
        candidate.startsWith('```') ||
        candidate.startsWith('$$') ||
        candidate.startsWith('\\[') ||
        /^#{1,4}\s+/.test(candidate) ||
        /^[-*+]\s+/.test(candidate) ||
        /^\d+\.\s+/.test(candidate) ||
        candidate.startsWith('>') ||
        (candidate.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(candidate);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join(' ')),
    });
  }

  return blocks;
}
