/* memo-signed.js（高松DB版） — 保管場所 memo-images を署名URLで表示する（2026-12-20 侵入対応）
 * DB には従来どおり公開URL (…/storage/v1/object/public/memo-images/…) が入っている。
 * 画面に出る <img> とリンク・window.open を、ログイン中スタッフの入場券で取った
 * 1時間有効の署名URLに差し替える。memo-images を非公開にしても社内画面で写真が見える。
 */
(function(){
  if(window.__memoSigned)return; window.__memoSigned=1;
  var SB='https://ggqugvyskyiblxiycpci.supabase.co';
  var KEY='sb_publishable_fI8HYYDFn3Soa4kOMbNCAA_oOxGPPKV';
  var BUCKET='memo-images';
  var PFX=SB+'/storage/v1/object/public/'+BUCKET+'/';
  var _fetch=window.fetch.bind(window), _open=window.open.bind(window);
  var cache={}, pending={};
  function isM(u){return typeof u==='string'&&u.indexOf(PFX)===0;}
  function token(){
    try{
      for(var i=0;i<localStorage.length;i++){
        var k=localStorage.key(i);
        if(!k||k.indexOf('sb-ggqugvyskyiblxiycpci')!==0||k.indexOf('auth-token')<0)continue;
        var v=JSON.parse(localStorage.getItem(k)||'null'); if(!v)continue;
        var s=v.access_token?v:(v.currentSession||v.session||{});
        if(s.access_token&&(!s.expires_at||Number(s.expires_at)*1000>Date.now()+15000))return s.access_token;
      }
    }catch(e){}
    return null;
  }
  async function freshToken(){
    var t=token(); if(t)return t;
    try{ if(window.HMAuth&&window.HMAuth.current){var h=await window.HMAuth.current(); if(h)return h;} }catch(e){}
    try{
      var c=window.sb||window._sb||window.supabaseClient;
      if(c&&c.auth&&c.auth.getSession){var r=await c.auth.getSession();var at=r&&r.data&&r.data.session&&r.data.session.access_token;if(at)return at;}
    }catch(e){}
    return null;
  }
  function sign(u){
    var path=decodeURIComponent(u.slice(PFX.length).split('#')[0].split('?')[0]);
    var c=cache[path]; if(c&&c.exp>Date.now())return Promise.resolve(c.url);
    if(pending[path])return pending[path];
    pending[path]=(async function(){
      var t=await freshToken(); if(!t)throw new Error('ログインが切れています');
      var enc=path.split('/').map(encodeURIComponent).join('/');
      var r=await _fetch(SB+'/storage/v1/object/sign/'+BUCKET+'/'+enc,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});
      if(!r.ok)throw new Error('写真を開けませんでした（HTTP '+r.status+'）');
      var j=await r.json(); var s=j.signedURL||j.signedUrl; if(!s)throw new Error('署名URLが返りませんでした');
      var url=SB+'/storage/v1'+(s.charAt(0)==='/'?s:'/'+s);
      cache[path]={url:url,exp:Date.now()+50*60*1000};
      return url;
    })().finally(function(){delete pending[path];});
    return pending[path];
  }
  window.memoSignedUrl=function(u){return isM(u)?sign(u):Promise.resolve(u);};
  function fixImg(img){
    var u=img.getAttribute('src'); if(!isM(u))return;
    img.setAttribute('data-memo-src',u); img.removeAttribute('src');
    sign(u).then(function(s){ if(img.getAttribute('data-memo-src')===u)img.setAttribute('src',s); }).catch(function(){});
  }
  function scan(root){
    if(!root||!root.querySelectorAll)return;
    if(root.tagName==='IMG')fixImg(root);
    var l=root.querySelectorAll('img[src^="'+PFX+'"]'); for(var i=0;i<l.length;i++)fixImg(l[i]);
  }
  new MutationObserver(function(ms){
    ms.forEach(function(m){
      if(m.type==='attributes'){ if(m.target.tagName==='IMG')fixImg(m.target); }
      else m.addedNodes.forEach(function(n){scan(n);});
    });
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
  document.addEventListener('DOMContentLoaded',function(){scan(document);});
  window.fetch=function(input,init){
    var u=(typeof input==='string')?input:(input&&input.url);
    if(isM(u))return sign(u).then(function(s){return _fetch(s,init);});
    return _fetch(input,init);
  };
  window.open=function(url,name,features){
    var u=(url&&url.href)?url.href:url;
    if(!isM(u))return _open.apply(window,arguments);
    var w=_open('about:blank',name||'_blank');
    sign(u).then(function(s){if(w&&!w.closed)w.location.href=s;else _open(s,'_blank');})
      .catch(function(e){try{if(w)w.close();}catch(x){}alert(e.message||String(e));});
    return w;
  };
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a||!isM(a.href))return;
    e.preventDefault(); window.open(a.href,'_blank');
  },true);
})();
