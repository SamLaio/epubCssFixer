import assert from 'node:assert/strict';
import test from 'node:test';
import {fixCss,analyzeCss} from '../src/css.js';
test('字型來源僅清除有效fallback之後的none，保留其他宣告',()=>{
  const css=fixCss('@font-face{font-family:a;src:local("a"),NONE!important;--src:none}p{content:"none"}').css;
  assert.match(css,/src:local\("a"\)!important/);
  assert.match(css,/--src:none/);
  assert.match(css,/content:"none"/);
  assert.equal(analyzeCss(css).ok,true);
  assert.equal(fixCss(css).css,css);
  assert.doesNotMatch(fixCss('@font-face{font-family:a;src:none}').css,/src:none/);
  assert.equal(fixCss('@font-face{font-family:a;src:broken,none}').ok,false);
});

test('字型來源僅清除有效fallback尾端的gfont或mfont殘片',()=>{
  for(const suffix of ['gfont','MFONT']) {
    const out=fixCss(`@font-face{font-family:a;src:local("a"),${suffix}!important;--src:gfont}p{font-family:mfont;content:"gfont"}`);
    assert.equal(out.ok,true);
    assert.match(out.css,/src:local\("a"\)!important/);
    assert.match(out.css,/--src:gfont/);
    assert.match(out.css,/font-family:mfont,serif;content:"gfont"/);
    assert.equal(fixCss(out.css).css,out.css);
    assert.equal(fixCss(`@font-face{font-family:a;src:broken,${suffix}}`).ok,false);
    assert.equal(fixCss(`@font-face{font-family:a;src:${suffix}}`).ok,false);
  }
  const valid=fixCss('@font-face{font-family:a;src:url(book.otf),local(gfont)}');
  assert.equal(valid.ok,true);
  assert.match(valid.css,/local\(gfont\)/);
});
