// 車両リスト・店舗支出・PL（オーナー指示 2026-11-20）。procurement.html のタブから呼ぶ。
// 読む：bt_vehicles / bt_classes / bt_vehicle_monthly_kpi / bt_accounting（cash_out・card_pay）/ bt_mtg_h2 / bt_ota_brand_split（無ければ bt_cost_cpa）/ bt_pl_manual
// 書く（人が入力した1項目だけ）：bt_vehicles の lease_monthly・insurance_annual・shaken_cost・tenken_cost（配車表の車両マスタと同じ列）／bt_pl_manual の1セル
// 金額の数字は書き写さない。開くたび・🔄で正本から読み直す。
// ログインなしで見る（オーナー指示 2026-11-20「ログインなしで見るのが必須」）：車両ダッシュボードと同じ公開キーで閲覧用関数 bt_fin_view から読む（メモ・支払先・入力者は返さない）。
// 入力（車両の金額・PLの手入力）もログインなしで可（オーナー指示 2026-11-20「入力できない　支出」）：同じ公開キーで書込用関数 bt_fin_set_vehicle_cost／bt_fin_set_manual を呼び、1回に1セルだけ書く（audit_log に残る）。
window.FIN=(function(){
  const yen=n=>(n<0?'−':'')+'¥'+Math.abs(Math.round(+n||0)).toLocaleString();
  const num=n=>Math.round(+n||0).toLocaleString();
  const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const $=id=>document.getElementById(id);
  const jstNow=()=>new Date(Date.now()+9*3600e3);
  const ymNow=()=>{const d=jstNow();return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');};
  const todayStr=()=>jstNow().toISOString().slice(0,10);
  const addYm=(ym,n)=>{let y=+ym.slice(0,4),m=+ym.slice(5)-1+n;y+=Math.floor(m/12);m=((m%12)+12)%12;return y+'-'+String(m+1).padStart(2,'0');};
  const fyOf=ym=>+ym.slice(5)>=4?+ym.slice(0,4):+ym.slice(0,4)-1;          // 年度＝4月〜翌3月
  const fyMonths=fy=>{const a=[];for(let i=0;i<12;i++)a.push(addYm(fy+'-04',i));return a;};
  const normBrand=b=>{const s=String(b||"").trim().toUpperCase();return (s==="HDM"||s==="HANDYMAN")?"HDM":"BUDDICA";};   // 未設定は BUDDICA（配車表と同じ）
  const BRL={BUDDICA:"BUDDICA",HDM:"HANDYMAN"}, BRC={BUDDICA:"#047857",HDM:"#1e3a8a"};

  // 月額の換算＝配車表の車両マスタと同じ式（保険・リースは月額／車検は1回の費用÷12＝1年車検／点検は半年点検1回の費用÷6）
  const COST=[["lease_monthly","リース","月額",1],["insurance_annual","保険","月額",1],["shaken_cost","車検予算","1回",1/12],["tenken_cost","点検予算","半年1回",1/6]];
  const monthlyOf=v=>COST.reduce((s,[k,,,f])=>s+(+v[k]||0)*f,0);
  // 月ごとのリース料（オーナー指示 2026-12-25「各所最新のリース料にしてほしい 1月分から」）：lease_hist＝[{until:"YYYY-MM",amount}]。その月が until 以前なら履歴の額、どれにも当たらなければ今の lease_monthly
  const leaseAt=(v,ym)=>{const h=Array.isArray(v.lease_hist)?v.lease_hist.filter(x=>x&&/^\d{4}-\d{2}$/.test(x.until)).sort((a,b)=>a.until<b.until?-1:1):[];for(const x of h)if(ym<=x.until)return +x.amount||0;return +v.lease_monthly||0;};
  const costParts=v=>({lease:+v.lease_monthly||0,ins:+v.insurance_annual||0,shaken:(+v.shaken_cost||0)/12,tenken:(+v.tenken_cost||0)/6});
  // 税込・税別（オーナー指示 2026-12-25「どちらも表記して 税込み税抜き 車両リスト PL っていうか全部」）：全タブ同じ書き方＝大きい数字が税込、下の小さい「税別」が税抜き（消費税10%）。
  //   元の値：予約の売上＝税込／リース月額＝税別（×1.1で税込）／保険＝消費税なし（同額）／車検予算・点検予算＝税込か税別か記録がない（未確認）→ 税込・税別とも入力値のまま足し、注記する
  const TXR=1.1, exOf=v=>Math.round((+v||0)/TXR), inOf=v=>Math.round((+v||0)*TXR);
  const yy=(i,e)=>yen(i)+'<div class="tx">税別 '+yen(e)+'</div>';
  const TXU='<span class="tx-u">税区分 未確認</span>';
  const ieAdd=(a,b)=>({i:a.i+b.i,e:a.e+b.e});
  const monthlyIE=v=>{const p=costParts(v),u=p.shaken+p.tenken;return {i:p.lease*TXR+p.ins+u,e:p.lease+p.ins+u};};
  const TAX_NOTE_LI='<div class="fn-note"><b>税込・税別</b> 大きい数字＝税込、下の小さい「税別」＝税抜き（消費税10%）。売上は予約の金額が税込（税別＝÷1.1）、リースは車両リストの月額が税別（税込＝×1.1）、保険は消費税なし（同額）。粗利は税込どうし・税別どうしで引いています。</div>';
  const COST_TX={lease_monthly:"税別",insurance_annual:"消費税なし",shaken_cost:"税区分 未確認",tenken_cost:"税区分 未確認"};
  const TAX_NOTE_FLEET='<div class="fn-note"><b>税込・税別</b> 大きい数字＝税込、下の小さい「税別」＝税抜き（消費税10%）。リースは入力値が税別（税込＝×1.1）、保険は消費税なし（同額）。<b>車検予算・点検予算は税込か税別かの記録がないため、税込・税別とも入力値のまま足しています（未確認）</b>。入力欄の値は変えていません。</div>';
  const leaseInsIE=(v,ym,f)=>{const l=leaseAt(v,ym)*f,r=(+v.insurance_annual||0)*f;return {i:Math.round(l*TXR+r),e:Math.round(l+r)};};

  async function session(){try{const {data}=await sb.auth.getSession();return data&&data.session||null;}catch(e){return null;}}
  const VIEW_KEY="tourism-public";   // vehicle-life.js の PUBLIC_KEY と同じ（bt_view_keys name='vehicle_dashboard'）
  const CAN_EDIT=true;   // ログインなしでも入力できる（書込は関数側で科目・列・金額の範囲を確認）
  async function view(){const {data,error}=await sb.rpc("bt_fin_view",{p_key:VIEW_KEY});if(error)throw error;return data||{};}
  async function all(make){let out=[],from=0;for(;;){const {data,error}=await make().range(from,from+999);if(error)throw error;out=out.concat(data||[]);if(!data||data.length<1000)break;from+=1000;}return out;}
  const rpc=async(fn)=>{try{const {data,error}=await sb.rpc(fn,{});return error?null:data;}catch(e){return null;}};

  // ===== 正本の読込 =====
  function vehOf(d){
    const vs=d.vehicles||[], classes=d.classes||[], K={};
    (d.kpi||[]).forEach(k=>{(K[k.year_month]=K[k.year_month]||{})[k.vehicle_code]=k.active;});
    return {vs,classes,K};
  }
  async function loadVehicles(){return vehOf(await view());}
  // 配車表に出る車＝クラス表にあるクラスの車（送迎など別枠は除く）・運用終了日が過ぎた車は除く
  function fleetOf(V,ym){
    const cs=new Set(V.classes.map(c=>c.id)), ms=ym+'-01', me=addYm(ym,1)+'-01';
    return V.vs.filter(v=>cs.has(v.type)&&!(v.service_to&&v.service_to<ms)&&!(v.service_from&&v.service_from>=me));
  }
  // 稼働＝その月の配車表の稼働フラグ（bt_vehicle_monthly_kpi）。未設定の車は稼働扱い＝配車表の見出し「計N（稼働a/未稼働i）」と同じ
  const isAct=(V,ym,code)=>{const m=V.K[ym];return !(m&&m[code]===false);};

  // ===== ② 車両リスト =====
  let FV=null, _mk=null;
  async function showFleet(){
    const body=$("finFleet"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    // 走行距離＝車両カルテ（vehicle-life.js）と同じ計算を使う：今の距離＝車両マスターと返却メーターの大きい方、1年後・2年後＝その車の実績の月間ペース×12・24か月（オーナー指示 2026-12-04）。開くたびに読み直す
    try{const [V,,A]=await Promise.all([loadVehicles(),typeof VL!=="undefined"&&VL.load?VL.load(true).catch(e=>{console.warn("[FIN] 走行距離",e&&e.message);}):null,loadAcc()]);FV=V;FV.kpm={};try{const kr=await sb.from("bt_vehicles").select("code,km_per_month");((kr&&kr.data)||[]).forEach(x=>{if(x.km_per_month)FV.kpm[x.code]=x.km_per_month;});}catch(_e){}FV.odo=(typeof VL!=="undefined"&&VL._S&&VL._S.calc)||{};FV.ores=(typeof VL!=="undefined"&&VL._S&&VL._S.res)||{};FV.acc=A;renderFleet();}catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  // 事故歴バッジ（オーナー指示 2026-12-08「ここにも事故バッジ」＝APP 車両マスター v1.0.625 と同じ記録）。
  // 出どころ＝「事故対応」タブと同じ読取専用の関数 bt_accident_board（ログインなし・本文/予約番号/お客様名は返さない）。読むだけ・書き込みなし。失敗しても車両リストは出す
  const accDay=r=>r.occurred_on?{d:r.occurred_on,k:"発生日"}:{d:new Date(new Date(r.posted_at).getTime()+9*3600e3).toISOString().slice(0,10),k:"報告日"};
  const accOn=r=>r.stop_sale==="する";   // オーナー 12/08「トリガを 販売停止にする がいい」＝事故報告の「販売停止：する」の記録だけ（しない・未記入は出さない）
  async function loadAcc(){
    try{const {data,error}=await sb.rpc("bt_accident_board");if(error)throw error;
      const all=(data&&data.reports)||[], reps=all.filter(accOn), by={};reps.forEach(r=>{if(r.vehicle_code)(by[r.vehicle_code]=by[r.vehicle_code]||[]).push(r);});
      return {by,all:reps,first:all.map(r=>accDay(r).d).sort()[0]||"",err:""};
    }catch(e){console.warn("[FIN] 事故歴",e&&e.message);return {by:{},first:"",err:e.message||String(e)};}
  }
  function accBadge(code){const A=FV&&FV.acc;if(!A)return "";
    if(A.err)return '<br><span title="事故歴を読み込めませんでした：'+esc(A.err)+'" style="font-size:10px;color:#b91c1c">事故歴×</span>';
    const n=(A.by[code]||[]).length;
    return n?'<br><button data-acc="'+esc(code)+'" title="販売停止にした事故 '+n+'件（押すと詳細）" style="font-size:10px;font-weight:800;padding:1px 7px;border-radius:10px;cursor:pointer;white-space:nowrap;border:1px solid #dc2626;background:#fee2e2;color:#b91c1c">🚨事故 '+n+'件</button>'
      :'';}
  function accPop(code){const A=FV&&FV.acc;if(!A)return;const v=(FV.vs||[]).find(x=>x.code===code)||{};
    const list=[...(A.by[code]||[])].sort((a,b)=>accDay(b).d.localeCompare(accDay(a).d));
    const row=(k,val)=>'<div style="display:flex;gap:8px;font-size:12px;line-height:1.55"><div style="width:76px;flex-shrink:0;color:#64748b">'+k+'</div><div style="flex:1;min-width:0;word-break:break-word">'+(val?esc(val):'<span style="color:#cbd5e1">—</span>')+'</div></div>';
    const o=document.createElement("div");o.id="finAccPop";
    o.style.cssText="position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9000;display:flex;align-items:center;justify-content:center;padding:12px";
    o.innerHTML='<div style="background:#fff;border-radius:12px;width:100%;max-width:560px;max-height:85vh;overflow:auto;padding:14px 16px">'
      +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><div style="font-size:15px;font-weight:800;flex:1">🚨 事故歴：'+esc(v.name||code)+' <span style="font-family:monospace;color:#2563eb">'+esc(v.plate_no||"")+'</span></div><button data-acc-close="1" style="border:none;background:none;font-size:20px;cursor:pointer;color:#64748b">×</button></div>'
      +'<div style="font-size:11px;color:#64748b;margin-bottom:10px;line-height:1.5">'+list.length+'件（販売停止にした事故だけ・新しい順）。出どころ：「事故対応」タブの記録（Slack【事故報告】、最古 '+esc(A.first||"—")+'）。それより前の事故は入っていない可能性があります（未確認）。</div>'
      +list.map(r=>{const dd=accDay(r),c=r.case||{},mc=r.match_status==="一致"?"#16a34a":r.match_status==="推定"?"#b45309":"#b91c1c";
        return '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:8px">'
          +'<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap"><span style="font-size:13px;font-weight:800">'+esc(dd.d)+'</span><span style="font-size:10px;color:#64748b">（'+dd.k+(r.occurred_on?'':'・発生日の記入なし')+'）</span>'
          +'<span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:4px;border:1px solid '+mc+';color:'+mc+'">車の照合：'+esc(r.match_status||"—")+'</span></div>'
          +row("事故箇所",r.damage_part)+row("販売停止",r.stop_sale)
          +row("修理",[c.repair_status,c.repair_cost!=null?"修理費 "+yen(c.repair_cost):null].filter(Boolean).join("／")||"未入力")
          +row("保険・請求",[c.insurance_status,c.claim_amount?"補償請求 "+yen(c.claim_amount):null].filter(Boolean).join("／")||"未入力")
          +(r.match_note?row("照合メモ",r.match_note):"")+'</div>';}).join('')
      +'<div style="text-align:right"><button data-acc-tab="1" style="font-size:12px;font-weight:700;padding:5px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer">「事故対応」タブで詳しく見る</button></div></div>';
    document.body.appendChild(o);}
  document.addEventListener("click",ev=>{const t=ev.target;if(!t||!t.closest)return;
    const b=t.closest("[data-acc]");if(b){accPop(b.dataset.acc);return;}
    const p=document.getElementById("finAccPop");if(!p)return;
    if(t.closest("[data-acc-tab]")){p.remove();const tb=document.querySelector('.tabbtn[data-v="acc"]');if(tb)tb.click();return;}
    if(t===p||t.closest("[data-acc-close]"))p.remove();});
  function renderFleet(){
    const body=$("finFleet"), ym=ymNow(), list=fleetOf(FV,ym), CL={}; FV.classes.forEach(c=>CL[c.id]=c);
    const act=v=>isAct(FV,ym,v.code);
    const tot={n:list.length,a:list.filter(act).length};
    const sumC=(arr)=>arr.reduce((s,v)=>{const p=costParts(v);s.lease+=p.lease;s.ins+=p.ins;s.shaken+=p.shaken;s.tenken+=p.tenken;return s;},{lease:0,ins:0,shaken:0,tenken:0});
    const cAll=sumC(list), cAct=sumC(list.filter(act)), mIE=c=>({i:c.lease*TXR+c.ins+c.shaken+c.tenken,e:c.lease+c.ins+c.shaken+c.tenken}), mAll=mIE(cAll), mAct=mIE(cAct);
    const mSum=arr=>arr.reduce((s,v)=>ieAdd(s,monthlyIE(v)),{i:0,e:0});
    let h='<div class="fn-note">配車表に出ている車（'+(+ym.slice(5))+'月）。稼働／未稼働＝配車表の今月の稼働フラグ。リース・保険は月額、車検予算は1回分（1年ごと＝÷12で月額）、点検予算は半年点検1回分（÷6で月額）＝配車表の車両マスタと同じ欄です（どちらで直しても同じ値になります）。</div>'+TAX_NOTE_FLEET;
    // 台数
    h+='<div class="fn-cards"><div class="fn-card"><span>合計運用台数</span><b>'+tot.n+'台</b><small>稼働 '+tot.a+' ／ 未稼働 '+(tot.n-tot.a)+'</small></div>';
    ["BUDDICA","HDM"].forEach(b=>{const l=list.filter(v=>normBrand(v.brand)===b),a=l.filter(act).length;h+='<div class="fn-card" style="border-top:4px solid '+BRC[b]+'"><span>'+BRL[b]+'</span><b>'+l.length+'台</b><small>稼働 '+a+' ／ 未稼働 '+(l.length-a)+'</small></div>';});
    h+='</div>';
    // 維持コスト
    h+='<div class="fn-h">維持コスト</div><div class="fn-tw"><table class="fn-t fn-cost"><thead><tr><th></th><th>リース</th><th>保険<small>（消費税なし）</small></th><th>車検'+TXU+'</th><th>点検'+TXU+'</th><th>月間</th><th>年間</th></tr></thead><tbody>'
      +[["稼働車（"+tot.a+"台）",cAct,mAct],["全車（"+tot.n+"台）",cAll,mAll]].map(([l,c,m])=>'<tr><th>'+l+'</th><td>'+yy(inOf(c.lease),c.lease)+'</td><td>'+yy(c.ins,c.ins)+'</td><td>'+yy(c.shaken,c.shaken)+'</td><td>'+yy(c.tenken,c.tenken)+'</td><td class="b">'+yy(m.i,m.e)+'</td><td class="b">'+yy(m.i*12,m.e*12)+'</td></tr>').join('')
      +'</tbody></table></div><div class="fn-note">月間＝リース＋保険＋車検予算÷12＋点検予算÷6。PL のリース料は未稼働の車も含めた全車（初めて稼働した月から）、保険料は月ごとの稼働車で出しています。PL の車検・点検は予算ではなく実費（会計タブに入れた車検・点検の支払い）です。</div>';
    // クラス別台数
    const used=FV.classes.filter(c=>list.some(v=>v.type===c.id));
    h+='<div class="fn-h">クラス別</div><div class="fn-tw"><table class="fn-t"><thead><tr><th>クラス</th><th>BUDDICA</th><th>HANDYMAN</th><th>計</th><th>稼働</th><th>未稼働</th><th>維持コスト/月</th></tr></thead><tbody>'
      +used.map(c=>{const l=list.filter(v=>v.type===c.id),a=l.filter(act).length,nb=l.filter(v=>normBrand(v.brand)==="BUDDICA").length,ms=mSum(l);return '<tr><th>'+esc(c.id)+' <small>'+esc(c.name)+'</small></th><td>'+nb+'</td><td>'+(l.length-nb)+'</td><td class="b">'+l.length+'</td><td>'+a+'</td><td>'+(l.length-a)+'</td><td>'+yy(ms.i,ms.e)+'</td></tr>';}).join('')
      +'<tr class="tot"><th>計</th><td>'+list.filter(v=>normBrand(v.brand)==="BUDDICA").length+'</td><td>'+list.filter(v=>normBrand(v.brand)==="HDM").length+'</td><td class="b">'+tot.n+'</td><td>'+tot.a+'</td><td>'+(tot.n-tot.a)+'</td><td>'+yy(mAll.i,mAll.e)+'</td></tr></tbody></table></div>';
    // 車が分からない事故の記録（vehicle_code なし・今の車両に無い）は件数を出す＝「記録なし」と言い切らない（omni-review 2026-12-08）
    if(FV.acc&&!FV.acc.err){const codes=new Set((FV.vs||[]).map(v=>v.code)),un=(FV.acc.all||[]).filter(r=>!r.vehicle_code||!codes.has(r.vehicle_code)).length;
      if(un)h+='<div class="fn-note">🚨 販売停止にした事故で、どの車か分からない記録が '+un+'件あります（バッジの無い車のものが含まれている可能性・未確認）。</div>';}
    // 1台ずつ（ブランド別 → クラス別）
    ["BUDDICA","HDM"].forEach(b=>{const l=list.filter(v=>normBrand(v.brand)===b); if(!l.length)return; const a=l.filter(act).length, ms=mSum(l);
      h+='<div class="fn-bh" style="background:'+BRC[b]+'">'+BRL[b]+' <small>計 '+l.length+'台（稼働 '+a+' ／ 未稼働 '+(l.length-a)+'）・維持コスト/月 税込 '+yen(ms.i)+'（税別 '+yen(ms.e)+'）</small></div>';
      h+='<div class="fn-tw"><table class="fn-t fn-veh"><thead><tr><th>クラス</th><th>車種名</th><th>状態</th><th>走行距離<small>（今）</small></th><th>月平均<small>（1台）</small></th><th>1年後<small>（実績から予想）</small></th><th>2年後<small>（実績から予想）</small></th>'+COST.map(([k,l,u])=>'<th>'+l+'<small>（'+u+'・'+COST_TX[k]+'）</small></th>').join('')+'<th>月額計</th><th>年額計</th></tr></thead><tbody>';
      FV.classes.forEach(c=>{const g=l.filter(v=>v.type===c.id); if(!g.length)return; const ga=g.filter(act).length;
        h+='<tr class="cg"><th colspan="13">'+esc(c.id)+' '+esc(c.name)+' <small>'+g.length+'台（稼働 '+ga+' ／ 未稼働 '+(g.length-ga)+'）</small></th></tr>';
        g.forEach(v=>{const on=act(v),m=monthlyIE(v);
          h+='<tr><td>'+esc(v.type)+'</td><td class="nm">'+esc(v.name||v.code)+(v.plate_no?' <small>'+esc(v.plate_no)+'</small>':'')+accBadge(v.code)+'</td><td><span class="fn-st '+(on?'on':'off')+'">'+(on?'稼働':'未稼働')+'</span></td>'+odoTds(v.code)
            +COST.map(([k])=>'<td>'+(CAN_EDIT?'<input class="fn-in" inputmode="numeric" data-vc="'+esc(v.code)+'" data-col="'+k+'" value="'+(+v[k]?num(v[k]):'')+'" placeholder="0">':(+v[k]?num(v[k]):'<span class="z">0</span>'))+(k==="lease_monthly"?'<div class="tx" data-lin="'+esc(v.code)+'">'+(+v[k]?'税込 '+yen(inOf(v[k])):'')+'</div>':'')+'</td>').join('')
            +'<td class="b" data-mo="'+esc(v.code)+'">'+yy(m.i,m.e)+'</td><td data-yr="'+esc(v.code)+'">'+yy(m.i*12,m.e*12)+'</td></tr>';});
      });
      h+='</tbody></table></div>';});
    body.innerHTML=h;
  }
  // 走行距離の3列（今・1年後・2年後）。予想は実績から＝その車のメーター記録の月間ペース（記録3か月未満の車は出さない）（オーナー指示 2026-12-04「実績から計測試算すべき」）
  // 今の距離の下に出どころ（返却メーターの日付など）、1年後の下にその車の年間ペース
  // 月平均の列（nosh 2026-12-22「どこに月平均があるの」→今の右に独立した列で出す）
  function odoTds(code){const s=odoTds0(code),i=s.indexOf('</td>')+5;// 月平均＝車両マスター（bt_vehicles.km_per_month、メーターが入るたびDBで再計算・直近90日）。那覇・札幌・月別表と同じ値。無い車だけ従来の10/1以降のペース
    const kd=FV&&FV.kpm&&FV.kpm[code],k=kd||_mk;const m=k?'<td><b>'+Math.round(k).toLocaleString()+' km</b><br><small>'+(kd?'直近90日の実績':'10/1以降の実績')+'</small></td>':(s.indexOf('fn-odo-ng')>=0?'<td class="fn-odo-ng">測定不能</td>':'<td class="fn-odo-wait">データ蓄積中</td>');return s.slice(0,i)+m+s.slice(i);}
  function odoTds0(code){_mk=null;const c=FV&&FV.odo&&FV.odo[code], km=x=>x==null?'—':Math.round(x).toLocaleString()+' km';
    if(!c||c.odo==null)return '<td>—</td><td>—</td><td>—</td>';
    const md=t=>{const d=new Date(t+9*3600e3);return d.getUTCFullYear()+'/'+(d.getUTCMonth()+1)+'/'+d.getUTCDate();};
    const src=c.odoSrc?(c.odoSrc.k==="ret"?(c.odoSrc.t?md(c.odoSrc.t)+' 返却':'返却メーター'):c.odoSrc.k==="man"?(c.odoSrc.t?md(c.odoSrc.t)+' 手入力':'手入力'):'車両マスター'):'';
    // メーターの記録に異常（出発が前回の返却より小さい・返却が前回と合わない）がある車は、予想を出さず「異常値のため測定不能」（オーナー指示 2026-12-04）。記録を直せば次に開いた時に予想が出る
    const today=todayStr(), bad=(FV.ores[code]||[]).filter(r=>String(r.start_date)<=today&&(r._bad||r._odoBad)).sort((a,b)=>String(a.start_date).localeCompare(String(b.start_date)));
    if(bad.length){const r=bad[bad.length-1],why=String(r.start_date).slice(5).replace(/^0/,'').replace('-0','-').replace('-','/')+' の'+(/出発/.test(r._bad||'')?'出発':'返却')+'メーター'+(bad.length>1?' ほか'+(bad.length-1)+'件':'');
      const ng='<td class="fn-odo-ng">異常値のため測定不能<br><small>'+esc(why)+'</small></td>';
      return '<td>'+km(c.odo)+(src?'<br><small>'+esc(src)+'</small>':'')+'</td>'+ng+ng;}
    // 予想はその車のメーター記録が3か月以上たまってから（オーナー指示 2026-12-04「最低3ヶ月のデータ溜まってから表示にしようか」）
    // 起算は10月（オーナー指示 2026-12-04「スタートを10月にして」「起算を」）＝10/1以降に出発した予約のメーターだけ数える
    const ODO_FROM="2026-10-01";
    // 記録の期間＝最初の出発メーターの日〜最新の返却メーターの日。ペース＝その間のメーター増分÷その期間。全車平均での代用はしない
    const T=s=>Date.parse(String(s).slice(0,10)+"T00:00:00+09:00"), rs=(FV.ores[code]||[]).filter(r=>String(r.start_date)>=ODO_FROM&&String(r.start_date)<=today&&!r._odoBad);
    let lo=null,loT=null,hi=null,hiT=null;
    rs.forEach(r=>{const so=Number(r.start_odo),eo=Number(r.end_odo);
      if(r.start_odo!=null&&so>0&&(lo==null||so<lo)){lo=so;loT=T(r.start_date);}
      if(r.end_odo!=null&&eo>0&&String(r.end_date)<=today&&(hi==null||eo>hi)){hi=eo;hiT=T(r.end_date);}});
    const mons=lo!=null&&hi!=null&&hi>lo&&hiT>loT?(hiT-loT)/864e5/30.44:0, odo1='<td>'+km(c.odo)+(src?'<br><small>'+esc(src)+'</small>':'')+'</td>';
    if(mons<3){const w='<td class="fn-odo-wait">データ蓄積中<br><small>'+(loT!=null?md(loT)+'〜 '+(Math.floor(mons*10)/10)+'か月分（3か月で表示）':'メーター記録なし')+'</small></td>';return odo1+w+w;}
    const mk=(hi-lo)/mons, f=y=>km(c.odo+mk*12*y);_mk=mk;
    return odo1+'<td>'+f(1)+'<br><small>年 '+Math.round(mk*12).toLocaleString()+' km（'+md(loT)+'〜 '+(Math.floor(mons*10)/10)+'か月分）</small></td><td>'+f(2)+'</td>';}
  // 1台の1項目だけ書く（他の列・他の車は送らない）
  document.addEventListener("change",async ev=>{
    const el=ev.target; if(!el.matches||!el.matches("#finFleet .fn-in"))return;
    const code=el.dataset.vc, col=el.dataset.col, raw=el.value.replace(/[^\d]/g,""), n=raw===""?0:parseInt(raw,10);
    const v=FV&&FV.vs.find(x=>x.code===code); if(!v)return;
    if((+v[col]||0)===n){el.value=n?num(n):"";return;}
    el.disabled=true;
    const {data,error}=await sb.rpc("bt_fin_set_vehicle_cost",{p_key:VIEW_KEY,p_code:code,p_col:col,p_amount:n});
    el.disabled=false;
    if(error||!data||data.amount==null){el.classList.add("ng");setStatus("保存できませんでした："+((error&&error.message)||"権限がありません"));el.value=+v[col]?num(v[col]):"";return;}
    v[col]=+data.amount; el.classList.remove("ng"); el.classList.add("ok"); setTimeout(()=>el.classList.remove("ok"),1200);
    el.value=+v[col]?num(v[col]):"";
    const m=monthlyIE(v); const mo=document.querySelector('[data-mo="'+CSS.escape(code)+'"]'),yr=document.querySelector('[data-yr="'+CSS.escape(code)+'"]'),li=document.querySelector('[data-lin="'+CSS.escape(code)+'"]');
    if(mo)mo.innerHTML=yy(m.i,m.e); if(yr)yr.innerHTML=yy(m.i*12,m.e*12); if(li)li.textContent=+v.lease_monthly?'税込 '+yen(inOf(v.lease_monthly)):'';
    setStatus("保存しました："+(v.name||code)+" "+(COST.find(c=>c[0]===col)||[])[1]);
  });
  const setStatus=t=>{const s=$("st");if(s)s.textContent=t;};

  // ===== ③ 支出（会計の出納帳の出金＋カード）=====
  // オーナー指示 2026-12-25「PLとは別に 支出というタブ」「その中で月ごとにタブが分かれてる」「勘定科目ごとにソート」「サマリも」「何にいくらかかったか」
  //   「修理とか車検点検とかも全部入る」「APPの会計で入力したものが全部自動で出る」
  // 元データ＝業務APPの会計タブ（bt_accounting）の出納帳の出金（cash_out）とカード（card_pay）。予約外売上・立替金・個人立替・雑所得は含めない。
  // 開くたびに bt_accounting を読み直す（数字は書き写さない）。この画面はスタッフログイン後だけ開ける（bt_accounting は authenticated のみ読める）。
  // 車検・点検は PL と同じ見分け方（bt_fin_view の acct_mx と同じ）：科目が車検費／点検費、または車両整備費・修理費で内容・メモに「車検」「半年点検」等 → 車検費・点検費の行に分ける（二重に数えない）
  const ACCT_ORDER=["燃料費","車両整備費","車検費","点検費","修理費","保険料","駐車場代","消耗品費","広告宣伝費","通信費","水道光熱費","旅費交通費","給与手当","外注費","支払手数料","租税公課","雑費","その他"];
  const catOf=c=>{c=String(c||"").trim();return c==="その他出金"||!c?"その他":c;};
  const MX_ANY=/(車検|半年点検|6ヶ月点検|6か月点検|6ケ月点検|６ヶ月点検|12ヶ月点検|12か月点検|12ケ月点検|１２ヶ月点検|法定点検|定期点検)/;
  const spCat=r=>{const c=catOf(r.category);if(c==="車検費"||c==="点検費")return c;
    if(c==="車両整備費"||c==="修理費"){const t=[r.pay_content,r.memo,r.description].filter(Boolean).join(' ');if(MX_ANY.test(t))return /車検/.test(t)?"車検費":"点検費";}
    return c;};
  const spAuto=r=>spCat(r)!==catOf(r.category);   // 車両整備費・修理費から車検・点検に自動で分けた行
  async function loadSpendRows(){
    const rows=await all(()=>sb.from("bt_accounting").select("id,date,type,category,amount,pay_content,payee,description,memo").in("type",["cash_out","card_pay"]).not("date","is",null).order("date",{ascending:true}).order("id",{ascending:true}));
    return rows.map(r=>({ym:String(r.date).slice(0,7),date:String(r.date),type:r.type,cat:spCat(r),auto:spAuto(r),orig:catOf(r.category),amount:+r.amount||0,
      what:String(r.pay_content||r.description||"").trim(),payee:String(r.payee||"").trim()}));
  }
  // PL 用：bt_fin_view の acct（月×種類×科目の合計：ym・type・category・amount・n）を科目×月にまとめる
  function acctAgg(rows){const A={};rows.forEach(r=>{const ym=String(r.ym||"").slice(0,7),c=catOf(r.category);if(!ym)return;const a=(A[c]=A[c]||{});const x=(a[ym]=a[ym]||{all:0,card:0,cash:0});x.all+=+r.amount||0;x[r.type==="card_pay"?"card":"cash"]+=+r.amount||0;});return A;}
  const spSort=(cats,tot)=>cats.sort((a,b)=>(tot[b]||0)-(tot[a]||0)||ACCT_ORDER.indexOf(a)-ACCT_ORDER.indexOf(b));
  let SP_FY=null, SP_TAB=null, SP_ROWS=null, SP_PL=null, SP_PLERR='';   // 年間は PL と同じ 2026年10月起算・10月〜翌9月（オーナー指示 2026-11-20「店舗支出も10月起算に」）
  async function showSpend(){
    const body=$("finSpend"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{const [rows,pl]=await Promise.all([loadSpendRows(),loadPL().then(d=>{SP_PLERR='';return d;},e=>{SP_PLERR=String(e&&e.message||e);return null;})]);SP_ROWS=rows;SP_PL=pl;renderSpend();}catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  function renderSpend(){
    if(SP_V2)return renderSpend2();
    const body=$("finSpend"), rows=SP_ROWS||[], cur=ymNow();
    const yms=[...new Set(rows.map(r=>r.ym).concat([cur]))].sort().reverse();   // 支出のある月＋今月（新しい月から）
    if(!SP_TAB||(SP_TAB!=="year"&&yms.indexOf(SP_TAB)<0))SP_TAB=cur;
    const ymL=m=>(+m.slice(0,4))+'年'+(+m.slice(5))+'月';
    let h='<div class="fn-bar"><div class="sp-tabs">'+yms.map(m=>'<button class="sp-tab'+(SP_TAB===m?' on':'')+'" data-sp="'+m+'">'+ymL(m)+'</button>').join('')
      +'<button class="sp-tab'+(SP_TAB==="year"?' on':'')+'" data-sp="year">📅 年間（月×科目）</button></div><button class="btn" id="spReload">🔄 最新に更新</button></div>';
    h+=SP_TAB==="year"?spendYear(rows):spendMonth(rows,SP_TAB);
    h+='<div class="fn-note">出所：業務APPの「会計」タブ（bt_accounting）の出納帳の出金・カードの全件（予約外売上・立替金は含めない）。日付の月で集計。入力・修正は業務APPの会計で行うと、ここに自動で出ます。'
      +'月のタブには、PLの入力欄に入れた金額（<b class="lg w">手入力</b>、家賃・業務委託など）も並べます。PLの入力欄の「内訳」に書いた内容と金額が明細に出ます（書いていない分は「内容の記録なし」）。車検費・点検費には、科目が車両整備費・修理費でも内容に「車検」「半年点検」「12ヶ月点検」「法定点検」等がある支払いを含めます（PLと同じ見分け方、<span class="sp-auto">→車検費</span>印）。</div>';
    body.innerHTML=h;
    body.querySelectorAll(".sp-tab").forEach(b=>b.onclick=()=>{SP_TAB=b.dataset.sp;renderSpend();});
    $("spReload").onclick=showSpend;
    const fy=$("spFy"); if(fy)fy.onchange=e=>{SP_FY=+e.target.value;renderSpend();};
  }
  // 月のタブ：サマリ → 何にいくら（科目別・金額の大きい順・主な内容）→ PLとの照合 → 科目ごとの明細（全部開いた状態）
  // オーナー指示 2026-12-25「支出タブには数字だけではなく科目やその内容など詳細も」「手動箇所も同様に」：
  //   会計の支払い（自動）に加えて、PLの入力欄に入れた金額（手入力、bt_pl_manual）も科目つきで並べる。手入力には内容の欄がないので「内容の記録なし」と出す（推測で埋めない）。
  //   会計と手入力は別の行として数える（PLでも 会計＋手入力 で足しているので二重にならない）。車両リストのリース料・保険料・OTA手数料などの「ほかの自動」は、PLとの照合の欄にだけ出す。
  const spMan=ym=>((SP_PL&&SP_PL.manRows)||[]).filter(r=>r.ym===ym&&r.amount!=null&&+r.amount!==0).map(r=>{const a=String(r.account||""),i=a.indexOf("/"),base=i>0?a.slice(0,i):a,sub=i>0?a.slice(i+1):"";
    return {src:"man",cat:base,pl:base,date:"",what:sub?sub+'（'+base+'の枠）':'',payee:"",type:"",amount:+r.amount||0,bk:Array.isArray(r.breakdown)?r.breakdown:[]};});
  const spItems=(rows,ym)=>rows.filter(r=>r.ym===ym).map(r=>Object.assign({src:"acct",pl:spPL(r.cat)},r)).concat(spMan(ym));
  const SRC_B={acct:'<b class="lg a">自動</b>',man:'<b class="lg w">手入力</b>'};
  function spendMonth(rows,ym){
    const I=spItems(rows,ym), PI=spItems(rows,addYm(ym,-1)), R=rows.filter(r=>r.ym===ym), m=+ym.slice(5), pm=+addYm(ym,-1).slice(5);
    const sum=(a,f)=>a.reduce((s,r)=>s+(f?(f(r)?r.amount:0):r.amount),0);
    const tot=sum(I), ptot=sum(PI), ac=sum(I,r=>r.src==="acct"), mn=tot-ac, card=sum(I,r=>r.type==="card_pay"), cash=ac-card;
    const byC={},nC={},pC={},srcC={}; I.forEach(r=>{byC[r.cat]=(byC[r.cat]||0)+r.amount;nC[r.cat]=(nC[r.cat]||0)+1;(srcC[r.cat]=srcC[r.cat]||{})[r.src]=(srcC[r.cat][r.src]||0)+r.amount;}); PI.forEach(r=>{pC[r.cat]=(pC[r.cat]||0)+r.amount;});
    const cats=spSort(Object.keys(byC),byC);
    const diff=(a,b)=>{const d=a-b;return d===0?'±0':(d>0?'+':'−')+num(Math.abs(d));};
    const vm=sum(I,r=>r.cat==="車両整備費"||r.cat==="修理費"||r.cat==="車検費"||r.cat==="点検費");
    const pct=v=>tot?Math.round(v/tot*1000)/10:0;
    // 主な内容：その科目の内容を金額の大きい順に3つ（同じ内容はまとめて件数）。手入力は内容の記録なし
    const mainOf=c=>{const g={};const add=(k,a,nr)=>{const x=(g[k]=g[k]||{a:0,n:0,man:nr});x.a+=a;x.n++;};
      I.filter(r=>r.cat===c).forEach(r=>{if(r.src!=="man")return add(r.what||'（内容未入力）',r.amount,false);
        const pre=r.what?r.what+'・':'';(r.bk||[]).forEach(b=>add(pre+(b.t||'（内容なし）'),+b.a||0,false));const rest=r.amount-bkSum(r.bk||[]);if(rest||!(r.bk||[]).length)add(pre+((r.bk||[]).length?'内訳の記録なし':'内容の記録なし'),rest,true);});
      const ks=Object.keys(g).sort((a,b)=>g[b].a-g[a].a), top=ks.slice(0,3).map(k=>'<span class="'+(g[k].man?'sp-nr':'')+'">'+esc(k)+(g[k].n>1?' ×'+g[k].n:'')+' '+num(g[k].a)+'</span>');
      return top.join('、')+(ks.length>3?' ほか'+(ks.length-3)+'種':'');};
    let h='<div class="fn-cards" style="margin:4px 0 12px">'
      +'<div class="fn-card"><span>'+m+'月の支出合計</span><b>'+yen(tot)+'</b><small>'+I.length+'件'+(PI.length?'・前月（'+pm+'月）'+yen(ptot)+'より '+diff(tot,ptot):'')+'</small></div>'
      +'<div class="fn-card"><span>うち会計タブ（自動） '+SRC_B.acct+'</span><b>'+yen(ac)+'</b><small>カード '+yen(card)+'・現金 '+yen(cash)+'</small></div>'
      +'<div class="fn-card"><span>うちPLの入力欄（手入力） '+SRC_B.man+'</span><b>'+yen(mn)+'</b><small>家賃・業務委託など会計にない分</small></div>'
      +'<div class="fn-card"><span>いちばん大きい科目</span><b>'+(cats[0]?esc(cats[0]):'—')+'</b><small>'+(cats[0]?yen(byC[cats[0]])+'（'+Math.round(pct(byC[cats[0]]))+'%）':'')+'</small></div>'
      +'<div class="fn-card"><span>車の整備・修理・車検・点検</span><b>'+yen(vm)+'</b><small>車両整備費＋修理費＋車検費＋点検費</small></div></div>';
    if(!I.length)return h+'<div class="fn-empty">'+m+'月の支出はまだ会計にもPLの入力欄にも入っていません。</div>';
    h+='<div class="fn-h">何にいくら（'+m+'月・勘定科目別、金額の大きい順）</div><div class="fn-tw"><table class="fn-t sp-sum"><thead><tr><th>勘定科目</th><th>金額</th><th>割合</th><th>件数</th><th>主な内容</th><th>前月（'+pm+'月）</th><th>前月比</th><th>PLの行</th></tr></thead><tbody>';
    cats.forEach(c=>{const p=pct(byC[c]),S=srcC[c]||{};h+='<tr><th><a href="#sp-'+esc(c)+'" class="sp-jump" data-c="'+esc(c)+'">'+esc(c)+'</a> '+(S.acct!=null?SRC_B.acct:'')+(S.man!=null?SRC_B.man:'')+'</th><td class="b">'+num(byC[c])+'</td><td class="sp-bar"><i style="width:'+Math.max(1,p)+'%"></i><span>'+p+'%</span></td><td>'+nC[c]+'</td><td class="sp-main">'+mainOf(c)+'</td><td>'+(pC[c]?num(pC[c]):'')+'</td><td>'+diff(byC[c]||0,pC[c]||0)+'</td><td class="sp-pl">'+esc(I.find(r=>r.cat===c).pl)+'</td></tr>';});
    Object.keys(pC).filter(c=>!byC[c]).forEach(c=>{h+='<tr class="sub"><th>'+esc(c)+'</th><td>0</td><td></td><td>0</td><td></td><td>'+num(pC[c])+'</td><td>'+diff(0,pC[c])+'</td><td class="sp-pl">'+esc(PI.find(r=>r.cat===c).pl)+'</td></tr>';});
    h+='<tr class="tot"><th>支出合計</th><td>'+num(tot)+'</td><td>100%</td><td>'+I.length+'</td><td class="sp-main">会計（自動） '+num(ac)+'＋PLの入力欄（手入力） '+num(mn)+'</td><td>'+(ptot?num(ptot):'')+'</td><td>'+diff(tot,ptot)+'</td><td></td></tr></tbody></table></div>';
    h+=spendRecon(R,ym);
    h+='<div class="fn-h">明細（科目ごと・日付順）</div>';
    cats.forEach(c=>{const L=I.filter(r=>r.cat===c).sort((a,b)=>(a.src===b.src?0:a.src==="acct"?-1:1)||(a.date<b.date?-1:a.date>b.date?1:0));
      h+='<details class="sp-det" open id="sp-'+esc(c)+'"><summary><b>'+esc(c)+'</b><span>'+L.length+'件</span><em>'+yen(byC[c])+'</em></summary><div class="fn-tw"><table class="fn-t"><thead><tr><th>日付</th><th>勘定科目</th><th>内容</th><th>支払先</th><th>出どころ</th><th>金額</th></tr></thead><tbody>'
        +L.map(r=>r.src==="man"
          ?(r.bk&&r.bk.length?(()=>{const rest=r.amount-bkSum(r.bk);
              return '<tr class="sp-man"><td>'+m+'月分</td><td>'+esc(r.cat)+'</td><td class="sp-w">'+(r.what?esc(r.what)+'・':'')+'内訳 '+r.bk.length+'件'+(rest?' <span class="sp-df">内訳の合計と差 '+num(rest)+'</span>':'')+'</td><td class="sp-w">—</td><td>'+SRC_B.man+' PLの入力欄</td><td class="b">'+num(r.amount)+'</td></tr>'
                +r.bk.map(b=>'<tr class="sp-man sp-bk"><td></td><td></td><td class="sp-w">└ '+esc(b.t||'（内容なし）')+'</td><td class="sp-w"></td><td>内訳</td><td>'+(b.a!=null?num(b.a):'')+'</td></tr>').join('')
                +(rest?'<tr class="sp-man sp-bk"><td></td><td></td><td class="sp-w">└ <span class="sp-nr">内訳の記録なし（PLの金額との差）</span></td><td class="sp-w"></td><td>内訳</td><td>'+num(rest)+'</td></tr>':'');})()
            :'<tr class="sp-man"><td>'+m+'月分</td><td>'+esc(r.cat)+'</td><td class="sp-w"><span class="sp-nr">'+(r.what?esc(r.what)+'・':'')+'内容の記録なし</span>（PLの「内訳」で書けます）</td><td class="sp-w">—</td><td>'+SRC_B.man+' PLの入力欄</td><td class="b">'+num(r.amount)+'</td></tr>')
          :'<tr><td>'+(+r.date.slice(5,7))+'/'+(+r.date.slice(8,10))+'</td><td>'+esc(r.orig)+(r.auto?' <span class="sp-auto" title="内容から'+esc(r.cat)+'と判定">→'+esc(r.cat)+'</span>':'')+'</td><td class="sp-w">'+esc(r.what||'（内容未入力）')+'</td><td class="sp-w">'+esc(r.payee||'—')+'</td><td>'+SRC_B.acct+' 会計・'+(r.type==="card_pay"?'カード':'現金')+'</td><td class="b">'+num(r.amount)+'</td></tr>').join('')
        +'<tr class="tot"><td colspan="5">'+esc(c)+' 計</td><td>'+num(byC[c])+'</td></tr></tbody></table></div></details>';});
    return h;
  }
  // 支出タブの科目 → PL の行（PL の定義 CAT2PL と同じ。割当のない科目は PL では雑費）
  const spPL=c=>CAT2PL[c]||"雑費";
  // PLとの照合（オーナー指示 2026-12-25「PLに上がってる自動で更新される数字と同じになっていないといけない」「手動で入るとこと自動で入るとこ バッジ」）
  //   PL の計算（plMonth）をそのまま呼び、PL の各行を「会計から自動（＝この支出タブ）」「ほかの自動（車両リスト・OTA手数料・広告運用）」「手入力（PLで入力）」に分けて並べる。金額は税込（会計＝実際に払った額、手入力＝税込として扱う＝PLと同じ）
  function spendRecon(R,ym){
    const m=+ym.slice(5);
    if(!SP_PL)return '<div class="fn-h">PLとの照合</div><div class="fn-empty">PLの数字を読めませんでした'+(SP_PLERR?'：'+esc(SP_PLERR):'')+'。🔄で読み直してください。</div>';
    const P=plMonth(SP_PL,ym), vc=vehCost(SP_PL.V,ym), fee=Math.round(SP_PL.fee[ym]||0), sp={};
    R.forEach(r=>{const a=spPL(r.cat);sp[a]=(sp[a]||0)+r.amount;});
    const rows=[]; let T={sp:0,ac:0,ot:0,mn:0,pl:0}, bad=0;
    PL.forEach(([a,k,x])=>{if(k==="calc"||a==="売上高")return;
      const au=P.auto[a]||0, ot=k==="veh"?Math.round(vc[x]||0):a==="支払手数料"?fee:k==="adop"?(P.o[a]||0):0;
      const ac=(k==="mix"||k==="mnt"||k==="acc"||k==="veh"||(k==="auto"&&a==="支払手数料"))?au-ot:0, tot=P.o[a]||0, mn=tot-ac-ot, s=sp[a]||0;
      if(!ac&&!ot&&!mn&&!s)return;
      const ok=ac===s; if(!ok)bad++;
      T.sp+=s;T.ac+=ac;T.ot+=ot;T.mn+=mn;T.pl+=tot;
      const kind=k==="man"?'<b class="lg w">手入力</b>':k==="mix"?'<b class="lg m">会計</b><b class="lg w">手入力</b>':'<b class="lg a">自動</b>';
      rows.push('<tr><th>'+esc(a)+' '+kind+'</th><td>'+(s?num(s):'')+'</td><td>'+(ac?num(ac):'')+'</td><td class="'+(ok?'ok':'ng')+'">'+(s||ac?(ok?'✓':'⚠ 差 '+num(ac-s)):'')+'</td><td>'+(ot?num(ot):'')+'</td><td>'+(mn?num(mn):'')+'</td><td class="b">'+num(tot)+'</td></tr>');});
    const all=R.reduce((s,r)=>s+r.amount,0), man=spMan(ym).reduce((s,r)=>s+r.amount,0), allOk=T.ac===all&&!bad&&T.mn===man;
    let h='<div class="fn-h">PLとの照合（'+m+'月・税込）</div>'
      +'<div class="sp-chk '+(allOk?'ok':'ng')+'">'+(allOk?'✓ 一致：会計タブの支出 '+yen(all)+' ＝ PLに会計から自動で入った額、手入力 '+yen(man)+' ＝ PLの入力欄の額（合計 '+yen(all+man)+'）':'⚠ 不一致：会計タブの支出 '+yen(all)+'／PLの会計分 '+yen(T.ac)+'、手入力 '+yen(man)+'／PLの入力欄 '+yen(T.mn)+'。下の⚠の行を確かめてください。')+'</div>'
      +'<div class="fn-tw"><table class="fn-t sp-rc"><thead><tr><th>PLの行</th><th>支出タブ<br><small>会計・カード</small></th><th>PLに自動<br><small>会計から</small></th><th>一致</th><th>PLに自動<br><small>車両リスト・OTA手数料ほか</small></th><th>PLに手入力</th><th>PLの金額</th></tr></thead><tbody>'
      +rows.join('')
      +'<tr class="tot"><th>合計</th><td>'+num(T.sp)+'</td><td>'+num(T.ac)+'</td><td class="'+(allOk?'ok':'ng')+'">'+(allOk?'✓':'⚠')+'</td><td>'+num(T.ot)+'</td><td>'+num(T.mn)+'</td><td class="b">'+num(T.pl)+'</td></tr></tbody></table></div>'
      +'<div class="fn-note"><b class="lg a">自動</b> 会計・車両リスト・OTA手数料から自動で入る行　<b class="lg m">会計</b><b class="lg w">手入力</b> 会計の自動分にPLの手入力欄の分を足す行　<b class="lg w">手入力</b> PLの手入力欄だけの行（会計に科目がない）。'
      +'「PLに手入力」はPLタブの入力欄の金額です（支出タブでは<b class="lg w">手入力</b>の行として並びます）。PLの金額＝PLタブの税込の数字。'+(ym<PL_START+'-10'?'この月はPLの期（2026年10月〜）より前なので、PLタブには出ません。':'')+'</div>';
    return h;
  }
  // 年間のタブ：月×勘定科目の表（10月〜翌9月）
  function spendYear(rows){
    if(SP_FY==null)SP_FY=pfOf(ymNow()); const M=pfMonths(SP_FY), cur=ymNow(), A={};
    const IT=rows.filter(r=>M.indexOf(r.ym)>=0).concat(...M.map(m=>spMan(m).map(r=>Object.assign({ym:m},r))));   // 会計＋PLの入力欄（手入力）
    IT.forEach(r=>{const a=(A[r.cat]=A[r.cat]||{});const x=(a[r.ym]=a[r.ym]||{all:0,card:0,cash:0,man:0});x.all+=r.amount;x[r.src==="man"?"man":r.type==="card_pay"?"card":"cash"]+=r.amount;});
    const cell=(c,m,k)=>(A[c]&&A[c][m]&&A[c][m][k])||0, ct={}; Object.keys(A).forEach(c=>ct[c]=M.reduce((s,m)=>s+cell(c,m,"all"),0));
    const cats=spSort(Object.keys(A),ct), colTot=(m,k)=>cats.reduce((s,c)=>s+cell(c,m,k),0), gt=k=>M.reduce((s,m)=>s+colTot(m,k),0);
    let h='<div class="fn-bar">'+pfSel("spFy",SP_FY)+'</div><div class="fn-tw"><table class="fn-t fn-m"><thead><tr><th>勘定科目</th>'+M.map(m=>'<th class="'+(m===cur?'now':'')+'">'+(+m.slice(5))+'月</th>').join('')+'<th>合計</th></tr></thead><tbody>';
    if(!cats.length)h+='<tr><td colspan="14" class="fn-empty">この期間の支出はまだありません</td></tr>';
    const SC={};IT.forEach(r=>{(SC[r.cat]=SC[r.cat]||{})[r.src||"acct"]=1;});
    cats.forEach(c=>{h+='<tr><th>'+esc(c)+' '+(SC[c].acct?SRC_B.acct:'')+(SC[c].man?SRC_B.man:'')+'</th>'+M.map(m=>'<td>'+(cell(c,m,"all")?num(cell(c,m,"all")):'')+'</td>').join('')+'<td class="b">'+(ct[c]?num(ct[c]):'')+'</td></tr>';});
    h+='<tr class="tot"><th>支出合計</th>'+M.map(m=>'<td>'+num(colTot(m,"all"))+'</td>').join('')+'<td class="b">'+num(gt("all"))+'</td></tr>'
      +'<tr class="sub"><th>うちカード</th>'+M.map(m=>'<td>'+(colTot(m,"card")?num(colTot(m,"card")):'')+'</td>').join('')+'<td>'+num(gt("card"))+'</td></tr>'
      +'<tr class="sub"><th>うち現金（出納帳）</th>'+M.map(m=>'<td>'+(colTot(m,"cash")?num(colTot(m,"cash")):'')+'</td>').join('')+'<td>'+num(gt("cash"))+'</td></tr>'
      +'<tr class="sub"><th>うちPLの入力欄（手入力）</th>'+M.map(m=>'<td>'+(colTot(m,"man")?num(colTot(m,"man")):'')+'</td>').join('')+'<td>'+num(gt("man"))+'</td></tr>';
    return h+'</tbody></table></div>';
  }
  // ===== 支出タブ（作り直し・オーナー 2026-12-25「別案 超絶見にくい使いずらい」→ 精算ページの形の案を見て「支出タブ変わってない」）=====
  //   タブは「サマリ」（月が横・当月は黄色・会計タブ（自動）／PLの手入力に分けて科目を並べる・最後にPLとの照合1行）と「月次明細」（◀月▶、科目の小計の下に1件ずつ、内訳はその場で書ける）。
  //   税込・税別の両方（オーナー 2026-12-25「どちらも表記して」）：大きい数字＝税込、下の小さい数字＝税別（PLと同じ。税別＝÷1.1、消費税のかからない科目は同額）。
  //   数字の出どころ・計算は前の画面と同じ（spItems・spMan・spPL・spendRecon をそのまま使う）。前の画面に戻すときは SP_V2=false。
  const SP_V2=true;
  let SP_MODE="s";
  const spBase=a=>{a=String(a||"");const i=a.indexOf("/");return i>0?a.slice(0,i):a;};
  const spLbl=a=>{a=String(a||"");const i=a.indexOf("/");return i>0?a.slice(0,i)+'（'+a.slice(i+1)+'）':a;};
  const spEx=(a,v)=>!v?0:(TAX_FREE.has(spBase(a))?v:Math.round(v/(1+TAX)));
  const spN=v=>v?num(v):'–';
  const spNX=(v,e,cls)=>'<td class="n'+(cls?' '+cls:'')+'">'+spN(v)+(v?'<div class="tx">税別 '+num(e)+'</div>':'')+'</td>';
  function renderSpend2(){
    const body=$("finSpend"), rows=SP_ROWS||[], cur=ymNow();
    const yms=[...new Set(rows.map(r=>r.ym).concat([cur,addYm(cur,1)]).concat(((SP_PL&&SP_PL.manRows)||[]).filter(r=>r.amount!=null&&r.ym<=cur).map(r=>r.ym)))].sort();
    if(!SP_TAB||SP_TAB==="year"||yms.indexOf(SP_TAB)<0)SP_TAB=cur;
    const i=yms.indexOf(SP_TAB), ymL=m=>(+m.slice(0,4))+'年'+(+m.slice(5))+'月';
    let h='<div class="sv-top"><div><b>支出</b><small>PLの費用と同じ数字（会計タブ・車両リスト・OTA手数料・PLの手入力）　円・大きい数字＝税込／下の小さい数字＝税別</small></div><div class="sv-ctl">'
      +(SP_MODE==="m"?'<button class="btn sv-mv" data-d="-1"'+(i<=0?' disabled':'')+'>◀</button><span class="sv-ym">'+ymL(SP_TAB)+(SP_TAB>cur?'（予定）':'')+'</span><button class="btn sv-mv" data-d="1"'+(i>=yms.length-1?' disabled':'')+'>▶</button>':pfSel("spFy",SP_FY==null?(SP_FY=pfOf(cur)):SP_FY))
      +'<button class="btn" id="svCsv">CSV</button><button class="btn" id="svPdf">PDF（印刷）</button><button class="btn" id="spReload" title="最新に更新">🔄</button></div></div>'
      +'<div class="sv-seg"><button class="'+(SP_MODE==="s"?'on':'')+'" data-m="s">サマリ</button><button class="'+(SP_MODE==="m"?'on':'')+'" data-m="m">月次明細</button></div>';
    // 月のタブ（オーナー 2026-12-25「月次明細がなぜ12月しかない」）：支出のある月をすべて一列に並べ、押せばその月に切り替わる（iPhoneでは折り返して全部見える）
    if(SP_MODE==="m")h+='<div class="sv-mt">'+yms.map((m,j)=>'<button class="'+(m===SP_TAB?'on':'')+'" data-ym="'+m+'">'+(j===0||m.slice(5)==="01"?(+m.slice(0,4))+'年':'')+(+m.slice(5))+'月'+(m>cur?'（予定）':'')+'</button>').join('')+'</div>';
    h+=SP_MODE==="m"?spendMonth2(rows,SP_TAB):spendSum2(rows);
    body.innerHTML=h;
    body.querySelectorAll(".sv-mt button").forEach(b=>b.onclick=()=>{SP_TAB=b.dataset.ym;renderSpend();});
    body.querySelectorAll(".sv-seg button").forEach(b=>b.onclick=()=>{SP_MODE=b.dataset.m;renderSpend();});
    body.querySelectorAll(".sv-mv").forEach(b=>b.onclick=()=>{const j=i+(+b.dataset.d);if(yms[j]){SP_TAB=yms[j];renderSpend();}});
    body.querySelectorAll(".sv-go").forEach(b=>b.onclick=()=>{SP_TAB=b.dataset.ym;SP_MODE="m";renderSpend();});
    const spGoF=()=>{const f=$("svF");if(f)f.scrollIntoView({behavior:"smooth",block:"start"});};
    body.querySelectorAll(".sv-pick").forEach(c=>c.onclick=()=>{const k=c.dataset.k,m=c.dataset.m||"";if(SP_F.k===k&&SP_F.m===m)SP_F={m:"",k:""};else{SP_F={m,k};}renderSpend();if(SP_F.k)spGoF();});
    const fm=$("svFm"),fk=$("svFk"),fx=$("svFx"); if(fm)fm.onchange=()=>{SP_F.m=fm.value;renderSpend();}; if(fk)fk.onchange=()=>{SP_F.k=fk.value;renderSpend();}; if(fx)fx.onclick=()=>{SP_F={m:"",k:""};renderSpend();};
    body.querySelectorAll(".sv-bk").forEach(b=>b.onclick=()=>bkOpen(b.dataset.ym,b.dataset.ac,SP_PL,renderSpend));
    body.querySelectorAll(".sv-it").forEach(b=>b.onclick=ev=>{ev.stopPropagation();itkOpen(b.dataset.ac,SP_MODE==="m"?pfOf(SP_TAB):SP_FY,SP_PL,async()=>{SP_PL=await loadPL();renderSpend();},b.dataset.ym,b.dataset.add);});
    $("spReload").onclick=showSpend; $("svPdf").onclick=()=>window.print();
    $("svCsv").onclick=()=>{const t=body.querySelector("table.sv-t");if(!t)return;
      const q=v=>'"'+String(v).replace(/"/g,'""')+'"', lines=[...t.rows].filter(r=>r.offsetParent!==null||true).map(r=>[...r.cells].flatMap(c=>{const x=c.querySelector(".tx"),big=[...c.querySelectorAll("button")].reduce((t,b)=>t.replace(b.innerText,""),x?c.innerText.replace(x.innerText,""):c.innerText).replace(/\s+/g," ").trim();return c.classList.contains("n")?[big,x?x.innerText.replace(/[^\d,-]/g,""):""]:[big];}).map(q).join(","));
      const b=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv"}), a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="takamatsu_spend_"+(SP_MODE==="m"?SP_TAB:"summary_"+SP_FY)+".csv";a.click();};
    const fy=$("spFy"); if(fy)fy.onchange=e=>{SP_FY=+e.target.value;renderSpend();};
  }
  // ===== 支出＝PLの費用そのもの（オーナー 2026-12-25「支出のサマリタブの支出合計 PLの支出合計とあってないとおかしい」）=====
  //   plMonth（PLの計算）をそのまま呼び、PLの行ごとの金額を「会計タブ（自動）」「車両リスト・OTAなど（自動）」「PLの手入力」に分けて並べる。
  //   支出合計＝PLの支出合計（売上原価＋販管費合計）。税込・税別もPLの値（plTax）をそのまま使い、行の中で分けた時の端数は一番大きい部分に寄せて、合計が1円まで合うようにする。
  // 業務委託費は1つのまとまりに（オーナー 2026-12-25 保険料のHDM分を「業務委託料に回して 70とは別に」→「変わってない」）：外部（手入力）のすぐ下に HDM保険料分（自動）
  //   業務委託費＝親（合計）、その下に 外部・保険・足した項目 が子の行（オーナー 2026-12-26）。足した項目は金額がまだ無くても行を出す
  const ITK_CO="株式会社Global Lines", itkCo=l=>l+'<span class="itk-co">（'+ITK_CO+'）</span>';   // 請求元（オーナー 2026-12-26「業務委託　がグローバルラインズ社からとわからない」）。表記は請求書のとおり
  const spGl=(g,lb)=>g==="itaku"?itkCo("業務委託費"):lb;
  const SP_GRP=[["acct","会計タブ（自動）"],["veh","車両リスト・OTAなど（自動）"],["itaku","業務委託費（"+ITK_CO+"）"],["man","PLの手入力"]];
  const spKind=(g,a)=>g==="itaku"?(a==="業務委託費（HDM保険料分）"?"veh":"man"):g;
  const spKeys=(g,K)=>g==="itaku"?PL.map(p=>p[0]).filter(a=>isItk(a)&&(K.indexOf(a)>=0||itkOf(a))):K;
  const itkTag=a=>a==="業務委託費（HDM保険料分）"?'<span class="sv-tg">自動</span>':'<span class="sv-tg m">手入力</span>';
  function spModel(rows,ym){
    const D=SP_PL; if(!D)return null;
    const P=plMonth(D,ym), vc=vehCost(D.V,ym), fee=Math.round(D.fee[ym]||0), G={acct:{},veh:{},itaku:{},man:{}};
    const items=rows.filter(r=>r.ym===ym).map(r=>Object.assign({pl:spPL(r.cat)},r));
    if(ym<PL_START+'-10'){   // PLの期（2026年10月〜）より前：PLタブに出ない月なので、会計タブの分だけ（車両リスト・OTAの自動分は入れない）
      items.forEach(r=>{const x=(G.acct[r.pl]=G.acct[r.pl]||{v:0,i:0,e:0});x.v+=r.amount;x.i+=r.amount;});Object.keys(G.acct).forEach(a=>G.acct[a].e=spEx(a,G.acct[a].v));
      const sm=(g,f)=>Object.keys(G[g]).reduce((t,a)=>t+G[g][a][f],0);
      return {P,vc,fee,G,items,sum:sm,T:{i:sm("acct","i"),e:sm("acct","e")},ok:true,pre:true};}
    PL.forEach(([a,k,x])=>{if(k==="calc"||a==="売上高")return;
      const v=P.o[a]||0; if(!v&&!items.some(r=>r.pl===a))return;
      const ot=k==="veh"?Math.round(vc[x]||0):a==="支払手数料"?fee:k==="adop"?v:0;
      const ac=(k==="mix"||k==="acc"||k==="mnt"||k==="veh"||a==="支払手数料")?(P.auto[a]||0)-ot:0, mn=v-ac-ot;
      const tf=TAX_FREE.has(a), f=p=>tf?p:Math.round(p/(1+TAX));
      const mx=MAN_EX.has(a), parts={acct:{v:ac,i:ac,e:f(ac)},veh:{v:ot,i:a==="リース料"?Math.round(ot*(1+TAX)):ot,e:a==="リース料"?ot:f(ot)},man:{v:mn,i:mx?Math.round(mn*(1+TAX)):mn,e:mx?mn:f(mn)}};   // 業務委託費（外部）の手入力は税別で入っている（PLの plTax と同じ）
      const ks=Object.keys(parts).filter(g=>parts[g].v);
      if(ks.length){const big=ks.sort((p,q)=>Math.abs(parts[q].v)-Math.abs(parts[p].v))[0];
        parts[big].i+=(P.inc[a]||0)-ks.reduce((t,g)=>t+parts[g].i,0); parts[big].e+=(P.ex[a]||0)-ks.reduce((t,g)=>t+parts[g].e,0);}
      ks.forEach(g=>{G[isItk(a)&&g!=="acct"?"itaku":g][a]={v:parts[g].v,i:parts[g].i,e:parts[g].e};});
      if(!ks.length&&items.some(r=>r.pl===a))G.acct[a]={v:0,i:0,e:0};});
    const sum=(g,f)=>Object.keys(G[g]).reduce((t,a)=>t+G[g][a][f],0);
    const T={i:P.inc._cost||0,e:P.ex._cost||0}, S={i:SP_GRP.reduce((t,[g])=>t+sum(g,"i"),0),e:SP_GRP.reduce((t,[g])=>t+sum(g,"e"),0)};
    return {P,vc,fee,G,items,sum,T,ok:S.i===T.i&&S.e===T.e&&items.reduce((t,r)=>t+r.amount,0)===sum("acct","v")};
  }
  const spOrd=g=>Object.keys(g).sort((a,b)=>Math.abs(g[b].i)-Math.abs(g[a].i));
  // 車両リスト：車ごとのリース料・保険料（vehCost と同じ数え方。合計が vehCost と違えば⚠を出す）
  function vehCostRows(V,ym){const out=[];const k0=Object.keys(V.K).sort()[0];if(!k0||ym<k0)return out;
    fleetOf(V,ym).forEach(v=>{const a=isAct(V,ym,v.code),f=a?null:firstAct(V,v.code),got=a||(f&&f<=ym),ls=got?leaseAt(v,ym):0,ins=(isHDM(v)?insOn(v,ym,got):a)?costParts(v).ins:0;if(ls||ins)out.push({code:v.code,name:v.name||"",plate:v.plate_no||"",chassis:String(v.chassis_no||"").trim(),lease:ls,ins,act:a,hdm:isHDM(v)});});return out;}
  // 保険料の車ごと（オーナー 2026-12-26「保険の台数と車両リストの台数があってない　ブランクの場合は同じブランクで台数合わせる」）：
  // 車両リストと同じ車（fleetOf＝配車表に出ている車）を全部出す。PLに入れない車（保険料の記録なし・未稼働・保険の期間外）は金額を空欄（–）にして理由を書く。金額は推測で入れない・PLの額は変えない
  function vehInsRows(V,ym,hdm){const k0=Object.keys(V.K).sort()[0];if(!k0||ym<k0)return [];
    return fleetOf(V,ym).filter(v=>isHDM(v)===hdm).map(v=>{const a=isAct(V,ym,v.code),f=a?null:firstAct(V,v.code),got=a||(f&&f<=ym),reg=costParts(v).ins,on=hdm?insOn(v,ym,got):a,
      why=!reg?'保険料の記録なし（車両リストも空欄）':on?'':hdm?'保険の期間外（'+(String(v.insurance_start||'').slice(0,10)||'開始日なし')+'〜'+(String(v.insurance_end||'').slice(0,10)||'')+'）':'未稼働のためPLの保険料に入れていません（車両リストの月額 '+num(reg)+'）';
      return {code:v.code,name:v.name||"",plate:v.plate_no||"",chassis:String(v.chassis_no||"").trim(),ins:on?reg:0,reg,act:a,why};})
      .sort((p,q)=>String(p.name).localeCompare(String(q.name),"ja")||String(p.plate).localeCompare(String(q.plate)));}
  // 科目の見出し（月次明細の小計行・サマリの絞り込みで共通）
  function spSubLbl(g,a,X){const kd=spKind(g,a);if(kd==="acct")return a+'　'+X.items.filter(r=>r.pl===a).length+'件';return g==="itaku"?itkFull(a)+(kd==="veh"?'　〔自動〕':''):a;}
  // 科目の中身（1件ずつ）：会計＝1件ずつ／リース料・保険料・HDM保険料分＝車ごと／手数料＝ブランドごと／広告運用＝計算式／手入力＝入力と内訳
  function spItemRows(X,g,a,ym){
    const m=+ym.slice(5), c=X.G[g][a], kd=spKind(g,a), out=[], R=(d,w,pm,pay,src,i,e,cls)=>out.push({d,w,pm,pay,src,i,e,cls});
    const mi=(a,v)=>MAN_EX.has(a)?Math.round(v*(1+TAX)):v, me=(a,v)=>MAN_EX.has(a)?v:spEx(a,v);
    if(kd==="acct"){X.items.filter(r=>r.pl===a).sort((p,q)=>p.date<q.date?-1:p.date>q.date?1:0).forEach(r=>{const pay=r.type==="card_pay"?'カード':'現金',oc=r.orig!==a?'（会計の科目：'+esc(r.orig)+(r.auto?'、内容から'+esc(r.cat)+'と判定':'')+'）':'';
        R((+r.date.slice(5,7))+'/'+(+r.date.slice(8,10)),esc(r.what||'（内容未入力）')+'<span class="sv-oc">'+oc+'</span>',esc(r.payee||'—')+'・会計・'+pay,esc(r.payee||'—'),'<span class="sv-tg">会計</span> '+pay,r.amount,spEx(a,r.amount));});}
    else if(kd==="veh"){
      if(a==="保険料"||a==="業務委託費（HDM保険料分）"){const L=vehInsRows(SP_PL.V,ym,a!=="保険料"), tot=L.reduce((t,r)=>t+r.ins,0), nb=L.filter(r=>!r.ins).length;
        R(m+'月分','<b>'+L.length+'台</b>（車両リストの'+(a==="保険料"?'BUDDICA':'HANDYMAN')+'の台数と同じ）'+(nb?'・うち金額が空欄 '+nb+'台':''),'車両リスト','—','<span class="sv-tg">自動</span> 車両リスト',0,0);
        L.forEach(r=>R(m+'月分','<b>'+esc(r.name||'（車名なし）')+(r.plate?' '+esc(r.plate):'')+'</b>'+(a!=="保険料"&&!r.act?'（未稼働）':'')+'<span class="sv-ch">'+(r.chassis?'車体番号 '+esc(r.chassis):'<span class="red">車体番号の記録なし</span>')+'</span>'+(r.why?'<span class="sv-ch'+(r.reg?'':' red')+'">'+esc(r.why)+'</span>':''),'車両リスト',a===ITK_FIX[2]?ITK_CO:'—','<span class="sv-tg">自動</span> 車両リスト',r.ins,r.ins));
        if(c&&Math.round(tot)!==c.v)R('','<span class="red">⚠ 車ごとの合計 '+num(tot)+' がPLの額と違います</span>','','','',0,0);}
      else if(a==="リース料"){const L=vehCostRows(SP_PL.V,ym).filter(r=>a==="リース料"?r.lease:(r.ins&&(a==="保険料"?!r.hdm:r.hdm))), tot=L.reduce((t,r)=>t+(a==="リース料"?r.lease:r.ins),0);
        // 車ごとの表示（オーナー 2026-12-25「車体番号と車名」）：車名＋ナンバーを大きく、その下に車体番号（bt_vehicles.chassis_no、無ければ specs.shatai_no）。管理用の番号は出さない。並びは車名→ナンバー
        L.sort((p,q)=>String(p.name).localeCompare(String(q.name),"ja")||String(p.plate).localeCompare(String(q.plate))).forEach(r=>{const v=a==="リース料"?r.lease:r.ins;
          R(m+'月分','<b>'+esc(r.name||'（車名なし）')+(r.plate?' '+esc(r.plate):'')+'</b>'+((a==="リース料"||a==="業務委託費（HDM保険料分）")&&!r.act?'（未稼働）':'')+'<span class="sv-ch">'+(r.chassis?'車体番号 '+esc(r.chassis):'<span class="red">車体番号の記録なし</span>')+'</span>','車両リスト',a===ITK_FIX[2]?ITK_CO:'—','<span class="sv-tg">自動</span> 車両リスト',a==="リース料"?Math.round(v*(1+TAX)):v,v);});
        if(c&&Math.round(tot)!==c.v)R('','<span class="red">⚠ 車ごとの合計 '+num(tot)+' がPLの額と違います</span>','','','',0,0);}
      else if(a==="支払手数料"){const B=(SP_PL.feeB||{})[ym]||{};
        [["HANDYMAN",B.h,FEE_H],["BUDDICA",B.b,FEE_B],["OTA（ブランド別なし）",B.ota,FEE_H]].forEach(([n,rev,rt])=>{if(!rev)return;const v=Math.round(rev*rt);R(m+'月分',n+' の予約サイト経由の売上 '+num(rev)+' × '+Math.round(rt*100)+'%','OTA手数料','—','<span class="sv-tg">自動</span> OTA',v,Math.round(v/(1+TAX)));});}
      else if(a==="広告運用"&&c)R(m+'月分','広告宣伝費 '+num(X.P.o["広告宣伝費"]||0)+' × '+Math.round(AD_OP*100)+'%','広告運用','—','<span class="sv-tg">自動</span> 計算',c.v,c.e);}
    else{((SP_PL.manRows)||[]).filter(r=>r.ym===ym&&r.amount!=null&&+r.amount!==0&&spBase(r.account)===a).forEach(r=>{const L=Array.isArray(r.breakdown)?r.breakdown:[],amt=+r.amount||0,rest=amt-bkSum(L),btn=' <button class="sv-bk" data-ym="'+ym+'" data-ac="'+esc(r.account)+'">'+(L.length?'内訳を直す':'内訳を書く')+'</button>';
        if(isItk(a)){const Y=pfMonths(pfOf(ym)),j=Y.indexOf(ym),P=itkLines(SP_PL,a,Y).map(x=>({t:x.t,i:[x.i[j]],e:[x.e[j]]})).filter(x=>x.i[0]);(P.length?P:[{t:itkLbl(a),i:[mi(a,amt)],e:[me(a,amt)]}]).forEach(x=>R(m+'月分',esc(x.t),itkT(a)?ITK_T:'業務委託料',ITK_CO,'—',x.i[0],x.e[0]));return;}
        R(m+'月分','<b>'+esc(spLbl(r.account))+'</b>'+btn,'PLの手入力','—','<span class="sv-tg m">手入力</span> PL',mi(a,amt),me(a,amt));
        L.forEach(b=>R('','└ '+esc(b.t||'（内容なし）'),'内訳','–','<span class="sv-tg m">手入力</span> 内訳',mi(a,+b.a||0),me(a,+b.a||0)));
        if(L.length&&rest)R('','└ 内訳なし（PLの金額との差）','内訳','–','<span class="sv-tg m">手入力</span> 内訳',mi(a,rest),me(a,rest),'red');});}
    return out;
  }
  // サマリの絞り込み（オーナー 2026-12-25「科目選択したら対象が表示される方が見やすい」「対象月 対象科目ごとに」）：月・科目を選ぶ（どちらも「すべて」可）か、表のマス・科目名を押すと、その組み合わせの明細が表の下に出る。合計はPLの数字そのもの
  let SP_F={m:"",k:""};
  function spFilter(D,M){
    if(SP_F.k.indexOf("itaku|")===0&&!isItk(SP_F.k.slice(6)))SP_F={m:"",k:""};   // 名前を直した・消した項目の明細は閉じる
    const cur=ymNow(), keys=[]; SP_GRP.forEach(([g,lb])=>{const s={};D.forEach(d=>Object.keys(d.G[g]).forEach(a=>s[a]=(s[a]||0)+Math.abs(d.G[g][a].i)));spKeys(g,Object.keys(s).sort((p,q)=>s[q]-s[p])).forEach(a=>keys.push([g,a,lb]));});
    let h='<div class="sv-f" id="svF"><b>明細を見る</b><label>月 <select id="svFm"><option value="">すべて</option>'+M.map(m=>'<option value="'+m+'"'+(SP_F.m===m?' selected':'')+'>'+(+m.slice(0,4))+'年'+(+m.slice(5))+'月'+(m>cur?'（予定）':'')+'</option>').join('')+'</select></label>'
      +'<label>科目 <select id="svFk"><option value="">すべて</option>'+SP_GRP.map(([g,lb])=>{const ks=keys.filter(k=>k[0]===g);return ks.length?'<optgroup label="'+esc(lb)+'">'+ks.map(([g2,a])=>'<option value="'+esc(g2+'|'+a)+'"'+(SP_F.k===g2+'|'+a?' selected':'')+'>'+esc(g2==="itaku"?itkFull(a):a)+'</option>').join('')+'</optgroup>':'';}).join('')+'</select></label>'
      +(SP_F.m||SP_F.k?'<button class="btn" id="svFx">閉じる</button>':'')+'</div>';
    if(!SP_F.m&&!SP_F.k)return h+'<div class="sv-fh">表の金額のマスや科目名を押すか、上で月・科目を選ぶと、ここに明細が出ます。</div>';
    const ms=SP_F.m?D.filter(d=>d.m===SP_F.m):D.filter(d=>d.m<=cur), ks=SP_F.k?keys.filter(k=>k[0]+'|'+k[1]===SP_F.k):keys;
    let ti=0,te=0,n=0,b='';
    ms.forEach(d=>{const sub=ks.filter(([g,a])=>d.G[g][a]);if(!sub.length)return;
      const mi=sub.reduce((t,[g,a])=>t+d.G[g][a].i,0), me=sub.reduce((t,[g,a])=>t+d.G[g][a].e,0); ti+=mi;te+=me;
      if(ms.length>1)b+='<tr class="grp"><td colspan="2">'+(+d.m.slice(0,4))+'年'+(+d.m.slice(5))+'月</td><td class="h"></td><td class="h"></td>'+spNX(mi,me)+'</tr>';
      sub.forEach(([g,a])=>{const c=d.G[g][a];b+='<tr class="sg"><td colspan="2">'+esc(spSubLbl(g,a,d))+'</td><td class="h"></td><td class="h"></td>'+spNX(c.i,c.e)+'</tr>';
        spItemRows(d,g,a,d.m).forEach(r=>{n++;b+='<tr><td>'+r.d+'</td><td class="'+(r.cls||'')+'">'+r.w+'<span class="pm">'+r.pm+'</span></td><td class="h">'+r.pay+'</td><td class="h">'+r.src+'</td>'+spNX(r.i,r.e,r.cls||'')+'</tr>';});});});
    const ml=SP_F.m?(+SP_F.m.slice(5))+'月'+(SP_F.m>cur?'（予定）':''):'すべての月（今月まで）', ka=SP_F.k?SP_F.k.split('|').slice(1).join('|'):'', kl=!ka?'すべての科目':isItk(ka)&&SP_F.k.indexOf("itaku|")===0?itkFull(ka):ka;
    h+='<div class="sv-fs">'+esc(ml)+' × '+esc(kl)+'　<b>税込 '+num(ti)+'</b>　税別 '+num(te)+'</div>';
    if(!b)return h+'<div class="sv-fh">この組み合わせの支出はありません。'+(ka&&itkOf(ka)?'金額は、表の項目名の横の「直す」で入れられます。':'')+'</div>';
    return h+'<div class="fn-tw sv-tw"><table class="sv-t sv-d"><thead><tr><th>日付</th><th>内容</th><th class="h">支払先</th><th class="h">出どころ</th><th>金額</th></tr></thead><tbody>'+b+'</tbody></table></div>';
  }
  function spendSum2(rows){
    const cur=ymNow(), M=pfMonths(SP_FY).filter(m=>m<=addYm(cur,1));   // 今月＋翌月（予定）まで（オーナー 2026-12-26「翌月まで出して」）。期の合計は今月まで
    if(!M.length)return '<div class="fn-empty">この期間はまだ始まっていません。</div>';
    if(!SP_PL)return '<div class="fn-empty">PLの数字を読めませんでした'+(SP_PLERR?'：'+esc(SP_PLERR):'')+'。🔄で読み直してください。</div>';
    const D=M.map(m=>Object.assign({m},spModel(rows,m))), cc=m=>m===cur?'cur':m>cur?'pln':'', act=(t,v,j)=>M[j]<=cur?t+v:t;
    const line=(lbl,is,es,cls,key)=>{const ti=is.reduce(act,0),te=es.reduce(act,0),on=(m)=>key&&SP_F.k===key&&(!SP_F.m||SP_F.m===m)?' sv-on':'';
      if(!key)return '<tr class="'+(cls||'')+'"><td>'+lbl+'</td>'+is.map((v,j)=>spNX(v,es[j],cc(M[j]))).join('')+spNX(ti,te,'b')+'</tr>';
      return '<tr class="'+(cls||'')+' sv-k"><td class="sv-pick" data-k="'+esc(key)+'" data-m="" title="この科目の明細を出す">'+lbl+' <span class="sv-ar">'+(SP_F.k===key?'▾':'▸')+'</span></td>'+is.map((v,j)=>spNX(v,es[j],cc(M[j])+' sv-pick'+on(M[j])).replace('<td ','<td data-k="'+esc(key)+'" data-m="'+M[j]+'" title="この月・この科目の明細を出す" ')).join('')+spNX(ti,te,'b sv-pick'+(key&&SP_F.k===key&&!SP_F.m?' sv-on':'')).replace('<td ','<td data-k="'+esc(key)+'" data-m="" ')+'</tr>';};
    const prev=addYm(M[0],-1), PM=prev>=PL_START+'-10'?spModel(rows,prev):null;
    let h='<div class="fn-tw sv-tw"><table class="sv-t sv-s"><thead><tr><th>勘定科目</th>'+M.map(m=>'<th class="'+cc(m)+'"><a class="sv-go" data-ym="'+m+'" title="この月の明細を開く">'+(+m.slice(5))+'月</a>'+(m>cur?'<div class="tx">予定</div>':'')+'</th>').join('')+'<th>期の合計'+(M.some(m=>m>cur)&&M[0]<=cur?'<div class="tx">'+(+cur.slice(5))+'月まで</div>':'')+'</th></tr></thead><tbody>';
    h+=line('支出合計',D.map(d=>d.T.i),D.map(d=>d.T.e),'tt');
    h+='<tr class="s"><td>前月比</td>'+D.map((d,j)=>{const p=j?D[j-1].T.i:(PM?PM.T.i:0);return '<td class="n '+cc(d.m)+'">'+(p&&d.T.i&&d.m<=cur?((d.T.i/p-1)*100>=0?'+':'')+((d.T.i/p-1)*100).toFixed(1)+'%':'–')+'</td>';}).join('')+'<td class="n">–</td></tr>';
    SP_GRP.forEach(([g,lb])=>{const ks={};D.forEach(d=>Object.keys(d.G[g]).forEach(a=>ks[a]=(ks[a]||0)+Math.abs(d.G[g][a].i)));const K=spKeys(g,Object.keys(ks).sort((a,b)=>ks[b]-ks[a]));if(!K.length)return;
      h+=line(spGl(g,lb),D.map(d=>d.sum(g,"i")),D.map(d=>d.sum(g,"e")),'g');
      if(g==="itaku"){h=itkGo(h,"@all");const L=M.map(m=>m),gv=(a,b)=>D.map(d=>d.G[g][a]?d.G[g][a][b]:0),T=K.filter(itkT),st=b=>D.map((d,j)=>T.reduce((t,a)=>t+gv(a,b)[j],0));
        K.filter(a=>!itkT(a)).forEach(a=>{h+=line(esc(itkLbl(a))+itkBtns(a,"sv-it"),gv(a,"i"),gv(a,"e"),'s it2');h=itkGo(h,a);
          itkLines(SP_PL,a,L).forEach(x=>{h=itkGo(h+line('└ '+esc(x.t),x.i,x.e,'s it3'),a);});});
        if(T.length||ITK_ON)h=itkGo(h+line(ITK_T+(ITK_ON?itkBtns("@t","sv-it"):''),st("i"),st("e"),'s it2'),"@t");
        T.forEach(a=>{h=itkGo(h+line('└ '+esc(itkLbl(a))+(a===ITK_FIX[2]?' '+itkTag(a):''),gv(a,"i"),gv(a,"e"),'s it3'),"@t");});return;}
      K.forEach(a=>{h+=line(esc(a),D.map(d=>d.G[g][a]?d.G[g][a].i:0),D.map(d=>d.G[g][a]?d.G[g][a].e:0),'s',g+'|'+a);});});
    h+='<tr class="g"><td>PLとの照合</td>'+D.map(d=>{const ok=d.ok&&spendRecon(rows.filter(r=>r.ym===d.m),d.m).indexOf('sp-chk ok')>=0;return '<td class="n '+cc(d.m)+' '+(ok?'ok':'ng')+'">'+(ok?'✓ 一致':'⚠ 差あり')+'</td>';}).join('')+'<td></td></tr>';
    h+='</tbody></table></div>'+spFilter(D,M);
    return h+'<div class="fn-note">・支出合計＝PLの支出合計（売上原価＋販管費合計）と同じ数字です。PLの計算をそのまま使い、PLの行を「会計タブ（自動）」「車両リスト・OTAなど（自動）」「業務委託費」「PLの手入力」に分けて並べています。業務委託費は、'+ITK_CO+'からの請求で、業務委託料と立替分の合計です。立替分の保険料は、車両リストから自動で入ります（HANDYMANの車の分、消費税なし）。<br>・翌月の列は「予定」です。今入っている分だけなので（予約サイトの手数料は今ある予約の分、会計タブの分は支払いが入ってから）、これから増えます。期の合計には入れていません。'+(M[0]<PL_START+'-10'?'':'')+'<br>・税込・税別はPLと同じです（税別＝税込÷1.1。リース料は車両リストの月額、業務委託料は税別の金額なので税込＝×1.1。給与手当・賞与・法定福利費・減価償却費・租税公課・保険料は同額）。<br>・科目名や金額のマスを押すと、その科目（マスならその月だけ）の明細が表の下に出ます。もう一度押すと閉じます。業務委託費の中の行は、押すと内訳の窓が出ます。月の見出しを押すと、その月の明細（月次明細）を開きます。</div>';
  }
  function spendMonth2(rows,ym){
    const m=+ym.slice(5);
    if(!SP_PL)return '<div class="fn-empty">PLの数字を読めませんでした'+(SP_PLERR?'：'+esc(SP_PLERR):'')+'。🔄で読み直してください。</div>';
    const X=spModel(rows,ym), G=X.G, E='<td class="h"></td><td class="h"></td>', exOf=(a,v)=>spEx(a,v), mi=(a,v)=>MAN_EX.has(a)?Math.round(v*(1+TAX)):v, me=(a,v)=>MAN_EX.has(a)?v:spEx(a,v);
    const cnt=g=>g==="acct"?X.items.length:Object.keys(G[g]).length;
    let h='<div class="fn-tw sv-tw"><table class="sv-t sv-d"><thead><tr><th>日付</th><th>内容</th><th class="h">支払先</th><th class="h">出どころ</th><th>金額</th></tr></thead><tbody>';
    const spBtnless='', sg=(a,v,i,e,btn)=>'<tr class="sg"><td colspan="2">'+esc(a)+(btn||'')+'</td>'+E+spNX(i,e)+'</tr>';
    const row=(d,w,pm,pay,src,i,e,cls)=>'<tr><td>'+d+'</td><td class="'+(cls||'')+'">'+w+'<span class="pm">'+pm+'</span></td><td class="h">'+pay+'</td><td class="h">'+src+'</td>'+spNX(i,e,cls||'')+'</tr>';
    SP_GRP.forEach(([g,lb])=>{const K=spKeys(g,spOrd(G[g]));if(!K.length)return;
      h+='<tr class="grp"><td colspan="2">'+spGl(g,lb)+'　'+(g==="acct"?X.items.length+'件':g==="itaku"?'':K.length+'科目')+'</td>'+E+spNX(X.sum(g,"i"),X.sum(g,"e"))+'</tr>';if(g==="itaku")h=itkGo(h,"@all",ym);
      K.forEach(a=>{const c=G[g][a]||{v:0,i:0,e:0};const go=x=>g==="itaku"?itkGo(x,itkT(a)?"@t":a,ym):x;h+=go(sg(spSubLbl(g,a,X),c.v,c.i,c.e,spBtnless));h+=spItemRows(X,g,a,ym).map(r=>go(row(r.d,r.w,r.pm,r.pay,r.src,r.i,r.e,r.cls))).join('');});});
    h+='<tr class="tt"><td colspan="2">'+(X.pre?'支出合計（会計タブの分）':'支出合計（＝PLの支出合計）')+'</td>'+E+spNX(X.T.i,X.T.e)+'</tr></tbody></table></div>';
    if(X.pre)return h+'<div class="fn-note">・この月はPLの期（2026年10月〜）より前で、PLタブに出ない月なので、会計タブ（現金の出金・カード）の分だけを並べています（車両リストのリース料・保険料、OTA手数料は入れていません）。</div>';
    const rc=spendRecon(rows.filter(r=>r.ym===ym),ym), ok=X.ok&&rc.indexOf('sp-chk ok')>=0;
    h+='<div class="sv-rc '+(ok?'ok':'ng')+'">PLとの照合（'+m+'月）：'+(ok?'✓ 一致（支出合計・会計タブの分・PLの手入力の分とも、PLタブの数字と同じ）':'⚠ 差があります')+'</div><details class="sv-rcd"'+(ok?'':' open')+'><summary>PLとの照合の中身</summary>'+rc+'</details>';
    return h+'<div class="fn-note">・科目の小計と支出合計はPLの数字そのものです（税込・税別とも）。1件ずつの税別は、その1件を÷1.1した額なので、足すと小計と1円ほど違うことがあります。<br>・内訳は「内訳を書く」で、内容・金額を何行でも書けます（PLの金額は変わりません）。<br>・会計タブの分は業務APPの会計タブ（現金の出金・カード）の全件、車両リストの分は車ごとの月額（リースは税別）、OTA手数料は予約サイト経由の売上×率です。</div>';
  }
  document.addEventListener("click",ev=>{const a=ev.target.closest&&ev.target.closest(".sp-jump");if(!a)return;ev.preventDefault();const d=document.getElementById("sp-"+a.dataset.c);if(d){d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"});}});

  // ===== ④ PL =====
  // 行：[科目, 種類, 会計の科目]。種類 auto＝自動のみ（手入力なし）／mix＝会計・カードの集計＋手入力／man＝手入力のみ（空欄＝未入力）／calc＝計算行
  //   リースは②の車両リストの数字（未稼働も含む全車・初稼働月から）、保険はその月の稼働車。
  //   車検・点検は実費（オーナー指示 2026-12-23「実費で入力される仕組みにして 一旦全て削除 APPから取得できる仕組みを」）。車両マスタの車検予算・点検予算は PL に使わない
  //   3行の分け方（オーナー指示 2026-12-23「重複しないように 整備 点検 車検」「自動入力」「自動検知する前提で」）：
  //   入力は APP の会計タブだけ（オーナー指示 2026-12-23「は？ 会計タブだろ？」）。配車表の実績金額は PL に使わない
  //     車検＝会計の科目「車検費」＋車両整備費・修理費のうち内容・メモに「車検」がある支払い（自動検知）
  //     点検＝会計の科目「点検費」＋車両整備費・修理費のうち内容に「半年点検」「12ヶ月点検」「法定点検」等がある支払い（自動検知）
  //     整備費用＝会計の車両整備費・修理費から、上で車検・点検と見分けた分を除いたもの（手入力なし）
  //   領収書の科目は APP の会計（出納帳・カード）から自動で入る。PL の手入力欄はそのまま残す（オーナー 2026-12-23「PLから直接入力する場所は変えるな」）
  //   手入力が入っている科目（通信費・地代家賃・水道光熱費・広告宣伝費・給与手当）は mix のまま。同じ月に会計と手入力の両方がある時は照合欄に⚠️
  const PL=[
    ["売上高","auto"],["売上原価","man"],["粗利","calc"],
    ["給与手当","mix",["給与手当"]],["賞与","man"],["賞与引当金繰入額","man"],["業務委託費（内部）","man"],["業務委託費（外部）","man"],["業務委託費（HDM保険料分）","veh","insH"],
    ["法定福利費","man"],["福利厚生費","man"],["外注費","mix",["外注費"]],["旅費交通費","mix",["旅費交通費"]],["調査費","man"],["通信費","mix",["通信費"]],
    ["交際費","man"],["会議費","man"],["減価償却費","man"],["地代家賃","mix",["駐車場代"]],["水道光熱費","mix",["水道光熱費"]],["広告宣伝費","mix",["広告宣伝費"]],
    ["消耗品費","mix",["消耗品費"]],["燃料費","mix",["燃料費"]],["支払手数料","auto",["支払手数料"]],["広告運用","adop"],["租税公課","mix",["租税公課"]],["諸会費","man"],["新聞図書費","man"],["教育研修費","man"],
    ["リース料","veh","lease"],["保険料","veh","insB",["保険料"]],["車検","mnt","shaken",["車検費"]],["点検","mnt","tenken",["点検費"]],
    ["整備費用","mix",["車両整備費","修理費"]],["雑費","mix",["雑費","その他"]],
    ["販管費合計","calc"],["営業利益","calc"]];
  const PL_FIXED=new Set(["給与手当","賞与","賞与引当金繰入額","業務委託費（内部）","業務委託費（外部）",
    "法定福利費","福利厚生費","通信費","減価償却費","地代家賃","租税公課","諸会費","新聞図書費","リース料","保険料","業務委託費（HDM保険料分）"]);
  // 業務委託費の足した項目（オーナー 2026-12-26「保険と別の項目を追加できるように」「業務委託という大テーマに　保険　や別項目　紐づける」）：
  //   名前と消費税の扱い＝bt_pl_items、月ごとの金額＝bt_pl_manual（科目「業務委託費（項目名）」）。読み込むたびに PL の並び（HDM保険料分のすぐ下）と税の扱いに組み込む＝合計・PL・支出・照合は同じ計算を通る
  const ITK_FIX=["業務委託費（内部）","業務委託費（外部）","業務委託費（HDM保険料分）"], ITK=[];   // ITK＝足した項目 [{id,name,account,tax}]
  const itkMan=a=>isItk(a)&&a!==ITK_FIX[2];   // 手で入れる項目（内部・外部・足した項目）。保険（HDM保険料分）は自動
  const itkOf=a=>ITK.find(x=>x.account===a), isItk=a=>ITK_FIX.indexOf(a)>=0||!!itkOf(a);
  const itkLbl=a=>a===ITK_FIX[2]?"保険料":a===ITK_FIX[1]?"業務委託料":a===ITK_FIX[0]?"業務委託料（内部）":a.replace(/^業務委託費（(.*)）$/,"$1");
  // 請求書と同じ2段（オーナー 2026-12-26「先方は　業務委託　や　立替分（保険料など　の内訳も見たい」）：業務委託料＝外部（内訳は bt_pl_manual.breakdown の行）／立替分＝保険料（自動）＋足した項目（bt_pl_items）
  const ITK_T="立替分", itkT=a=>a===ITK_FIX[2]||!!itkOf(a), itkFull=a=>(itkT(a)?ITK_T+"：":"")+itkLbl(a);
  // 業務委託費の行はどこを押しても内訳の窓（オーナー 2026-12-26「立替分を押しても詳細がポップで出ない」）。最後の <tr に印を付ける
  const itkGo=(h,ac,ym)=>{const i=h.lastIndexOf("<tr");return i<0?h:h.slice(0,i)+'<tr data-itk="'+esc(ac)+'"'+(ym?' data-ym="'+ym+'"':'')+' title="押すと内訳が出ます"'+h.slice(i+3);};
  document.addEventListener("click",ev=>{const t=ev.target;if(!t.closest||t.closest("button,select,input,a,option"))return;const tr=t.closest("#finSpend tr[data-itk],#finPL tr[data-itk]"),td=t.closest("td,th");if(!tr||!td)return;
    const sp=!!tr.closest("#finSpend"), fy=!sp?PL_FY:SP_MODE==="m"?pfOf(SP_TAB):SP_FY, D=sp?SP_PL:PLD; if(!D)return;
    const ym=tr.dataset.ym||(td.cellIndex>0?pfMonths(fy)[td.cellIndex-1]:""), head=ym&&(sp||td.cellIndex<=12)&&!(sp&&!tr.dataset.ym&&td===tr.lastElementChild);
    const ls=sp?async()=>{SP_PL=await loadPL();renderSpend();}:plAfter;
    (tr.dataset.itk==="@all"?itkAllOpen:itkOpen)(tr.dataset.itk,fy,D,ls,head?ym:"");});
  const plAfter=async()=>{PLD=await loadPL();const sx=scrollX,sy=scrollY,sl=(document.querySelector("#finPL .fn-tw")||{}).scrollLeft||0;renderPL();const tw=document.querySelector("#finPL .fn-tw");if(tw)tw.scrollLeft=sl;scrollTo(sx,sy);};
  const itkBtns=(ac,c)=>' <button class="'+c+'" data-ac="'+esc(ac)+'" data-add="1">＋ 項目を足す</button> <button class="'+c+'" data-ac="'+esc(ac)+'">直す</button>';
  // 業務委託料の内訳の行を、月ごとの税込・税別にする（表に出す用）。名前の行が1つも無ければ空
  const itkLines=(D,ac,M)=>{const L=itkRows(D,ac,M).filter(x=>Object.keys(x.a).length);if(!L.some(x=>x.k))return [];const mx=MAN_EX.has(ac);
    return L.map(x=>({t:x.t||"内容未記入",i:M.map(m=>{const v=x.a[m]||0;return mx?Math.round(v*(1+TAX)):v;}),e:M.map(m=>{const v=x.a[m]||0;return mx?v:Math.round(v/(1+TAX));})}));};
  const ITK_TAX={ex:"税別で入力",inc:"税込で入力",none:"消費税なし"};
  let ITK_ON=false;   // DB が項目に対応している（bt_fin_view が items を返す）時だけ「＋ 項目を足す」を出す
  function itkInstall(L){ITK_ON=Array.isArray(L);
    ITK.forEach(x=>{const i=PL.findIndex(p=>p[0]===x.account);if(i>=0)PL.splice(i,1);PL_FIXED.delete(x.account);MAN_EX.delete(x.account);TAX_FREE.delete(x.account);});
    ITK.length=0;(Array.isArray(L)?L:[]).forEach(x=>ITK.push(x));
    PL.splice(PL.findIndex(p=>p[0]==="業務委託費（HDM保険料分）")+1,0,...ITK.map(x=>[x.account,"man"]));
    ITK.forEach(x=>{PL_FIXED.add(x.account);if(x.tax==="ex")MAN_EX.add(x.account);if(x.tax==="none")TAX_FREE.add(x.account);});
  }
  const PL_COST_GROUPS={fixed:"固定費",variable:"変動費"};
  // 費用区分の切替は全端末共通（オーナー指示 2026-11-27「PCが正解」）：bt_plan_scenario の id='shared' 行の data.costGroups に
  // 「既定と違う科目だけ」を持つ。旧の端末保存（localStorage bt_pl_cost_groups）は読まずに消す。書くのは切り替えた1科目だけ。
  const PL_COST_KEY="bt_pl_cost_groups";
  try{localStorage.removeItem(PL_COST_KEY);}catch(error){}
  const plCostOverrides=new Map();
  let costGroupsReady=false;
  const plainObject=value=>!!value&&typeof value==="object"&&!Array.isArray(value);
  async function loadCostGroups(){
    try{
      const {data:row,error}=await sb.from("bt_plan_scenario").select("data").eq("id","shared").maybeSingle();
      if(error)throw error;
      const groups=row&&plainObject(row.data)&&plainObject(row.data.costGroups)?row.data.costGroups:{};
      plCostOverrides.clear();
      for(const [account,group] of Object.entries(groups))if(group==="fixed"||group==="variable")plCostOverrides.set(account,group);
      costGroupsReady=true;
    }catch(error){costGroupsReady=false;}
  }
  // 1科目だけ書く：保存直前に行を読み直し、その科目だけ変えて、読んだ時と updated_at が同じ時だけ更新（ずれたら読み直す）
  async function saveCostGroup(account,group){
    if(!costGroupsReady)throw Error("not loaded");
    for(let attempt=0;attempt<5;attempt++){
      const {data:row,error:readError}=await sb.from("bt_plan_scenario").select("data,updated_at").eq("id","shared").maybeSingle();
      if(readError)throw readError;
      const data=row&&plainObject(row.data)?JSON.parse(JSON.stringify(row.data)):{version:2};
      const groups=plainObject(data.costGroups)?data.costGroups:{};
      if(group===(PL_FIXED.has(account)?"fixed":"variable"))delete groups[account];
      else groups[account]=group;
      if(Object.keys(groups).length)data.costGroups=groups;
      else delete data.costGroups;
      const result=row?
        await sb.from("bt_plan_scenario").update({data}).eq("id","shared").eq("updated_at",row.updated_at).select("updated_at"):
        await sb.from("bt_plan_scenario").insert({id:"shared",data}).select("updated_at");
      if(result.error){
        if(!row&&result.error.code==="23505")continue;
        throw result.error;
      }
      if(result.data&&result.data.length)return;
    }
    throw Error("conflict");
  }
  function plCostGroup(account,kind){
    if(kind==="calc"||account==="売上高")return "";
    return plCostOverrides.get(account)||(PL_FIXED.has(account)?"fixed":"variable");
  }
  function plCostSelect(account,group){
    const options=Object.entries(PL_COST_GROUPS).map(([key,label])=>
      '<option value="'+key+'"'+(key===group?' selected':'')+'>'+label+'</option>').join('');
    return '<select class="fn-cost-badge fn-cost-select '+group+'" data-cost-account="'+esc(account)
      +'" aria-label="'+esc(account)+'の費用区分">'+options+'</select>';
  }
  const plCostBadge=group=>'<span class="fn-cost-badge '+group+'">'+PL_COST_GROUPS[group]+'</span>';
  // 会計・カードは全科目を PL に入れる（オーナー指示 2026-11-20「カードコストがPL内に全て格納するのが前提。科目で例外があれば別枠で表示し解消確認できるように」）
  //   科目→PL行の割当は下の PL 定義から作る。割当のない科目は雑費に入れ、PL の下の「会計・カードの照合」に例外として出す
  const CAT2PL={}; PL.forEach(([a,k,x,y])=>{if(k==="mix"||(k==="auto"&&a==="支払手数料"))(x||[]).forEach(c=>CAT2PL[c]=a);if(k==="acc")(x||[]).forEach(c=>CAT2PL[c]=a);if(k==="veh"||k==="mnt")(y||[]).forEach(c=>CAT2PL[c]=a);});
  const unmapped=D=>Object.keys(D.A).filter(c=>!CAT2PL[c]);
  const OVERLAP={"保険料":"保険料"};   // 車両リストの金額と同じ行に入る科目＝二重になっていないか確認する
  const OVERLAP_SRC={"保険料":"車両リストの保険料"};
  // 起算＝2026年10月（オーナー指示 2026-11-20「起算開始を 2026 10月から」）：PL は10月〜翌9月を1期として表示
  const PL_START=2026;
  const pfOf=ym=>Math.max(PL_START,+ym.slice(5)>=10?+ym.slice(0,4):+ym.slice(0,4)-1);
  const pfMonths=y=>{const a=[];for(let i=0;i<12;i++)a.push(addYm(y+'-10',i));return a;};
  function pfSel(id,y){const now=pfOf(ymNow());let o='';for(let k=PL_START;k<=now+1;k++)o+='<option value="'+k+'"'+(k===y?' selected':'')+'>'+k+'年10月〜'+(k+1)+'年9月</option>';return '<select class="fn-fy" id="'+id+'">'+o+'</select>';}
  // 給与枠（オーナー指示 2026-11-20「給与枠を追加できるように アルバイト 社員 本部 など」）：給与手当＝会計の給与手当＋各枠の合計。枠は bt_pl_manual の account「給与手当/<枠名>」
  const SAL="給与手当", SAL_DEF=["アルバイト","社員","本部"];
  // 枠のある科目：科目の値＝各枠の合計（給与手当は会計分も足す）。枠は account「科目/<枠名>」。売上高の追加枠（オーナー 2026-12-04「OTA手数料などに関連しない 他の数字とも関連しない 売上高の追加」「高松も同じに」）
  const FR={"給与手当":SAL_DEF,"売上高":[]};
  function frNames(D,a){const n=(FR[a]||[]).slice();(D.manRows||[]).forEach(r=>{const s=String(r.account||"");if(s.indexOf(a+"/")===0){const x=s.slice(a.length+1);if(x&&n.indexOf(x)<0)n.push(x);}});return n;}
  function salNames(D){const n=SAL_DEF.slice();(D.manRows||[]).forEach(r=>{const a=String(r.account||"");if(a.indexOf(SAL+"/")===0){const x=a.slice(SAL.length+1);if(x&&n.indexOf(x)<0)n.push(x);}});return n;}
  const FEE_H=0.18, FEE_B=0.16;   // OTA手数料：HANDYMAN 18%／BUDDICA 16%（cost-cpa.html と同じ・2026-10-26 オーナー指示）
  let PLD=null, PL_FY=null;
  async function loadPL(){
    const [mtg,split,cpa,d]=await Promise.all([rpc("bt_mtg_h2"),rpc("bt_ota_brand_split"),rpc("bt_cost_cpa"),view(),loadCostGroups()]);
    const acct=d.acct||[], V=vehOf(d), man=d.manual||[]; itkInstall(d.items);
    const SP={},FB={};(Array.isArray(split)?split:[]).forEach(r=>{const m=String(r.ym||"");if(/^\d{4}-\d{2}$/.test(m)){SP[m]=(+r.hdm_rev||0)*FEE_H+(+r.bud_rev||0)*FEE_B;FB[m]={h:+r.hdm_rev||0,b:+r.bud_rev||0};}});
    (Array.isArray(cpa)?cpa:[]).forEach(r=>{const m=String(r.ym||"");if(/^\d{4}-\d{2}$/.test(m)&&SP[m]==null){SP[m]=(+r.ota_rev||0)*FEE_H;FB[m]={ota:+r.ota_rev||0};}});   // FB＝支出タブの手数料の内訳用
    const MAN={}; man.forEach(r=>{if(r.amount!=null)MAN[r.id]=+r.amount;});
    // 会計のうち自動検知した車検・点検の支払い（bt_fin_view の acct_mx）：MXK[ym][kind]＝合計、MXC[ym][科目]＝その科目から外す額
    const MXK={},MXC={}; (d.acct_mx||[]).forEach(r=>{const m=String(r.ym||"").slice(0,7);if(!/^\d{4}-\d{2}$/.test(m))return;const k=r.kind==="shaken"?"shaken":"tenken",v=+r.amount||0,c=catOf(r.category);
      const a=(MXK[m]=MXK[m]||{shaken:0,tenken:0});a[k]+=v;const b=(MXC[m]=MXC[m]||{});b[c]=(b[c]||0)+v;});
    return {sales:(mtg&&mtg.data)||{},gen:mtg&&mtg.generated,fee:SP,feeB:FB,A:acctAgg(acct),V,MAN,MXK,MXC,manRows:man};
  }
  // 稼働フラグの記録が始まる前の月（開店前）は車両費を出さない。記録が終わった先の月は今の車で見込む
  // リース料＝未稼働の車も含めた全車（オーナー 2026-12-25「全て」）。ただし配車表で初めて稼働した月より前は、まだ来ていない車として数えない。
  // 保険料は今まで通り稼働車だけ（聞いたのはリース料だけ）
  function firstAct(V,code){const ks=Object.keys(V.K).sort();for(const k of ks){const m=V.K[k];if(m&&code in m&&m[code]!==false)return k;}return null;}
  // 保険料はブランドで分ける（オーナー 2026-12-25「保険料から HDM分を引けますか？ そして 業務委託料にその分を回して 70とは別に」「(消費税は)たしません」）：
  //   insB＝BUDDICAの稼働車→PLの保険料／insH＝HANDYMAN（brand='HDM'）の全車（オーナー 同日「HDM保険料は稼動未稼働で変えるな」・配車表で初めて稼働した月より前＝まだ来ていない車は数えない＝リース料と同じ）→PLの「業務委託費（HDM保険料分）」（消費税なし＝税込・税別同額）。ins は合計（数え方は今まで通り稼働車だけ）
  const isHDM=v=>String(v.brand||"").toUpperCase()==="HDM";
  // HDMの保険は配車表の稼働ではなく保険の期間で数える（オーナー 同日「HDM保険が毎月変わってるのか」：18台とも 2026-09-25/26 開始・2027-09 満期）。
  //   その月に保険の期間がかかっていれば入れる。開始日が空の車だけ、リース料と同じ数え方（初めて稼働した月から）
  const insOn=(v,ym,got)=>{const st=String(v.insurance_start||"").slice(0,10),en=String(v.insurance_end||"").slice(0,10);if(!/^\d{4}-\d{2}/.test(st))return !!got;return st.slice(0,7)<=ym&&(!/^\d{4}-\d{2}/.test(en)||en.slice(0,7)>=ym);};
  function vehCost(V,ym){const s={lease:0,ins:0,insB:0,insH:0};const k0=Object.keys(V.K).sort()[0];if(!k0||ym<k0)return s;fleetOf(V,ym).forEach(v=>{const a=isAct(V,ym,v.code),f=a?null:firstAct(V,v.code);const got=a||(f&&f<=ym);if(got)s.lease+=leaseAt(v,ym);const n=costParts(v).ins;if(a)s.ins+=n;if(isHDM(v)){if(insOn(v,ym,got))s.insH+=n;}else if(a)s.insB+=n;});return s;}
  // 1か月分の PL（行ごとの値）。サマリの「支出合計・損益」もここから出す（数字を別々に計算しない）
  const AD_OP=0.2;   // 広告運用の率（広告宣伝費に対して）
  function plMonth(D,ym){
    const o={}, auto={}, vc=vehCost(D.V,ym), mn=a=>D.MAN[ym+':'+a]; let used=0;
    const mxc=c=>(D.MXC&&D.MXC[ym]&&D.MXC[ym][c])||0;   // 車検・点検と見分けた分は、元の科目の行には入れない
    const ac=cs=>{const v=(cs||[]).reduce((s,c)=>s+((D.A[c]&&D.A[c][ym]&&D.A[c][ym].all)||0)-mxc(c),0);used+=v;return v;};
    PL.forEach(([a,k,x,y])=>{
      if(k==="auto"){o[a]=a==="売上高"?((D.sales[ym]&&D.sales[ym].tot_r)||0):Math.round(D.fee[ym]||0)+ac(x);auto[a]=o[a];
        if(FR[a])frNames(D,a).forEach(n=>{const v=mn(a+"/"+n)||0;o[a+"/"+n]=v;o[a]+=v;});}   // 売上高の追加枠：売上高にだけ足す。OTA手数料は予約の売上から別に出すので変わらない
      else if(k==="veh"){o[a]=Math.round(vc[x])+ac(y);auto[a]=o[a];}
      else if(k==="mnt"){ac(y);const cp=Math.round((D.MXK&&D.MXK[ym]&&D.MXK[ym][x])||0);o[a]=cp;auto[a]=o[a];used+=cp;}   // 車検・点検＝会計の車検・点検払い（科目＋自動検知）だけ
      else if(k==="acc"){o[a]=ac(x)+(a==="雑費"?ac(unmapped(D)):0);auto[a]=o[a];}   // 整備費用＝会計の車両整備費・修理費（車検・点検の分を除く）。手入力なし
      else if(k==="mix"){auto[a]=ac(x)+(a==="雑費"?ac(unmapped(D)):0);o[a]=auto[a]+(mn(a)||0);
        if(FR[a])frNames(D,a).forEach(n=>{const v=mn(a+"/"+n)||0;o[a+"/"+n]=v;o[a]+=v;});}
      else if(k==="man"){o[a]=mn(a)||0;if(FR[a])frNames(D,a).forEach(n=>{const v=mn(a+"/"+n)||0;o[a+"/"+n]=v;o[a]+=v;});}
      else if(k==="adop"){o[a]=Math.round((o["広告宣伝費"]||0)*AD_OP);auto[a]=o[a];}   // 広告運用＝広告宣伝費×20%（オーナー 2026-12-04「手数料にもう一段追加し 広告運用 として 広告費の20%を計上 各店」）
    });
    o["粗利"]=o["売上高"]-o["売上原価"];
    o["販管費合計"]=PL.filter(([a,k])=>k!=="calc"&&a!=="売上高"&&a!=="売上原価").reduce((s,[a])=>s+(o[a]||0),0);
    o["営業利益"]=o["粗利"]-o["販管費合計"];
    o._cost=o["売上原価"]+o["販管費合計"];   // 支出合計＝売上原価＋販管費合計
    const tx=plTax(o,vc);
    o._acctIn=used; o._acctAll=Object.keys(D.A).reduce((s,c)=>s+((D.A[c][ym]&&D.A[c][ym].all)||0),0);   // 照合：PL に入った会計額／会計・カードの合計（店舗支出と同じ）
    return {o,auto,inc:tx.inc,ex:tx.ex};
  }
  // 税込・税別（オーナー指示 2026-12-25「税別税込どちらも表記に」PL・PLサマリ・サマリ）：o は今までどおり（ほかの画面が使う）。表示用に inc＝税込・ex＝税別 を別に作る。消費税10%。
  //   元の金額の扱い：予約の売上（返却月・予約＋予約外）＝税込（店舗KPI画面「予約時点の確定金額(税込)」）／会計・カードの支払い＝税込（実際に払った額）／手入力＝税込として扱う（業務委託費（外部）だけは税別で入力＝税込×1.1）／
  //   リース料＝車両リストの月額は税別（×1.1で税込）／消費税のかからない科目（給与・賞与・法定福利費・減価償却費・租税公課・保険料）は税込＝税別。
  const TAX=0.1, TAX_FREE=new Set(["給与手当","賞与","賞与引当金繰入額","法定福利費","減価償却費","租税公課","保険料","業務委託費（HDM保険料分）"]);
  // 手入力を税別で入れている科目（オーナー 2026-12-25「業務委託70万円」→「税別」）：入力欄の値はそのまま（税別）、税込＝×1.1。家賃など他の手入力は税込のまま（同日 家賃33万＝「税込」）
  const MAN_EX=new Set(["業務委託費（外部）"]);
  function plTax(o,vc){
    const inc={}, ex={};
    Object.keys(o).forEach(a=>{if(a.charAt(0)==="_"||typeof o[a]!=="number")return;const b=a.split("/")[0],v=o[a];
      if(TAX_FREE.has(b)){inc[a]=v;ex[a]=v;}
      else if(MAN_EX.has(b)){inc[a]=Math.round(v*(1+TAX));ex[a]=v;}
      else if(b==="リース料"){const ls=Math.round((vc&&vc.lease)||0);inc[a]=Math.round(ls*(1+TAX))+(v-ls);ex[a]=ls+Math.round((v-ls)/(1+TAX));}
      else{inc[a]=v;ex[a]=Math.round(v/(1+TAX));}});
    [inc,ex].forEach(t=>{t["粗利"]=t["売上高"]-t["売上原価"];
      t["販管費合計"]=PL.filter(([a,k])=>k!=="calc"&&a!=="売上高"&&a!=="売上原価").reduce((s,[a])=>s+(t[a]||0),0);
      t["営業利益"]=t["粗利"]-t["販管費合計"]; t._cost=t["売上原価"]+t["販管費合計"];});
    return {inc,ex};
  }
  // 会計・カードの照合（PL の下）：月ごとに 会計・カード合計＝PL に入った額 か、例外の科目は何か
  function reconHtml(M,R){
    const sumM=f=>M.map((m,i)=>f(m,i)), tot=a=>a.reduce((s,v)=>s+v,0), cell=v=>'<td'+(v?'':' class="z"')+'>'+num(v)+'</td>';
    const all=sumM((m,i)=>R[i].o._acctAll), inn=sumM((m,i)=>R[i].o._acctIn), dif=all.map((v,i)=>v-inn[i]), bad=dif.some(v=>v!==0);
    const amt=(c,m)=>(PLD.A[c]&&PLD.A[c][m]&&PLD.A[c][m].all)||0;
    // 照合の行は PL と同じ表に入れる（月の列を PL とそろえる・オーナー 2026-12-04「各数字の月の列と縦軸合わせて」全店）
    const TH='<th style="white-space:normal;max-width:18em">';
    let h='<tr class="fn-rch"><th colspan="'+(M.length+2)+'" style="position:static;text-align:left;background:#fff;padding:18px 8px 6px;white-space:normal"><span class="fn-h" style="margin:0">🔎 会計・カードの照合</span> '+(bad?'<span class="fn-st ng">⚠️ 差があります</span>':'<span class="fn-st ok">✅ 全額 PL に入っています</span>')+'</th></tr>'
      +'<tr>'+TH+'会計・カード合計（支出タブと同じ）</th>'+all.map(cell).join('')+'<td class="b">'+num(tot(all))+'</td></tr>'
      +'<tr>'+TH+'PL に入った額</th>'+inn.map(cell).join('')+'<td class="b">'+num(tot(inn))+'</td></tr>'
      +'<tr class="tot">'+TH+'差</th>'+dif.map(cell).join('')+'<td class="b">'+num(tot(dif))+'</td></tr>';
    // 例外①：科目の割当がない（雑費に入れた）／例外②：車両リストの金額と同じ行に入る（二重になっていないか確認）
    const ex=[];
    unmapped(PLD).forEach(c=>{const v=sumM(m=>amt(c,m));if(tot(v))ex.push(['「'+c+'」→ 雑費に入れました（科目の割当なし）',v]);});
    Object.keys(OVERLAP).forEach(c=>{const v=sumM(m=>amt(c,m));if(tot(v))ex.push(['「'+c+'」→ '+OVERLAP[c]+'（'+OVERLAP_SRC[c]+'と二重になっていないか確認）',v]);});
    PL.forEach(([a,k,x])=>{if(k!=="mix")return;const v=sumM(m=>{const mv=PLD.MAN[m+':'+a];const au=(x||[]).reduce((s,c)=>s+amt(c,m),0);return mv&&au?au:0;});
      if(tot(v))ex.push(['「'+a+'」→ 会計・カードと手入力の両方に金額がある月（二重になっていないか確認。会計の額を表示）',v]);});
    ex.forEach(([t,v])=>{h+='<tr class="ex">'+TH+'⚠️ '+esc(t)+'</th>'+v.map(cell).join('')+'<td class="b">'+num(tot(v))+'</td></tr>';});
    // 期の外（起算前）の会計・カード
    let before=0; Object.keys(PLD.A).forEach(c=>Object.keys(PLD.A[c]).forEach(m=>{if(m<PL_START+'-10')before+=PLD.A[c][m].all||0;}));
    const note='<div class="fn-note">'+(ex.length?'例外の科目は上の ⚠️ の行です。会計の科目を直すか、PL の割当を決めると消えます。':'例外の科目はありません。')
      +(before&&PL_FY===PL_START?'　起算（2026年10月）より前の会計・カード '+yen(before)+' は PL の期の外です（支出タブの年間にも出ません。月のタブには出ます）。':'')+'</div>';
    return {rows:h,note};
  }
  // 税込・税別の表示：大きい数字＝税込、下の小さい数字＝税別（PL・PLサマリ共通）
  const pv=(v,calc)=>calc&&v<0?'('+num(-v)+')':num(v);
  const txLine=(v,ve,calc)=>v===ve&&!v?'':'<div class="tx">税別 '+pv(ve,calc)+'</div>';
  const TAX_NOTE='<div class="fn-note"><b>税込・税別</b> 大きい数字＝税込、下の小さい数字（税別）＝税抜き（消費税10%）。予約の売上・会計・カードの支払い・手入力＝税込の金額として扱い、税別＝÷1.1（業務委託料と、立替分のうち「税別で入力」にしたものは税別の金額＝税込は×1.1）／リース料は車両リストの月額が税別なので税込＝×1.1／消費税のかからない科目（給与手当・賞与・法定福利費・減価償却費・租税公課・保険料）は税込＝税別。</div>';
  async function showPL(){
    const body=$("finPL"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{PLD=await loadPL();renderPL();}catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  function renderPL(){
    const body=$("finPL"); if(PL_FY==null)PL_FY=pfOf(ymNow()); const M=pfMonths(PL_FY), cur=ymNow(), R=M.map(m=>plMonth(PLD,m));
    const groupRows=Object.keys(PL_COST_GROUPS).map(group=>{
      const accounts=PL.filter(([a,k])=>plCostGroup(a,k)===group);
      const monthly=R.map(r=>accounts.reduce((sum,[a])=>sum+(r.inc[a]||0),0)), monthlyEx=R.map(r=>accounts.reduce((sum,[a])=>sum+(r.ex[a]||0),0));
      return {group,monthly,monthlyEx,total:monthly.reduce((sum,n)=>sum+n,0),totalEx:monthlyEx.reduce((sum,n)=>sum+n,0)};
    });
    let h='<div class="fn-bar">'+pfSel("plFy",PL_FY)+'<button class="btn" id="plReload">🔄 最新に更新</button></div>'
      +'<div class="fn-note"><b class="lg a">自動</b> 売上高＝サマリと同じ（返却月・予約＋予約外）＋売上枠（手入力）／支払手数料＝OTA手数料（HANDYMAN 18%・BUDDICA 16%）＋会計の支払手数料／広告運用＝広告宣伝費×20%／リース料＝車両リストの金額×<b>未稼働の車も含めた全車</b>（配車表で初めて稼働した月より前の車は数えません）／保険料＝車両リストの金額×その月の<b>稼働車だけ</b>（BUDDICAの車の分。HANDYMANの車の分は業務委託費の「立替分」の保険料へ移しています・消費税なし・HANDYMANの車は稼働・未稼働に関係なく、保険の期間（開始日〜満期）がかかる月は全部）／車検・点検＝会計の科目「車検費」「点検費」＋車両整備費・修理費のうち内容に「車検」「半年点検」等がある支払い（自動で見分け。予算は使いません）／整備費用＝会計の車両整備費・修理費から車検・点検の分を除いた額　'
      +'<b class="lg m">会計</b> 業務APPの会計（出納帳の出金・カード）を科目ごとに反映。手入力欄に入れた分は上乗せ　<b class="lg w">手入力</b> PLの入力欄に入れる（自動にする定義が決まったら順次自動に）。<b class="lg m">会計</b><b class="lg w">手入力</b> の行は、会計の自動分（紫の数字）に入力欄の分を足します。支出タブの各月に、PLとの照合があります</div>'
      +TAX_NOTE;
    h+='<div class="fn-cost-totals" aria-label="期の費用区分別合計">'+groupRows.map(({group,total,totalEx})=>
      '<div>'+plCostBadge(group)+' <strong>'+yen(total)+'</strong><small class="tx">（税込）・税別 '+yen(totalEx)+'</small></div>').join('')+'</div>';
    h+='<div class="fn-tw"><table class="fn-t fn-m fn-pl"><thead><tr><th>勘定科目</th>'+M.map(m=>'<th class="'+(m===cur?'now':'')+'">'+m.slice(0,4)+'年'+(+m.slice(5))+'月<br><button class="fn-cp" data-cp="'+m+'" title="この月の手入力を、翌月の空欄にコピーします（翌月に入っている金額はそのまま）">翌月へ→</button></th>').join('')+'<th>合計</th></tr></thead><tbody>';
    // 業務委託費（親）・立替分（小計）・内訳の行は表示だけ。販管費合計には科目の行を足している
    const itkTr=(lb,I,E,c)=>'<tr class="'+c+'"><th>'+lb+'</th>'+I.map((v,i)=>'<td>'+(v||c!=="itk-l"?num(v)+txLine(v,E[i]):'')+'</td>').join('')+'<td class="b">'+num(I.reduce((x,y)=>x+y,0))+txLine(I.reduce((x,y)=>x+y,0),E.reduce((x,y)=>x+y,0))+'</td></tr>';
    const itkSum=(lb,L,c)=>{const S=b=>R.map(r=>L.reduce((t,a)=>t+(r[b][a]||0),0));return itkTr(lb,S("inc"),S("ex"),c);}, itkAcc=PL.map(p=>p[0]).filter(isItk);
    PL.forEach(([a,k])=>{
      const group=plCostGroup(a,k), it=itkMan(a);
      if(a===ITK_FIX[0]){h=itkGo(h+itkSum(itkCo('業務委託費'),itkAcc,'itk-p'),"@all");if(!M.some(m=>PLD.MAN[m+':'+a]!=null)&&!R.some(r=>r.inc[a]))return;}   // 内部は、金額がある期だけ出す
      if(a===ITK_FIX[2])h=itkGo(h+itkSum(ITK_T+(ITK_ON?itkBtns("@t","fn-cp fn-it"):''),itkAcc.filter(itkT),'itk-p itk-s'),"@t");
      const tot=R.reduce((s,r)=>s+(r.inc[a]||0),0), totEx=R.reduce((s,r)=>s+(r.ex[a]||0),0), cls=k==="calc"?(a==="営業利益"?"tot pf":"tot"):(k==="auto"||k==="veh"||k==="mnt"||k==="acc"||k==="adop")?"a":k==="mix"?"m":"w";
      h+='<tr '+(isItk(a)?'data-itk="'+esc(itkT(a)?"@t":a)+'" ':'')+'class="'+cls+(isItk(a)?' itk-c'+(itkT(a)?' itk-l':''):'')+'"><th>'+(isItk(a)?(itkT(a)?'└ ':'')+esc(itkLbl(a)):esc(a))+(it&&!itkT(a)?itkBtns(a,"fn-cp fn-it"):'')+(group?' '+(k==="adop"?plCostBadge(group):plCostSelect(a,group)):'')+(k==="auto"||k==="veh"||k==="mnt"||k==="acc"||k==="adop"?' <b class="lg a">自動</b>':k==="mix"?' <b class="lg m">会計</b><b class="lg w">手入力</b>':k==="man"&&!it?' <b class="lg w">手入力</b>':'')+((k==="man"||k==="mix")&&!FR[a]&&!it?' '+'<button class="fn-cp fn-rcp" data-rcp="'+esc(a)+'" title="この科目の手入力を、右の空いている月にコピーします（入っている月はそのまま）">→</button>':'')+'</th>';
      R.forEach((r,i)=>{const m=M[i],v=r.inc[a]||0,ve=r.ex[a]||0;
        if((k==="man"||k==="mix")&&!FR[a]){const mv=PLD.MAN[m+':'+a], au=r.auto[a]||0;
          if(it){h+='<td><button class="fn-it fn-itc" data-ac="'+(itkT(a)?"@t":esc(a))+'" data-ym="'+m+'" title="内訳を開いて直す">'+(mv!=null?num(mv):'＋')+'</button>'+(v?(MAN_EX.has(a)?'<div class="tx"><b>税込 '+num(v)+'</b>（入力は税別）</div>':'')+txLine(v,ve):'')+'</td>';return;}
          h+='<td>'+(k==="mix"&&au?'<div class="au" title="会計・カードの合計（自動）"><i>会計</i>'+num(au)+'</div>':'')+(CAN_EDIT?'<input class="fn-in pl" inputmode="numeric" data-ym="'+m+'" data-ac="'+esc(a)+'" value="'+(mv!=null?num(mv):'')+'">':(mv!=null?num(mv):''))+bkBtn(m,a,mv)
            +(v?(k==="mix"&&au&&mv!=null?'<div class="tx">計 '+num(v)+'</div>':'')+(MAN_EX.has(a)?'<div class="tx"><b>税込 '+num(v)+'</b>（入力は税別）</div>':'')+txLine(v,ve):'')+'</td>';}
        else h+='<td class="'+(v<0?'neg':'')+'">'+pv(v,k==="calc")+txLine(v,ve,k==="calc")+'</td>';});
      h+='<td class="b'+(tot<0?' neg':'')+'">'+pv(tot,true)+txLine(tot,totEx,true)+'</td></tr>';
      if(it&&!itkT(a))itkLines(PLD,a,M).forEach(x=>{h=itkGo(h+itkTr('└ '+esc(x.t),x.i,x.e,'itk-l'),a);});
      if(FR[a]){
        frNames(PLD,a).forEach(n=>{const ac=a+"/"+n, st=R.reduce((s,r)=>s+(r.inc[ac]||0),0), stEx=R.reduce((s,r)=>s+(r.ex[ac]||0),0);
          h+='<tr class="w sub"><th>└ '+esc(n)+' '+'<button class="fn-cp fn-rcp" data-rcp="'+esc(ac)+'" title="この科目の手入力を、右の空いている月にコピーします（入っている月はそのまま）">→</button>'+'</th>'+M.map((m,i)=>{const mv=PLD.MAN[m+':'+ac];return '<td><input class="fn-in pl" inputmode="numeric" data-ym="'+m+'" data-ac="'+esc(ac)+'" value="'+(mv!=null?num(mv):'')+'">'+(a!=="売上高"?bkBtn(m,ac,mv):'')+(mv?txLine(R[i].inc[ac]||0,R[i].ex[ac]||0):'')+'</td>';}).join('')+'<td class="b">'+num(st)+txLine(st,stEx)+'</td></tr>';});
        h+='<tr class="w sub"><th colspan="14"><input class="fn-sal fn-frnew" maxlength="20" placeholder="'+(a===SAL?'枠の名前（例：パート）':'枠の名前（例：物販・その他売上）')+'"> <button class="btn fn-fradd" data-fr="'+esc(a)+'">＋'+(a===SAL?'給与枠':'売上枠')+'</button></th></tr>';
      }});
    for(const {group,monthly,monthlyEx,total,totalEx} of groupRows){
      h+='<tr class="tot fn-cost-group"><th>'+plCostBadge(group)+' 合計</th>'
        +monthly.map((n,i)=>'<td>'+num(n)+txLine(n,monthlyEx[i])+'</td>').join('')+'<td class="b">'+num(total)+txLine(total,totalEx)+'</td></tr>';
    }
    const RC=reconHtml(M,R);
    h+=RC.rows+'</tbody></table></div><div class="fn-note">出所：売上＝bt_mtg_h2（'+esc(PLD.gen||'')+'）・OTA手数料＝bt_ota_brand_split・会計＝bt_accounting・車両＝bt_vehicles×bt_vehicle_monthly_kpi・手入力＝bt_pl_manual。車両の金額は今の登録値で各月を計算します。'
      +'</div>'+RC.note;
    body.innerHTML=h;
    $("plFy").onchange=e=>{PL_FY=+e.target.value;renderPL();};
    body.querySelectorAll(".fn-fradd").forEach(b=>b.onclick=()=>addFr(b.dataset.fr,b));
    $("plReload").onclick=showPL;
    body.querySelectorAll(".fn-it").forEach(b=>b.onclick=ev=>{ev.stopPropagation();itkOpen(b.dataset.ac,PL_FY,PLD,plAfter,b.dataset.ym,b.dataset.add);});
  }
  document.addEventListener("change",async ev=>{
    const select=ev.target;
    if(!select.matches?.("#finPL .fn-cost-select")||!PLD)return;
    const account=select.dataset.costAccount, group=select.value;
    if(group!=="fixed"&&group!=="variable")return;
    const before=plCostOverrides.get(account);
    plCostOverrides.set(account,group);
    try{await saveCostGroup(account,group);}
    catch(error){
      if(before)plCostOverrides.set(account,before);else plCostOverrides.delete(account);
      alert("保存できませんでした。もう一度お試しください。");
    }
    const table=document.querySelector("#finPL .fn-tw");
    const {scrollLeft,scrollTop}=table;
    const {scrollX,scrollY}=window;
    renderPL();
    const updatedTable=document.querySelector("#finPL .fn-tw");
    updatedTable.scrollLeft=scrollLeft;
    updatedTable.scrollTop=scrollTop;
    const updatedSelect=Array.from(updatedTable.querySelectorAll(".fn-cost-select"))
      .find(el=>el.dataset.costAccount===account);
    updatedSelect?.focus({preventScroll:true});
    window.scrollTo(scrollX,scrollY);
  });
  // 翌月コピー（オーナー指示 2026-11-20「支出を翌月コピ機能追加」）：その月の手入力（bt_pl_manual）を翌月の空欄にだけ写す。翌月に入っている金額は上書きしない
  document.addEventListener("click",async ev=>{
    const b=ev.target&&ev.target.closest&&ev.target.closest("#finPL .fn-cp"); if(!b||!PLD||!b.dataset.cp)return;
    const m=b.dataset.cp, nx=addYm(m,1), pre=m+':', todo=[]; let kept=0;
    Object.keys(PLD.MAN).forEach(id=>{if(id.indexOf(pre)!==0)return;const ac=id.slice(pre.length);if(ac.indexOf("売上高/")===0)return;if(PLD.MAN[nx+':'+ac]!=null){kept++;return;}todo.push([ac,PLD.MAN[id]]);});
    const ml=x=>(+x.slice(5))+'月';
    if(!todo.length){setStatus(ml(m)+"の手入力で、"+ml(nx)+"にコピーするものはありません"+(kept?"（"+kept+"件は"+ml(nx)+"に入力済み）":""));return;}
    document.querySelectorAll("#finPL .fn-cp").forEach(x=>x.disabled=true);
    let ok=0, ng=0;
    for(const [ac,v] of todo){
      const {data,error}=await sb.rpc("bt_fin_set_manual",{p_key:VIEW_KEY,p_ym:nx,p_account:ac,p_amount:v});
      if(error||!data||data.id!==nx+':'+ac){ng++;continue;}
      ok++; PLD.MAN[data.id]=+data.amount; if(!PLD.manRows.some(r=>r.id===data.id))PLD.manRows.push({id:data.id,ym:nx,account:ac,amount:data.amount});
    }
    const sx=window.scrollX,sy=window.scrollY,sl=(document.querySelector("#finPL .fn-tw")||{}).scrollLeft||0;
    if(nx>pfMonths(PL_FY)[11])PL_FY=pfOf(nx);
    renderPL(); const tw=document.querySelector("#finPL .fn-tw"); if(tw)tw.scrollLeft=sl; window.scrollTo(sx,sy);
    setStatus(ml(m)+"→"+ml(nx)+"："+ok+"件コピーしました"+(kept?"（"+kept+"件は入力済みのためそのまま）":"")+(ng?"・"+ng+"件は保存できませんでした":""));
  });
  // 科目ごとのコピー（オーナー指示 2026-11-20「各勘定科目にコピ機能」）：表示中の期の中で、入力のある月の金額を右の空いている月に入れる。入っている月は上書きしない
  document.addEventListener("click",async ev=>{
    const b=ev.target&&ev.target.closest&&ev.target.closest("#finPL .fn-rcp"); if(!b||!PLD)return;
    const ac=b.dataset.rcp, M=pfMonths(PL_FY), todo=[]; let last=null;
    M.forEach(m=>{const v=PLD.MAN[m+':'+ac]; if(v!=null)last=v; else if(last!=null)todo.push([m,last]);});
    const nm=ac.replace(SAL+"/","給与 ");
    if(!todo.length){setStatus(nm+"："+(last==null?"まだ金額が入っていません":"右の月はすべて入力済みです"));return;}
    document.querySelectorAll("#finPL .fn-cp").forEach(x=>x.disabled=true);
    let ok=0, ng=0;
    for(const [m,v] of todo){
      const {data,error}=await sb.rpc("bt_fin_set_manual",{p_key:VIEW_KEY,p_ym:m,p_account:ac,p_amount:v});
      if(error||!data||data.id!==m+':'+ac){ng++;continue;}
      ok++; PLD.MAN[data.id]=+data.amount; if(!PLD.manRows.some(r=>r.id===data.id))PLD.manRows.push({id:data.id,ym:m,account:ac,amount:data.amount});
    }
    const sx=window.scrollX,sy=window.scrollY,sl=(document.querySelector("#finPL .fn-tw")||{}).scrollLeft||0;
    renderPL(); const tw=document.querySelector("#finPL .fn-tw"); if(tw)tw.scrollLeft=sl; window.scrollTo(sx,sy);
    setStatus(nm+"："+ok+"か月にコピーしました"+(ng?"・"+ng+"件は保存できませんでした":""));
  });
  async function addFr(a,b){
    const el=b&&b.parentNode&&b.parentNode.querySelector(".fn-frnew"), n=(el&&el.value||"").trim();
    if(!n)return;
    if(!/^[0-9A-Za-zぁ-んァ-ヶー一-鿿々〆・（）()＿_０-９Ａ-Ｚａ-ｚ-]{1,20}$/.test(n)){setStatus("枠の名前は、かな・カナ・漢字・英数字で20文字まで（空白・記号は使えません）");return;}   // DB の bt_fin_set_manual と同じ文字
    if(frNames(PLD,a).indexOf(n)>=0){setStatus("「"+n+"」はもうあります");return;}
    if(b)b.disabled=true;
    const {data,error}=await sb.rpc("bt_fin_set_manual",{p_key:VIEW_KEY,p_ym:PL_FY+"-10",p_account:a+"/"+n,p_amount:null});
    if(b)b.disabled=false;
    if(error||!data){setStatus("追加できませんでした："+((error&&error.message)||""));return;}
    PLD.manRows.push({id:data.id,ym:PL_FY+"-10",account:a+"/"+n,amount:null});
    renderPL(); setStatus((a===SAL?"給与枠":"売上枠")+"「"+n+"」を追加しました");
  }
  // 内訳（オーナー指示 2026-12-25「PLの手入力欄の横に内容を書く欄を」→「たして」「内訳だね」）：手入力の1つの金額の中身を「内容・金額」の行で書く（bt_pl_manual.breakdown、30行まで）。
  //   金額の欄が正。内訳の合計が金額と違っても金額は書き換えず、差額を出す。書くのは bt_fin_set_manual_breakdown（1セル分をまとめて）。支出タブの明細に内訳が出る。
  const bkOf=(D,id)=>{const r=((D&&D.manRows)||[]).find(x=>x.id===id);return r&&Array.isArray(r.breakdown)?r.breakdown:[];};
  const bkSum=L=>L.reduce((s,x)=>s+(+x.a||0),0);
  function bkBtn(m,ac,mv){if(!CAN_EDIT||mv==null)return '';const L=bkOf(PLD,m+':'+ac),d=L.length&&bkSum(L)!==mv;
    return '<button class="fn-bk'+(L.length?' on':'')+(d?' df':'')+'" data-ym="'+m+'" data-ac="'+esc(ac)+'" title="この金額の内訳（内容・金額）を書く">内訳'+(L.length?' '+L.length+(d?' ⚠':''):'＋')+'</button>';}
  function bkOpen(ym,ac,D,after){   // D・after は支出タブから呼ぶとき（支出タブの読み込んだPLデータと、保存後の描き直し）
    D=D||PLD; const id=ym+':'+ac, amt=D.MAN[id], L=bkOf(D,id).map(x=>({t:x.t||"",a:x.a}));if(!L.length)L.push({t:"",a:null});
    let ov=$("bkOv"); if(ov)ov.remove(); ov=document.createElement("div"); ov.id="bkOv"; ov.className="bk-ov";
    const row=(x,i)=>'<tr><td><input class="bk-t" maxlength="60" placeholder="内容（例：〇〇さん 運営委託）" value="'+esc(x.t)+'"></td><td><input class="bk-a fn-in" inputmode="numeric" value="'+(x.a!=null?num(x.a):'')+'"></td><td><button class="bk-del" title="この行を消す">✕</button></td></tr>';
    ov.innerHTML='<div class="bk-box"><div class="bk-h"><b>'+(+ym.slice(5))+'月 '+esc(ac)+' の内訳</b><span>PLの金額 '+(amt!=null?yen(amt):'—')+'</span></div>'
      +'<table class="bk-t2"><thead><tr><th>内容</th><th>金額（'+(MAN_EX.has(ac)?'税別':TAX_FREE.has(spBase(ac))?'消費税なし':'税込')+'）</th><th></th></tr></thead><tbody>'+L.map(row).join('')+'</tbody></table>'
      +'<button class="btn bk-add">＋行を足す</button><div class="bk-sum"></div>'
      +'<div class="bk-n">金額の欄はそのままです（内訳の合計が違っても金額は変わりません）。内訳は支出タブの明細に出ます。</div>'
      +'<div class="bk-f"><button class="btn bk-x">閉じる</button><button class="btn bk-sv">保存</button></div></div>';
    document.body.appendChild(ov);
    const tb=ov.querySelector("tbody"), upd=()=>{const s=[...tb.querySelectorAll(".bk-a")].reduce((t,e)=>{const v=e.value.replace(/[^\d-]/g,"");return t+(v&&v!=="-"?parseInt(v,10):0);},0), d=(amt||0)-s;
      ov.querySelector(".bk-sum").innerHTML='内訳の合計 <b>'+yen(s)+'</b>'+(amt!=null?(d===0?' <span class="ok">✓ PLの金額と一致</span>':' <span class="ng">PLの金額との差 '+yen(d)+'</span>'):'');};
    tb.addEventListener("input",upd); upd();
    tb.addEventListener("click",e=>{if(e.target.classList.contains("bk-del")){e.target.closest("tr").remove();upd();}});
    ov.querySelector(".bk-add").onclick=()=>{if(tb.rows.length>=30)return;tb.insertAdjacentHTML("beforeend",row({t:"",a:null}));upd();};
    ov.querySelector(".bk-x").onclick=()=>ov.remove();
    ov.addEventListener("click",e=>{if(e.target===ov)ov.remove();});
    ov.querySelector(".bk-sv").onclick=async ev=>{
      const items=[...tb.rows].map(tr=>{const t=tr.querySelector(".bk-t").value.trim(),v=tr.querySelector(".bk-a").value.replace(/[^\d-]/g,"");return {t,a:v&&v!=="-"?parseInt(v,10):null};}).filter(x=>x.t||x.a!=null);
      ev.target.disabled=true;
      const {data,error}=await sb.rpc("bt_fin_set_manual_breakdown",{p_key:VIEW_KEY,p_ym:ym,p_account:ac,p_items:items});
      ev.target.disabled=false;
      if(error||!data||data.id!==id){setStatus("内訳を保存できませんでした："+((error&&error.message)||"権限がありません"));ov.querySelector(".bk-sum").insertAdjacentHTML("beforeend",' <span class="ng">保存できませんでした</span>');return;}
      [D,PLD].filter((x,i,a)=>x&&a.indexOf(x)===i).forEach(X=>{let r=X.manRows.find(x=>x.id===id); if(!r){r={id,ym,account:ac,amount:X.MAN[id]!=null?X.MAN[id]:null};X.manRows.push(r);} r.breakdown=data.breakdown;});
      ov.remove(); if(after){after();setStatus("内訳を保存しました："+(+ym.slice(5))+"月 "+ac);return;}
      const sx=window.scrollX,sy=window.scrollY,sl=(document.querySelector("#finPL .fn-tw")||{}).scrollLeft||0;
      renderPL(); const tw=document.querySelector("#finPL .fn-tw"); if(tw)tw.scrollLeft=sl; window.scrollTo(sx,sy);
      setStatus("内訳を保存しました："+(+ym.slice(5))+"月 "+ac);
    };
  }
  document.addEventListener("click",ev=>{const b=ev.target.closest&&ev.target.closest("#finPL .fn-bk");if(!b)return;ev.preventDefault();bkOpen(b.dataset.ym,b.dataset.ac);});
  // 業務委託費の窓（支出タブ・PLタブ共通。業務委託料も立替分も同じ窓。オーナー 2026-12-26「なんで作り違う」）：内訳の行（内容・消費税）×期の12か月。合計がそのまま金額になる
  //   業務委託料＝行は bt_pl_manual.breakdown、月の金額＝行の合計（bt_fin_set_manual → bt_fin_set_manual_breakdown）。立替分＝1行が1項目（bt_pl_item_save／bt_pl_item_delete）、保険料は自動で直せない。変えた分だけ書く。
  //   前からある額は変えない：内訳の合計が金額に足りない月は、差を「内容なし」の行で出す。内訳が無い月の額は、名前の行が1つだけならその行に出す。
  const itkKey=t=>String(t||"").replace(/[\s（）()]/g,"");
  function itkRows(D,ac,M){
    const R=[], put=(t,m,a)=>{const k=itkKey(t);let x=R.find(x=>x.k===k&&x.a[m]==null);if(!x)R.push(x={k,t:t||"",a:{}});if((t||"").length>x.t.length)x.t=t;x.a[m]=a;}, bare=[];
    M.forEach(m=>{const id=m+':'+ac,amt=D.MAN[id],L=bkOf(D,id).filter(x=>x.a!=null||x.t);
      if(!L.length){if(amt!=null)bare.push([m,amt]);return;}
      L.forEach(x=>put(x.t,m,+x.a||0));const d=(amt||0)-bkSum(L);if(d)put("",m,d);});
    const one=R.length===1&&R[0].k?R[0].t:"";bare.forEach(([m,a])=>put(one,m,a));
    if(!R.length)R.push({k:"",t:"",a:{}});return R;
  }
  function itkCars(D,m){const L=vehInsRows(D.V,m,true),nb=L.filter(r=>!r.ins).length;
    return '<div class="it-cars"><b>保険料の中身（'+(+m.slice(5))+'月分・'+L.length+'台＝車両リストのHANDYMANの台数'+(nb?'、うち空欄 '+nb+'台':'')+'）</b><div><table><tbody>'+L.map(r=>'<tr><td>'+esc(r.name||'（車名なし）')+(r.plate?' '+esc(r.plate):'')+(r.why?'<br><small>'+esc(r.why)+'</small>':'')+'</td><td>'+(r.chassis?'車体番号 '+esc(r.chassis):'')+'</td><td>'+(r.ins?num(r.ins):'–')+'</td></tr>').join('')+'</tbody></table></div></div>';}
  // 業務委託費の合計の行：全体の内訳を1つの窓で見せる。行を押すと、業務委託料・立替分のそれぞれの窓に移る
  function itkAllOpen(_,fy,D,after,ym){
    const M=pfMonths(fy), cur=ymNow(), P=M.map(m=>{try{return plMonth(D,m).inc;}catch(e){return {};}}), A=PL.map(p=>p[0]).filter(isItk), v=a=>P.map(p=>p[a]||0), add=L=>M.map((m,i)=>L.reduce((t,a)=>t+(P[i][a]||0),0)), th=m=>m===(ym||cur)?' class="now"':'';
    let ov=$("bkOv"); if(ov)ov.remove(); ov=document.createElement("div"); ov.id="bkOv"; ov.className="bk-ov";
    const tr=(l,V,c,go)=>'<tr class="'+c+'"'+(go?' data-go="'+esc(go)+'"':'')+'><th>'+l+'</th>'+V.map((x,i)=>'<td'+th(M[i])+'>'+(x?num(x):'–')+'</td>').join('')+'</tr>';
    const F=A.filter(a=>!itkT(a)&&(a!==ITK_FIX[0]||v(a).some(x=>x))), T=A.filter(itkT);
    ov.innerHTML='<div class="bk-box it-box"><div class="bk-h"><b>'+itkCo('業務委託費')+'の内訳</b><span>'+fy+'年10月〜'+(fy+1)+'年9月（税込）</span></div><div class="it-w"><table class="it-g it-all"><thead><tr><th>内容</th>'+M.map(m=>'<th'+th(m)+'>'+(m.slice(5)==="01"||m===M[0]?'<i>'+m.slice(0,4)+'年</i>':'')+(+m.slice(5))+'月</th>').join('')+'</tr></thead><tbody>'
      +F.map(a=>tr(esc(itkLbl(a)),v(a),'h',a)+itkLines(D,a,M).map(x=>tr('└ '+esc(x.t),x.i,'',a)).join('')).join('')
      +tr(ITK_T,add(T),'h',"@t")+T.map(a=>tr('└ '+esc(itkLbl(a))+(a===ITK_FIX[2]?' <b class="sv-tg">自動</b>':''),v(a),'',"@t")).join('')
      +'</tbody><tfoot>'+tr('合計（税込）',add(A),'t')+'</tfoot></table></div><div class="bk-n">行を押すと、詳細を見たり直したりできます。</div><div class="bk-f"><button class="btn bk-x">閉じる</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener("click",e=>{const g=e.target.closest("tr[data-go]");if(e.target===ov||e.target.classList.contains("bk-x"))ov.remove();else if(g){const i=e.target.closest("td,th").cellIndex;itkOpen(g.dataset.go,fy,D,after,i>0?M[i-1]:ym);}});
    const w=ov.querySelector(".it-w"), i=Math.max(0,M.indexOf(ym||cur)), hd=ov.querySelector('.it-g thead th:nth-child('+(i+2)+')');w.scrollLeft=Math.max(0,hd.offsetLeft-ov.querySelector(".it-g th").offsetWidth-8);
  }
  function itkOpen(ac,fy,D,after,ym,add){
    const T=ac==="@t", ttl=T?ITK_T:itkLbl(ac), M=pfMonths(fy), cur=ymNow(), TX={ex:"あり（税別で入力）",inc:"あり（税込で入力）",none:"なし"}, tx0=T?"none":MAN_EX.has(ac)?"ex":"inc";
    const amt=(acc,m)=>D.MAN[m+':'+acc]!=null?+D.MAN[m+':'+acc]:null, all=acc=>{const o={};M.forEach(m=>{const v=amt(acc,m);if(v!=null)o[m]=v;});return o;};
    let ov=$("bkOv"); if(ov)ov.remove(); ov=document.createElement("div"); ov.id="bkOv"; ov.className="bk-ov";
    const th=m=>m===cur?' class="now"':'';
    const row=x=>'<tr class="it-r"'+(x.it?' data-id="'+x.it.id+'"':'')+'><th><textarea class="it-c" rows="2" maxlength="'+(T?20:60)+'" placeholder="内容" aria-label="内容">'+esc(x.t)+'</textarea>'
      +'<select class="it-t" aria-label="消費税"'+(T?'':' disabled')+'>'+Object.keys(TX).map(k=>'<option value="'+k+'"'+((x.tax||tx0)===k?' selected':'')+'>消費税 '+TX[k]+'</option>').join('')+'</select></th>'
      +M.map(m=>'<td'+th(m)+'><input class="it-a" inputmode="numeric" data-ym="'+m+'" aria-label="'+(+m.slice(5))+'月の金額" value="'+(x.a[m]!=null?num(x.a[m]):'')+'">'+(m!==M[11]?'<button class="it-dn" type="button" title="この月の金額を、9月までの全部の月に入れます">以降も同じ→</button>':'')+'</td>').join('')
      +'<td><button class="bk-del" type="button" title="この行を消す">✕</button></td></tr>';
    const AU=T?M.map(m=>{try{return plMonth(D,m).inc[ITK_FIX[2]]||0;}catch(e){return 0;}}):null;   // 保険料＝PLと同じ計算
    const X0=T?ITK.map(x=>({it:x,t:x.name,tax:x.tax,a:all(x.account)})):itkRows(D,ac,M);
    if(add||!X0.length){if(!(X0.length===1&&!T&&!X0[0].k&&!Object.keys(X0[0].a).length))X0.push({t:"",a:{}});}
    ov.innerHTML='<div class="bk-box it-box"><div class="bk-h"><b>'+itkCo(esc(ttl))+'の内訳</b><span>'+fy+'年10月〜'+(fy+1)+'年9月</span></div>'
      +'<div class="it-w"><table class="it-g"><thead><tr><th>内容</th>'+M.map(m=>'<th'+th(m)+'>'+(m.slice(5)==="01"||m===M[0]?'<i>'+m.slice(0,4)+'年</i>':'')+(+m.slice(5))+'月</th>').join('')+'<th></th></tr></thead>'
      +(T?'<tbody class="it-au"><tr><th>保険料 <b class="sv-tg">自動</b><div>車両リストから入ります。ここでは直せません</div></th>'+AU.map((v,i)=>'<td'+th(M[i])+'>'+num(v)+'</td>').join('')+'<td></td></tr></tbody>':'')
      +'<tbody class="it-b">'+X0.map(row).join('')+'</tbody><tfoot></tfoot></table></div>'
      +'<button class="btn bk-add" type="button">＋行を足す</button>'+(T?itkCars(D,M.indexOf(ym)>=0?ym:M.indexOf(cur)>=0?cur:M[0]):'')
      +'<div class="bk-n">合計が、そのまま業務委託費・支出合計・PLに入ります。</div><div class="it-e ng"></div>'
      +'<div class="bk-f"><button class="btn bk-x">閉じる</button><button class="btn bk-sv">保存</button></div></div>';
    document.body.appendChild(ov);
    const q=c=>ov.querySelector(c), tb=q(".it-b"), RW=()=>[...tb.rows], cell=(tr,m)=>tr.querySelector('.it-a[data-ym="'+m+'"]'), txt=tr=>tr.querySelector(".it-c").value.replace(/\s*\n\s*/g,"").trim(), err=t=>{q(".it-e").textContent=t;}, gone=[];
    const val=e=>{const v=e.value.normalize("NFKC").replace(/[^\d-]/g,"");return v===""||v==="-"?null:parseInt(v,10);};
    const lines=m=>RW().map(tr=>({t:txt(tr),a:val(cell(tr,m)),x:tr.querySelector(".it-t").value})).filter(x=>x.a!=null), inc=(v,x)=>x==="ex"?Math.round(v*(1+TAX)):v;
    const tot=m=>T?lines(m).reduce((t,x)=>t+inc(x.a,x.x),0)+AU[M.indexOf(m)]:inc(bkSum(lines(m)),tx0), was=M.map(tot);
    const upd=()=>{const tr=(l,f,c)=>'<tr class="'+c+'"><th>'+l+'</th>'+M.map((m,i)=>'<td'+th(m)+'>'+f(m,i)+'</td>').join('')+'<td></td></tr>', S=M.map(tot), df=S.some((v,i)=>v!==was[i]);
      q("tfoot").innerHTML=(!T&&tx0==="ex"?tr('合計（税別）',m=>num(bkSum(lines(m))),''):'')+tr('合計（税込）',(m,i)=>num(S[i]),'t')+(df?tr('開いた時の合計との差',(m,i)=>S[i]===was[i]?'':(S[i]>was[i]?'+':'')+num(S[i]-was[i]),'d'):'');};
    const msg=(e,n)=>{const t=String(e&&e.message||""),a=n?"「"+n+"」：":"";return a+(/name in use/.test(t)?"同じ名前の項目がもうあります。別の名前にしてください。":/invalid name/.test(t)?"内容は、かな・カナ・漢字・英数字で20文字までです（空白・記号は使えません）。":/item not found/.test(t)?"この項目はもう消されています。🔄で読み直してください。":"保存できませんでした。"+(t||"もう一度お試しください"));};
    upd();
    ov.addEventListener("input",()=>{err("");upd();});
    ov.addEventListener("change",e=>{if(e.target.classList.contains("it-a")){const n=val(e.target);e.target.value=n==null?"":num(n);}});
    const more=()=>{tb.insertAdjacentHTML("beforeend",row({t:"",a:{}}));tb.lastElementChild.querySelector(".it-c").focus({preventScroll:true});};
    ov.addEventListener("click",e=>{const c=e.target.classList;
      if(c.contains("it-dn")){const A=[...e.target.closest("tr").querySelectorAll(".it-a")],i=A.indexOf(e.target.previousElementSibling),n=val(A[i]);A.slice(i).forEach(x=>x.value=n==null?"":num(n));err("");upd();}
      if(c.contains("bk-del")){const tr=e.target.closest("tr");if(tr.dataset.id&&!e.target.dataset.ok){e.target.dataset.ok="1";e.target.textContent="消す";err("「"+txt(tr)+"」を全部の月から消すには、もう一度「消す」を押して、保存してください。");return;}
        if(tr.dataset.id)gone.push(tr.dataset.id);tr.remove();err("");upd();}});
    q(".bk-add").onclick=()=>{if(tb.rows.length<30)more();};
    q(".bk-x").onclick=()=>ov.remove();
    const busy=b=>[...ov.querySelectorAll("button")].forEach(x=>x.disabled=b), call=async(fn,args)=>{const {data,error}=await sb.rpc(fn,Object.assign({p_key:VIEW_KEY},args));if(error||!data)throw error||new Error("");return data;};
    const saveT=async()=>{   // 立替分：消す→直す・足す の順に1項目ずつ。済んだ行は id を付け、もう一度押しても二重に足さない
      while(gone.length){const id=gone[0];try{await call("bt_pl_item_delete",{p_id:+id});}catch(e){if(!/item not found/.test(String(e&&e.message)))throw new Error(msg(e));}gone.shift();}
      for(const tr of RW()){const n=txt(tr),x=tr.querySelector(".it-t").value,it=ITK.find(i=>String(i.id)===tr.dataset.id),am={};
        if(!n&&!M.some(m=>val(cell(tr,m))!=null))continue;
        M.forEach(m=>{const v=val(cell(tr,m));if(v!==(it?amt(it.account,m):null))am[m]=v;});
        if(it&&it.name===n&&it.tax===x&&!Object.keys(am).length)continue;
        try{const d=await call("bt_pl_item_save",{p_id:tr.dataset.id?+tr.dataset.id:null,p_name:n,p_tax:x,p_amounts:am});tr.dataset.id=d.id;}catch(e){throw new Error(msg(e,n));}}
    };
    const saveL=async()=>{const am={},bd={},ng=new Set(),each=(o,f)=>Promise.all(Object.keys(o).map(m=>f(m).catch(()=>ng.add(m))));
      M.forEach(m=>{const L=lines(m).map(x=>({t:x.t,a:x.a})),v=L.length?bkSum(L):null;if(v!==amt(ac,m))am[m]=v;
        const B=L.length>1||L.some(x=>x.t)?L:[], O=bkOf(D,m+':'+ac).map(x=>({t:x.t||"",a:x.a==null?null:+x.a}));if(JSON.stringify(B)!==JSON.stringify(O))bd[m]=B;});
      await each(am,m=>call("bt_fin_set_manual",{p_ym:m,p_account:ac,p_amount:am[m]}));ng.forEach(m=>delete bd[m]);
      await each(bd,m=>call("bt_fin_set_manual_breakdown",{p_ym:m,p_account:ac,p_items:bd[m]}));
      if(ng.size)throw new Error([...ng].sort().map(m=>(+m.slice(5))+"月").join("・")+"が保存できませんでした。もう一度「保存」を押してください。");};
    q(".bk-sv").onclick=async()=>{
      for(const tr of RW()){const n=txt(tr),has=M.some(m=>val(cell(tr,m))!=null);
        if(n&&!has&&!tr.dataset.id){err("「"+n+"」の金額を入れてください（使わない行は右の✕で消せます）。");return;}
        if(T&&!n&&(has||tr.dataset.id)){err("内容を入れてください。");return;}
        if(T&&n&&!/^[0-9A-Za-zぁ-んァ-ヶー一-鿿々〆・（）()＿_０-９Ａ-Ｚａ-ｚ-]{1,20}$/.test(n)){err(msg({message:"invalid name"},n));return;}}
      const N=RW().map(txt).filter(Boolean), du=T&&(N.find((n,i)=>N.indexOf(n)!==i)||(N.indexOf("保険料")>=0&&"保険料"));if(du){err(msg({message:"name in use"},du));return;}
      busy(true);err("");try{await (T?saveT():saveL());}catch(e){busy(false);err(e.message);return;}
      ov.remove();try{await after();}catch(e){setStatus("保存しました。表を読み直せなかったので、🔄を押してください");return;}setStatus(ttl+"の内訳を保存しました");};
    const w=q(".it-w"), hd=q('.it-g thead th:nth-child('+((M.indexOf(ym)>=0?M.indexOf(ym):Math.max(0,M.indexOf(cur)))+2)+')');
    w.scrollLeft=Math.max(0,hd.offsetLeft-q(".it-g th").offsetWidth-8);
    if(add)tb.lastElementChild.querySelector(".it-c").focus({preventScroll:true});else if(ym&&tb.rows.length&&cell(tb.rows[0],ym))cell(tb.rows[0],ym).focus({preventScroll:true});
  }
  // 手入力1セルだけ書く（id＝'YYYY-MM:科目'）。空欄に戻す＝null（行は消さない）
  document.addEventListener("change",async ev=>{
    const el=ev.target; if(!el.matches||!el.matches("#finPL .fn-in.pl"))return;
    const ym=el.dataset.ym, ac=el.dataset.ac, id=ym+':'+ac, raw=el.value.replace(/[^\d-]/g,""), n=raw===""||raw==="-"?null:parseInt(raw,10);
    const old=PLD.MAN[id]; if((old==null&&n==null)||old===n){el.value=n==null?"":num(n);return;}
    el.disabled=true;
    const {data,error}=await sb.rpc("bt_fin_set_manual",{p_key:VIEW_KEY,p_ym:ym,p_account:ac,p_amount:n});
    el.disabled=false;
    if(error||!data||data.id!==id){el.classList.add("ng");setStatus("保存できませんでした："+((error&&error.message)||"権限がありません"));el.value=old==null?"":num(old);return;}
    if(data.amount==null)delete PLD.MAN[id]; else PLD.MAN[id]=+data.amount;
    if(!PLD.manRows.some(r=>r.id===id))PLD.manRows.push({id,ym,account:ac,amount:data.amount});
    const sx=window.scrollX,sy=window.scrollY,sl=(document.querySelector("#finPL .fn-tw")||{}).scrollLeft||0;
    renderPL(); const tw=document.querySelector("#finPL .fn-tw"); if(tw)tw.scrollLeft=sl; window.scrollTo(sx,sy);
    setStatus("保存しました："+(+ym.slice(5))+"月 "+ac);
  });

  // サマリ用：指定した月の 売上・支出合計・損益（PL と同じ計算）。読めなければ null
  async function summary(yms){
    try{const D=await loadPL();const out={};yms.forEach(m=>{try{const {o,inc,ex}=plMonth(D,m);out[m]={sales:inc["売上高"],cost:inc._cost,profit:inc["売上高"]-inc._cost,salesEx:ex["売上高"],costEx:ex._cost,profitEx:ex["売上高"]-ex._cost,fr:Object.keys(o).filter(k=>k.indexOf("売上高/")===0).reduce((t,k)=>t+(+o[k]||0),0)};}catch(e){}});return out;}catch(e){return null;}
  }
  document.addEventListener("click",ev=>{if(ev.target&&ev.target.id==="fleetReload")showFleet();});
  async function planDailyRates(V,fleet,ym,startMonth){
    const day=86400000;
    const date=value=>Date.parse(String(value||"").slice(0,10));
    const key=v=>JSON.stringify([normBrand(v.brand),v.type]);
    const {data,error}=await sb.rpc("bt_vehicle_dashboard_view",{
      p_key:VIEW_KEY,p_from:addYm(ym,-4)+'-01',p_ym:ym
    });
    if(error)throw error;
    const classes=new Set(V.classes.map(c=>c.id));
    const vehicles=V.vs.filter(v=>classes.has(v.type));
    const history=new Map((data.vehicles||[]).map(v=>[v.code,v]));
    const assignments=new Map((data.fleet||[]).map(f=>[f.reservation_id,f.vehicle_code]));
    const bookings=new Map();
    for(const r of data.res||[]){
      const code=assignments.get(r.id);
      const start=date(r.start_date), end=date(r.end_date);
      if(!code||!(end>=start)||/cancel|キャンセル/i.test(r.status||""))continue;
      const sales=Number(r.final_price)||Number(r.price)||Number(r.amount)||0;
      if(!bookings.has(code))bookings.set(code,[]);
      bookings.get(code).push({start,end,sales});
    }
    const totals=new Map();
    const current=new Set(fleet.map(v=>v.code));
    const periodStart=date(startMonth+'-01'), periodEnd=date(ym+'-01');
    for(const v of vehicles){
      const meta=history.get(v.code)||{};
      const reservations=bookings.get(v.code)||[];
      const firstBooking=reservations.reduce((first,r)=>Math.min(first,r.start),Infinity);
      const purchase=date(meta.purchase_date);
      const registered=date(meta.created_at);
      const knownStart=Number.isFinite(purchase)?purchase:registered;
      const inferredStart=Math.min(Number.isFinite(knownStart)?knownStart:Infinity,firstBooking);
      const serviceStart=date(v.service_from), serviceEnd=date(v.service_to);
      const swapped=date(meta.swapped_at);
      const group=key(v);
      const sums=totals.get(group)||{sales:0,days:0,available:0,baseline:0,baselineBookings:0,bookingDays:0,bookingCount:0};
      totals.set(group,sums);
      for(const r of reservations){
        if(r.end<periodStart||r.end>=periodEnd||r.start<swapped)continue;
        if(current.has(v.code)&&r.sales>0){
          sums.baseline+=r.sales;
          sums.baselineBookings++;
        }
        sums.bookingDays+=(r.end-r.start)/day+1;
        sums.bookingCount++;
      }
      for(let month=startMonth;month<ym;month=addYm(month,1)){
        if(!isAct(V,month,v.code))continue;
        const monthStart=Math.max(date(month+'-01'),date("2026-08-03"));
        const monthEnd=date(addYm(month,1)+'-01')-day;
        const from=Math.max(monthStart,Number.isFinite(serviceStart)?serviceStart:inferredStart);
        const until=Math.min(monthEnd,Number.isFinite(serviceEnd)?serviceEnd:Infinity);
        if(!(until>=from))continue;
        sums.available+=(until-from)/day+1;
        const used=new Set();
        for(const r of reservations){
          if(r.start<swapped)continue;
          const begin=Math.max(r.start,from), end=Math.min(r.end,until);
          if(end<begin)continue;
          const perDay=Math.max(0,r.sales)/((r.end-r.start)/day+1);
          for(let t=begin;t<=end;t+=day)used.add(t);
          sums.sales+=perDay*((end-begin)/day+1);
        }
        sums.days+=used.size;
      }
    }
    return totals;
  }
  async function planFleetCosts(){
    const ym=ymNow(), V=await loadVehicles(), fleet=fleetOf(V,ym);
    const historyStart=addYm(ym,-3), historyEnd=addYm(ym,-1);
    const rates=await planDailyRates(V,fleet,ym,historyStart).catch(()=>null);
    return Object.keys(BRL).map(brand=>{
      const vehicles=fleet.filter(v=>normBrand(v.brand)===brand);
      const classes=V.classes.flatMap(c=>{
        const members=vehicles.filter(v=>v.type===c.id);
        if(!members.length)return [];
        const totals={id:c.id,name:c.name,count:members.length,active:0,lease:0,ins:0};
        for(const v of members){
          if(isAct(V,ym,v.code))totals.active++;
          const {lease,ins}=costParts(v);
          totals.lease+=lease;
          totals.ins+=ins;
        }
        const rate=rates?.get(JSON.stringify([brand,c.id]));
        totals.averageBookingDays=rate?.bookingCount?rate.bookingDays/rate.bookingCount:null;
        totals.dailyRate=rate?.days?Math.round(rate.sales/rate.days):null;
        totals.actualBookingPrice=rate?.baselineBookings?Math.round(rate.baseline/rate.baselineBookings):null;
        totals.historicalAvailableDays=rate?.available||0;
        totals.historicalRentalSales=rate?Math.round(rate.sales):null;
        totals.monthlySalesPerCar=rate?.available?Math.round(rate.sales/rate.available*30):null;
        totals.monthlySales=rates?Math.round((rate?.baseline||0)/3):null;
        totals.utilization=rate?.available?Math.round(rate.days/rate.available*1000)/10:0;
        return [totals];
      });
      return {brand,label:BRL[brand],classes,historyStart,historyEnd};
    });
  }
  async function planPLExpenses(){
    const month=ymNow();
    const {o}=plMonth(await loadPL(),month);
    // The simulator already calculates these costs separately.
    const excluded=new Set(["リース料","保険料","支払手数料"]);
    const fixed=[],variable=[];
    for(const [account,kind] of PL){
      const group=plCostGroup(account,kind);
      if(excluded.has(account))continue;
      if(group==="fixed")fixed.push({account,amount:o[account]||0});
      if(group==="variable")variable.push(account);
    }
    return {month,fixed,variable};
  }
  // ===== 車両別損益（オーナー指示 2026-12-03）=====
  // 売上・稼働日数＝配車表と同じ数え方（閲覧関数 bt_vehicle_pl_view。売上＝返却した月・基本＋オプション−割引、稼働日数＝その月に貸し出していた日）
  // 原価＝リース（月額）＋保険（月額）＝車両リストの登録額。その月の配車表に出ている車にだけ毎月かける。粗利＝売上−原価
  const VPL_FROM="2026-11";
  // 稼働開始日（bt_vehicles.op_start_date・オーナー指示 2026-12-03「これから入る車だけ」）：入っている車は、その月の稼働開始日〜月末だけを数える（日割り）。空欄は今までどおり1か月まるごと
  const dimOf=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  const opFrac=(v,ym)=>{const d=v.op_start_date; if(!d)return 1; const ms=ym+'-01', me=ym+'-'+String(dimOf(ym)).padStart(2,'0'); if(d>me)return 0; if(d<=ms)return 1; return (dimOf(ym)-(+d.slice(8,10))+1)/dimOf(ym);};
  async function showVPL(){
    const body=$("finVPL"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{
      const [V,r]=await Promise.all([loadVehicles(),sb.rpc("bt_vehicle_pl_view",{p_key:VIEW_KEY,p_from:VPL_FROM+"-01"})]);
      if(r.error)throw r.error;
      renderVPL(V,r.data||[]);
    }catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  function renderVPL(V,rows){
    const body=$("finVPL"), now=ymNow(), months=[];
    for(let m=VPL_FROM;m<=now;m=addYm(m,1))months.push(m);
    const S={}; rows.forEach(x=>{(S[x.code]=S[x.code]||{})[x.ym]={sales:+x.sales||0,days:+x.days||0,n:+x.n||0};});
    const inFleet={}; months.forEach(m=>fleetOf(V,m).forEach(v=>{const f=opFrac(v,m); if(f>0)(inFleet[v.code]=inFleet[v.code]||{})[m]=f;}));
    const cls=new Set(V.classes.map(c=>c.id));
    // 対象＝期間中に配車表に出た車＋売上のある車（クラス表にあるクラスの車）
    const list=V.vs.filter(v=>cls.has(v.type)&&(inFleet[v.code]||months.some(m=>S[v.code]&&S[v.code][m])));
    // 税込・税別（2026-12-25）：売上は税込（税別＝÷1.1）、リースは税別（税込＝×1.1）、保険は同額。粗利もそれぞれで出す
    const cell=(v,m)=>{const s=(S[v.code]||{})[m]||{sales:0,days:0,n:0},fr=(inFleet[v.code]||{})[m]||0,on=fr>0,c=on?leaseInsIE(v,m,fr):{i:0,e:0},se=exOf(s.sales);return {days:s.days,sales:s.sales,salesE:se,cost:c.i,costE:c.e,gp:s.sales-c.i,gpE:se-c.e,on};};
    const zero=()=>({days:0,sales:0,salesE:0,cost:0,costE:0,gp:0,gpE:0});
    const add=(a,b)=>{a.days+=b.days;a.sales+=b.sales;a.salesE+=b.salesE;a.cost+=b.cost;a.costE+=b.costE;a.gp+=b.gp;a.gpE+=b.gpE;return a;};
    const sumOf=(vs,m)=>vs.reduce((a,v)=>add(a,cell(v,m)),zero());
    const gross=(vs)=>months.reduce((a,m)=>add(a,sumOf(vs,m)),zero());
    const tds=c=>'<td class="d">'+(c.days||'<span class="z">0</span>')+'</td><td>'+(c.sales?yy(c.sales,c.salesE):'<span class="z">¥0</span>')+'</td><td>'+(c.cost?yy(c.cost,c.costE):'<span class="z">¥0</span>')+'</td><td class="b'+(c.gp<0?' neg':'')+'">'+yy(c.gp,c.gpE)+'</td>';
    const ML=m=>(+m.slice(5))+'月';
    const head=first=>'<thead><tr><th rowspan="2">'+first+'</th>'+months.map(m=>'<th colspan="4" class="mh">'+ML(m)+(m===now?'<small>（予約込み）</small>':'')+'</th>').join('')+'<th colspan="4" class="mh g">グロス（'+ML(months[0])+'〜）</th><th rowspan="2" class="mh av">月平均<br>粗利<small>（'+months.length+'か月）</small></th></tr><tr>'
      +months.concat(["g"]).map(m=>'<th class="sh'+(m==="g"?' g':'')+'">稼働日</th><th class="sh'+(m==="g"?' g':'')+'">売上<small>（予約分）</small></th><th class="sh'+(m==="g"?' g':'')+'">リース＋保険<small>（全車）</small></th><th class="sh'+(m==="g"?' g':'')+'">粗利</th>').join('')+'</tr></thead>';
    const line=(label,vs,cl)=>'<tr'+(cl?' class="'+cl+'"':'')+'><th class="nm">'+label+'</th>'+months.map(m=>tds(sumOf(vs,m))).join('')+tds(gross(vs)).replace(/<td/g,'<td data-g="1"')+(g=>'<td class="b av'+(g.gp<0?' neg':'')+'">'+yy(g.gp/months.length,g.gpE/months.length)+'</td>')(gross(vs))+'</tr>';   // 月平均粗利＝グロス粗利÷表示している月数（オーナー指示 2026-12-03）
    let h='<div class="fn-note"><b>ほかのタブとの違い</b>：売上は<b>予約の分だけ</b>（予約外の売上は入りません。サマリ・PLの売上＝予約＋予約外）。リース＋保険は<b>配車表に出ている全車</b>（未稼働の車も含む。PLのリース料も全車、保険料は稼働車だけ。配車表に来る前の月の車はPLに入りません）。テスト・氏名なしの予約はサマリ・PLと同じく除いています。</div><div class="fn-note">売上と稼働日数は<b>配車表と同じ数え方</b>です。売上＝その月に<b>返却した</b>予約（キャンセル除く・基本料金＋オプション−割引）。稼働日＝その月の中で貸し出していた日数。リース＋保険＝車両リストの今の月額（リースは税別）を、その月の配車表に出ている車に毎月かけています（配車表の車両マスターに稼働開始日が入っている車は、その月は稼働開始日からの日割り）。粗利＝売上−（リース＋保険）。月平均粗利＝グロスの粗利÷表示している月数（今月を含む）。今月は、これから返却される予約も入った見込みの数字です（配車表の今月の売上と同じ）。</div>'+TAX_NOTE_LI;
    // 全体
    h+='<div class="fn-h">全車の合計</div><div class="fn-tw"><table class="fn-t fn-vpl">'+head("")+'<tbody>'
      +["BUDDICA","HDM"].map(b=>{const l=list.filter(v=>normBrand(v.brand)===b);return l.length?line(BRL[b]+' <small>'+l.length+'台</small>',l,"sub"):'';}).join('')
      +line('全車 <small>'+list.length+'台</small>',list,"tot")+'</tbody></table></div>';
    // 1台ずつ（ブランド別 → クラス別）＝車両リストと同じ並び
    ["BUDDICA","HDM"].forEach(b=>{const l=list.filter(v=>normBrand(v.brand)===b); if(!l.length)return; const g=gross(l);
      h+='<div class="fn-bh" style="background:'+BRC[b]+'">'+BRL[b]+' <small>計 '+l.length+'台・グロス粗利 税込 '+yen(g.gp)+'（税別 '+yen(g.gpE)+'）</small></div>';
      h+='<div class="fn-tw"><table class="fn-t fn-vpl">'+head("車種名")+'<tbody>';
      V.classes.forEach(c=>{const gv=l.filter(v=>v.type===c.id); if(!gv.length)return;
        h+='<tr class="cg"><th colspan="'+(2+(months.length+1)*4)+'">'+esc(c.id)+' '+esc(c.name)+' <small>'+gv.length+'台</small></th></tr>';
        gv.forEach(v=>{h+=line(esc(v.name||v.code)+(v.plate_no?' <small>'+esc(v.plate_no)+'</small>':''),[v],"");});
        h+=line(esc(c.id)+' 小計',gv,"sub");
      });
      h+=line(BRL[b]+' 計',l,"tot")+'</tbody></table></div>';});
    body.innerHTML=h;
  }
  document.addEventListener("click",ev=>{if(ev.target&&ev.target.id==="vplReload")showVPL();});

  // ===== クラス別損益（オーナー指示 2026-12-03「クラスとしての成績・ランキング・増車判断につなげたい」）=====
  // 台数＝その月の配車表に出ている車（ブランド合算）。売上・件数＝車両別損益と同じ（返却月・bt_vehicle_pl_view を車の今のクラスで合計）。
  // 稼働率＝サマリ・KPIと同じ bt_mtg_h2 のクラス別（貸出日数÷稼働可能日数。稼働可能日数は稼働フラグONの車×日数−メンテ日）。原価＝リース＋保険（車両別損益と同じ）。
  // ランキング＝1台あたり月平均粗利（既定）。見出しを押すとその項目で並べ替え。
  let CPL=null, CPL_SORT="gpc";
  async function showCPL(){
    const body=$("finCPL"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{
      const [V,r,mtg]=await Promise.all([loadVehicles(),sb.rpc("bt_vehicle_pl_view",{p_key:VIEW_KEY,p_from:VPL_FROM+"-01"}),rpc("bt_mtg_h2")]);
      if(r.error)throw r.error;
      CPL={V,rows:r.data||[],mtg:(mtg&&mtg.data)||{}}; renderCPL();
    }catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  function renderCPL(){
    const {V,rows,mtg}=CPL, body=$("finCPL"), now=ymNow(), months=[];
    for(let m=VPL_FROM;m<=now;m=addYm(m,1))months.push(m);
    const vt={}; V.vs.forEach(v=>vt[v.code]=v);
    const z=()=>({cars:0,eq:0,adj:0,n:0,sales:0,cost:0,costE:0,rd:0,ad:0});
    const C={}; V.classes.forEach(c=>{C[c.id]={c,m:{}};months.forEach(m=>C[c.id].m[m]=z());});
    months.forEach(m=>{fleetOf(V,m).forEach(v=>{const x=C[v.type]&&C[v.type].m[m];if(!x)return;const f=opFrac(v,m);if(f<=0)return;x.cars++;x.eq+=f;const ie=leaseInsIE(v,m,f);x.cost+=ie.i;x.costE+=ie.e;
        if(f<1)x.adj+=Math.round(dimOf(m)*(1-f));});   // 稼働開始日より前の日は台数・原価・稼働可能日から除く（日割り）
      const u=(mtg[m]&&mtg[m].util)||{}; Object.keys(u).forEach(k=>{const x=C[k]&&C[k].m[m];if(x){x.rd+=+u[k].rd||0;x.ad+=+u[k].ad||0;}});
      Object.values(C).forEach(o=>{const x=o.m[m];x.ad=Math.max(0,x.ad-x.adj);});});
    rows.forEach(x=>{const v=vt[x.code],c=v&&C[v.type],mm=c&&c.m[x.ym];if(mm){mm.n+=+x.n||0;mm.sales+=+x.sales||0;}});
    // 期間の合計と平均
    const L=Object.values(C).map(o=>{const t=months.reduce((a,m)=>{const x=o.m[m];a.carM+=x.eq;a.n+=x.n;a.sales+=x.sales;a.cost+=x.cost;a.costE+=x.costE;a.rd+=x.rd;a.ad+=x.ad;return a;},{carM:0,n:0,sales:0,cost:0,costE:0,rd:0,ad:0});
      t.gp=t.sales-t.cost; t.salesE=t.sales/TXR; t.gpE=t.salesE-t.costE; t.unitE=t.n?t.salesE/t.n:null; t.scE=t.carM?t.salesE/t.carM:null; t.gpcE=t.carM?t.gpE/t.carM:null; t.cars=o.m[now].cars||o.m[months[months.length-1]].cars; t.util=t.ad?t.rd/t.ad:null; t.unit=t.n?t.sales/t.n:null;
      t.sc=t.carM?t.sales/t.carM:null; t.gpc=t.carM?t.gp/t.carM:null; t.nc=t.carM?t.n/t.carM:null; t.avgCars=t.carM/months.length;
      return {c:o.c,m:o.m,t};}).filter(o=>o.t.carM>0||o.t.n>0);
    const K=[["gpc","1台あたり月平均粗利",x=>yen(x)],["sc","1台あたり月平均売上",x=>yen(x)],["util","稼働率",x=>Math.round(x*100)+'%'],["nc","1台あたり月平均件数",x=>(Math.round(x*10)/10)+'件'],["unit","予約単価",x=>yen(x)],["gp","粗利（グロス）",x=>yen(x)]];
    const rank={}; K.forEach(([k])=>{const s=L.filter(o=>o.t[k]!=null).sort((a,b)=>b.t[k]-a.t[k]);rank[k]={};s.forEach((o,i)=>rank[k][o.c.id]=i+1);});
    const sorted=L.slice().sort((a,b)=>(b.t[CPL_SORT]??-1e15)-(a.t[CPL_SORT]??-1e15));
    const nK=L.length, medal=i=>i===1?'🥇':i===2?'🥈':i===3?'🥉':i;
    // 金額の欄は税込（大）＋税別（小）。順位は税込で付ける（税別でも順番は同じ＝売上・原価の比率が同じでない粗利だけは税込の並び）
    const MK={gpc:1,sc:1,unit:1,gp:1};
    const cell=(o,k,f)=>{const v=o.t[k];if(v==null)return '<td class="z">—</td>';const r=rank[k][o.c.id];return '<td class="'+(k==="gpc"||k==="gp"?'b':'')+(v<0?' neg':'')+(r<=3?' top':r>nK-3&&nK>5?' low':'')+'">'+(MK[k]?yen(v):f(v))+'<small class="rk">'+r+'位</small>'+(MK[k]?'<div class="tx">税別 '+yen(o.t[k+'E'])+'</div>':'')+'</td>';};
    const ML=m=>(+m.slice(5))+'月';
    // 集計期間をはっきり出す（オーナー指示 2026-12-03「集計期間を明記して」）
    const jd=(ym,d)=>(+ym.slice(0,4))+'年'+(+ym.slice(5))+'月'+d+'日', lastDay=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
    let h='<div class="fn-period">集計期間　<b>'+jd(months[0],1)+' 〜 '+jd(now,lastDay(now))+'</b>（'+months.length+'か月・返却日で数える）<small>'+ML(now)+'は今日（'+todayStr().slice(5).replace('-','/')+'）時点の予約を含む見込み</small></div>'
      +'<div class="fn-note"><b>ほかのタブとの違い</b>：売上は予約の分だけ（予約外の売上は入りません）。リース＋保険は配車表に出ている全車（PLはリース料＝全車、保険料＝稼働車だけ）。</div><div class="fn-note">クラスは HANDYMAN と BUDDICA の合算。<b>台数</b>＝その月の配車表に出ている車。<b>売上・件数</b>＝返却した月で数える（車両別損益と同じ）。<b>稼働率</b>＝貸出日数÷稼働可能日数（サマリ・KPIと同じ）。<b>粗利</b>＝売上−（リース＋保険）。<b>1台あたり月平均</b>＝期間の合計÷（各月の台数の合計）。配車表の車両マスターに<b>稼働開始日</b>が入っている車は、その月は稼働開始日からの日割りで台数・原価・稼働可能日を数えます（例：15日開始なら0.55台）。各欄の「◯位」は全クラスの中の順位（上位3つは緑、下位3つは赤）。見出しを押すとその項目で並べ替えます。</div>'+TAX_NOTE_LI;
    h+='<div class="fn-h">クラス別ランキング <small>'+jd(months[0],1)+'〜'+jd(now,lastDay(now))+'・並び順：'+K.find(k=>k[0]===CPL_SORT)[1]+'</small></div><div class="fn-tw"><table class="fn-t fn-cpl"><thead><tr><th>順位</th><th class="nm">クラス</th><th>台数<small>（今月・未稼働も含む全車）</small></th>'
      +K.map(([k,l])=>'<th class="srt'+(k===CPL_SORT?' on':'')+'" data-k="'+k+'">'+l+(k===CPL_SORT?' ▼':'')+'</th>').join('')
      +'<th>予約件数<small>（計）</small></th><th>売上<small>（計・予約分）</small></th><th>リース＋保険<small>（計・全車）</small></th></tr></thead><tbody>'
      +sorted.map((o,i)=>'<tr><td class="b">'+medal(i+1)+'</td><th class="nm">'+esc(o.c.id)+' <small>'+esc(o.c.name)+'</small></th><td>'+o.t.cars+'台</td>'
        +K.map(([k,,f])=>cell(o,k,f)).join('')+'<td>'+o.t.n+'件</td><td>'+yy(o.t.sales,o.t.salesE)+'</td><td>'+yy(o.t.cost,o.t.costE)+'</td></tr>').join('');
    const A=L.reduce((a,o)=>{const t=o.t;a.carM+=t.carM;a.n+=t.n;a.sales+=t.sales;a.cost+=t.cost;a.costE+=t.costE;a.rd+=t.rd;a.ad+=t.ad;a.cars+=t.cars;return a;},{carM:0,n:0,sales:0,cost:0,costE:0,rd:0,ad:0,cars:0});
    const gpA=A.sales-A.cost, sE=A.sales/TXR, gpAE=sE-A.costE;
    h+='<tr class="tot"><td></td><th class="nm">全クラス</th><td>'+A.cars+'台</td><td class="b">'+yy(A.carM?gpA/A.carM:0,A.carM?gpAE/A.carM:0)+'</td><td>'+yy(A.carM?A.sales/A.carM:0,A.carM?sE/A.carM:0)+'</td><td>'+(A.ad?Math.round(A.rd/A.ad*100)+'%':'—')+'</td><td>'+(A.carM?Math.round(A.n/A.carM*10)/10:0)+'件</td><td>'+(A.n?yy(A.sales/A.n,sE/A.n):'—')+'</td><td class="b">'+yy(gpA,gpAE)+'</td><td>'+A.n+'件</td><td>'+yy(A.sales,sE)+'</td><td>'+yy(A.cost,A.costE)+'</td></tr></tbody></table></div>';
    // 月別の推移（クラス×月）
    h+='<div class="fn-h">月別（クラスごと） <small>'+jd(months[0],1)+'〜'+jd(now,lastDay(now))+'</small></div><div class="fn-tw"><table class="fn-t fn-cpl fn-cplm"><thead><tr><th rowspan="2" class="nm">クラス</th>'+months.map(m=>'<th colspan="6" class="mh">'+ML(m)+(m===now?'<small>（予約込み）</small>':'')+'</th>').join('')+'</tr><tr>'
      +months.map(()=>'<th class="sh d">台数</th><th class="sh">件数</th><th class="sh">売上</th><th class="sh">稼働率</th><th class="sh">粗利</th><th class="sh">1台あたり粗利</th>').join('')+'</tr></thead><tbody>'
      +sorted.map(o=>'<tr><th class="nm">'+esc(o.c.id)+' <small>'+esc(o.c.name)+'</small></th>'+months.map(m=>{const x=o.m[m],gp=x.sales-x.cost,sE=x.sales/TXR,gpE=sE-x.costE;return '<td class="d">'+x.cars+'</td><td>'+x.n+'</td><td>'+yy(x.sales,sE)+'</td><td>'+(x.ad?Math.round(x.rd/x.ad*100)+'%':'—')+'</td><td class="b'+(gp<0?' neg':'')+'">'+yy(gp,gpE)+'</td><td class="'+(gp<0?'neg':'')+'">'+(x.eq?yy(gp/x.eq,gpE/x.eq):'—')+'</td>';}).join('')+'</tr>').join('')
      +'</tbody></table></div>';
    body.innerHTML=h;
  }
  document.addEventListener("click",ev=>{const t=ev.target;if(!t)return;if(t.id==="cplReload")showCPL();const th=t.closest&&t.closest("#finCPL th.srt");if(th&&CPL){CPL_SORT=th.dataset.k;renderCPL();}});

  // ===== 増車候補（オーナー指示 2026-12-03「クラス別損益からアルゴリズムで増車すべきクラスを。実績データから。リース料なども含みで」）=====
  // 考え方（大手の指標に合わせる）：①稼働率＝貸し出していた台日÷出せる台日（Hertz・Avis の Vehicle Utilization と同じ時間ベース）
  //   ②満車日＝そのクラスが全部出払った日＝断った可能性のある需要（取りこぼし）。増車で取れるのはこの日の需要だけ
  //   ③1日あたり単価（RPD）＝売上÷貸し出していた台日 ④1台の月コスト＝リース＋保険＋車検予算÷12＋点検予算÷6（車両リストの維持コスト）
  //   増車1台の見込み月粗利＝満車日数(月あたり)×獲得率×RPD×(1−手数料率) − 1台の月コスト。プラスなら「追加の1台が利益を生む」。
  // データ＝bt_class_day_view（実績＝11/1〜昨日、先行＝今日〜60日の予約）・bt_vehicle_pl_view（売上・貸出台日）・車両リスト（コスト）。
  const UPC_DEF={g:50,fee:15,uHi:75,uMid:65,minAv:60};
  let UPC=null;
  const upcCfg=()=>{try{return Object.assign({},UPC_DEF,JSON.parse(localStorage.getItem("bt_upc_cfg")||"{}"));}catch(e){return Object.assign({},UPC_DEF);}};
  async function showUPC(){
    const body=$("finUPC"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{
      const t=todayStr(), y=new Date(Date.parse(t)-864e5).toISOString().slice(0,10), f60=new Date(Date.parse(t)+59*864e5).toISOString().slice(0,10);
      const [V,pl,past,fut]=await Promise.all([loadVehicles(),
        sb.rpc("bt_vehicle_pl_view",{p_key:VIEW_KEY,p_from:VPL_FROM+"-01"}),
        sb.rpc("bt_class_day_view",{p_key:VIEW_KEY,p_from:VPL_FROM+"-01",p_to:y}),
        sb.rpc("bt_class_day_view",{p_key:VIEW_KEY,p_from:t,p_to:f60})]);
      [pl,past,fut].forEach(r=>{if(r.error)throw r.error;});
      UPC={V,pl:pl.data||[],past:past.data||[],fut:fut.data||[],t,y,f60}; renderUPC();
    }catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  function renderUPC(){
    const {V,pl,past,fut,t,y,f60}=UPC, body=$("finUPC"), P=upcCfg(), now=ymNow();
    const jd=s=>(+s.slice(5,7))+'/'+(+s.slice(8,10));
    const vt={}; V.vs.forEach(v=>vt[v.code]=v);
    const cls=V.classes.map(c=>({c,cars:fleetOf(V,now).filter(v=>v.type===c.id&&opFrac(v,now)>0)}));
    const sum=(arr,k,f)=>arr.filter(f).reduce((s,x)=>s+(+x[k]||0),0);
    const rows=cls.map(({c,cars})=>{
      const P1=past.filter(x=>x.cls===c.id), F1=fut.filter(x=>x.cls===c.id);
      const av=sum(P1,'av',()=>1), rt=sum(P1,'rt',()=>1), full=sum(P1,'full',()=>1), days=sum(P1,'days',()=>1);
      const fav=sum(F1,'av',()=>1), frt=sum(F1,'rt',()=>1), ffull=sum(F1,'full',()=>1), fdays=sum(F1,'days',()=>1);
      let sales=0, rdays=0; pl.forEach(x=>{const v=vt[x.code];if(v&&v.type===c.id&&x.ym<=now){sales+=+x.sales||0;rdays+=+x.days||0;}});
      // 税込・税別（2026-12-25）：判定は税別どうしで計算（売上÷1.1・リースは税別のまま）。画面は税込（大）と税別（小）を並べる
      const rpdI=rdays?sales/rdays:null, rpd=rpdI!=null?rpdI/TXR:null, cIE=cars.length?cars.reduce((s,v)=>ieAdd(s,monthlyIE(v)),{i:0,e:0}):null, cost=cIE?cIE.e/cars.length:null, costI=cIE?cIE.i/cars.length:null;
      const u=av?rt/av:null, fr=days?full/days:null, fullM=days?full/days*30:0;
      const addDays=Math.min(30,fullM*P.g/100), addRev=rpd!=null?addDays*rpd*(1-P.fee/100):null;
      const gp=(addRev!=null&&cost!=null)?addRev-cost:null, gpI=(addRev!=null&&costI!=null)?addRev*TXR-costI:null;
      const be=(rpd&&cost!=null)?cost/(rpd*(1-P.fee/100))/(P.g/100):null;   // 損益分岐に必要な満車日数（月あたり）
      let lv,why=[];
      if(!cars.length){lv="na";why.push("今の台数が0台");}
      else if(av<P.minAv){lv="na";why.push("実績が少ない（出せる台日 "+av+" ＜ "+P.minAv+"）");}
      else{
        const okU=u>=P.uHi/100, midU=u>=P.uMid/100, okG=gp!=null&&gp>0;
        if(okU&&okG)lv="go";else if((midU&&okG)||(okU&&gp!=null&&gp>-cost*0.3))lv="mid";else lv="no";
        why.push("稼働率 "+Math.round(u*100)+"%"+(okU?"（目安 "+P.uHi+"% 以上）":midU?"（"+P.uMid+"〜"+P.uHi+"%）":"（"+P.uMid+"% 未満）"));
        why.push("満車 "+full+"日／"+days+"日（月あたり "+(Math.round(fullM*10)/10)+"日）");
        why.push(gp==null?"単価かコストが不明":"増車1台の見込み月粗利（税別） "+yen(gp)+(be!=null?"（黒字に必要な満車日：月 "+(Math.round(be*10)/10)+"日）":""));
        if(fdays)why.push("先60日の予約で満車 "+ffull+"日・予約済み稼働率 "+(fav?Math.round(frt/fav*100):0)+"%");
      }
      return {c,cars,av,rt,full,days,u,fr,fullM,rpd,rpdI,cost,costI,addDays,addRev,gp,gpI,be,lv,why,ffull,fdays,fu:fav?frt/fav:null};
    });
    // 順位（オーナー指示 2026-12-03「ランキング形式にして」）＝増車1台の見込み月粗利の大きい順（同じなら稼働率の高い順）。判定なしは順位なしで最後
    rows.sort((a,b)=>((a.lv==="na")-(b.lv==="na"))||((b.gp??-1e12)-(a.gp??-1e12))||((b.u??0)-(a.u??0)));
    let rk=0; rows.forEach(r=>{r.rank=r.lv==="na"?null:++rk;});
    const medal=n=>n==null?'—':n===1?'🥇 1位':n===2?'🥈 2位':n===3?'🥉 3位':n+'位';
    // 判定の理由（オーナー指示 2026-12-03「各クラスを判定した理由も必ず明記して」）＝要件ごとに 満たす✓／満たさない✗ と実際の数字、最後に結論
    const ok=b=>b?'<b class="ok">✓</b>':'<b class="ng">✗</b>';
    // 判定の理由（短く・オーナー指摘「テキスト多すぎ」）：要件①②③を数字と✓✗のチップで、結論は一言
    const chip=(t,b)=>'<span class="upc-chip '+(b?'y':'n')+'">'+t+' '+(b?'✓':'✗')+'</span>';
    rows.forEach(r=>{
      if(r.lv==="na"){r.reason=!r.cars.length?'台数0台':chip('実績 '+r.av+'台日',false)+' 少なすぎ';r.short=r.reason;return;}
      const uOk=r.u>=P.uHi/100, gOk=r.gp>0, lim=Math.round(r.cost*0.3);
      const chips=chip('稼働率 '+Math.round(r.u*100)+'%',uOk)+chip('粗利（税別） '+yen(r.gp),gOk)+chip('実績 '+r.av+'台日',true);
      const concl=r.lv==="go"?'全部✓':r.lv==="mid"?(gOk?'稼働率'+P.uMid+'%以上で粗利プラス':'赤字が月コストの30%以内'):(r.u<P.uMid/100?'稼働率が低い':!gOk?'粗利マイナス':'');
      const be=!gOk&&r.be!=null?'<span class="upc-be">黒字には満車 月'+(Math.round(r.be*10)/10)+'日（今 '+(Math.round(r.fullM*10)/10)+'日）</span>':'';
      r.reason=chips+'<span class="upc-cc">→ '+concl+'</span>'+be;
    });
    const LB={go:["増車推奨","#15803d","#f0fdf4"],mid:["検討","#b45309","#fffbeb"],no:["見送り","#78716c","#f5f5f4"],na:["判定なし","#a8a29e","#fafaf9"]};
    const pct=x=>x==null?'—':Math.round(x*100)+'%';
    let h='<div class="fn-period">実績　<b>'+(+VPL_FROM.slice(0,4))+'年'+(+VPL_FROM.slice(5))+'月1日 〜 '+jd(y)+'</b><small>先60日＝今日〜'+jd(f60)+'の予約（参考）</small></div>';
    // 要件＝定義（オーナー指示 2026-12-03「必ず要件＝定義を明記して」）。判定の要件と、使う言葉の定義（式・データの出どころ）を表で出す。数字の入力欄は変更可・この端末に保存
    const IN=k=>'<input class="upc-in" data-k="'+k+'" value="'+P[k]+'">';
    h+='<details class="upc-fold"><summary>判定の要件と言葉の定義（式・データの出どころ）</summary><div class="fn-h">判定の要件</div><div class="fn-tw"><table class="fn-t upc-def"><thead><tr><th>判定</th><th>要件（すべて満たすこと）</th></tr></thead><tbody>'
      +'<tr><th><span class="upc-tag" style="background:#f0fdf4;color:#15803d">増車推奨</span></th><td>① 稼働率 ≧ '+IN("uHi")+'%　② 増車1台の見込み月粗利 ＞ 0円　③ 出せる台日 ≧ '+IN("minAv")+'台日</td></tr>'
      +'<tr><th><span class="upc-tag" style="background:#fffbeb;color:#b45309">検討</span></th><td>③を満たし、次のどちらか：(a) 稼働率 ≧ '+IN("uMid")+'% かつ 見込み月粗利 ＞ 0円　(b) 稼働率 ≧ '+P.uHi+'% かつ 見込み月粗利 ≧ −（1台の月コスト × 30%）</td></tr>'
      +'<tr><th><span class="upc-tag" style="background:#f5f5f4;color:#78716c">見送り</span></th><td>③を満たし、増車推奨・検討のどちらにも当たらない</td></tr>'
      +'<tr><th><span class="upc-tag" style="background:#fafaf9;color:#a8a29e">判定なし</span></th><td>今の台数が0台、または 出せる台日 ＜ '+P.minAv+'台日（実績が少なすぎる）</td></tr>'
      +'</tbody></table></div>';
    const DEF=[
      ["実績期間",'2026年'+(+VPL_FROM.slice(5))+'月1日 〜 昨日（'+jd(y)+'）',"—"],
      ["先行期間",'今日 〜 60日後（'+jd(t)+'〜'+jd(f60)+'）。判定には使わず参考に表示',"—"],
      ["出せる車（その日）","そのクラスの車のうち、①その月の稼働フラグがON（未設定は車の有効フラグ）②運用期間内（入替の開始日〜終了日）③稼働開始日以降 ④配車表のメンテ枠（車検・点検・修理・安全在庫など）が入っていない車。送迎車は除く","配車表（車両・稼働フラグ・メンテ枠）"],
      ["貸し出していた車（その日）","出せる車のうち、その日が貸出日〜返却日に入る予約（キャンセル除く）が配車されている車。1日1台は1回だけ数える","配車表（予約・配車）"],
      ["出せる台日","実績期間の毎日の「出せる車」の台数の合計","同上"],
      ["貸出台日","実績期間の毎日の「貸し出していた車」の台数の合計","同上"],
      ["稼働率","貸出台日 ÷ 出せる台日（時間ベース。Hertz・Avis の Vehicle Utilization と同じ考え方）","同上"],
      ["満車日","出せる車が1台以上あり、貸し出していた車 ≧ 出せる車 の日（そのクラスはそれ以上の予約を受けられなかった日）","同上"],
      ["満車日（月あたり）","満車日数 ÷ 実績期間の日数 × 30","同上"],
      ["1日あたり単価","11月〜今月に返却した予約の売上 ÷ その予約の貸出台日（売上＝基本料金＋オプション−割引、どちらも0なら料金。キャンセル除く）","配車表（予約）＝車両別損益と同じ"],
      ["1台の月コスト","そのクラスの今の車の平均（リース月額 ＋ 保険月額 ＋ 車検予算 ÷ 12 ＋ 点検予算 ÷ 6）。リースは税別（税込＝×1.1）、保険は消費税なし、車検予算・点検予算は税区分の記録なし（税込・税別とも入力値のまま）","車両リスト（車両マスター）"],
      ["税込・税別","大きい数字＝税込、下の小さい「税別」＝税抜き（消費税10%）。1日あたり単価は予約の売上（税込）から出し、税別＝÷1.1。判定・順位・黒字に必要な満車日は税別どうし（売上÷1.1 と 税別のコスト）で計算","計算"],
      ["獲得率",IN("g")+'%：満車日にもう1台あれば、その日が埋まると見込む割合（断った予約の数が分からないための仮定）',"設定値"],
      ["手数料",IN("fee")+'%：見込み売上から引く OTA 手数料など',"設定値"],
      ["増車1台の見込み貸出日（月）","満車日（月あたり）× 獲得率（上限30日）","計算"],
      ["増車1台の見込み月粗利","見込み貸出日（月）× 1日あたり単価 ×（1 − 手数料）− 1台の月コスト","計算"],
      ["黒字に必要な満車日（月）","1台の月コスト ÷（1日あたり単価 ×（1 − 手数料））÷ 獲得率。満車日（月あたり）がこれを超えると見込み月粗利がプラスになる","計算"],
      ["判定の理由","要件①②③を1つずつ、実際の数字と ✓（満たす）／✗（満たさない）で示し、どの要件で増車推奨・検討・見送りになったかを書く","計算"],
      ["順位","増車1台の見込み月粗利の大きい順（同じなら稼働率の高い順）。＝1台増やしたときに一番もうかる見込みのクラスが1位。判定なしのクラスは順位をつけない","計算"],
      ["先60日 満車日・予約済み稼働率","先行期間について、今入っている予約だけで数えた満車日と稼働率（これから予約が入るので増える）","配車表（予約）"]
    ];
    h+='<div class="fn-h">言葉の定義</div><div class="fn-tw"><table class="fn-t upc-def"><thead><tr><th>言葉</th><th>定義（式）</th><th>データの出どころ</th></tr></thead><tbody>'
      +DEF.map(([a,b,c])=>'<tr><th>'+a+'</th><td>'+b+'</td><td class="src">'+c+'</td></tr>').join('')
      +'</tbody></table></div><div class="upc-sm">入力欄の数字を変えると判定がすぐ変わり、この端末だけに保存されます。<button class="btn upc-reset">既定に戻す</button>（既定＝稼働率の目安 '+UPC_DEF.uHi+'%・'+UPC_DEF.uMid+'%、獲得率 '+UPC_DEF.g+'%、手数料 '+UPC_DEF.fee+'%、最小 '+UPC_DEF.minAv+'台日）</div></details>';
    h+='<div class="upc-one">判定＝<b>増車1台の見込み月粗利</b>（満車日×獲得率'+P.g+'%×1日単価×（1−手数料'+P.fee+'%）− 1台の月コスト）がプラスで、稼働率'+P.uHi+'%以上なら増車推奨。</div>';
    // 推奨カード
    const go=rows.filter(r=>r.lv==="go"||r.lv==="mid");
    h+='<div class="fn-h">増車候補</div>'+(go.length?'<div class="upc-cards">'+go.map(r=>{const L=LB[r.lv];return '<div class="upc-card" style="border-top:4px solid '+L[1]+'"><div class="upc-rk">'+medal(r.rank)+'</div><div class="upc-tag" style="background:'+L[2]+';color:'+L[1]+'">'+L[0]+'</div><div class="upc-cls">'+esc(r.c.id)+' <small>'+esc(r.c.name)+'</small></div><div class="upc-gp">増車1台の見込み <b class="'+(r.gpI<0?'neg':'')+'">'+yen(r.gpI)+'</b>/月 <small class="tx">税別 '+yen(r.gp)+'</small></div><div class="upc-why">'+r.reason+'</div></div>';}).join('')+'</div>':'<div class="fn-empty">今の実績では、増車推奨・検討のクラスはありません。</div>');
    // 全クラス表
    h+='<div class="fn-h">増車ランキング（全クラス） <small>増車1台の見込み月粗利の大きい順</small></div><div class="fn-tw"><table class="fn-t fn-upc"><thead><tr><th>順位</th><th class="nm">クラス</th><th>判定</th><th>台数</th><th>稼働率</th><th>満車日</th><th>満車日<small>（月あたり）</small></th><th>1日あたり単価</th><th>1台の月コスト</th><th>増車1台の<br>見込み月粗利</th><th>先60日<br>満車日</th><th>先60日<br>予約済み稼働率</th><th class="rs">理由</th></tr></thead><tbody>'
      +rows.map(r=>{const L=LB[r.lv];return '<tr'+(r.rank&&r.rank<=3?' class="top3"':'')+'><td class="b rkc">'+medal(r.rank)+'</td><th class="nm">'+esc(r.c.id)+' <small>'+esc(r.c.name)+'</small></th><td><span class="upc-tag" style="background:'+L[2]+';color:'+L[1]+'">'+L[0]+'</span></td><td>'+r.cars.length+'台</td><td>'+pct(r.u)+'</td><td>'+r.full+'/'+r.days+'日</td><td>'+(Math.round(r.fullM*10)/10)+'日</td><td>'+(r.rpd==null?'—':yy(r.rpdI,r.rpd))+'</td><td>'+(r.cost==null?'—':yy(r.costI,r.cost))+'</td><td class="b'+(r.gpI<0?' neg':'')+'">'+(r.gp==null?'—':yy(r.gpI,r.gp))+'</td><td>'+r.ffull+'日</td><td>'+pct(r.fu)+'</td><td class="rs">'+r.reason+'</td></tr>';}).join('')
      +'</tbody></table></div><div class="fn-note">⚠️実績は'+(+VPL_FROM.slice(5))+'月から。繁忙期（夏休み・年末年始など）はまだ入っていません。</div>';
    body.innerHTML=h;
  }
  document.addEventListener("change",ev=>{const el=ev.target;if(!el.matches||!el.matches("#finUPC .upc-in"))return;const P=upcCfg(),k=el.dataset.k,n=parseFloat(el.value);if(!isFinite(n))return;P[k]=n;try{localStorage.setItem("bt_upc_cfg",JSON.stringify(P));}catch(e){}if(UPC)renderUPC();});
  document.addEventListener("click",ev=>{const t=ev.target;if(!t)return;if(t.id==="upcReload")showUPC();if(t.classList&&t.classList.contains("upc-reset")){try{localStorage.removeItem("bt_upc_cfg");}catch(e){}if(UPC)renderUPC();}});

  // ===== PLサマリ（オーナー指示 2026-12-04「対象店舗のPLサマリ」「勘定科目だけのPL」）：この店の PL を勘定科目の行だけで出す。PL タブと同じ loadPL・plMonth（数字を別に計算しない）。読むだけ・入力は PL タブ
  let PLS_FY=null;
  async function showPLS(){
    const body=$("finPLS"); if(!body)return;
    body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{
      const D=await loadPL(); if(PLS_FY==null)PLS_FY=pfOf(ymNow());
      const M=pfMonths(PLS_FY), cur=ymNow(), R=M.map(m=>plMonth(D,m));
      const cell=(v,b)=>'<td class="'+(b?'b':'')+(v<0?' neg':'')+'">'+(v<0?'('+num(-v)+')':num(v))+'</td>';
      let h='<div class="fn-bar">'+pfSel("plsFy",PLS_FY)+'<button class="btn" id="plsReload">🔄 最新に更新</button></div>'
        +'<div class="fn-tw"><table class="fn-t fn-m fn-pl"><thead><tr><th>勘定科目</th>'+M.map(m=>'<th class="'+(m===cur?'now':'')+'">'+m.slice(0,4)+'年'+(+m.slice(5))+'月</th>').join('')+'<th>合計</th></tr></thead><tbody>';
      // 行＝売上・原価・粗利・販管費・利益（オーナー 2026-12-04「売上 原価 粗利 固定費 変動費 利益」→「固定費 変動費→販管費」）
      // 税込・税別（オーナー 2026-12-25「PLサマりタブも」）：科目ごとに 税込・税別 の2行
      // 販管費の下に「うちリース料」（オーナー 2026-12-25「PLサマリにリース料を販管費下にハイライトで追加」）：販管費の内数。PLのリース料の行と同じ額（税込＝車両リストの月額×1.1）。合計・利益の計算には足さない
      [["売上","tot",o=>o["売上高"]],["原価","",o=>o["売上原価"]],["粗利","tot",o=>o["粗利"]],["販管費","",o=>o["販管費合計"]],["└ うちリース料","pls-ls",o=>o["リース料"]],["利益","tot pf",o=>o["営業利益"]]].forEach(([n,cls,f])=>{
        [["inc","税込"],["ex","税別"]].forEach(([b,lb])=>{const vs=R.map(r=>Math.round(f(r[b])||0)), t=vs.reduce((s,v)=>s+v,0);
          h+='<tr class="'+cls+(b==="ex"?' txr':'')+'"><th>'+n+' <small class="txl">'+lb+'</small></th>'+vs.map(v=>cell(v)).join('')+cell(t,true)+'</tr>';});});
      h+='</tbody></table></div>'+TAX_NOTE+'<div class="fn-note">PL タブと同じ数字です。売上＝売上高、原価＝売上原価、販管費＝販管費合計、利益＝営業利益。「うちリース料」は販管費に含まれる額（PLのリース料の行と同じ）で、利益の計算に二重には入れていません。金額の入力・修正は PL タブで行います。</div>';
      body.innerHTML=h;
      $("plsFy").onchange=e=>{PLS_FY=+e.target.value;showPLS();};
      $("plsReload").onclick=showPLS;
    }catch(e){body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  const taxFree=a=>TAX_FREE.has(String(a||"").split("/")[0]);   // 消費税のかからない科目（数値計画シミュレーションも同じ扱い）
  // 事業計画タブ（bt-plan.js、オーナー指示 2026-12-27）が PL と同じ計算を使うための入口（数字を別に計算しない）
  // spSplit＝支出タブと同じ分け方（会計タブ／車両リスト・OTAなど／業務委託費／PLの手入力）でその月の支出を返す（spModel をそのまま使う。会計の明細行は渡さない＝金額は PL の数字から）
  const spSplit=(D,ym)=>{const keep=SP_PL;SP_PL=D;try{return spModel([],ym);}finally{SP_PL=keep;}};
  const _bp={loadPL,plMonth,fleetOf,isAct,firstAct,leaseAt,costParts,isHDM,insOn,PL,plCostGroup,ymNow,addYm,esc,num,spSplit,SP_GRP,spKeys,itkT,itkLbl,isItk,ITK_T,ITK_CO,TAX_FREE,MAN_EX};
  return {_bp,taxFree,showPLS,showFleet,showSpend,showPL,showVPL,showCPL,showUPC,summary,planFleetCosts,planPLExpenses};
})();
