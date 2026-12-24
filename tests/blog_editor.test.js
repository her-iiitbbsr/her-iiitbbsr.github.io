/* ==========================================================================
   HER Club · Automated Regression Tests for Shared Renderer & Sanitizer
   Run with: node other_pages/blog_editor/tests.js
   ========================================================================== */

'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const R = require('../lib/blog-renderer.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('URL sanitizer rejects dangerous protocols and SVG data URLs', () => {
  assert.strictEqual(R.sanitizeUrl('javascript:alert(1)'), '');
  assert.strictEqual(R.sanitizeUrl('  JaVaScRiPt:alert(1)'), '');
  assert.strictEqual(R.sanitizeUrl('vbscript:msgbox(1)'), '');
  assert.strictEqual(R.sanitizeUrl('data:text/html,<script>alert(1)</script>', { allowDataImage: true }), '');
  assert.strictEqual(R.sanitizeUrl('data:image/svg+xml;base64,PHN2Zz4=', { allowDataImage: true }), '');
  assert.strictEqual(R.sanitizeUrl('https://example.com/a'), 'https://example.com/a');
  assert.strictEqual(R.sanitizeUrl('mailto:test@example.com'), 'mailto:test@example.com');
  assert.strictEqual(R.sanitizeUrl('#section-1'), '#section-1');
  assert.strictEqual(R.sanitizeUrl('images/quantum_ban.png'), 'images/quantum_ban.png');
  assert.strictEqual(
    R.sanitizeUrl('data:image/png;base64,iVBORw0KGgo=', { allowDataImage: true }),
    'data:image/png;base64,iVBORw0KGgo='
  );
});

test('Asset base resolution resolves relative blog images without breaking external/data URLs', () => {
  assert.strictEqual(R.resolveAssetUrl('images/quantum_ban.png', '../blog/'), '../blog/images/quantum_ban.png');
  assert.strictEqual(R.resolveAssetUrl('./images/a.png', '../blog/'), '../blog/images/a.png');
  assert.strictEqual(R.resolveAssetUrl('https://cdn.example.com/x.png', '../blog/'), 'https://cdn.example.com/x.png');
  assert.strictEqual(R.resolveAssetUrl('images/quantum_ban.png', ''), 'images/quantum_ban.png');
});

test('Fenced code scanner handles longer backticks, tilde fences, inner fences, and missing lang', () => {
  const md = [
    '````markdown',
    '```js',
    'console.log(1)',
    '```',
    '````',
    '',
    '~~~',
    'no lang block',
    '~~~'
  ].join('\n');

  const res = R.protectFencedCodeBlocks(md);
  assert.strictEqual(res.codeBlocks.length, 2);
  assert.strictEqual(res.codeBlocks[0].lang, 'markdown');
  assert.ok(res.codeBlocks[0].code.includes('```js'));
  assert.strictEqual(res.codeBlocks[1].lang, 'plaintext');
  assert.strictEqual(res.codeBlocks[1].code, 'no lang block');
});

test('Nested <details> extractor preserves outer and inner <details> blocks', () => {
  const md = [
    '<details>',
    '<summary>Outer</summary>',
    'Outer text',
    '<details>',
    '<summary>Inner</summary>',
    'Inner text',
    '</details>',
    '</details>'
  ].join('\n');

  const res = R.extractNestedDetails(md);
  assert.strictEqual(res.detailsBlocks.length, 1);
  assert.strictEqual(res.detailsBlocks[0].summary, 'Outer');
  assert.ok(res.detailsBlocks[0].body.includes('<details>'));
  assert.ok(res.detailsBlocks[0].body.includes('Inner text'));
});

test('Multiline footnotes and repeated citations are extracted accurately', () => {
  const md = [
    'First[^ref1] and again[^ref1].',
    '',
    '[^ref1]: Line one',
    '    Line two indented'
  ].join('\n');

  const pre = R.preprocessScientificMarkdown(md, 'test');
  assert.strictEqual(pre.footnoteOrder.length, 1);
  assert.strictEqual(pre.footnotes.ref1.text, 'Line one\nLine two indented');
  const matches = pre.processedMd.match(/class="footnote-ref"/g) || [];
  assert.strictEqual(matches.length, 2);
});

test('Math protection supports $, $$, \\(...\\), \\[...\\] and ignores inline code', () => {
  const md = 'Code `$x$` and inline $a+b$ and \\(c+d\\) and $$e=mc^2$$ and \\[f=ma\\].';
  const res = R.protectMathExpressions(md);
  assert.strictEqual(res.mathInlines.length, 2);
  assert.strictEqual(res.mathBlocks.length, 2);
  assert.ok(res.md.includes('`$x$`'));
});

test('Unique heading slugs deduplicate repeated titles and scope by target prefix', () => {
  const used = new Set();
  assert.strictEqual(R.makeUniqueSlug('Overview', used, 'present'), 'present-overview');
  assert.strictEqual(R.makeUniqueSlug('Overview', used, 'present'), 'present-overview-2');
  assert.strictEqual(R.makeUniqueSlug('Overview', used, 'present'), 'present-overview-3');
});

test('Readable word counter returns 0 for empty/syntax-only and excludes code/math/URLs', () => {
  assert.deepStrictEqual(R.countReadableWords(''), { words: 0, mins: 0 });
  const md = '# Title\n\nHello [world](https://example.com/very/long/url)!\n\n```js\nconst a = 1;\n```\n\n$$x^2 + y^2 = z^2$$';
  const stats = R.countReadableWords(md);
  assert.strictEqual(stats.words, 3); // Title, Hello, world
  assert.strictEqual(stats.mins, 1);
});

test('Frontmatter serialization and parsing round-trips metadata cleanly', () => {
  const meta = {
    title: 'Quantum "Test"',
    author: 'Arman Rath',
    authorUrl: 'https://example.com/arman',
    date: '03 Dec 2026',
    domainToken: 'var(--g-h)',
    cover: 'images/quantum_ban.png',
    slug: 'quantum-test',
    tags: ['PQC', 'Qiskit']
  };
  const fm = R.serializeFrontmatter(meta);
  const parsed = R.parseFrontmatter(`${fm}# Body`);
  assert.strictEqual(parsed.meta.title, meta.title);
  assert.strictEqual(parsed.meta.authorUrl, meta.authorUrl);
  assert.deepStrictEqual(parsed.meta.tags, meta.tags);
  assert.strictEqual(parsed.body.trim(), '# Body');
});

test('Inline code protects ==highlight== and [^fn] from accidental parsing', () => {
  const md = 'Check `if (a == b && c == d)` and `[^not_a_fn]` alongside ==real mark==.';
  const pre = R.preprocessScientificMarkdown(md, 't');
  assert.ok(pre.processedMd.includes('`if (a == b && c == d)`'));
  assert.ok(pre.processedMd.includes('`[^not_a_fn]`'));
  assert.ok(pre.processedMd.includes('<mark>real mark</mark>'));
});

test('blog.json template is valid and round-trips through parseBlogJson and serializeBlogJson', () => {
  const raw = fs.readFileSync(path.join(__dirname, '../data/blog_sample.json'), 'utf8');
  const parsed = R.parseBlogJson(raw);
  assert.strictEqual(parsed.title, 'BLOG HEADER');
  assert.strictEqual(parsed.author, 'ARMAN RATH');
  assert.strictEqual(typeof parsed.content, 'string');
  assert.ok(parsed.content.includes('# BLOG HEADING'));
  assert.ok(Array.isArray(parsed.recentArticles) && parsed.recentArticles.length === 3);

  const reserialized = R.serializeBlogJson(parsed, true);
  const reparsed = R.parseBlogJson(reserialized);
  assert.strictEqual(reparsed.content, parsed.content);
  assert.deepStrictEqual(reparsed.tags, parsed.tags);
});

test('parseBlogJson rejects invalid JSON and non-string content', () => {
  assert.throws(() => R.parseBlogJson('{bad json'), /Invalid JSON/);
  assert.throws(() => R.parseBlogJson({ title: 'X', content: { nested: true } }), /must be a single string/);
  assert.strictEqual(R.makeUnicodeSlug('!!!'), 'article');
});

console.log(`\nAll ${passed} regression tests passed.`);
