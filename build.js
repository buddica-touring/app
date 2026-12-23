const fs = require('fs');
{ const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'tools/check-noaf.js')], { stdio: 'inherit' }); if (r.status !== 0) { console.error('build 中止: ログイン欄の自動入力止め（noaf）漏れ'); process.exit(1); } } // 2026-12-23 再発防止
const babel = require('@babel/core');

// ★2026-10-17 オーナー指示（受け渡し箱0020/0021）: タスク保存の「戻らない試験」16項目を毎回流し、NGならビルドを止める（app.js を書かない）
{
  const { spawnSync } = require('child_process');
  const t = spawnSync(process.execPath, ['tests/task_save_test.js', 'index.html.bak'], { encoding: 'utf8' });
  const last = String(t.stdout || '').trim().split('\n').pop();
  if (t.status !== 0) {
    console.error(t.stdout || ''); console.error(t.stderr || '');
    console.error('❌ タスク保存の戻らない試験が NG のためビルドを中止しました（tests/task_save_test.js）');
    process.exit(1);
  }
  console.log(last);
}

// ★ index.html.bak（JSXソース）から <script type="text/babel"> を抽出
const src = fs.readFileSync('index.html.bak', 'utf8');
const match = src.match(/<script type="text\/babel">([\s\S]*?)<\/script>/);
if (!match) { console.error('text/babel block not found in index.html.bak'); process.exit(1); }

const jsx = match[1];
console.log(`JSX source: ${(jsx.length/1024).toFixed(0)}KB`);

// ★ Babel compile (JSX → JS)
const result = babel.transformSync(jsx, {
  presets: ['@babel/preset-react'],
});
console.log(`Compiled JS: ${(result.code.length/1024).toFixed(0)}KB`);

// ★ app.js に書き出し
fs.writeFileSync('app.js', result.code);
console.log('app.js written');

// ★ terser圧縮（利用可能なら）
try {
  const { execSync } = require('child_process');
  execSync('npx terser app.js --compress passes=3,pure_getters=true --mangle toplevel=true --output app.js', { stdio: 'inherit' });
  const sz = fs.statSync('app.js').size;
  console.log(`Minified app.js: ${(sz/1024).toFixed(0)}KB`);
} catch(e) {
  console.warn('terser not available, using unminified app.js');
}

// ★2026-11-29 事故タブの部品を公開ページ（accident.html・ログインなし・読取専用）用にも書き出す。部品のコードは index.html.bak の1か所だけ（写しを作らない）
{
  const a = jsx.indexOf('// ★ 2026-11-28 事故タブ'), b = jsx.indexOf('function BtAnnouncementBoard');
  if (a < 0 || b < 0 || b < a) { console.error('❌ 事故タブの区間が見つかりません（bt-accident.js を書けません）'); process.exit(1); }
  const out = babel.transformSync(jsx.slice(a, b), { presets: ['@babel/preset-react'] });
  fs.writeFileSync('bt-accident.js', '/* 自動生成（build.js）：index.html.bak の事故タブ部品。直接編集しない */\n' + out.code);
  console.log(`bt-accident.js written: ${(out.code.length/1024).toFixed(0)}KB`);
}

console.log('✅ Build complete');
