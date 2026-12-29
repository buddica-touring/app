/* assign-reason.js — 担当を替えた時に「なぜ替えたか」を1タップで残す（2026-12-29 代表OK・3店同じ形）
 * 担当が替わると DB（audit_log のトリガー）が task_assign_changes に1行足す。
 * この画面は、ログイン中の本人が30分以内に替えて理由がまだの分を下から出す。選ばなくても替えた担当はそのまま。
 * 使う所：<script src="assign-reason.js?v=1" data-ref="<supabaseのref>" data-key="<公開キー>"></script>
 */
(function(){
  if(window.__assignReason)return; window.__assignReason=1;
  var me=document.currentScript;
  var REF=(me&&me.getAttribute('data-ref'))||'ckrxttbnawkclshczsia';
  var KEY=(me&&me.getAttribute('data-key'))||'sb_publishable_aTVhlY0YD-5BBfI03ZNnsg_MzO_vsIe';
  var SB='https://'+REF+'.supabase.co';
  var REASONS=['前後の仕事の続き（同じ車・場所）','帰り道・移動のついで','近くにいた・手が空いた','時間がずれた（便・前の仕事の延び）','社員・責任者が要る','免許（バス・車）','仕事の量をならす','休み・遅刻','お客様の都合（時間・人数・荷物）','その他'];
  var _fetch=window.fetch.bind(window);
  var shown={}, busy=false, timer=null;
  try{ shown=JSON.parse(sessionStorage.getItem('__ar_seen')||'{}')||{}; }catch(e){}
  function remember(id){ shown[id]=1; try{sessionStorage.setItem('__ar_seen',JSON.stringify(shown));}catch(e){} }
  function token(){
    try{
      for(var i=0;i<localStorage.length;i++){
        var k=localStorage.key(i);
        if(!k||k.indexOf('sb-'+REF)!==0||k.indexOf('auth-token')<0)continue;
        var v=JSON.parse(localStorage.getItem(k)||'null'); if(!v)continue;
        var s=v.access_token?v:(v.currentSession||v.session||{});
        if(s.access_token&&(!s.expires_at||Number(s.expires_at)*1000>Date.now()+15000))return s.access_token;
      }
    }catch(e){}
    return null;
  }
  function rpc(name,body){
    var t=token(); if(!t)return Promise.resolve(null);
    return _fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(body||{})})
      .then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function md(d){ if(!d)return ''; var p=String(d).split('-'); return p.length===3?(+p[1])+'/'+(+p[2])+' ':''; }
  function check(){
    if(busy||document.hidden||document.getElementById('__ar_sheet'))return;
    busy=true;
    rpc('assign_reason_pending').then(function(rows){
      busy=false;
      if(!Array.isArray(rows))return;
      var r=rows.filter(function(x){return !shown[x.id];})[0];
      if(r)open(r);
    });
  }
  function soon(ms){ clearTimeout(timer); timer=setTimeout(check, ms||1500); }
  function open(r){
    var wrap=document.createElement('div'); wrap.id='__ar_sheet';
    wrap.setAttribute('style','position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#fff;border-top:1px solid #ddd;box-shadow:0 -4px 16px rgba(0,0,0,.15);border-radius:14px 14px 0 0;padding:14px 14px calc(14px + env(safe-area-inset-bottom));font:14px/1.5 -apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif;color:#222;max-width:640px;margin:0 auto');
    var chips=REASONS.map(function(x){return '<button data-r="'+esc(x)+'" style="border:1px solid #c9d4e5;background:#f3f6fb;border-radius:18px;padding:8px 12px;margin:4px;font-size:14px;color:#1c3d6e">'+esc(x)+'</button>';}).join('');
    wrap.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center"><b>担当を替えた理由</b><button data-x style="border:0;background:none;font-size:13px;color:#888;padding:6px">あとで</button></div>'
      +'<div style="color:#555;margin:2px 0 8px">'+esc(md(r.task_date)+(r.task_kind||''))+'：'+esc(r.from_who)+' → <b>'+esc(r.to_who)+'</b></div>'
      +'<div>'+chips+'</div>'
      +'<div data-o style="display:none;margin-top:6px"><input data-n maxlength="200" placeholder="ひとこと" style="width:70%;padding:8px;border:1px solid #ccc;border-radius:8px;font-size:14px"> <button data-s style="padding:8px 12px;border:0;background:#1c3d6e;color:#fff;border-radius:8px">残す</button></div>'
      +'<div style="color:#999;font-size:11px;margin-top:6px">選ばなくても担当はもう替わっています。オムニが振り分けを学ぶための記録です。</div>';
    document.body.appendChild(wrap);
    function close(){ remember(r.id); wrap.remove(); soon(800); }
    function save(reason,note){ remember(r.id); wrap.innerHTML='<div style="text-align:center;color:#1c7a3e;padding:6px">残しました</div>'; rpc('assign_reason_set',{p_id:r.id,p_reason:reason,p_note:note||null}); setTimeout(function(){wrap.remove(); soon(500);},700); }
    wrap.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('button'); if(!b)return;
      if(b.hasAttribute('data-x'))return close();
      if(b.hasAttribute('data-s'))return save('その他',wrap.querySelector('[data-n]').value);
      var rs=b.getAttribute('data-r'); if(!rs)return;
      if(rs==='その他'){ wrap.querySelector('[data-o]').style.display='block'; wrap.querySelector('[data-n]').focus(); return; }
      save(rs);
    });
  }
  // 担当の保存（tasks / nha_tasks / bt_tasks / 割り当て表）の直後に見る
  var WATCH=/\/rest\/v1\/(tasks|nha_tasks|bt_tasks|spk_task_assignments|bt_task_assignments)\b|\/rest\/v1\/rpc\/[a-z_]*task/;
  window.fetch=function(input,init){
    var p=_fetch(input,init);
    try{
      var u=typeof input==='string'?input:(input&&input.url)||'';
      var m=((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
      if(m!=='GET'&&WATCH.test(u))p.then(function(){soon(1500);},function(){});
    }catch(e){}
    return p;
  };
  setInterval(check, 60000);
  document.addEventListener('visibilitychange',function(){ if(!document.hidden)soon(2000); });
  soon(5000);
})();
