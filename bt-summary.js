// サマリ（オーナー指示 2026-11-01）：本部ダッシュボード（nosh2318.github.io/spk-task/hq.html#home）のサマリを高松だけで表示。
// 集計は本部と同じ：売上＝返却月（予約＋予約外）／件数＝返却月の予約数／稼働率＝貸出日数÷稼働可能日数。翌月以降は今日時点で入っている予約の分。
// データ＝bt_mtg_h2（店舗KPIと同じ関数）、目標＝店舗KPI画面 bt-mtg-2026h2.html の定数（T_REV など）を毎回読む。本日の状況＝本部と同じ bt_company_* 関数。
window.BTSUM=(function(){
  const KPI_PAGE="https://nosh2318.github.io/spk-task/bt-mtg-2026h2.html", T_UTIL=0.5;
  const yen=n=>'¥'+Math.round(+n||0).toLocaleString(), pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
  // 税込・税別（オーナー指示 2026-12-25「税別税込どちらも表記に」）：画面の金額は税込（予約時点の確定金額・目標も同じ基準で比べている）。税別＝÷1.1（消費税10%）を並べて出す
  const exT=n=>Math.round((+n||0)/1.1), tx=n=>' <small class="bs-tx">税別 '+yen(exT(n))+'</small>', txs=n=>(n<0?'−':'+')+yen(Math.abs(exT(n)));
  const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const ymNow=()=>{const d=new Date(Date.now()+9*3600e3);return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');};
  const addYm=(ym,n)=>{let y=+ym.slice(0,4),m=+ym.slice(5)-1+n;y+=Math.floor(m/12);m=((m%12)+12)%12;return y+'-'+String(m+1).padStart(2,'0');};
  const utilOf=m=>{const u=(m&&m.util)||{};let rd=0,ad=0;Object.keys(u).forEach(c=>{rd+=u[c].rd||0;ad+=u[c].ad||0;});return {rd,ad,p:ad?rd/ad:null};};
  const rpc=async(fn,body)=>{try{const {data,error}=await sb.rpc(fn,body||{});return error?null:data;}catch(e){return null;}};
  async function targets(){
    const t=await fetch(KPI_PAGE,{cache:"no-store"}).then(r=>r.text());
    const num=k=>{const m=t.match(new RegExp('\\b'+k+'\\s*=\\s*(\\d+)'));return m?+m[1]:0;}, str=k=>{const m=t.match(new RegExp('\\b'+k+'\\s*=\\s*"([0-9-]+)"'));return m?m[1]:'9999-99';};
    const T={rev:num('T_REV'),revOct:num('T_REV_OCT'),from:str('T_FROM'),cnt:num('T_CNT'),cntFrom:str('T_CNT_FROM'),revNew:num('T_REV_NEW'),newFrom:str('T_REV_NEW_FROM')};
    // 12月〜の月550万（店舗KPI画面 T_REV_NEW・T_REV_NEW_FROM、nosh 2026-11-29）も読む。2026-12-25 までサマリは500万のままで、着地見込みの目標比（550万）とずれていた
    T.revT=m=>m<T.from?0:(m==='2026-10'?T.revOct:(T.revNew&&m>=T.newFrom?T.revNew:T.rev));
    // 設定単価（オーナー指示 2026-11-04）＝店舗KPI画面の目標予約単価 T_UNIT（グロス・11月〜）。現在単価＝売上(予約+予約外)÷予約件数＝KPI画面と同じ式
    T.unit=num('T_UNIT'); T.unitT=m=>(T.unit&&m>=T.cntFrom)?T.unit:0;
    // 予約件数の目標＝店舗KPI画面と同じ 売上目標÷T_UNIT（KPI画面 cntT、2026-10-29 オーナー確定）。T_UNIT が読めない時だけ T_CNT
    T.cntT=m=>m<T.cntFrom?0:(T.unit?Math.round(T.revT(m)/T.unit):T.cnt); return T;
  }
  const row=(l,v,cls)=>'<div class="bs-r'+(cls?' '+cls:'')+'"><span>'+l+'</span><b>'+v+'</b></div>';
  const un='<span class="bs-m">未設定</span>';
  async function today(){
    const el=document.getElementById("bsToday"); if(!el)return;
    const [tc,al,st,nb,am,sh]=await Promise.all([rpc("bt_company_task_counts"),rpc("bt_company_alerts"),rpc("bt_company_staff_tasks"),rpc("bt_company_new_bookings"),rpc("bt_company_new_bookings_amt"),rpc("bt_company_shift_today")]);
    const t=tc||{}, a=al||{}, shl=sh&&Array.isArray(sh.bt)?sh.bt:null, n=nb&&nb.bt!=null?nb.bt:null, m=am&&am.bt&&typeof am.bt.amt==="number"?am.bt:null;
    const AL={未配車:'🚗 未配車',未入金:'💴 未入金',車検接近:'🔧 車検',点検接近:'🔩 点検'};
    const alerts=Object.keys(AL).filter(k=>(a[k]||0)>0).map(k=>'<span class="bs-al">'+AL[k]+' <b>'+a[k]+'</b></span>').join('');
    const net=m?m.amt-(m.camt||0):null;
    el.innerHTML='<div class="bs-big">'
      +[["貸出",t['貸出計']],["返却",t['返却計']],["洗車",t['洗車']],["他",t['その他']],["新規予約",n]].map(([l,v])=>'<div><span>'+l+'</span><b>'+(v==null?'—':v)+'</b></div>').join('')+'</div>'
      +(m?'<div class="bs-line">新規予約の金額 <small class="bs-tx">税込</small>　増 <b class="g">+'+yen(m.amt)+'</b>'+tx(m.amt)+(m.cn?'　キャンセル '+m.cn+'件 <b class="r">−'+yen(m.camt)+'</b>'+tx(m.camt):'')+'　増減 <b class="'+(net<0?'r':'g')+'">'+(net<0?'−':'+')+yen(Math.abs(net))+'</b> <small class="bs-tx">税別 '+txs(net)+'</small></div>':'')
      +(shl?'<div class="bs-line">出勤 '+(Array.isArray(st)?'<span class="bs-m">'+st.length+'名・残タスク '+st.reduce((s,x)=>s+(+x.cnt||0),0)+'</span>　':'')+(shl.length?shl.map(r=>'<b>'+esc(r.nm)+'</b> <span class="bs-m">'+esc(r.st||'')+(r.en?'-'+esc(r.en):'')+'</span>').join('　'):'<span class="bs-m">シフト登録なし</span>')+'</div>':'')
      +(alerts?'<div class="bs-line">'+alerts+'</div>':'');
  }

  // 推移グラフ（オーナー指示 2026-11-01）：2026年8月〜予約が入っている先の月まで。売上・予約件数・稼働台数・予約単価を同じ月の軸で縦に並べる（軸は1つずつ）
  //   色：済んだ月＝濃いグレー、今月＝赤、先の月（今日時点の予約分）＝薄いグレー。月にマウス/タップで4つの値をまとめて表示
  function trendHtml(o,ym,cw0,T,IB){
    const ks=Object.keys(o).filter(k=>k>="2026-08").sort(); let last=ks.filter(k=>(o[k].tot_c||0)>0).pop()||ym; if(last<ym)last=ym;
    const M=[]; for(let k="2026-08";k<=last;k=addYm(k,1))M.push(k);
    const D=M.map(k=>{const m=o[k]||{},c=m.tot_c||0;return {k,r:RV(m),rx:exT(RV(m)),ux:c?exT((m.tot_r||0)/c):null,c,v:m.nveh||0,ur:utilOf(m).p,u:c?(m.tot_r||0)/c:null,ut:(T&&T.unitT&&T.unitT(k))||null,
      // インバウンド／国内（オーナー指示 2026-12-03）＝bt_inbound_monthly（サマリのインバウンド比率と同じ判定）。単価＝予約の売上÷件数（予約外売上は含まない）
      ...(()=>{const b=IB&&IB[k];if(!b||!b.c)return {ib:null,ic:null,dc:null,iu:null,du:null};const dc=b.c-b.ic;return {ib:b.ic/b.c,ic:b.ic,dc,iu:b.ic?b.ir/b.ic:null,du:dc?(b.r-b.ir)/dc:null};})()};});
    const P=[["r","売上（税込）",x=>yen(x),"bar"],["c","予約件数",x=>Math.round(x)+'件',"bar"],["v","稼働台数",x=>Math.round(x)+'台',"line"],["ur","稼働率",x=>Math.round(x*100)+'%',"line"],["u","予約単価（税込）",x=>yen(x),"line"]];   // 稼働率＝貸出日数÷稼働可能日数（直近3か月カードと同じ・オーナー指示 2026-12-03）
    if(IB)P.push(["ib","インバウンド／国内（予約件数の構成比）",x=>Math.round(x*100)+'%',"mix"],["iu","予約単価の平均",x=>yen(x),"dual"]);
    const PX=[P[0],["rx","売上（税別）",x=>yen(x)],P[1],P[2],P[3],P[4],["ux","予約単価（税別）",x=>yen(x)],["ut","目標予約単価（税込）",x=>yen(x),"x"]].concat(IB?[["ib","インバウンド比率",x=>Math.round(x*100)+'%'],["ic","インバウンド件数",x=>x+'件'],["dc","国内件数",x=>x+'件'],["iu","インバウンド単価",x=>yen(x)],["du","国内単価",x=>yen(x)]]:[]);   // ツールチップと表に出す列
    const IBC=k=>k>ym?'#9fd4df':'#0e7490', DMC=k=>k>ym?'#f1efec':'#e7e5e4', short=x=>(Math.round(x/1000)/10).toLocaleString()+'万';
    const W=Math.max(320,M.length*46,Math.round((cw0||0)-34)), L=8, R=8, ph=78, gap=30, top=6, cw=(W-L-R)/M.length, H=top+P.length*(ph+gap)+18;
    const col=k=>k<ym?'#57534e':k===ym?'#c0392b':'#d6d3d1';
    let g='';
    P.forEach(([f,lb,fmt,tp],i)=>{const y0=top+i*(ph+gap)+16, mx=(tp==="mix"||f==="ur")?1:Math.max(1,...D.map(d=>Math.max(d[f]||0,f==="u"?(d.ut||0):0,tp==="dual"?(d.du||0):0)))*(tp==="dual"?1.4:1.2), Y=x=>y0+ph-(x/mx)*ph;
      g+='<text x="'+L+'" y="'+(y0-5)+'" class="t">'+lb+'</text><line x1="'+L+'" x2="'+(W-R)+'" y1="'+(y0+ph)+'" y2="'+(y0+ph)+'" class="ax"/>';
      if(tp==="mix"){D.forEach((d,j)=>{if(d.ib==null)return;const x=L+j*cw+cw*0.22, w=cw*0.56, hi=d.ib*ph;
          g+='<rect x="'+x+'" y="'+y0+'" width="'+w+'" height="'+ph+'" rx="3" fill="'+DMC(d.k)+'"/>'+(hi>0?'<rect x="'+x+'" y="'+(y0+ph-hi)+'" width="'+w+'" height="'+hi+'" rx="3" fill="'+IBC(d.k)+'"/>':'')
            +'<text x="'+(x+w/2)+'" y="'+(y0+ph-hi-4)+'" class="v ibv'+(d.k>ym?' fu':'')+'">'+Math.round(d.ib*100)+'%</text>';});
        return;}
      if(tp==="dual"){g+='<text x="'+(L+90)+'" y="'+(y0-5)+'" class="t"><tspan fill="#0e7490">━ インバウンド</tspan>　<tspan fill="#57534e">━ 国内</tspan></text>';   // どちらの線か分かるように（オーナー指摘 2026-12-03）
        [["iu",IBC,'#0e7490'],["du",k=>k>ym?'#d6d3d1':'#57534e','#57534e']].forEach(([ff,cc,lc],z)=>{const pts=D.map((d,j)=>d[ff]==null?null:[L+j*cw+cw/2,Y(d[ff])]);
          for(let j=1;j<pts.length;j++)if(pts[j-1]&&pts[j])g+='<line x1="'+pts[j-1][0]+'" y1="'+pts[j-1][1]+'" x2="'+pts[j][0]+'" y2="'+pts[j][1]+'" stroke="'+(D[j].k>ym?cc(D[j].k):lc)+'" stroke-width="2"'+(D[j].k>ym?' stroke-dasharray="4 3"':'')+'/>';
          pts.forEach((pt,j)=>{if(!pt)return;g+='<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="3.5" fill="'+cc(D[j].k)+'" stroke="#fff" stroke-width="1.5"/>'
            +'<text x="'+pt[0]+'" y="'+(pt[1]+(z===0?-7:14))+'" class="v '+(z===0?'ibv':'dmv')+(D[j].k>ym?' fu':'')+'">'+(cw<80?short(D[j][ff]):yen(D[j][ff]))+'</text>';});});
        return;}
      if(tp==="bar")D.forEach((d,j)=>{const h=Math.max(0,(d[f]||0)/mx*ph), x=L+j*cw+cw*0.22, w=cw*0.56; if(h>0)g+='<path d="M'+x+','+(y0+ph)+'V'+(y0+ph-h+3)+'q0,-3 3,-3h'+(w-6)+'q3,0 3,3V'+(y0+ph)+'Z" fill="'+col(d.k)+'"/>';});
      else{
        // 目標予約単価（オーナー指示 2026-12-03「目標予約単価をグラフに混ぜて」）＝店舗KPI画面の T_UNIT。目標のある月だけ緑の破線
        if(f==="ur"){const yt=Y(T_UTIL);g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yt+'" y2="'+yt+'" stroke="#15803d" stroke-width="1.5" stroke-dasharray="6 4"/><text x="'+(L+2)+'" y="'+(yt-5)+'" class="v tg">目標 '+Math.round(T_UTIL*100)+'%</text>';}
        if(f==="u"){const tp2=D.map((d,j)=>d.ut?[L+j*cw+cw/2,Y(d.ut)]:null);for(let j=1;j<tp2.length;j++)if(tp2[j-1]&&tp2[j])g+='<line x1="'+tp2[j-1][0]+'" y1="'+tp2[j-1][1]+'" x2="'+tp2[j][0]+'" y2="'+tp2[j][1]+'" stroke="#15803d" stroke-width="2" stroke-dasharray="6 4"/>';
          const jl=tp2.findIndex(pt=>pt); if(jl>=0)g+='<text x="'+(tp2[jl][0]-cw/2+4)+'" y="'+(tp2[jl][1]-7)+'" class="v tg">目標 '+yen(D[jl].ut)+'</text>';}
        const pts=D.map((d,j)=>d[f]==null?null:[L+j*cw+cw/2,Y(d[f])]);
        for(let j=1;j<pts.length;j++)if(pts[j-1]&&pts[j])g+='<line x1="'+pts[j-1][0]+'" y1="'+pts[j-1][1]+'" x2="'+pts[j][0]+'" y2="'+pts[j][1]+'" stroke="'+(D[j].k>ym?'#d6d3d1':'#57534e')+'" stroke-width="2"'+(D[j].k>ym?' stroke-dasharray="4 3"':'')+'/>';
        pts.forEach((pt,j)=>{if(pt)g+='<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="4" fill="'+col(D[j].k)+'" stroke="#fff" stroke-width="2"/>';});}
      // 売上・予約件数は表示している全月に数字（オーナー指示 2026-12-03）。線のグラフは最大と今月だけ。売上は月の幅が狭い時（スマホ）は万円で
      const jm=D.reduce((b,d,j)=>(d[f]||0)>(D[b][f]||0)?j:b,0), jn=M.indexOf(ym);
      const fmtL=(f==="r"&&cw<80)?(x=>(Math.round(x/1000)/10).toLocaleString()+'万'):fmt;
      ((tp==="bar"||f==="ur")?D.map((d,j)=>j):[...new Set([jm,jn])]).forEach(j=>{if(j<0||D[j][f]==null)return;const yy=tp==="bar"?y0+ph-(D[j][f]/mx)*ph:Y(D[j][f]);g+='<text x="'+(L+j*cw+cw/2)+'" y="'+(yy-7)+'" class="v'+(tp==="bar"&&D[j].k>ym?' fu':'')+'">'+fmtL(D[j][f])+'</text>';});
    });
    M.forEach((k,j)=>{g+='<text x="'+(L+j*cw+cw/2)+'" y="'+(H-4)+'" class="m'+(k===ym?' now':'')+'">'+(k.slice(5)==="01"||j===0?k.slice(2,4)+'/':'')+(+k.slice(5))+'月</text>'
      +'<rect x="'+(L+j*cw)+'" y="0" width="'+cw+'" height="'+(H-16)+'" class="hit" data-j="'+j+'"/>';});
    TR={D,P:PX,ym};
    return '<div class="bs-c bs-tr"><div class="bs-trl"><span><i style="background:#57534e"></i>実績</span><span><i style="background:#c0392b"></i>今月</span><span><i style="background:#d6d3d1"></i>先の月（今日時点の予約分）</span>'+(D.some(d=>d.ut)?'<span><i style="background:none;border-top:2px dashed #15803d;height:0;width:14px;border-radius:0"></i>目標予約単価</span>':'')+(IB?'<span><i style="background:#0e7490"></i>インバウンド</span><span><i style="background:#e7e5e4;border:1px solid #a8a29e;box-sizing:border-box"></i>国内（単価の線は濃いグレー）</span>':'')+'</div>'
      +'<div class="bs-trs"><svg viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="月別の売上・予約件数・稼働台数・予約単価">'+g+'<line class="xh" x1="0" x2="0" y1="0" y2="'+(H-16)+'" style="display:none"/></svg></div><div class="bs-tip" style="display:none"></div>'
      +'<details class="bs-tbl"><summary>表で見る</summary><table><tr><th>月</th>'+PX.map(p=>'<th>'+p[1]+'</th>').join('')+'</tr>'+D.map(d=>'<tr><td>'+d.k.replace('-','/')+(d.k>ym?' 予':'')+'</td>'+PX.map(p=>'<td>'+(d[p[0]]==null?'—':p[2](d[p[0]]))+'</td>').join('')+'</tr>').join('')+'</table></details></div>';
  }
  let TR=null;
  function trendHover(box){
    const svg=box.querySelector('svg'), tip=box.querySelector('.bs-tip'), xh=svg.querySelector('.xh');
    const on=j=>{if(!TR||!TR.D[j])return;const d=TR.D[j], r=svg.querySelector('.hit[data-j="'+j+'"]'), x=+r.getAttribute('x')+(+r.getAttribute('width'))/2;
      xh.setAttribute('x1',x);xh.setAttribute('x2',x);xh.style.display='';
      tip.innerHTML='<b>'+d.k.replace('-','年')+'月'+(d.k>TR.ym?' <small>今日時点の予約分</small>':d.k===TR.ym?' <small>今月</small>':'')+'</b>'+TR.P.map(p=>'<div><span>'+p[1]+'</span><b>'+(d[p[0]]==null?'—':p[2](d[p[0]]))+'</b></div>').join('');
      tip.style.display='';const bx=box.getBoundingClientRect(), sx=svg.getBoundingClientRect(), px=sx.left-bx.left+x*(sx.width/svg.viewBox.baseVal.width);
      tip.style.left=Math.max(4,Math.min(bx.width-tip.offsetWidth-4,px+12))+'px';};
    svg.addEventListener('mousemove',ev=>{const h=ev.target.closest('.hit');if(h)on(+h.dataset.j);});
    svg.addEventListener('click',ev=>{const h=ev.target.closest('.hit');if(h)on(+h.dataset.j);});
    svg.addEventListener('mouseleave',()=>{tip.style.display='none';xh.style.display='none';});
  }
  let timer=null, busy=false;
  // 着地見込み（オーナー指示 2026-11-12「ここのサマリに着地予測を・直近3ヶ月同じ数値を出す」）：店舗KPI画面の「📈 着地見込み」タブと同じ数字。
  // KPI画面を隠し iframe（?embed=1&tab=land&landpost=1）で開き、タブの計算結果を postMessage で受け取る（別々に計算しない＝数字がずれない）。
  let landT=null, landMsg=null, landTimer=null;
  function landPaint(){
    document.querySelectorAll('#bsM3 [data-land]').forEach(el=>{const k=el.getAttribute('data-land'),b=el.querySelector('b'),d=landMsg&&landMsg.mon&&landMsg.mon[k];
      if(!d){if(landMsg&&landMsg.ready)b.innerHTML='<span class="bs-m">—</span>';return;}
      const t=d.t||(landT?landT.revT(k):0),cur=landMsg.cur===k,lo=d.lo!=null?d.lo:(cur&&landMsg.fx?landMsg.lo:null),hi=d.hi!=null?d.hi:landMsg.hi,rng=lo!=null?' <small>幅 '+yen(lo)+'〜'+yen(hi)+'</small>':'';
      b.innerHTML='<u>'+yen(d.L)+'</u>'+(t?'<i class="'+(d.L>=t?'ok':'ng')+'">目標比 '+pct(d.L,t)+'</i>':'')+(landMsg.ready?'':' <small>計算中…</small>')
        +'<small class="rg">税込　<b class="bs-txb">税別 '+yen(exT(d.L))+'</b></small>'+(rng?'<small class="rg">'+rng.replace(/<\/?small>/g,'')+'（税別 '+yen(exT(lo))+'〜'+yen(exT(hi))+'）</small>':'');});
  }
  function landing(T){
    landT=T; if(landMsg)landPaint();
    // 2027-01-01 nosh「着地見込み動かない」：Chrome は別サイトの iframe（KPI画面）にKPI画面側のログインを渡さないため、iframe はログイン画面で止まっていた。
    // iframe から着地見込みの読み取り関数（下の6つだけ）を頼まれたら、このページ自身のログインで読んで結果だけ返す（入場券は渡さない・ログイン設定は変えない）
    if(!window._bsLandRpc){window._bsLandRpc=1;const OKF={bt_mtg_h2:1,bt_mtg_pace:1,bt_mtg_trend:1,bt_mtg_free:1,mtg_fc:1,mtg_fc_next:1};
      window.addEventListener('message',async e=>{if(e.origin!=='https://nosh2318.github.io')return;const fr=document.getElementById('bsLandFr');if(!fr||e.source!==fr.contentWindow)return;const d=e.data;if(!d||d.type!=='bt-rpc'||!OKF[d.fn])return;
        let r;try{const {data,error}=await sb.rpc(d.fn,(d.args&&typeof d.args==='object')?d.args:{});r=error?{ok:false,status:400}:{ok:true,data};}catch(x){r={ok:false,status:500};}
        try{e.source.postMessage({type:'bt-rpc-res',id:d.id,ok:r.ok,status:r.status||200,data:r.data},e.origin);}catch(x){}});}
    if(!window._bsLandOn){window._bsLandOn=1;window.addEventListener('message',e=>{if(e.origin!=='https://nosh2318.github.io')return;const d=e.data;if(!d||d.type!=='hdm-land'||d.store!=='bt'||!d.mon)return;if(landMsg&&landMsg.ready&&!d.ready)return;landMsg=d;landPaint();});}
    const old=document.getElementById('bsLandFr'); if(old)old.remove(); if(landMsg)landMsg.ready=false;
    const f=document.createElement('iframe'); f.id='bsLandFr'; f.setAttribute('aria-hidden','true'); f.tabIndex=-1;
    f.style.cssText='position:absolute;left:-9999px;top:0;width:1200px;height:800px;border:0;visibility:hidden';
    f.src=KPI_PAGE+'?embed=1&tab=land&landpost=1&_='+Date.now(); document.body.appendChild(f);
    clearTimeout(landTimer); landTimer=setTimeout(()=>{if(!landMsg||!landMsg.ready)document.querySelectorAll('#bsM3 [data-land] b').forEach(b=>{if(/計算中/.test(b.textContent)&&!landMsg)b.innerHTML='<span class="bs-m">取得できませんでした</span>';});},45000);
  }
  // インバウンド比率（オーナー確定 2026-11-20「媒体で限定しない・氏名・電話・住所などあらゆる可能性」）＝DB関数 bt_inbound_monthly（件数と金額だけ返す・個人情報なし）
  //   予約メールが繁体字/韓国語・海外の電話番号・日本人名以外の氏名・海外の住所・国際/外国免許・ガイドを日本語以外で操作 のどれかに当たる予約。返却月・売上の数え方はサマリと同じ
  async function inbound(){
    const d=await rpc("bt_inbound_monthly"), D=(d&&d.data)||null;
    document.querySelectorAll('#bsM3 [data-ib]').forEach(el=>{const m=D&&D[el.getAttribute('data-ib')],b=el.querySelector('b');
      b.innerHTML=!D?'<span class="bs-m">—</span>':(!m||!m.c)?'<span class="bs-m">予約なし</span>':pct(m.ic,m.c)+' <small>（'+m.ic+'/'+m.c+'件）・売上 '+pct(m.ir,m.r)+'</small>';});
  }
  // 支出合計・損益（オーナー指示 2026-11-20）＝PLタブと同じ計算（FIN.summary）。支出合計＝売上原価＋販管費合計、損益＝売上−支出合計。ログインなしでも表示（bt_fin_view）
  async function profit(yms,P0){
    const P=P0!==undefined?P0:(window.FIN?await FIN.summary(yms):null);
    document.querySelectorAll('#bsM3 [data-pl]').forEach(el=>{const m=P&&P[el.getAttribute('data-pl')],f=el.getAttribute('data-f'),b=el.querySelector('b');
      if(!P){b.innerHTML='<span class="bs-m">—</span>';return;}
      const v=m?m[f]:0, ve=m?(m[f+'Ex']!=null?m[f+'Ex']:exT(v)):0;   // 税別＝PLと同じ（リース料は税別のまま・給与などは同額）
      b.innerHTML=f==='profit'?'<i style="font-style:normal;color:'+(v<0?'#c0392b':'#15803d')+'">'+(v<0?'−':'+')+yen(Math.abs(v))+'</i> <small class="bs-tx">税別 '+(ve<0?'−':'+')+yen(Math.abs(ve))+'</small>':yen(v)+' <small class="bs-tx">税別 '+yen(ve)+'</small>';});
  }
  const RV=m=>(m.tot_r||0)+(m.fr||0);   // サマリの売上＝予約の売上（返却月・予約＋予約外）＋PL の売上枠
  async function show(){
    const body=document.getElementById("sumBody"); if(!body||busy)return; busy=true;
    const ym=ymNow(), yr=ym.slice(0,4), M3=[[ym,'当月'],[addYm(ym,1),'翌月'],[addYm(ym,2),'翌々月']];
    if(!body.dataset.done)body.innerHTML='<div class="bs-n">売上＝返却月（予約＋予約外）／件数＝返却月の予約数／稼働率＝貸出日数÷稼働可能日数。翌月以降は今日時点で入っている予約の分です。着地見込み＝店舗KPI画面の「📈 着地見込み」タブと同じ数字（当月＝実績と傾向からの予測／翌月以降＝今の予約＋これから入る見込み）。金額は税込（予約時点の確定金額）、小さい「税別」は÷1.1（消費税10%）。支出合計・損益の税別はPLタブと同じ計算（リース料は税別のまま・給与など消費税のかからない科目は同額）。</div>'
      +'<div class="bs-h">本日の状況 <small>1分ごとに自動更新</small></div><div class="bs-c" id="bsToday"><span class="bs-m">読み込み中…</span></div>'
      +'<div class="bs-h">直近3か月</div><div class="bs-g" id="bsM3"><div class="bs-c"><span class="bs-m">読み込み中…</span></div></div>'
      +'<div class="bs-h">推移 <small>2026年8月〜・月の上にマウス（スマホはタップ）で4つの数字</small></div><div id="bsTr"><div class="bs-c"><span class="bs-m">読み込み中…</span></div></div>'
      +'<div class="bs-h">年間（'+yr+'年1〜12月・仮）</div><div class="bs-c" id="bsYr"><span class="bs-m">読み込み中…</span></div><div class="bs-n" id="bsSrc"></div>';
    body.dataset.done="1";
    today(); clearInterval(timer); timer=setInterval(()=>{if(document.getElementById("viewSum").style.display!=="none")today();else clearInterval(timer);},60000);
    try{
      const [d,T]=await Promise.all([rpc("bt_mtg_h2"),targets()]);
      const o=(d&&d.data)||{}, gen=d&&d.generated;
      const P=window.FIN?await FIN.summary([...new Set(Object.keys(o).concat(M3.map(x=>x[0])))]):null;   // 売上枠（オーナー 2026-12-05「サマリの売上にも枠を足して」）
      Object.keys(o).forEach(k=>{o[k].fr=(P&&P[k]&&P[k].fr)||0;}); M3.forEach(([k])=>{if(!o[k]&&P&&P[k]&&P[k].fr)o[k]={fr:P[k].fr};});
      document.getElementById("bsM3").innerHTML=M3.map(([k,l])=>{const m=o[k]||{},t=T.revT(k),c=T.cntT(k),u=utilOf(m),su=T.unitT(k),cu=m.tot_c?(m.tot_r||0)/m.tot_c:null,gp=su&&cu!=null?cu-su:null;
        return '<div class="bs-c"><div class="bs-ch">'+l+'<small>'+(+k.slice(5))+'月</small></div>'
          +'<div class="bs-kpi"><b>'+yen(RV(m))+' <small class="bs-tx">税込</small></b><span class="bs-txk">税別 '+yen(exT(RV(m)))+'</span><span>'+(t?'目標 '+yen(t)+'（税別 '+yen(exT(t))+'）・<em>'+pct(RV(m),t)+'</em>':'目標 未設定')+(m.fr?'・うち売上枠 '+yen(m.fr):'')+'</span></div>'
          +'<div class="bs-bar"><i style="width:'+(t?Math.min(100,Math.round(RV(m)/t*100)):0)+'%"></i></div>'
          +'<div class="bs-land" data-land="'+k+'"><span>📈 着地見込み</span><b><span class="bs-m">計算中…</span></b></div>'
          +row('稼働率',(u.p==null?'—':Math.round(u.p*100)+'%')+' <small>/ 目標 '+Math.round(T_UTIL*100)+'%</small>')
          +row('予約件数',(m.tot_c||0)+'件'+(c?' <small>/ 目標 '+c+'件</small>':''))
          +row('設定単価',su?yen(su)+tx(su):'—')
          +row('現在単価',cu==null?'—':yen(cu)+tx(cu))
          +row('乖離',gp==null?'—':'<i style="font-style:normal;color:'+(gp<0?'#c0392b':'#15803d')+'">'+(gp<0?'−':'+')+yen(Math.abs(gp))+' <small>（'+(gp<0?'−':'+')+Math.round(Math.abs(gp)/su*100)+'%）</small></i> <small class="bs-tx">税別 '+txs(gp)+'</small>')
          +row('稼働台数',(m.nveh||0)+'台')
          +'<div class="bs-r" data-pl="'+k+'" data-f="cost"><span>支出合計</span><b><span class="bs-m">計算中…</span></b></div>'
          +'<div class="bs-r bs-pf" data-pl="'+k+'" data-f="profit"><span>損益</span><b><span class="bs-m">計算中…</span></b></div></div>';}).join('');
      landing(T); profit(M3.map(x=>x[0]),P);
      const tr=document.getElementById("bsTr"); tr.innerHTML=trendHtml(o,ym,tr.clientWidth,T); trendHover(tr.querySelector(".bs-tr"));
      rpc("bt_inbound_monthly").then(ib=>{if(ib&&ib.data){tr.innerHTML=trendHtml(o,ym,tr.clientWidth,T,ib.data);trendHover(tr.querySelector(".bs-tr"));}});   // インバウンド／国内の段を足して描き直す
      const a={tR:0,aR:0,aRall:0,fR:0,tC:0,aC:0,aCall:0,rd:0,ad:0};
      for(let i=1;i<=12;i++){const k=yr+'-'+String(i).padStart(2,'0');a.tR+=T.revT(k);a.tC+=T.cntT(k);}
      Object.keys(o).filter(k=>k.slice(0,4)===yr).forEach(k=>{const mm=o[k];
        if(k<=ym){a.aRall+=RV(mm);a.aCall+=mm.tot_c||0;if(T.revT(k))a.aR+=RV(mm);if(T.cntT(k))a.aC+=mm.tot_c||0;const u=utilOf(mm);a.rd+=u.rd;a.ad+=u.ad;}else a.fR+=RV(mm);});
      document.getElementById("bsYr").innerHTML='<div class="bs-kpi"><b>'+yen(a.aRall)+' <small class="bs-tx">税込</small></b><span class="bs-txk">税別 '+yen(exT(a.aRall))+'</span><span>1月〜今月の実績・'+(a.tR?'年間目標 '+yen(a.tR)+'（税別 '+yen(exT(a.tR))+'）・<em>'+pct(a.aR,a.tR)+'</em>':'目標 未設定')+'</span></div>'
        +'<div class="bs-bar"><i style="width:'+(a.tR?Math.min(100,Math.round(a.aR/a.tR*100)):0)+'%"></i></div>'
        +row('先の月の予約済み売上（年内）',yen(a.fR)+tx(a.fR))
        +row('稼働率（1月〜今月）',(a.ad?Math.round(a.rd/a.ad*100)+'%':'—')+' <small>/ 目標 '+Math.round(T_UTIL*100)+'%</small>')
        +row('予約件数（1月〜今月）',a.aCall.toLocaleString()+'件'+(a.tC?' <small>/ 年間目標 '+a.tC+'件・'+pct(a.aC,a.tC)+'</small>':''))
        +'<div class="bs-n">進捗＝目標を置いた月の実績÷年間目標</div>';
      document.getElementById("bsSrc").textContent='出所：bt_mtg_h2（'+(gen||'')+'）・目標＝bt-mtg-2026h2.html';
    }catch(e){const y=document.getElementById("bsYr");if(y)y.innerHTML='<span class="bs-m">読み込めませんでした：'+esc(e.message||e)+'</span>';}
    busy=false;
  }
  return {show};
})();
