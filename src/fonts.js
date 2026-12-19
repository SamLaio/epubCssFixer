import * as csstree from 'css-tree';

// 使用者明確指定才移除命名家族；保留其他家族、描述子及正文中的字串。
export function removeFontFamilies(css, names = [], declarationList = false) {
  const wanted = new Set(names.map(name => name.trim().replace(/\s+/g, ' ').toLowerCase()));
  if (!wanted.size) return { css, removed: 0 };
  const ast = csstree.parse(css, { context: declarationList ? 'declarationList' : 'stylesheet' });
  let removed = 0;
  csstree.walk(ast, { visit: 'Declaration', enter(node, item, list) {
    if (node.property.toLowerCase() !== 'font-family' || this.atrule?.name.toLowerCase() === 'font-face') return;
    const groups = [[]];
    if (node.value.type !== 'Value') return;
    node.value.children.forEach(part => {
      if (part.type === 'Operator' && part.value === ',') groups.push([]);
      else groups.at(-1).push(part);
    });
    const kept = [];
    for (const group of groups) {
      if (!group.length || group.some(part => !['String', 'Identifier'].includes(part.type))) return;
      const name = group.map(part => part.type === 'String' ? part.value : part.name).join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!wanted.has(name)) kept.push(group.map(part => csstree.generate(part)).join(' '));
    }
    const count = groups.length - kept.length;
    if (!count) return;
    removed += count;
    if (kept.length) node.value = csstree.parse(kept.join(','), { context: 'value' });
    else list.remove(item);
  }});
  return { css: removed ? csstree.generate(ast) : css, removed };
}
