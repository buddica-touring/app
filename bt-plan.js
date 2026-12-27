// 事業計画タブ（オーナー指示 2026-12-27「事業計画タブを追加　様式は添付フォーマット　BTとHDM を一旦分けてグロスで出す形　運用台数必須」）
//   様式＝本部の資金繰りページの「PL」（月が横・起算は高松PLと同じ10月〜翌9月・実績/計画・税込/税抜・合計・構成比・全体/内訳のタブ）。
//   高松の画面なので、他店（那覇・札幌・本社）の金額は出さない。那覇は「月の山谷の割合」だけ使う。
//   数字の作り方（オーナー 同日「十一月12月の実績を参考に作ってみて」「台数と稼働率」「単価を流入が多い月で流動性作る」「那覇と同じシーズナルに」「税込660の売上にしたい」「アベレージ」）：
//     実績の月＝PLタブと同じ計算（FIN._bp.plMonth）・店舗KPIと同じ売上/稼働（bt_mtg_h2）。
//     計画の月＝ブランドごとに 運用台数（配車表の車・稼働フラグ）× 日数 × 稼働率（11・12月の実績）× 1日単価（11・12月の実績を、那覇の山谷で月ごとに上げ下げ）。
//     660万円の目標と差の行は1版目には入れない（オーナー 同日「一旦気にしなくていい」「まずは実績からどうなるかで」）。
//     AA（BUDDICAの高級車）は別の行（オーナー 同日「AAの考慮して」）。AAの稼働率・1日単価は画面の入力欄で変えられる（空欄＝実績。この端末に保存）。
//   変えるところは下の BP_CFG の1か所だけ。
window.BP=(function(){
  const BP_CFG={
    fyStart:"2026-10",                 // 起算＝2026年10月（オーナー 2026-12-27「起算日は10月からにして」「10月11月は実績」）：10月〜翌9月
    base:["2026-11","2026-12"],        // 台数・稼働率・単価・費用の割合を取る月（オーナー 2026-12-27「十一月12月の実績を参考に」）
    aaClass:"AA",
    // 目標・実績・差異（オーナー 2026-12-27「目標　実績　差異　で」「そろえていく」）：目標を計算で置く最初の月。これより前の月は、その時に決まっていた売上の目標だけ
    targetFrom:"2026-12",
    // 支出の目標（オーナー 2026-12-27「支出タブを基本に　売上によって　自動で変わる箇所だけ連動させてあとは一旦固定で」）：
    //   売上に連動＝支払手数料だけ（PLの式が OTA売上×手数料率（BUDDICA 16%・HANDYMAN 18%）＝売上で決まる科目）。率＝下の fixedFrom の月の 支払手数料÷売上。
    //   リース料・保険料＝車両リスト（月ごとの今のリース額・保険。PLと同じ）。広告運用＝広告宣伝費×20%（PLと同じ）。
    //   それ以外＝fixedFrom の月の支出タブ（＝PL）の額で毎月固定。fixedSkip の科目はその月だけの支出なので入れない。額を変える時は fixedOverride に「科目:税込の月額」を書く
    fixedFrom:"2026-11",
    fixedSkip:["車検","点検"],
    fixedOverride:{},
    pastTarget:{"2026-10":4000000,"2026-11":5000000},   // 売上の目標（税込）＝店舗KPI画面の T_REV_OCT・T_REV（bt-mtg-2026h2.html）。ほかの行の当時の目標は無いので空欄                      // BUDDICAの中で別に出すクラス（オーナー 2026-12-27「AAの考慮して」：高級車は単価が高く稼働が低いので混ぜない）
    // 月の山谷（暦の月→重み）：本部の資金繰りページ「PL」の那覇店の月別売上（2026年11月実績・12月〜2027年10月計画、2026-12-27時点）の割合。金額ではなく割合だけ使う
    season:{1:5134386,2:5402574,3:6022627,4:5785984,5:5408000,6:4697571,7:7327363,8:8814172,9:6134868,10:6028425,11:4844933,12:4239000},
    seasonSrc:"那覇店の月別売上の割合（本部の資金繰りページ「PL」・2026-12-27時点）"
  };
  const F=()=>FIN._bp;
  const TX=1.1, BR=[["BT","BUDDICA","#047857"],["HDM","HANDYMAN","#1e3a8a"]];
  // 運用の区分：BUDDICA を AA と AA以外に分ける（台数・稼働率・単価・売上）。費用はブランド単位
  const SEG=[["AA","BUDDICA AA（高級車）","BT"],["BTX","BUDDICA AA以外","BT"],["HDM","HANDYMAN","HDM"]];
  const AA_KEY="bt_bp_aa";   // AAの稼働率・単価の入力（この端末に保存）
  const aaIn=()=>{try{return JSON.parse(localStorage.getItem(AA_KEY)||"{}")||{};}catch(e){return {};}};
  const $=id=>document.getElementById(id);
  let D=null, VIEW="all", TAXV="inc";

  const months=()=>{const a=[];for(let i=0;i<12;i++)a.push(F().addYm(BP_CFG.fyStart,i));return a;};
  const dim=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  const sIdx=(()=>{const v=BP_CFG.season,m=Object.values(v).reduce((a,b)=>a+b,0)/12;return ym=>v[+ym.slice(5)]/m;})();   // 暦の月ごとの山谷（平均＝1）
  // 予約のブランド別の売上（店舗KPI bt_mtg_h2 の chan＝予約のブランド|経路）。HDM＝予約のブランドが HDM、それ以外＝BUDDICA
  function brandSales(mt){const o={BT:0,HDM:0};if(!mt||!mt.chan)return o;Object.keys(mt.chan).forEach(k=>{const r=+(mt.chan[k]&&mt.chan[k].r)||0;if(k.indexOf("HDM|")===0)o.HDM+=r;else o.BT+=r;});return o;}
  // 稼働フラグ：その月の記録 → なければその車の一番近い過去の記録 → なければ車両マスターの稼働（店舗KPIと同じ）
  function actOf(V,ym,v){const code=v.code,m=V.K[ym];if(m&&code in m)return m[code]!==false;const ks=Object.keys(V.K).filter(k=>k<ym).sort().reverse();for(const k of ks){const x=V.K[k];if(x&&code in x)return x[code]!==false;}return v.active!==false;}
  const brOf=v=>F().isHDM(v)?"HDM":"BT";
  // ブランドごとの車の費用（PLの vehCost と同じ数え方をブランドで分けたもの）：リース料＝稼働車＋初めて稼働した月以降の未稼働車（税別）／保険＝BUDDICAは稼働車・HANDYMANは保険の期間
  function vehBrand(V,ym){
    const f=F(), s={BT:{n:0,lease:0,ins:0,aa:0},HDM:{n:0,lease:0,ins:0,aa:0}}, k0=Object.keys(V.K).sort()[0];
    f.fleetOf(V,ym).forEach(v=>{const b=brOf(v), a=actOf(V,ym,v);if(a){s[b].n++;if(b==="BT"&&v.type===BP_CFG.aaClass)s[b].aa++;}
      if(!k0||ym<k0)return;
      const fa=a?null:f.firstAct(V,v.code), got=a||(fa&&fa<=ym);if(got)s[b].lease+=f.leaseAt(v,ym);
      const ins=f.costParts(v).ins;if(b==="HDM"){if(f.insOn(v,ym,got))s[b].ins+=ins;}else if(a)s[b].ins+=ins;});
    return s;
  }
  const FEE={BT:0.16,HDM:0.18};   // OTA手数料率（PLと同じ：BUDDICA 16%・HANDYMAN 18%）

  async function load(P0){
    const P=P0||await F().loadPL(); const M=months(), cur=F().ymNow();
    const R={}; M.concat(BP_CFG.base).forEach(m=>{if(!R[m])R[m]=F().plMonth(P,m);});
    // 月ごとの実績（ブランド別）
    const A={}; M.concat(BP_CFG.base).forEach(m=>{if(A[m])return;const mt=P.sales[m]||null, bs=brandSales(mt), ub=(mt&&mt.util_brand)||{}, vb=vehBrand(P.V,m), fb=P.feeB&&P.feeB[m]||{};
      const au=(mt&&mt.util_cb&&mt.util_cb["BT|"+BP_CFG.aaClass])||{}, as=(mt&&mt.cls_cb&&mt.cls_cb["BT|"+BP_CFG.aaClass])||{};
      const bt={n:mt?+mt.nbt||0:vb.BT.n,rd:+(ub.BT&&ub.BT.rd)||0,ad:+(ub.BT&&ub.BT.ad)||0,sales:bs.BT}, aa={n:mt?+au.n||0:vb.BT.aa,rd:+au.rd||0,ad:+au.ad||0,sales:+as.r||0};
      A[m]={mt,R:R[m],vb,b:{
        BT:Object.assign({fee:(+fb.b||0)*FEE.BT},bt), HDM:{n:mt?+mt.nhd||0:vb.HDM.n,rd:+(ub.HDM&&ub.HDM.rd)||0,ad:+(ub.HDM&&ub.HDM.ad)||0,sales:bs.HDM,fee:(+fb.h||0)*FEE.HDM},
        AA:aa, BTX:{n:bt.n-aa.n,rd:bt.rd-aa.rd,ad:bt.ad-aa.ad,sales:bt.sales-aa.sales}},
        other:(R[m].o["売上高"]||0)-bs.BT-bs.HDM};});
    // 基準（11・12月の実績）
    const B={b:{}}, bm=BP_CFG.base, si=sIdx;
    ["AA","BTX","HDM","BT"].forEach(k=>{const rd=bm.reduce((s,m)=>s+A[m].b[k].rd,0), ad=bm.reduce((s,m)=>s+A[m].b[k].ad,0), cap=bm.reduce((s,m)=>s+A[m].b[k].n*dim(m),0), sl=bm.reduce((s,m)=>s+A[m].b[k].sales,0), fe=bm.reduce((s,m)=>s+(A[m].b[k].fee||0),0);
      const sw=rd?bm.reduce((s,m)=>s+A[m].b[k].rd*si(m),0)/rd:1;   // 11・12月の山谷の位置（貸出日数で重み）
      B.b[k]={occ:ad?rd/ad:0,avail:cap?ad/cap:0,price:rd?sl/rd:0,priceFlat:rd?sl/rd/sw:0,sw,fee:sl?fe/sl:0,rd,ad,sales:sl};});
    // AAの入力（空欄＝実績）：稼働率％・1日単価（税込・11・12月の山谷の位置での額＝実績と同じ物差し）
    const ai=aaIn(); B.aaIn=ai; B.b.AA.occ0=B.b.AA.occ;
    if(ai.occ!=null&&ai.occ!=="")B.b.AA.occ=Math.max(0,Math.min(100,+ai.occ))/100;
    if(ai.price!=null&&ai.price!=="")B.b.AA.priceFlat=Math.max(0,+ai.price)/B.b.AA.sw;
    BR.forEach(([k])=>{const x=A[BP_CFG.fixedFrom]&&A[BP_CFG.fixedFrom].b[k];if(x)B.b[k].fee=x.sales?x.fee/x.sales:0;});   // ブランドのOTA手数料の率も支出の基準の月で
    B.other=bm.reduce((s,m)=>s+A[m].other,0)/bm.length;
    const fx=R[BP_CFG.fixedFrom]||F().plMonth(P,BP_CFG.fixedFrom); const feeRate=fx.inc["売上高"]?(fx.inc["支払手数料"]||0)/fx.inc["売上高"]:0;
    return {P,M,cur,R,A,B,feeRate};
  }

  // 1か月分（全体・ブランド別）。inc＝税込・ex＝税別。plan=true＝目標（台数×稼働率×単価で組む）、false＝実績
  function monthRow(m,plan){
    const {B}=D, a=D.A[m]||(D.A[m]={R:D.R[m]||F().plMonth(D.P,m),vb:vehBrand(D.P.V,m)}), r=a.R;
    const o={b:{},pl:{inc:{},ex:{}}};
    const seg=(x)=>({n:x.n,rd:x.rd,ad:x.ad,occ:x.ad?x.rd/x.ad:0,sales:x.sales,price:x.rd?x.sales/x.rd:0});
    if(!plan)SEG.forEach(([k])=>{o.b[k]=seg(a.b[k]);});
    else{// 運用台数：店舗KPI（bt_mtg_h2）に台数がある月はその台数（配車表の稼働フラグ）、無い先の月は最後にある月の台数
      const ks=Object.keys(D.P.sales||{}).filter(k=>k<=m).sort(), mt=ks.length?D.P.sales[ks[ks.length-1]]:null, au=mt&&mt.util_cb&&mt.util_cb["BT|"+BP_CFG.aaClass];
      const nOf=mt?{AA:+(au&&au.n)||0,BTX:(+mt.nbt||0)-(+(au&&au.n)||0),HDM:+mt.nhd||0}:{AA:a.vb.BT.aa,BTX:a.vb.BT.n-a.vb.BT.aa,HDM:a.vb.HDM.n};
      SEG.forEach(([k])=>{const bb=B.b[k], n=nOf[k], ad=n*dim(m)*bb.avail, rd=ad*bb.occ, sales=rd*bb.priceFlat*sIdx(m);o.b[k]=seg({n,rd,ad,sales});});}
    // ブランドの合計（BUDDICA＝AA＋AA以外）と費用
    const sum=(x,y)=>seg({n:x.n+y.n,rd:x.rd+y.rd,ad:x.ad+y.ad,sales:x.sales+y.sales});
    o.b.BT=!plan?seg(a.b.BT):sum(o.b.AA,o.b.BTX);
    BR.forEach(([k])=>{o.b[k].fee=!plan?a.b[k].fee:o.b[k].sales*B.b[k].fee;o.b[k].lease=a.vb[k].lease;o.b[k].ins=a.vb[k].ins;});
    o.b.ALL=["AA","BTX","HDM"].reduce((t,k)=>({n:t.n+o.b[k].n,rd:t.rd+o.b[k].rd,ad:t.ad+o.b[k].ad,sales:t.sales+o.b[k].sales}),{n:0,rd:0,ad:0,sales:0});
    o.b.ALL.occ=o.b.ALL.ad?o.b.ALL.rd/o.b.ALL.ad:0;o.b.ALL.price=o.b.ALL.rd?o.b.ALL.sales/o.b.ALL.rd:0;
    if(!plan){o.other=a.other;o.pl.inc=Object.assign({},r.inc);o.pl.ex=Object.assign({},r.ex);const S=F().spSplit(D.P,m);o.sp={G:S.G,T:S.T};}
    else{
      o.other=B.other; const sInc=o.b.BT.sales+o.b.HDM.sales+o.other, sEx=sInc/TX;
      o.pl.inc["売上高"]=sInc;o.pl.ex["売上高"]=sEx;
      // 支出＝支出タブと同じ科目・同じ分け方。基準の月（fixedFrom）の支出タブの額で固定、支払手数料だけ売上に連動、車両リストの分は月ごとの車両リスト
      const S0=D.S0||(D.S0=F().spSplit(D.P,BP_CFG.fixedFrom)), Sm=F().spSplit(D.P,m), fx=S0.P, fs={i:fx.inc["売上高"]||0,e:fx.ex["売上高"]||0};
      const VEH=new Set(["リース料","保険料","業務委託費（HDM保険料分）"]), G={};
      const tot0={};Object.keys(S0.G).forEach(g=>Object.keys(S0.G[g]).forEach(ac=>{const t=(tot0[ac]=tot0[ac]||{i:0,e:0});t.i+=S0.G[g][ac].i;t.e+=S0.G[g][ac].e;}));
      Object.keys(S0.G).forEach(g=>{G[g]={};Object.keys(S0.G[g]).forEach(ac=>{const v=S0.G[g][ac];let i,e;
        if(ac==="支払手数料"){i=fs.i?v.i*sInc/fs.i:0;e=fs.e?v.e*sEx/fs.e:0;}
        else if(VEH.has(ac)&&g!=="acct"&&g!=="man"){const w=Sm.G[g]&&Sm.G[g][ac];i=w?w.i:0;e=w?w.e:0;}
        else if(BP_CFG.fixedSkip.indexOf(ac)>=0){i=0;e=0;}
        else if(BP_CFG.fixedOverride[ac]!=null){const t=tot0[ac],ov=+BP_CFG.fixedOverride[ac];i=t.i?v.i*ov/t.i:0;e=t.e?v.e*(F().TAX_FREE.has(ac)?ov:ov/TX)/t.e:0;}
        else{i=v.i;e=v.e;}
        G[g][ac]={i,e};});});
      Object.keys(Sm.G).forEach(g=>{if(g==="acct"||g==="man")return;Object.keys(Sm.G[g]).forEach(ac=>{if(VEH.has(ac)&&!(G[g]&&G[g][ac])){(G[g]=G[g]||{})[ac]={i:Sm.G[g][ac].i,e:Sm.G[g][ac].e};}});});   // 基準の月に無かった車両リストの分
      const T={i:0,e:0};Object.keys(G).forEach(g=>Object.keys(G[g]).forEach(ac=>{T.i+=G[g][ac].i;T.e+=G[g][ac].e;}));
      o.sp={G,T};
    }
    o.pl.inc["支出合計"]=o.sp.T.i;o.pl.ex["支出合計"]=o.sp.T.e;
    o.pl.inc["営業利益"]=(o.pl.inc["売上高"]||0)-o.sp.T.i;o.pl.ex["営業利益"]=(o.pl.ex["売上高"]||0)-o.sp.T.e;
    return o;
  }
  // 目標：targetFrom 以降は計算、それより前は売上の目標だけ（他は空欄）。実績：今月まで（今月は途中）
  function tgtOf(m){if(m>=BP_CFG.targetFrom)return monthRow(m,true);const v=BP_CFG.pastTarget[m];return v==null?null:{onlySales:true,pl:{inc:{"売上高":v},ex:{"売上高":v/TX}},b:{}};}
  const actOfM=m=>m<=D.cur?monthRow(m,false):null;

  const num=n=>F().num(n), esc=s=>F().esc(s);
  const pct=v=>(v*100).toFixed(1)+'%';
  // 表示：目標・実績・差異（3つ並べる）／どれか1つ。この端末に保存
  let COLS=(()=>{try{return localStorage.getItem("bt_bp_cols")||"3";}catch(e){return "3";}})();
  function render(){
    const body=$("finBP"); if(!body||!D)return;
    const {M,B,cur}=D, tv=TAXV, ex=v=>tv==="inc"?v:v/TX;
    const T=M.map(tgtOf), A=M.map(actOfM);
    // 行の定義：f(o)＝値（o が無い・その行の値が無い時は null）、tot＝合計の出し方（sum／avgN／rate(rd,ad)／price）
    const pl=a=>o=>o&&o.pl[tv][a]!=null?o.pl[tv][a]:(o&&!o.onlySales&&a!=="売上高"?0:(o&&o.onlySales?null:null));
    const bv=(k,f)=>o=>o&&o.b&&o.b[k]?f(o.b[k]):null;
    const R=[];   // [ラベル, f, 種類, cls]
    const cnt=v=>num(v)+'台', dd=v=>num(v)+'日';
    const ops=(keys,head)=>{R.push(['§'+head]);
      keys.forEach(([k,lb,top])=>R.push([(top?'':'└ ')+'運用台数（稼働）'+(top?'':' '+lb),bv(k,x=>x.n),{t:'avgN',fmt:cnt,k},top?'bp-k':'sub']));
      keys.forEach(([k,lb,top])=>R.push([(top?'':'└ ')+'稼働率'+(top?'':' '+lb),bv(k,x=>x.occ),{t:'rate',fmt:pct,k},top?'bp-k':'sub']));
      keys.forEach(([k,lb,top])=>R.push([(top?'':'└ ')+'貸出日数'+(top?'':' '+lb),bv(k,x=>x.rd),{t:'sum',fmt:dd,nr:1},top?'':'sub']));
      keys.forEach(([k,lb,top])=>R.push([(top?'':'└ ')+'1日単価'+(top?'':' '+lb),bv(k,x=>ex(x.price)),{t:'price',k},top?'':'sub']));};
    if(VIEW==="all"){
      ops([["ALL","全体",1]].concat(SEG.map(([k,lb])=>[k,lb,0])),'運用・単価（目標＝運用台数・稼働率は11・12月の実績、1日単価は実績を観光の流入が多い月ほど上げる）');
      R.push(['§損益（グロス：BUDDICA・HANDYMAN の売上・費用を差し引き前の総額で）']);
      R.push(['【売上高】',pl("売上高"),{t:'sum'},'tot']);
      SEG.forEach(([k,lb])=>R.push(['└ '+lb,bv(k,x=>ex(x.sales)),{t:'sum'},'sub']));
      R.push(['└ 予約外売上・売上枠（ブランド分けなし）',o=>o&&!o.onlySales?ex(o.other):null,{t:'sum'},'sub']);
      // 支出＝支出タブと同じ科目名・並び（支出合計 → 会計タブ（自動）→ 車両リスト・OTAなど（自動）→ 業務委託費 → PLの手入力。まとまりの中は金額の大きい順）
      R.push(['【支出合計】',pl("支出合計"),{t:'sum',c:1},'tot']);
      const sv=(g,ac)=>o=>o&&o.sp?(o.sp.G[g]&&o.sp.G[g][ac]?o.sp.G[g][ac][tv==="inc"?"i":"e"]:0):null;
      const gs=g=>o=>o&&o.sp?Object.keys(o.sp.G[g]||{}).reduce((t,ac)=>t+o.sp.G[g][ac][tv==="inc"?"i":"e"],0):null;
      const L=T.concat(A).filter(o=>o&&o.sp);
      F().SP_GRP.forEach(([g,lb])=>{const ks={};L.forEach(o=>Object.keys(o.sp.G[g]||{}).forEach(ac=>ks[ac]=(ks[ac]||0)+Math.abs(o.sp.G[g][ac].i)));
        const K=F().spKeys(g,Object.keys(ks).sort((x,y)=>ks[y]-ks[x])).filter(ac=>ks[ac]);if(!K.length)return;
        R.push([g==="itaku"?'業務委託費（'+esc(F().ITK_CO)+'）':esc(lb),gs(g),{t:'sum',c:1},'bp-g']);
        if(g==="itaku"){const TT=K.filter(F().itkT);K.filter(ac=>!F().itkT(ac)).forEach(ac=>R.push(['　'+esc(F().itkLbl(ac)),sv(g,ac),{t:'sum',c:1},'']));
          if(TT.length){R.push(['　'+esc(F().ITK_T),o=>o&&o.sp?TT.reduce((t,ac)=>t+(sv(g,ac)(o)||0),0):null,{t:'sum',c:1},'']);TT.forEach(ac=>R.push(['　└ '+esc(F().itkLbl(ac)),sv(g,ac),{t:'sum',c:1},'sub']));}
          return;}
        K.forEach(ac=>R.push(['　'+esc(ac),sv(g,ac),{t:'sum',c:1},'']));});
      R.push(['【営業利益】（売上−支出合計）',pl("営業利益"),{t:'sum'},'tot pf']);
    }else{
      const k=VIEW;
      ops(k==="BT"?[["BT","BUDDICA",1],["AA","AA（高級車）",0],["BTX","AA以外",0]]:[["HDM","HANDYMAN",1]],'運用・単価');
      R.push(['§損益（このブランドに直接かかる分だけ。給与・家賃などは全体に）']);
      const sl=o=>o&&o.b&&o.b[k]?ex(o.b[k].sales):null, fe=o=>o&&o.b&&o.b[k]?ex(o.b[k].fee):null, ls=o=>o&&o.b&&o.b[k]?(tv==="inc"?o.b[k].lease*TX:o.b[k].lease):null, ins=o=>o&&o.b&&o.b[k]?o.b[k].ins:null;
      R.push(['【売上高】',sl,{t:'sum'},'tot']);
      if(k==="BT")[["AA","AA（高級車）"],["BTX","AA以外"]].forEach(([s2,l2])=>R.push(['└ '+l2,bv(s2,x=>ex(x.sales)),{t:'sum'},'sub']));
      R.push(['支払手数料（OTA手数料 '+(FEE[k]*100)+'%）',fe,{t:'sum',c:1},'']);
      R.push(['リース料',ls,{t:'sum',c:1},'']);
      R.push(['保険料'+(k==="HDM"?'（PLでは業務委託費の立替分）':''),ins,{t:'sum',c:1},'']);
      R.push(['【ブランドの直接利益】',o=>{const v=sl(o);return v==null?null:v-fe(o)-ls(o)-ins(o);},{t:'sum'},'tot pf']);
    }
    // 合計：目標＝12か月、実績＝今月まで、差異＝実績のある月どうし
    const tot=(def,f,list)=>{const L=list.filter(o=>o&&f(o)!=null);if(!L.length)return null;
      if(def.t==='sum')return L.reduce((s,o)=>s+f(o),0);
      if(def.t==='avgN')return L.reduce((s,o)=>s+f(o),0)/L.length;
      const k=def.k, X=L.filter(o=>o.b&&o.b[k]);if(!X.length)return null;
      if(def.t==='rate'){const ad=X.reduce((s,o)=>s+o.b[k].ad,0);return ad?X.reduce((s,o)=>s+o.b[k].rd,0)/ad:0;}
      if(def.t==='price'){const rd=X.reduce((s,o)=>s+o.b[k].rd,0);return rd?ex(X.reduce((s,o)=>s+o.b[k].sales,0)/rd):0;}
      return null;};
    const has=M.map((m,i)=>!!A[i]);
    const fmtOf=def=>def.fmt||num;
    const dfmt=(def,v)=>v==null?'':def.t==='rate'?((v>=0?'+':'−')+(Math.abs(v)*100).toFixed(1)+'pt'):((v>=0?'+':'−')+(def.fmt===cnt?num(Math.abs(v))+'台':def.fmt===dd?num(Math.abs(v))+'日':num(Math.abs(v))));
    const show3=COLS==="3", kinds=show3?["t","a","d"]:[COLS];
    const KL={t:"目標",a:"実績",d:"差異"};
    const cellsFor=(def,f,i)=>kinds.map(kd=>{const t=T[i]?f(T[i]):null, a=A[i]?f(A[i]):null;
      let v=kd==="t"?t:kd==="a"?a:(t!=null&&a!=null?a-t:null);
      const cls='bp-'+kd+(i===M.indexOf(cur)?' bp-now':'')+(kd==="d"&&v!=null&&Math.round(v*1000)!==0?((v<0)!==!!def.c?' neg':' pos'):'');
      return '<td class="'+cls+'">'+(v==null?'':kd==="d"?dfmt(def,v):fmtOf(def)(v))+'</td>';}).join('');
    const both=f=>M.map((m,i)=>T[i]&&A[i]&&f(T[i])!=null&&f(A[i])!=null);   // 差異は目標と実績の両方がある月どうし
    const totCells=(def,f)=>{const tt=tot(def,f,T), ta=tot(def,f,A), bb=both(f), tm=tot(def,f,T.filter((o,i)=>bb[i])), am=tot(def,f,A.filter((o,i)=>bb[i]));
      const d=(am!=null&&tm!=null)?am-tm:null, fm=v=>v==null?'':(def.t==='avgN'?'平均 '+(Math.round(v*10)/10)+'台':fmtOf(def)(v));
      return kinds.map(kd=>'<td class="b bp-'+kd+(kd==="d"&&d!=null&&Math.round(d*1000)!==0?((d<0)!==!!def.c?' neg':' pos'):'')+'">'+(kd==="t"?fm(tt):kd==="a"?fm(ta):dfmt(def,d))+'</td>').join('');};
    const tSales=tot({t:'sum'},R.find(r=>r[0]==='【売上高】')[1],T.filter(o=>o&&!o.onlySales))||0;   // 構成比の分母＝全行の目標がある月の売上
    const ncol=1+M.length*kinds.length+kinds.length+1;
    let h='<thead><tr><th rowspan="'+(show3?2:1)+'">（'+(tv==="inc"?'税込':'税抜')+'）（単位：円）</th>'+M.map((m,i)=>'<th colspan="'+kinds.length+'" class="bp-mh'+(m===cur?' bp-now':'')+'">'+m.slice(2,4)+'年'+(+m.slice(5))+'月'+(m===cur?'<small>（途中）</small>':'')+(show3?'':'<br><small>'+KL[COLS]+'</small>')+'</th>').join('')
      +'<th colspan="'+kinds.length+'" class="bp-mh">合計'+(show3?'':'<br><small>'+KL[COLS]+'</small>')+'</th><th rowspan="'+(show3?2:1)+'">構成比<br><small>目標</small></th></tr>';
    if(show3)h+='<tr>'+M.concat(["tot"]).map(()=>kinds.map(kd=>'<th class="bp-sh bp-'+kd+'">'+KL[kd]+'</th>').join('')).join('')+'</tr>';
    h+='</thead><tbody>';
    R.forEach(r=>{if(r[0].charAt(0)==='§'){h+='<tr class="cg"><th colspan="'+ncol+'">'+r[0].slice(1)+'</th></tr>';return;}
      const [lb,f,def,cls]=r, tt=tot(def,f,T.filter(o=>o&&!o.onlySales));
      h+='<tr class="'+(cls||'')+'"><th>'+lb+'</th>'+M.map((m,i)=>cellsFor(def,f,i)).join('')+totCells(def,f)+'<td class="bp-r">'+(def.t==='sum'&&!def.nr&&tSales&&tt!=null?pct(tt/tSales):'')+'</td></tr>';});
    h+='</tbody>';
    // 上のカード：売上と利益の 目標・実績（今月まで）・差異
    const sf=R.find(r=>r[0]==='【売上高】')[1], pf=R.find(r=>r[0].indexOf('【営業利益】')===0||r[0]==='【ブランドの直接利益】')[1];
    const card=(lb,f)=>{const tt=tot({t:'sum'},f,T), ta=tot({t:'sum'},f,A), bb=both(f), tm=tot({t:'sum'},f,T.filter((o,i)=>bb[i])), am=tot({t:'sum'},f,A.filter((o,i)=>bb[i])), d=am!=null&&tm!=null?am-tm:null;
      return '<div class="bp-card"><span>'+lb+'の目標（年間・'+(tv==="inc"?'税込':'税抜')+'）</span><b>'+num(tt||0)+'</b><small>月平均 '+num((tt||0)/12)+'</small><small>実績（今月まで）'+num(ta||0)+'　差異 <em class="'+(d!=null&&d<0?'neg':'pos')+'">'+dfmt({t:'sum'},d)+'</em>（目標のある月どうし）</small></div>';};
    const lbV=VIEW==="all"?"":BR.find(x=>x[0]===VIEW)[1]+" ";
    const cards=card(lbV+'売上',sf)+card(VIEW==="all"?'営業利益':lbV+'直接利益',pf);
    const bm=BP_CFG.base.map(m=>(+m.slice(5))+'月').join('・'), ai=B.aaIn||{};
    const aaBox='<div class="bp-aa"><b>AA（高級車）の目標</b> 稼働率 <input class="fn-in" id="bpAaOcc" inputmode="decimal" placeholder="'+(B.b.AA.occ0*100).toFixed(1)+'" value="'+(ai.occ!=null?esc(ai.occ):'')+'">% '
      +'1日単価（税込） <input class="fn-in" id="bpAaPrice" inputmode="numeric" placeholder="'+num(B.b.AA.price)+'" value="'+(ai.price!=null&&ai.price!==''?num(ai.price):'')+'">円 '
      +'<button class="btn" id="bpAaClr">実績に戻す</button><small>空欄＝'+bm+'の実績（稼働 '+(B.b.AA.rd)+'/'+(B.b.AA.ad)+'日・1日単価 '+num(B.b.AA.price)+'円）。入れると目標の月と合計に反映されます。単価は11・12月の山谷の位置での額で、他の月は山谷で上下します。この端末に保存。</small></div>';
    body.innerHTML='<div class="fn-bar"><div class="bp-seg" id="bpTax"><button data-t="inc" class="'+(tv==="inc"?'on':'')+'">税込</button><button data-t="ex" class="'+(tv==="ex"?'on':'')+'">税抜</button></div>'
      +'<div class="bp-seg" id="bpView"><button data-v="all" class="'+(VIEW==="all"?'on':'')+'">全体</button>'+BR.map(([k,lb])=>'<button data-v="'+k+'" class="'+(VIEW===k?'on':'')+'">'+lb+'</button>').join('')+'</div>'
      +'<div class="bp-seg" id="bpCols">'+[["3","目標・実績・差異"],["t","目標"],["a","実績"],["d","差異"]].map(([k,l])=>'<button data-c="'+k+'" class="'+(COLS===k?'on':'')+'">'+l+'</button>').join('')+'</div>'
      +'<button class="btn" id="bpReload">🔄 最新に更新</button></div>'
      +'<div class="bp-cards">'+cards+'</div>'+aaBox
      +'<p class="mobile-table-help">表を横にスワイプすると、月別と合計を確認できます。</p>'
      +'<div class="fn-tw bp-tw"><table class="fn-t fn-m bp-t'+(show3?' bp-3':'')+'">'+h+'</table></div>'
      +'<div class="fn-note"><b>目標・実績・差異</b>：差異＝実績−目標（稼働率はポイント）。緑＝目標より良い、赤＝目標より悪い（支出は少ない方が良い）。実績は今月まで（今月は今日までの実績＋入っている予約で、途中の数字）。先の月の実績は月が進むと自動で入ります。合計の差異は、目標と実績の両方がある月どうしで比べています。'
      +'<br><b>目標</b>：'+(+BP_CFG.targetFrom.slice(5))+'月以降は、区分（BUDDICA AA・BUDDICA AA以外・HANDYMAN）ごとに 運用台数 × 日数 × 稼働率 × 1日単価 で組んでいます。10月・11月は当時の売上の目標（店舗KPI画面：10月 '+num(BP_CFG.pastTarget["2026-10"])+'円・11月 '+num(BP_CFG.pastTarget["2026-11"])+'円、税込）だけで、ほかの行は当時の目標が無いので空欄です。'
      +'<br>・運用台数＝店舗KPIと同じ（配車表の稼働フラグが立っている車、送迎車を除く）。店舗KPIに無い先の月は、ある最後の月の台数のまま。'
      +'<br>・稼働率＝'+bm+'の実績（貸出日数÷貸出できた日数、店舗KPIと同じ）：AA '+pct(B.b.AA.occ)+'・AA以外 '+pct(B.b.BTX.occ)+'・HANDYMAN '+pct(B.b.HDM.occ)+'。全月同じ。'
      +'<br>・1日単価＝'+bm+'の実績（売上÷貸出日数、税込：AA '+num(B.b.AA.price)+'円・AA以外 '+num(B.b.BTX.price)+'円・HANDYMAN '+num(B.b.HDM.price)+'円）を、観光の流入が多い月ほど高く、少ない月ほど低く置いています。月の山谷＝'+esc(BP_CFG.seasonSrc)+'。11・12月は山谷の低い月なので、年平均の単価は実績より高くなります。計画上の単価で、実際の販売価格は変えていません。'
      +'<br>・支出＝支出タブと同じ科目・同じ並び（支出合計はPLの支出合計と同じ）。目標は支出タブ（PLと同じ数字）の'+(+BP_CFG.fixedFrom.slice(5))+'月の額で毎月固定。売上で自動に変わる支払手数料（OTA手数料）だけ売上に連動（'+(+BP_CFG.fixedFrom.slice(5))+'月の 支払手数料÷売上＝'+pct(D.feeRate||0)+'）。リース料・保険料は車両リストの月ごとの額（PLと同じ）、広告運用＝広告宣伝費×20%。'+esc(BP_CFG.fixedSkip.join('・'))+'は'+(+BP_CFG.fixedFrom.slice(5))+'月だけの支出なので入れていません。'
      +'<br>・12月は途中なので、12月が締まるまでは目標（11・12月の実績から作る）も少し動きます。'
      +'<br>・分け方：売上はBUDDICAとHANDYMANを予約のブランドで分け、AAはAAの車に配車した予約の売上（AA以外＝BUDDICA−AA）。台数・稼働率・リース料・保険料は車のブランド。予約外売上・売上枠と、ブランドに分けられない費用（給与・家賃など）は全体にだけ出します。'
      +'<br>出所：実績はPLタブと同じ（bt_mtg_h2 '+esc(D.P.gen||'')+'・bt_ota_brand_split・bt_accounting・bt_vehicles×bt_vehicle_monthly_kpi・bt_pl_manual）。</div>';
    body.querySelectorAll("#bpTax button").forEach(b=>b.onclick=()=>{TAXV=b.dataset.t;render();});
    body.querySelectorAll("#bpView button").forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render();});
    body.querySelectorAll("#bpCols button").forEach(b=>b.onclick=()=>{COLS=b.dataset.c;try{localStorage.setItem("bt_bp_cols",COLS);}catch(e){}render();});
    const saveAa=()=>{const o=$("bpAaOcc").value.trim(), p=$("bpAaPrice").value.replace(/[^\d.]/g,"");const v={};if(o!==""&&isFinite(+o))v.occ=+o;if(p!==""&&isFinite(+p))v.price=+p;try{localStorage.setItem(AA_KEY,JSON.stringify(v));}catch(e){}show(true);};
    $("bpAaOcc").onchange=saveAa;$("bpAaPrice").onchange=saveAa;
    $("bpAaClr").onclick=()=>{try{localStorage.removeItem(AA_KEY);}catch(e){}show(true);};
    $("bpReload").onclick=()=>show();
  }
  let RAW=null;
  async function show(keep){
    const body=$("finBP"); if(!body)return;
    if(!keep||!RAW)body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{D=await load(keep?RAW:null);RAW=D.P;render();}catch(e){console.error(e);body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  return {show,CFG:BP_CFG,_load:load,_render:render,_set:d=>{D=d;}};
})();
