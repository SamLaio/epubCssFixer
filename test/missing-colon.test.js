import test from 'node:test';
import assert from 'node:assert/strict';
import {fixCss} from '../src/css.js';

test('僅修復可驗證的邊距宣告缺冒號', () => {
  const out = fixCss('p{margin-top 1em;color:red}');
  assert.equal(out.ok, true);
  assert.match(out.css, /margin-top:1em/);
  assert.match(out.css, /color:red/);
  assert.equal(fixCss('p{margin-top nonsense;}').ok, false);
  assert.match(fixCss('p{content:"margin-top 1em"}').css, /content:"margin-top 1em"/);
});
