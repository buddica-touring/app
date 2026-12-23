/* noaf.js — 2026-12-23 nosh「２度と再発しないように」
   ログイン欄（ID・番号）にブラウザが保存したID（master 等）が勝手に入らないようにする。
   欄は「触るまで読取専用」：ブラウザは読取専用の欄に自動で入れない。タップ・クリック・Tab で普通に打てる。
   打ったIDはそのまま送られる（照合の決まり・パスワードは触らない）。
   スタッフがログインする画面（signInWithPassword を使うページ）は <head> の最初にこれを読む。build.js の検査で漏れを止める。 */
(function(){
  if (window.__noafAll) return; window.__noafAll = 1;
  var SEL = 'input[autocomplete="username"],input[autocomplete="email"],input[autocomplete="current-password"],input[type="email"],input[type="password"],input[data-noaf]';
  function lock(i){
    if (i.__noafDone) return; i.__noafDone = 1;
    if (i.hasAttribute('data-af-ok') || i.getAttribute('autocomplete') === 'new-password' || i.getAttribute('autocomplete') === 'one-time-code') return;
    if (i.readOnly || i.value || document.activeElement === i) return;   /* 画面が意図して埋めた・固定した欄は触らない */
    i.setAttribute('autocomplete', 'off'); i.setAttribute('data-noaf', '1'); i.readOnly = true;
  }
  function scan(root){ try{ if (root.matches && root.matches(SEL)) lock(root); var l = root.querySelectorAll ? root.querySelectorAll(SEL) : []; for (var k = 0; k < l.length; k++) lock(l[k]); }catch(e){} }
  function unlock(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-noaf') && !t.value) t.readOnly = false; }
  ['pointerdown','touchstart','mousedown','focusin'].forEach(function(n){ document.addEventListener(n, unlock, true); });
  window.__noaf = 1;
  scan(document);
  try{ new MutationObserver(function(ms){ ms.forEach(function(m){ m.addedNodes.forEach(function(n){ if (n.nodeType === 1) scan(n); }); }); }).observe(document.documentElement, {childList:true, subtree:true}); }catch(e){}
})();
