import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { removeFontFamilies } from '../src/fonts.js';
import { fixEpub } from '../src/epub.js';
const names = ['Tahoma', 'Microsoft Yahei', 'Simsun'];

test('明確指定才移除家族，保留其他字型、正文用字串及font-face描述子', () => {
  const css = `p{font-family:Tahoma,'Microsoft Yahei',Simsun,serif;color:red}q{content:"Tahoma"}@font-face{font-family:Tahoma;src:url(font.otf)}`;
  assert.equal(removeFontFamilies(css).css, css);
  const r = removeFontFamilies(css, names);
  assert.equal(r.removed, 3);
  assert.match(r.css, /font-family:serif/);
  assert.match(r.css, /content:"Tahoma"/);
  assert.match(r.css, /@font-face\{font-family:Tahoma/);
  assert.equal(removeFontFamilies(r.css, names).removed, 0);
  assert.equal(removeFontFamilies('font-family:tahoma;color:red', names, true).css, 'color:red');
});

test('EPUB外部CSS、style及真實inline屬性皆移除，保留文字、連結與圖片', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'remove-fonts-'));
  try {
    const input = join(dir, 'in.epub'), output = join(dir, 'out.epub');
    const zip = new JSZip();
    zip.file('style.css', `p{font-family:Tahoma,serif}`);
    zip.file('c.xhtml', `<html><head><style>h1{font-family:Simsun}</style></head><body><p style="font-family:Tahoma, 'Microsoft Yahei', Simsun;color:red">正文<a href="#x" id="x">連結</a><img src="x.jpg"/></p><p data-note='style="font-family:Tahoma"'>Tahoma</p><!-- style="font-family:Simsun" --></body></html>`);
    zip.file('x.jpg', Buffer.from([1, 2, 3]));
    await writeFile(input, await zip.generateAsync({ type: 'nodebuffer' }));
    const r = await fixEpub(input, output, { removeFontFamilies: names });
    assert.equal(r.ok, true); assert.equal(r.removedFontFamilies, 5);
    const z = await JSZip.loadAsync(await readFile(output));
    const html = await z.file('c.xhtml').async('string');
    assert.match(html, /正文<a href="#x" id="x">連結/);
    assert.match(html, /style="color:\s*red"/);
    assert.match(html, /data-note='style="font-family:Tahoma"'/);
    assert.match(html, /<!-- style="font-family:Simsun" -->/);
    assert.deepEqual(await z.file('x.jpg').async('nodebuffer'), Buffer.from([1, 2, 3]));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('CLI 掃描及重複修復 EPUB 行內字型只解碼一次', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'inline-entities-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../bin/epub-css-fixer.js', import.meta.url));
  function run(...args) {
    const result = JSON.parse(execFileSync(process.execPath, [cli, ...args, '--json'], { cwd: dir }));
    assert.equal(result.ok, true);
    assert.equal(result.totalIssues, 0);
    return result;
  }
  const zip = new JSZip();
  const untouched = `<p title="&quot;Tahoma&quot;" style='color: red'>A &amp; B</p>`;
  zip.file('c.xhtml', `<html><body>${untouched}
    <p style='font-family:"Tahoma", "Noto Sans TC", serif;'>A</p>
    <p style="font-family:&#34;Tahoma&#x22;, &quot;Noto Sans TC&quot;, &apos;A &amp; B &amp;quot;&apos;, serif;">B</p>
  </body></html>`);
  await writeFile(join(dir, 'in.epub'), await zip.generateAsync({ type: 'nodebuffer' }));
  run('scan-epub', 'in.epub');
  const readHtml = async file => (await JSZip.loadAsync(await readFile(join(dir, file)))).file('c.xhtml').async('string');
  const remove = ['--remove-font-family', 'Tahoma'];
  for (const flags of [[], remove, ['--sort-specificity'], [...remove, '--sort-specificity']]) {
    const first = run('fix-epub', 'in.epub', '-o', 'one.epub', ...flags);
    assert.equal(first.removedFontFamilies, flags.includes('Tahoma') ? 2 : 0);
    run('scan-epub', 'one.epub');
    const html = await readHtml('one.epub');
    assert.ok(html.includes(untouched));
    assert.equal(html.match(/Noto Sans TC/g)?.length, 2);
    assert.equal(html.match(/Tahoma/g)?.length, flags.includes('Tahoma') ? 1 : 3);
    assert.ok(html.includes('A &amp; B &amp;quot;'));
    assert.equal(run('fix-epub', 'one.epub', '-o', 'two.epub', ...flags).changed, false);
    assert.equal(await readHtml('two.epub'), html);
  }
});
