import * as csstree from 'css-tree';

const SIMPLE_PSEUDOS = new Set(['root', 'empty', 'first-child', 'last-child', 'only-child', 'first-of-type', 'last-of-type', 'only-of-type', 'link', 'visited', 'hover', 'active', 'focus', 'focus-visible', 'focus-within', 'checked', 'disabled', 'enabled', 'target', 'required', 'optional', 'valid', 'invalid', 'read-only', 'read-write', 'default', 'indeterminate', 'fullscreen']);

function specificity(selector) {
  const score = [0, 0, 0];
  for (const node of selector.children) {
    if (node.type === 'IdSelector') score[0]++;
    else if (node.type === 'ClassSelector' || node.type === 'AttributeSelector') score[1]++;
    else if (node.type === 'TypeSelector') score[2] += node.name.split('|').at(-1) === '*' ? 0 : 1;
    else if (node.type === 'PseudoElementSelector' && !node.children) score[2]++;
    else if (node.type === 'PseudoClassSelector' && !node.children) {
      if (['before', 'after', 'first-line', 'first-letter'].includes(node.name.toLowerCase())) score[2]++;
      else if (SIMPLE_PSEUDOS.has(node.name.toLowerCase())) score[1]++;
      else return null;
    } else if (node.type !== 'Combinator') return null;
  }
  return score;
}

const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

export function sortBySpecificity(css) {
  // 同層、同 specificity 的先後順序保持不變；不跨越 at-rule，亦不處理巢狀規則。
  let changed = false;
  try {
    const ast = csstree.parse(css);
    function block(parent) {
      const output = [];
      let run = [];
      function flush() {
        const flat = [];
        for (const rule of run) {
          for (const selector of rule.prelude.children) flat.push({ rule, selector, score: specificity(selector) });
        }
        if (flat.some((entry, i) => i && compare(flat[i - 1].score, entry.score) > 0)) {
          flat.sort((a, b) => compare(a.score, b.score));
          for (const { rule, selector } of flat) {
            const clone = csstree.clone(rule);
            clone.prelude.children = new csstree.List().fromArray([csstree.clone(selector)]);
            output.push(clone);
          }
          changed = true;
        } else output.push(...run);
        run = [];
      }
      for (const node of parent.children) {
        const simple = node.type === 'Rule' && node.prelude?.type === 'SelectorList' &&
          node.block.children.toArray().every(child => child.type === 'Declaration') &&
          node.prelude.children.toArray().every(selector => specificity(selector));
        if (simple) run.push(node);
        else {
          flush();
          if (node.type === 'Atrule' && node.block && ['media', 'supports', 'layer', 'container'].includes(node.name.toLowerCase())) block(node.block);
          output.push(node);
        }
      }
      flush();
      const compact = [];
      const declarationOnly = node => node.type === 'Rule' && node.prelude?.type === 'SelectorList' &&
        node.block.children.toArray().every(child => child.type === 'Declaration');
      const decoration = property => property.replace(/^-[a-z0-9]+-/, '').startsWith('text-decoration');
      for (const node of output) {
        if (declarationOnly(node)) {
          for (let i = compact.length - 1; i >= 0; i--) {
            const earlier = compact[i];
            if (!declarationOnly(earlier)) break;
            if (csstree.generate(earlier.prelude) !== csstree.generate(node.prelude)) continue;
            const declarations = earlier.block.children.toArray();
            // 文字裝飾宣告只在能證明中間規則可交換時移到後規則，其他屬性不猜。
            const safe = declarations.length && declarations.every(decl => {
              const property = decl.property.toLowerCase();
              if (!/^text-decoration(?:-(?:line|style|color|thickness))?$/.test(property) ||
                  decl.value.type !== 'Value' || decl.value.children.toArray().some(part => part.type === 'Function') ||
                  /\b(?:inherit|initial|unset|revert|revert-layer)\b/.test(csstree.generate(decl.value))) return false;
              return compact.slice(i + 1).every(middle => middle.block.children.toArray().every(other => {
                const name = other.property.toLowerCase();
                if (name.includes('\\')) return false;
                if (name === 'all') return false;
                if (!decoration(name)) return true;
                return name === property && csstree.generate(other.value) === csstree.generate(decl.value) &&
                  Boolean(other.important) === Boolean(decl.important);
              }));
            });
            if (safe) {
              node.block.children = new csstree.List().fromArray([...declarations, ...node.block.children.toArray()]);
              compact.splice(i, 1);
              changed = true;
            }
            break;
          }
        }
        compact.push(node);
      }
      const merged = [];
      for (const node of compact) {
        const previous = merged.at(-1);
        if (previous?.type === 'Rule' && node.type === 'Rule' &&
            previous.prelude?.type === 'SelectorList' && node.prelude?.type === 'SelectorList' &&
            previous.block.children.toArray().every(child => child.type === 'Declaration') &&
            node.block.children.toArray().every(child => child.type === 'Declaration') &&
            csstree.generate(previous.prelude) === csstree.generate(node.prelude)) {
          // 僅合併相鄰同選擇器；宣告串接保持 fallback、重複屬性及 important 的原順序。
          previous.block.children = new csstree.List().fromArray([
            ...previous.block.children.toArray(), ...node.block.children.toArray(),
          ]);
          changed = true;
        } else merged.push(node);
      }
      const seen = new Set();
      const kept = [];
      for (const node of merged.reverse()) {
        if (node.type === 'Rule' && node.prelude?.type === 'SelectorList' &&
            node.block.children.toArray().every(child => child.type === 'Declaration')) {
          const signature = csstree.generate(node);
          // 完全相同的後規則已涵蓋前規則；保留最後一份，不改中間規則的勝負。
          if (seen.has(signature)) { changed = true; continue; }
          seen.add(signature);
        } else seen.clear();
        kept.push(node);
      }
      parent.children = new csstree.List().fromArray(kept.reverse());
    }
    block(ast);
    return { css: changed ? csstree.generate(ast) : css, changed };
  } catch {
    return { css, changed: false };
  }
}
