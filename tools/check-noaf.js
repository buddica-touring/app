/* check-noaf.js — 2026-12-23 再発防止：スタッフがログインする画面に noaf（ID欄の自動入力止め）が入っているかを build のたびに検査する。
   漏れがあれば build を止める。対象＝ signInWithPassword / grant_type=password を使い、自前の password 欄を持つ .html。 */
const fs = require('fs'), path = require('path');
const root = __dirname.replace(/[\\/]tools$/, '');
const out = [];
(function walk(d){
  for (const n of fs.readdirSync(d)) {
    if (n === 'node_modules' || n.startsWith('.')) continue;
    const p = path.join(d, n), s = fs.statSync(p);
    if (s.isDirectory()) { walk(p); continue; }
    if (!/\.(html|bak)$/.test(n) && n !== 'index.src.html') continue;
    const t = fs.readFileSync(p, 'utf8');
    if (!/signInWithPassword|grant_type=password/.test(t)) continue;
    if (!/type=["']password["']|type:\s*["']password["']/.test(t)) continue;
    if (!/noaf/.test(t)) out.push(path.relative(root, p));
  }
})(root);
if (out.length) {
  console.error('❌ ログイン欄の自動入力止め（noaf.js）が入っていない画面があります。<head> の最初に <script src="noaf.js"></script> を入れてください:\n  ' + out.join('\n  '));
  process.exit(1);
}
console.log('[check-noaf] ログイン画面の自動入力止め OK');
