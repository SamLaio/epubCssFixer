import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCss, fixCss, fixDeclarationList } from '../src/css.js';

test('僅合併可驗證的單一長度與單位空白，支援樣式表及行內樣式', () => {
  const style = 'font-size:1.6 em!important;margin-left:-.5 rem;width:80 %;line-height:2 EM';
  for (const css of [fixCss(`p{${style}}`).css, `p{${fixDeclarationList(style)}}`]) {
    assert.match(css, /font-size:\s*1\.6em!important/);
    assert.match(css, /margin-left:\s*-\.5rem/);
    assert.match(css, /width:\s*80%/);
    assert.match(css, /line-height:\s*2EM/);
    assert.equal(analyzeCss(css).ok, true);
    const fixed = fixCss(css).css;
    assert.equal(fixCss(fixed).css, fixed);
  }
});

test('保留字串、自訂屬性、函式、多值及仍無法驗證的候選', () => {
  const style = '--size:1.6 em;content:"1.6 em";font-family:em;width:calc(1 + 2 em);grid-template-columns:1 em 2 em;unknown-size:2 em;font-size:-2 em;width:2 unknown';
  for (const css of [fixCss(`p{${style}}`).css, `p{${fixDeclarationList(style)}}`]) {
    assert.match(css, /--size:\s*1\.6 em/);
    assert.match(css, /content:\s*"1\.6 em"/);
    assert.match(css, /font-family:\s*em/);
    assert.match(css, /calc\(1\s*\+\s*2 em\)/);
    assert.match(css, /grid-template-columns:\s*1 em 2 em/);
    assert.match(css, /unknown-size:\s*2 em/);
    assert.match(css, /font-size:\s*-2 em/);
    assert.match(css, /width:\s*2 unknown/);
    assert.equal(analyzeCss(css).ok, false);
  }
});
