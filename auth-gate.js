/* 2026-12-23 ID欄にブラウザ保存のIDが勝手に入らないよう、触るまで読取専用 */(function(){if(window.__noaf)return;window.__noaf=1;function u(e){var t=e.target;if(t&&t.getAttribute&&t.getAttribute('data-noaf')&&!t.value){t.readOnly=false;}}['pointerdown','touchstart','mousedown','keydown'].forEach(function(n){document.addEventListener(n,u,true);});})();
/* auth-gate.js — 管理ページをスタッフログイン必須にする共通部品（2026-12-19 侵入対応）
   使い方:
     <script>window.HM_AUTH_CFG={url:'https://xxxx.supabase.co',key:'<公開キー>'};</script>
     <script src="auth-gate.js"></script>
     const tok = await HMAuth.require();         // ログイン済みなら即 access_token、無ければログイン画面を出して待つ
     fetch(url,{headers:HMAuth.headers(tok)})     // apikey=公開キー / Authorization=Bearer <access_token>
   同じ origin のメインアプリ（supabase-js v2）と同じ localStorage キー sb-<ref>-auth-token を読む・書く。 */
(function(){
  var C = window.HM_AUTH_CFG || {};
  var URL_ = C.url, KEY = C.key;
  var REF = (URL_.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1];
  var SKEY = C.storageKey || ('sb-' + REF + '-auth-token');
  var DOM = C.emailDomain || '';   /* 高松APP: ユーザー名→ ユーザー名@ドメイン（メインアプリと同じ規則） */
  function now(){ return Math.floor(Date.now()/1000); }
  function read(){
    try{
      var v = JSON.parse(localStorage.getItem(SKEY) || 'null'); if(!v) return null;
      if(v.currentSession) v = v.currentSession;           // 旧形式
      if(v.session) v = v.session;
      if(!v.access_token) return null;
      if(!v.expires_at){ try{ v.expires_at = JSON.parse(atob(v.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp; }catch(e){} }
      return v;
    }catch(e){ return null; }
  }
  function save(s){
    if(!s || !s.access_token) return;
    if(!s.expires_at && s.expires_in) s.expires_at = now() + s.expires_in;
    try{ localStorage.setItem(SKEY, JSON.stringify(s)); }catch(e){}
  }
  async function grant(type, body){
    var r = await fetch(URL_ + '/auth/v1/token?grant_type=' + type, {method:'POST', headers:{apikey:KEY,'Content-Type':'application/json'}, body:JSON.stringify(body)});
    var j = await r.json().catch(function(){ return {}; });
    if(!r.ok || !j.access_token) throw new Error((j && (j.error_description || j.msg || j.error)) || ('HTTP ' + r.status));
    save(j); return j;
  }
  async function current(){
    var s = read(); if(!s) return null;
    if(s.expires_at && s.expires_at - now() > 60) return s.access_token;
    if(s.refresh_token){ try{ var j = await grant('refresh_token', {refresh_token:s.refresh_token}); return j.access_token; }catch(e){} }
    return null;
  }
  var pending = null;
  function showLogin(){
    if(pending) return pending;
    pending = new Promise(function(resolve){
      var ov = document.createElement('div');
      ov.id = '_hmauth';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.92);display:flex;align-items:center;justify-content:center;z-index:2147483647;padding:20px;font-family:-apple-system,BlinkMacSystemFont,sans-serif';
      ov.innerHTML = '<form style="background:#fff;padding:28px 24px;border-radius:14px;width:92%;max-width:340px;text-align:center">'
        + '<div style="font-size:17px;font-weight:800;margin-bottom:4px">スタッフログイン</div>'
        + '<div style="font-size:12px;color:#64748b;margin-bottom:14px">管理アプリと同じ' + (DOM ? 'ユーザー名・パスコード' : 'メールアドレス・パスワード') + '</div>'
        + '<input name="e" type="' + (DOM ? 'text' : 'email') + '" autocomplete="off" readonly data-noaf="1" autocapitalize="off" placeholder="' + (DOM ? 'ユーザー名' : 'メールアドレス') + '" style="width:100%;padding:10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:15px;margin-bottom:8px;box-sizing:border-box">'
        + '<input name="p" type="password" autocomplete="off" readonly data-noaf="1" placeholder="パスワード" style="width:100%;padding:10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:15px;margin-bottom:8px;box-sizing:border-box">'
        + '<div class="er" style="color:#dc2626;font-size:12px;font-weight:700;min-height:16px;margin-bottom:6px"></div>'
        + '<button type="submit" style="width:100%;padding:11px;background:#2563eb;color:#fff;border:none;border-radius:9px;font-size:14px;font-weight:800">ログイン</button></form>';
      (document.body || document.documentElement).appendChild(ov);
      var f = ov.querySelector('form'), er = ov.querySelector('.er'), b = ov.querySelector('button');
      f.onsubmit = async function(ev){
        ev.preventDefault();
        var e = f.e.value.trim(), p = f.p.value;
        if(DOM && e && e.indexOf('@') < 0) e = e.toLowerCase() + '@' + DOM;
        if(!e || !p){ er.textContent = 'メールとパスワードを入力してください'; return; }
        b.disabled = true; b.textContent = '確認中...'; er.textContent = '';
        try{ var j = await grant('password', {email:e, password:p}); ov.remove(); pending = null; resolve(j.access_token); }
        catch(x){ er.textContent = 'メールまたはパスワードが違います'; b.disabled = false; b.textContent = 'ログイン'; }
      };
      setTimeout(function(){ try{ f.e.focus(); }catch(e){} }, 50);
    });
    return pending;
  }
  async function require_(){
    var t = await current(); if(t) return t;
    if(document.readyState === 'loading') await new Promise(function(r){ document.addEventListener('DOMContentLoaded', r, {once:true}); });
    return showLogin();
  }
  function headers(tok, extra){
    var h = {apikey:KEY, Authorization:'Bearer ' + tok, 'Content-Type':'application/json'};
    if(extra) for(var k in extra) h[k] = extra[k];
    return h;
  }
  /* fetch の代わり: 401/JWT切れなら1回だけ取り直して再送 */
  async function authFetch(url, opt){
    opt = opt || {};
    var tok = await require_();
    var h = Object.assign({}, opt.headers || {}, {apikey:KEY, Authorization:'Bearer ' + tok});
    var r = await fetch(url, Object.assign({}, opt, {headers:h}));
    if(r.status === 401){
      try{ localStorage.removeItem(SKEY); }catch(e){}
      tok = await require_(); h.Authorization = 'Bearer ' + tok;
      r = await fetch(url, Object.assign({}, opt, {headers:h}));
    }
    return r;
  }
  /* supabase-js（createClient）のページ用: クライアントが既にセッションを拾っていればそのまま、
     無ければログイン画面→得たトークンを setSession で渡す（高松APP 追加・2026-12-19） */
  async function attach(sb){
    try{ var g = await sb.auth.getSession(); if(g && g.data && g.data.session) return g.data.session.access_token; }catch(e){}
    var tok = await require_(); var s = read();
    var r = await sb.auth.setSession({access_token:tok, refresh_token:(s && s.refresh_token) || ''});
    if(r && r.error) console.warn('[auth-gate] setSession', r.error.message);
    return tok;
  }
  window.HMAuth = { require:require_, current:current, headers:headers, fetch:authFetch, attach:attach, key:KEY, url:URL_, storageKey:SKEY,
    logout:function(){ try{ localStorage.removeItem(SKEY); }catch(e){} location.reload(); } };
})();
