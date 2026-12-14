import assert from 'node:assert/strict';
import test from 'node:test';
import {fixCss,fixDeclarationList,analyzeCss} from '../src/css.js';
test('修正明確verticle-align拼字，保留優先權與字串',()=>{
  const style='VERTICLE-ALIGN:middle!important;--verticle-align:keep;content:"verticle-align"';
  for(const css of [fixCss(`p{${style}}`).css,`p{${fixDeclarationList(style)}}`]){
    assert.match(css,/vertical-align:\s*middle!important/);
    assert.match(css,/--verticle-align:\s*keep/);
    assert.match(css,/content:\s*"verticle-align"/);
    assert.equal(analyzeCss(css).ok,true);
    assert.equal(fixCss(css).css,fixCss(fixCss(css).css).css);
  }
});
