import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeHttpUrl,
  parseInlineMarkdown,
  parseMarkdown,
  parseMathTokens,
} from './parse-markdown';

test('parses headings, lists, fenced code blocks, tables, and display math blocks', () => {
  const md = [
    '# Cache-Oblivious Bounds',
    '',
    'This summary uses **bold**, *italic*, `O(N^2)`, and inline math $\\Theta(N^2 / B)$.',
    '',
    '$$M(N) = \\Theta\\left(\\frac{N^2}{B}\\right)$$',
    '',
    '- Unordered item one',
    '- Unordered item two',
    '',
    '1. First step',
    '2. Second step',
    '',
    '```ts',
    'function transpose(n: number) { return n * n; }',
    '```',
    '',
    '| Method | Cache Misses | Reproducible |',
    '| --- | --- | --- |',
    '| Naive | $O(N^2)$ | Yes |',
    '| Recursive | $\\Theta(N^2/B)$ | Pending |',
  ].join('\n');

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].type === 'heading' && blocks[0].level, 1);

  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'math_block');
  assert.equal(blocks[3].type, 'list');
  assert.equal(blocks[3].type === 'list' && blocks[3].ordered, false);
  assert.equal(blocks[3].type === 'list' && blocks[3].items.length, 2);

  assert.equal(blocks[4].type, 'list');
  assert.equal(blocks[4].type === 'list' && blocks[4].ordered, true);

  assert.equal(blocks[5].type, 'code_block');
  if (blocks[5].type === 'code_block') {
    assert.equal(blocks[5].language, 'ts');
    assert.ok(blocks[5].code.includes('function transpose'));
  }

  assert.equal(blocks[6].type, 'table');
  if (blocks[6].type === 'table') {
    assert.equal(blocks[6].headers.length, 3);
    assert.equal(blocks[6].rows.length, 2);
  }
});

test('blocks unsafe javascript: and data: URLs in markdown links while preserving https:', () => {
  assert.equal(isSafeHttpUrl('https://arxiv.org/abs/1234.5678'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  const safeNodes = parseInlineMarkdown('See [arXiv](https://arxiv.org) and [bad](javascript:alert(1)).');
  const links = safeNodes.filter((n) => n.type === 'link');
  assert.equal(links.length, 1);
  assert.equal(links[0].type === 'link' && links[0].href, 'https://arxiv.org');
});

test('parses LaTeX math fractions, symbols, superscripts, and subscripts cleanly', () => {
  const tokens = parseMathTokens('\\frac{\\Delta E}{\\sigma_0} + x^{2} \\leq \\infty');
  assert.ok(tokens.some((t) => t.type === 'frac' && t.num === 'Δ E' && t.den === 'σ_0'));
  assert.ok(tokens.some((t) => t.type === 'sup' && t.value === '2'));
  assert.ok(tokens.some((t) => t.type === 'text' && t.value.includes('≤ ∞')));
});
