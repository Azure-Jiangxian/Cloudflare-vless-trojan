import fs from 'node:fs';
import { parse } from '@babel/parser';
import traversePkg from '@babel/traverse';
const traverse = traversePkg.default?.default || traversePkg.default || traversePkg;
const file = 'Vless_workers_pages/_worker.js';
const src = fs.readFileSync(file, 'utf8');
const ast = parse(src, { sourceType: 'module' });
const ranges = [];
function collect(node, out = []) {
  if (!node) return out;
  if (node.type === 'Identifier') out.push(node);
  else if (node.type === 'ArrayPattern') node.elements.forEach((e) => collect(e, out));
  else if (node.type === 'ObjectPattern') node.properties.forEach((p) => collect(p.type === 'RestElement' ? p : p.value, out));
  else if (node.type === 'RestElement') collect(node.argument, out);
  else if (node.type === 'AssignmentPattern') collect(node.left, out);
  return out;
}
function isConst(path, name) {
  const b = path.scope.getBinding(name);
  return b && (b.kind === 'const' || b.kind === 'module');
}
traverse(ast, {
  AssignmentExpression(path) {
    const ids = collect(path.node.left);
    if (ids.some((id) => isConst(path, id.name))) ranges.push([path.node.start, path.node.end]);
  },
  UpdateExpression(path) {
    const a = path.node.argument;
    if (a.type === 'Identifier' && isConst(path, a.name)) ranges.push([path.node.start, path.node.end]);
  },
});
ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
const selected = [];
let lastEnd = -1;
for (const r of ranges) {
  if (r[0] >= lastEnd) { selected.push(r); lastEnd = r[1]; }
}
let out = src;
const repl = "(()=>{throw new TypeError('Assignment to constant variable.')})()";
for (const [s, e] of [...selected].reverse()) out = out.slice(0, s) + repl + out.slice(e);
fs.writeFileSync(file, out);
console.log('replaced', selected.length, 'const assignments');

fs.writeFileSync('Vless_workers_pages/handler.js', out);
fs.writeFileSync(file, "let p=null;\nexport default{async fetch(r,e,c){if(!p)p=import('./handler.js');const m=await p;return m.default.fetch(r,e,c);}};\n");

fs.writeFileSync(file, "let p=null;\nexport default{async fetch(r,e,c){try{if(!p)p=import('./handler.js');const m=await p;return await m.default.fetch(r,e,c);}catch(err){p=null;return new Response(String(err&&err.stack||err),{status:500});}}};\n");
