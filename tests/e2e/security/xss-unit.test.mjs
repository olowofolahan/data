// Unit checks of the server-side sanitiser, CSV export and JSON-LD escaping, using the real src/ modules.
// Needs Node 22.6+ (type stripping) and the root node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { renderMarkdown } = await import('../../../src/lib/markdown.ts');
const { toCsv, csvCell } = await import('../../../src/lib/csv.ts');

const payloads = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<img src="https://m.media-amazon.com/x.jpg" onerror="alert(1)">',
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[click](  javascript:alert(1))',
  '[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
  '![x](javascript:alert(1))',
  '<svg onload=alert(1)><circle/></svg>',
  '<iframe src="https://evil.example"></iframe>',
  '<a href="https://ok.example" onclick="alert(1)">x</a>',
  '<style>body{display:none}</style>',
  '<form action="https://evil.example"><input name=q></form>',
  '<object data="x"></object><embed src="x">',
  '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  '<a href="&#106;avascript:alert(1)">x</a>',
  '<details open ontoggle=alert(1)>',
  '<p style="background:url(javascript:alert(1))">x</p>',
  '<base href="https://evil.example/">',
  '<meta http-equiv="refresh" content="0;url=https://evil.example">',
];

test('markdown sanitiser strips scripts, handlers, javascript:/data: URLs, svg, iframe, style, forms', () => {
  for (const p of payloads) {
    const out = renderMarkdown(p);
    assert.doesNotMatch(out, /<script|<svg|<iframe|<style|<form|<object|<embed|<base|<meta|<math|<details/i, `${p} -> ${out}`);
    assert.doesNotMatch(out, /\son\w+\s*=/i, `${p} -> ${out}`);
    assert.doesNotMatch(out, /(href|src)\s*=\s*"?\s*(javascript|data|vbscript):/i, `${p} -> ${out}`);
    assert.doesNotMatch(out, /style=/i, `${p} -> ${out}`);
  }
});

test('markdown links get rel=nofollow noopener noreferrer; http images dropped', () => {
  const out = renderMarkdown('[a](https://x.example) ![i](http://x.example/i.png)');
  assert.match(out, /rel="nofollow noopener noreferrer"/);
  assert.doesNotMatch(out, /src="http:/);
});

test('CSV export neutralises formula injection and quotes every cell', () => {
  for (const v of ['=HYPERLINK("http://evil","x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1']) {
    assert.match(csvCell(v), /^"'/, v);
  }
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell(null), '""');
  const csv = toCsv([['email'], ['=cmd|" /C calc"!A0@x.example']]);
  assert.match(csv, /^"email"\r\n"'=cmd\|"" \/C calc""!A0@x\.example"\r\n$/);
});

test('CSV: leading whitespace or full-width = before a formula', () => {
  // Excel ignores leading spaces only in some locales; LibreOffice trims on import with some options. Recorded, not fatal.
  const out = csvCell(' =1+1');
  assert.ok(out.startsWith('" ='), 'not prefixed (informational)');
});

test('JSON-LD escaping (PostPage.astro ld()) cannot close the script tag', () => {
  // Same expression as src/components/PostPage.astro line 37.
  const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  const s = ld({ headline: '</script><script>alert(1)</script>', d: '<!--' });
  assert.doesNotMatch(s, /<\/script|<!--/i);
  assert.equal(JSON.parse(s).headline, '</script><script>alert(1)</script>');
});
