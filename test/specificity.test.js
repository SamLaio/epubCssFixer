import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sortBySpecificity } from '../src/specificity.js';
import { fixEpub } from '../src/epub.js';

test('分隔的文字裝飾規則僅在中間宣告可交換時合併', () => {
  const result=sortBySpecificity('a.note{text-decoration:none}a.other{text-decoration:none}a.note{font-size:.75em;line-height:1em}a.other{vertical-align:super}');
  assert.equal(result.css,'a.note{text-decoration:none;font-size:.75em;line-height:1em}a.other{text-decoration:none;vertical-align:super}');
  assert.equal(sortBySpecificity(result.css).changed,false);
});

test('文字裝飾不跨衝突、重設、優先權、動態值或條件邊界', () => {
  for (const middle of ['text-decoration:underline','text-decoration-line:none','-webkit-text-decoration:none','text-decoration:none!important','all:initial','t\\65 xt-decoration:underline']) {
    const css=`a.note{text-decoration:none}a.other{${middle}}a.note{font-size:1em}`;
    assert.equal(sortBySpecificity(css).css,css);
  }
  for (const css of ['a.note{text-decoration:var(--decoration)}a.other{margin:0}a.note{font-size:1em}','a.note{text-decoration:none}@media print{p{margin:0}}a.note{font-size:1em}','a.note{color:red}a.other{margin:0}a.note{font-size:1em}']) {
    assert.equal(sortBySpecificity(css).css,css);
  }
});

test('相鄰同選擇器合併時保留宣告、fallback 與 important 順序', () => {
  const result = sortBySpecificity('p.numerals{text-indent:5em;padding:1em 0;display:block}p.numerals{font-weight:bold;color:red!important;color:blue}');
  assert.equal(result.css, 'p.numerals{text-indent:5em;padding:1em 0;display:block;font-weight:bold;color:red!important;color:blue}');
  assert.equal(sortBySpecificity(result.css).changed, false);
});

test('同選擇器不跨其他規則、條件或巢狀宣告合併', () => {
  for (const css of ['p{color:red}div{color:green}p{color:blue}', 'p{color:red}@media print{p{color:green}}p{color:blue}', '.a{& b{color:red}}.a{color:blue}']) {
    assert.equal(sortBySpecificity(css).css, css);
  }
});

test('完全相同規則保留最後一份，條件邊界分開保留', () => {
  assert.equal(sortBySpecificity('.copyright small{color:#000000;font-size:0.8em}.other small{color:red}.copyright small{color:#000000;font-size:0.8em}').css, '.other small{color:red}.copyright small{color:#000000;font-size:0.8em}');
  const css='p{color:red}@media print{div{color:blue}}p{color:red}';
  assert.equal(sortBySpecificity(css).css, css);
});

test('保持同優先權順序及 important，拆開不同權重的選擇器群組', () => {
  const result = sortBySpecificity('.box ul{margin:0}ul{margin:1em}.first,#main{color:red!important}.second{color:blue!important}');
  assert.equal(result.css, 'ul{margin:1em}.first{color:red!important}.second{color:blue!important}.box ul{margin:0}#main{color:red!important}');
  assert.equal(sortBySpecificity(result.css).changed, false);
});

test('巢狀、函式偽類、未知偽類及 at-rule 邊界不跨越', () => {
  const css = '.box ul{margin:0}:is(.x,#id){color:red}ul{margin:1em}@font-face{font-family:X;src:url(x.woff)}.a p{color:red}p{color:blue}';
  const output = sortBySpecificity(css).css;
  assert.ok(output.startsWith('.box ul{margin:0}:is(.x,#id){color:red}ul{margin:1em}@font-face'));
  assert.ok(output.endsWith('p{color:blue}.a p{color:red}'));
  assert.equal(sortBySpecificity('.a{& b{color:red}}b{color:blue}').changed, false);
});

test('media 內獨立排序，不改 animations', () => {
  const result = sortBySpecificity('@media print{.box p{color:red}p{color:blue}}@keyframes x{to{opacity:1}from{opacity:0}}');
  assert.equal(result.css, '@media print{p{color:blue}.box p{color:red}}@keyframes x{to{opacity:1}from{opacity:0}}');
});

test('EPUB 選項處理 CSS 及 style 區塊，保留正文和圖片', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'epub-specificity-'));
  const zip = new JSZip();
  zip.file('a.css', '.box ul{margin:0}ul{margin:1em}');
  zip.file('a.xhtml', '<html><head><style>.box p{color:red}p{color:blue}</style></head><body>正文<img src="image.jpg"/></body></html>');
  zip.file('image.jpg', Buffer.from([1, 2, 3]));
  const input = join(dir, 'input.epub');
  await writeFile(input, await zip.generateAsync({ type: 'nodebuffer' }));
  const output = join(dir, 'output.epub');
  await fixEpub(input, output, { sortSpecificity: true });
  const result = await JSZip.loadAsync(await readFile(output));
  assert.equal(await result.file('a.css').async('string'), 'ul{margin:1em}.box ul{margin:0}');
  assert.match(await result.file('a.xhtml').async('string'), /<style>p\{color:blue\}\.box p\{color:red\}<\/style>/);
  assert.deepEqual(await result.file('image.jpg').async('nodebuffer'), Buffer.from([1, 2, 3]));
});
