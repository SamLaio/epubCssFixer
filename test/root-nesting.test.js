import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCss, fixCss } from '../src/css.js';

test('將只有完整 class 巢狀規則的 :root 轉為等價後代選擇器', () => {
  const result = fixCss(':root { .translated {font-family:inherit} .other,.last:hover {color:red} }');
  assert.equal(result.ok, true);
  assert.match(result.css, /:root \.translated\{font-family:inherit\}/);
  assert.match(result.css, /:root \.other,:root \.last:hover\{color:red\}/);
  assert.equal(analyzeCss(result.css).ok, true);
});

test('不猜測含宣告、&、相對選擇器或未知內容的巢狀規則', () => {
  for (const css of [':root {--theme:red;.translated {color:red}}', ':root {& .translated {color:red}}', ':root {> .translated {color:red}}', ':root {.translated {unknown-property:banana}}']) {
    const result = fixCss(css);
    if (!css.includes('&')) assert.equal(result.ok, false, css);
    else assert.match(result.css, /&/);
    assert.doesNotMatch(result.css, /:root \.translated/);
    assert.match(result.css, /translated/);
  }
});

test('只移除宣告區塊中獨立的 text 匯出殘片，保留字串與自訂值', () => {
  const result = fixCss('p {font-size:small;text} .text {content:"text";--label:text}');
  assert.equal(result.ok, true);
  assert.match(result.css, /p\{font-size:small\}/);
  assert.match(result.css, /\.text\{content:"text";--label:text\}/);
});
