// 事業計画タブ（オーナー指示 2026-12-27「事業計画タブを追加　様式は添付フォーマット　BTとHDM を一旦分けてグロスで出す形　運用台数必須」）
//   様式＝本部の資金繰りページの「PL」（月が横・起算10月〜翌9月・目標/実績/差異・税込/税抜・合計・構成比・全体/ブランドのタブ）。
//   高松の画面なので、他店（那覇・札幌・本社）の金額は出さない。単価の山谷は香川の宿泊者数（観光庁）×那覇の実績から出した割合（β）だけ使う。
//   売上の目標（オーナー 同日「クラス別に台数を変動させると数字が動く設計にしたい」「稼働率と台数で」「台売上＝単価なのでここはシーズナルで」「台数　稼働率　単価　か」）：
//     ブランド×クラスごとに 台数 × 日数 × 稼働率 × 1日単価（×月の山谷）。台数・稼働率・単価は画面で変えられ、全端末共通で保存（bt_plan_scenario id='shared' の data.bizPlan）。
//     初期値＝11・12月の実績（店舗KPI bt_mtg_h2 の util_cb・cls_cb＝車のブランド×クラス）。山谷は単価にだけ掛ける（台数・稼働率は全月同じ）。
//   支出（同日「支出タブを基本に　売上によって　自動で変わる箇所だけ連動させてあとは一旦固定で」「支出項目は支出タブと同じにして」）：
//     支出タブと同じ科目・並び。11月の額で固定、支払手数料だけ売上に連動、リース料・保険料は車両リストの月ごとの額＋台数の増減×クラスの1台平均（オーナー同日「実績からクラス別で平均値で試算」）。
//   変えるところは下の BP_CFG の1か所だけ。
window.BP=(function(){
  const BP_CFG={
    fyStart:"2027-01",                 // 期間＝2027年1〜12月（オーナー 2026-12-27「1月〜12月にしようか」。前は10月起算「起算日は10月からにして」）
    base:["2026-11","2026-12"],        // 台数・稼働率・単価の初期値を取る月（オーナー 2026-12-27「十一月12月の実績を参考に」）
    targetFrom:"2026-12",              // 目標を計算で置く最初の月。これより前は当時の売上の目標だけ
    pastTarget:{"2026-10":4000000,"2026-11":5000000},   // 店舗KPI画面の T_REV_OCT・T_REV（税込）
    fixedFrom:"2026-11",               // 支出の固定額を取る月（支出タブ＝PLと同じ数字）
    fixedSkip:["車検","点検"],          // その月だけの支出なので目標に入れない
    fixedOverride:{"消耗品費":35000,"燃料費":50000},  // 固定額を変える時は「科目:税込の月額」（BUDDICA＋HANDYMANの合計）。オーナー 2026-12-27「消耗品は月35000円」（11月は72,778）「燃料費 5万」（11月は83,677）
    fewDays:30,                        // 11・12月の貸出日数がこれ未満のクラスは「実績少」の印（初期値のぶれが大きい）
    // 単価の山谷（オーナー 2026-12-27「香川の観光統計に合わせて直して」→ ok）：
    //   流入＝観光庁「宿泊旅行統計調査」香川県の延べ宿泊者数（全施設・人泊）、2024年・2025年の月別の平均（推移表 旧1-2、2026-12-27取得）。
    //   単価には流入の山谷の seasonBeta 分だけ掛ける：単価の倍率＝1＋β×（その月の流入÷基準の月（11・12月）の流入−1）。
    //   β＝0.52＝那覇店の2026年2〜12月の実績で、売上の山谷に対して1日単価がどれだけ動いたか（月の売上の倍率と1日単価の倍率の回帰、相関0.82）
    season:{1:290900,2:306270,3:437130,4:408810,5:417250,6:342995,7:379465,8:560295,9:409060,10:453800,11:459515,12:373715},
    seasonBeta:0.52,
    // 稼働率の山谷（オーナー 2026-12-27「1月の売上なぜ高いの」→稼働率にも観光の波を掛ける案に「はい」）：稼働率の倍率＝1＋occBeta×（その月の流入÷基準の月（11・12月）の流入−1）、上限100%。
    //   occBeta＝0.28＝那覇店の2026年2〜12月の実績で、月の売上の倍率に対して稼働率の倍率がどれだけ動いたか（回帰の傾き0.277、相関0.59。同じ方法で単価は0.60）。
    //   すでに入っている予約の貸出日数が計画を上回るクラス・月は、予約の日数に合わせる
    occBeta:0.28,
    // 予約単価の1予約あたり日数（オーナー 2026-12-27「予約単価 平均26000円推移してないか？」「計画が低い」）：クラスごとの平均日数は10〜12月の実績と1〜3月に入っている予約。
    //   先の月は入っている予約の日数の長さを件数の重み（件数÷（件数＋dpbK））で寄せる（早く入る予約は長めなので、件数が少ない月はあまり寄せない）
    // 着地見込みを優先する月（オーナー 2026-12-27「二月もう45%埋まってるけど」「単価も28000か」）：今月の次からこの月数までは、サマリの「📈 着地見込み」（店舗KPI画面の着地見込みタブと同じ数字）を
    //   その月の売上の計画にする。予約単価はその月に入っている予約の単価（件数が landMinC 件以上の時）。それより先の月は観光の波＋下限
    landMonths:2, landMinC:20, landPage:"https://nosh2318.github.io/spk-task/bt-mtg-2026h2.html",
    // 8〜11月の単価の上乗せ（オーナー 2026-12-27「891011の単価はもっと上がるはず」）：
    //   ① データ分 priceUpData：1・2月の着地見込みの予約単価（26,044・28,415円）÷観光の波で出した計画の予約単価（26,808・26,463円）の平均＝×1.022
    //   ② 見立て分 rpbTarget：予約単価（全体）がこの額を下回る月は1日単価を上げてそろえる。8月36,000円・9月35,000円（前年9月の実績 全体34,372円・BUDDICA35,081円並み、8月は夏の山で9月以上）、10・11月30,000円（BUDDICAの10〜12月の実績 約3万円並み。前年の全体は約2.4万円なので、ここは見立て）
    priceUpMonths:[8,9,10,11], priceUpData:1.022, rpbTarget:{8:36000,9:35000,10:30000,11:30000},
    // 事業計画で稼働に入れない車（オーナー 2026-12-27「Aの911は稼働に入れないで」）：台数・売上・リース・保険・車検点検のすべてから外す。車両マスター・配車表は変えない
    excludeCodes:["ポルシqs4p"],
    // 2027年に増やす車（オーナー 2026-12-27 通話「Cクラスを2027年度にあと4台追加」「50台にして」）。from＝増える月（オーナー同日「4台は4月から」）。lease＝1台の月額（税別、null ならクラスの平均）、ins＝保険料の月額（null ならクラスの平均）
    addCars:[{k:"HDM|C",n:3,from:"2027-04",tentative:false,lease:null,ins:11342},{k:"BT|C",n:1,from:"2027-04",tentative:false,lease:null,ins:11342}],   // 内訳（オーナー 同日「5台ずつにしよ」）＝Cは4月から BUDDICA 5台・HANDYMAN 5台   // ins＝Cクラスで保険の記録がある4台（BT 14,574×2・HDM 7,790・8,430）の平均（オーナー 同日「保険はもう一応平均で入れといて」）
    // 計画のパターン（オーナー 2026-12-27「4台追加パターンと8台追加パーターンの2タブにしましょう」）：s4＝今の計画（addCars）、s8＝4月からCクラスをさらに4台（今の追加4台と同じ条件＝HDM3・BT1を仮置き）。
    //   s8 も単価の調整（rpbSet・rpbUp・occBoost）と「46台の時の売上にそろえ」の月ごとの割合は s4 と同じものを使う（台数が増えた分だけ売上・費用が増える比較用）
    scenarios:{s4:{label:"4台追加"},s8:{label:"8台追加（仮置き）",extra:[{k:"HDM|C",n:3,from:"2027-04",tentative:true,lease:null,ins:11342},{k:"BT|C",n:1,from:"2027-04",tentative:true,lease:null,ins:11342}]}},
    // 見立て分の上乗せを何割使うか（オーナー 同日「売上は今のままでいい」「厳しくない、達成見込みが見込まれやすい計画に」）：4台を足しても年間の売上を46台の時と同じに保つ割合
    //   →4台足すと見立て分を0にしても年間の売上は46台の時（約7,490万）を上回るので、見立て分は使わない（0）。8〜11月はデータ分（×1.022）だけ
    upJScale:0,
    // 年間の売上をこの額にそろえる（オーナー 2026-12-27「俺は46台の時と同じ売り上げにすべきと言ってる」）＝46台の計画（v36）の年間売上。台数が増えた分は単価を下げて達成しやすくする。
    // 下げる順：capOrder の1つ目（前年より目標が高い10・11月）から、足りない分は2つ目の月で。着地見込みの月と予約単価の下限（rpbFloor）より下には下げない。null で止める
    salesCap:74895420, capOrder:[[10,11],[3,4,5,6,7,8,9,12]],
    // 予約単価（全体、売上高÷予約件数）をこの額にする月（オーナー 2026-12-27「10月〜12月 予約単価 27500まであげのためて」「6月7月も」「27500」）。
    // 稼働率・台数はそのまま、1日単価だけ動かす。ほかの月は salesCap でそろえた額のまま＝年間の売上はその分 salesCap を上回る
    // 8〜10月（同日 nosh「那覇の8月単価を見るともっとアガてもいい」「9月10月も」→案に ok）: 那覇の2026年の予約単価 8月36,345円・9月23,103円・10月22,675円
    //   （11・12月比 約1.75倍・1.1倍・1.1倍）。8月は那覇の倍率どおり（約45,300円）でなく高松の前年実績34,424円に近い36,000円、9月29,000円、10月28,500円
    // 予約件数（稼働率）の上乗せ（オーナー 2026-12-27「予約件数で見るとかなり現実的」「もっとあげれるな多分」→15%に届く案に「おk」）:
    //   occBoostFrom 以降の月（着地見込みの月は除く）の貸出日数・予約件数を同じ割合 occBoost で増やす。単価はそのまま。
    //   各月の稼働率（全体・AA含む）は occBoostMax（11月の実績 60.2%）まで、もう超えている月は上げない。occBoost は年間の営業利益率が15%になる値
    // 予約単価の上乗せ（オーナー 2026-12-27 15%に戻す案「3〜12月の予約単価を平均で約600円上げる」に「これ」）: rpbUpFrom 以降の月（着地見込みの月は除く）の売上を同じ割合で上げる＝件数・稼働率はそのまま。
    //   12/25登録の4台のリース料を平均で入れて13.5%に下がった分を戻す。rpbUp は年間の営業利益率が15.0%以上になる値
    rpbUp:1.025, rpbUpFrom:"2027-03",
    occBoost:1.028, occBoostFrom:"2027-03", occBoostMax:0.602,
    // 売上の調整の内訳行（上乗せ・そろえ・件数・目安）は出さない（オーナー 2026-12-27「不要 削除」）。数字は変えず表示だけ。true で戻る
    showAdjRows:false,
    rpbSet:{6:27500,7:27500,8:36000,9:29000,10:28500,11:27500,12:27500},
    mtCostOnlyCls:["AA"],   // このクラスは原価（リース料・保険料）のある車だけ車検・点検を入れる（台数・売上には入れる）
    floorFrom:"2026-12", occFloor:null, rpbFloor:26000,   // 下限：稼働率＝12月の実績（null＝12月の全体の稼働率をそのまま）、予約単価（税込）＝26,000円。0で下限なし
    dpbBase:["2026-10","2026-11","2026-12","2027-01","2027-02","2027-03"], dpbK:100,   // 10〜12月の実績＋1〜3月に入っている予約（12/27時点で件数がまとまっている月）
    // 実績・予約に合わせる（オーナー 2026-12-27「実績から整合性合わせて」「データと」）：月ごとに、実績（終わった月）・入っている予約（今月・先の月）の単価の倍率を、
    //   貸出日数に応じた重み（日数÷（日数＋calK））で統計の倍率と混ぜる。予約が少ない月はほぼ統計のまま、多い月ほど実績・予約に寄る。
    //   実績・予約の倍率＝その月の売上÷（その月の貸出日数×クラスごとの11・12月の1日単価）＝クラスの混ざり方の違いを除いた値
    calK:300,
    marginTarget:0.15,
    // 車検・半年点検（オーナー 2026-12-27「車検点検入ってないので入れないと」「点検は1回あたり2万円」「半年点検ね」「車検は一旦10万」）。税込・仮置き。
    //   時期＝車両マスターの車検満了日（inspection_due_date）の月・点検期日（tenken_due_date）の月から6か月ごと。車検の月はその車の点検を数えない（12か月点検は車検で一緒に）。
    //   満了日が過ぎている車は来月に車検。車検の後は1年ごと（レンタカーの車検は2回目から1年）。対象＝今の配車表の車（未稼働も含む）。台数を変えたクラスは 台数÷配車表の台数 で増減
    //   車検はクラスで分ける（オーナー 同日「軽からコンパクトクラスまで多分8万、それ以上は10万」）：8万＝F（コンパクトSUV、同日「はい」）・G・H（コンパクト）・I（軽）・J（コンパクト・軽）、10万＝それ以外（AA・A・C・D・E・K）
    //   間隔：レンタカーの乗用車は初回2年・以降1年、軽は以降も2年（国交省・各社の案内）。期内に2回目が来る車は今の満了日では無い
    shakenCost:100000, shakenSmall:{cls:["F","G","H","I","J"],cost:80000}, shakenKei:["I"], tenkenCost:20000,                 // 営業利益＝売上の15%（オーナー 2026-12-27「利益を売上の15%に設定したい」「営業利益として残ればいい」、法人税は見ない）
    seasonSrc:"香川県の延べ宿泊者数（観光庁 宿泊旅行統計調査、2024・2025年の月別平均）"
  };
  const F=()=>FIN._bp;
  const TX=1.1, BR=[["BT","BUDDICA","#047857"],["HDM","HANDYMAN","#1e3a8a"]];
  const $=id=>document.getElementById(id);
  const bpFleet=(V,ym)=>F().fleetOf(V,ym).filter(v=>BP_CFG.excludeCodes.indexOf(v.code)<0);
  let D=null, VIEW="all", TAXV="inc", IN={}, MSG="";
  // 本部の「数値目標（BUDDICA）」から開いた時（?embed=bp）は見るだけ（オーナー 2026-12-27「メインを編集したらダッシュボード数値目標（BUDDICA）も自動変更」）。同じプログラム・同じ保存データを読むので数字はずれない
  const RO=/[?&]embed=bp(&|$)/.test(location.search);

  const months=()=>{const a=[];for(let i=0;i<12;i++)a.push(F().addYm(BP_CFG.fyStart,i));return a;};
  const dim=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  // 単価の倍率：統計（香川の宿泊者数×β）の倍率 SST、実績・予約と混ぜた倍率 SIX（load で作る）。sIdx＝年平均1にそろえた倍率
  const SST=(()=>{const v=BP_CFG.season,bm=BP_CFG.base.map(x=>+x.slice(5)),b0=bm.reduce((t,m)=>t+v[m],0)/bm.length,P={};for(let m=1;m<=12;m++)P[m]=1+BP_CFG.seasonBeta*(v[m]/b0-1);return P;})();
  let SIX=null;
  const OST=(()=>{const v=BP_CFG.season,bm=BP_CFG.base.map(x=>+x.slice(5)),b0=bm.reduce((t,m)=>t+v[m],0)/bm.length,P={};for(let m=1;m<=12;m++)P[m]=1+BP_CFG.occBeta*(v[m]/b0-1);return P;})();
  const oIdx=ym=>OST[+ym.slice(5)];
  const sIdx=ym=>{const P=SIX?SIX.p:SST, mu=Object.values(P).reduce((a,b)=>a+b,0)/12;return P[+ym.slice(5)]/mu;};
  const clsSort=(a,b)=>{const x=a.split("|")[1],y=b.split("|")[1];if(x===y)return 0;if(x==="AA")return -1;if(y==="AA")return 1;return x<y?-1:1;};
  const clsLb=k=>k.split("|")[1]+"クラス";
  // 予約のブランド別の売上（chan＝予約のブランド|経路）：OTA手数料の率にだけ使う
  function brandSales(mt){const o={BT:0,HDM:0};if(!mt||!mt.chan)return o;Object.keys(mt.chan).forEach(k=>{const r=+(mt.chan[k]&&mt.chan[k].r)||0;if(k.indexOf("HDM|")===0)o.HDM+=r;else o.BT+=r;});return o;}
  // クラス別の実績（店舗KPIと同じ：車のブランド×クラス。台数・貸出できた日数・貸出日数＝util_cb、売上＝cls_cb）
  function clsOf(mt){const c={};if(!mt)return c;const u=mt.util_cb||{},s=mt.cls_cb||{};
    Object.keys(u).concat(Object.keys(s)).forEach(k=>{if(!/^(BT|HDM)\|/.test(k)||c[k])return;const x=u[k]||{},y=s[k]||{};c[k]={n:+x.n||0,ad:+x.ad||0,rd:+x.rd||0,sales:+y.r||0,c:+y.c||0};});return c;}
  function actOf(V,ym,v){const code=v.code,m=V.K[ym];if(m&&code in m)return m[code]!==false;const ks=Object.keys(V.K).filter(k=>k<ym).sort().reverse();for(const k of ks){const x=V.K[k];if(x&&code in x)return x[code]!==false;}return v.active!==false;}
  const brOf=v=>F().isHDM(v)?"HDM":"BT";
  // ブランドごとの車の費用（PLの vehCost と同じ数え方をブランドで分けたもの）。台数の入力では動かない
  // all=true＝配車表の車を全部稼働として数える（事業計画の目標用、オーナー 2026-12-27「未稼働も入れて、配車表の車が稼働している前提で」）
  // 計画の保険料（オーナー 2026-12-27「全台に車検、点検、保険が入ってるかちゃんと出してよ。入れといてよ」）：記録が無い車は同じブランド×クラスの記録のある車の平均、無ければブランド平均を仮置き（計画の中だけ。車両マスター・PLには書かない）。AA（原価なし）は0のまま
  const INSPH={};
  function insPlan(V,v){const r=+(F().costParts(v).ins)||0;if(r>0)return {v:r,src:'記録'};
    if(BP_CFG.mtCostOnlyCls.indexOf(String(v.type))>=0&&!(F().leaseAt(v,F().ymNow())>0))return {v:0,src:'AA原価なし'};
    const b=brOf(v), k=b+'|'+String(v.type||'');
    if(!(k in INSPH)){const L=(V.vs||[]).filter(x=>brOf(x)===b&&(+(F().costParts(x).ins)||0)>0&&BP_CFG.excludeCodes.indexOf(x.code)<0), C=L.filter(x=>String(x.type||'')===String(v.type||''));
      const av=a=>a.length?Math.round(a.reduce((t,x)=>t+(+F().costParts(x).ins),0)/a.length):0;INSPH[k]=C.length?{v:av(C),src:'仮置き（クラス平均）'}:{v:av(L),src:'仮置き（ブランド平均）'};}
    return INSPH[k];}
  // 計画のリース料（オーナー 2026-12-27「だから平均とれって言ったろ」）：0円の車は同じブランド×クラスの0円でない車の平均、無ければ同じクラス、それも無ければブランドの平均を仮置き（計画の中だけ。車両マスター・PLには書かない）。AA（原価なし）は0のまま
  function leasePlan(V,v,ym){const r=F().leaseAt(v,ym);if(r>0)return {v:r,src:'記録'};
    if(BP_CFG.mtCostOnlyCls.indexOf(String(v.type))>=0&&!(+(F().costParts(v).ins)>0))return {v:0,src:'AA原価なし'};
    const b=brOf(v), t=String(v.type||''), L=bpFleet(V,ym).filter(x=>F().leaseAt(x,ym)>0), av=a=>a.length?Math.round(a.reduce((s,x)=>s+F().leaseAt(x,ym),0)/a.length):0;
    const C=L.filter(x=>brOf(x)===b&&String(x.type||'')===t);if(C.length)return {v:av(C),src:'仮置き（クラス平均）'};
    const T=L.filter(x=>String(x.type||'')===t);if(T.length)return {v:av(T),src:'仮置き（全体のクラス平均）'};
    return {v:av(L.filter(x=>brOf(x)===b)),src:'仮置き（ブランド平均）'};}
  // 全台の一覧：保険（月額・出どころ）・車検の月・点検の月・対象外の理由
  function audit(){const A=D.B.AUD||[], ml=a=>a.length?a.map(y=>+y.slice(5)+'月').join('・'):'–', bl=k=>(k.split('|')[0]==='HDM'?'HDM ':'BT ')+k.split('|')[1];
    const nPh=A.filter(x=>/仮置き/.test(x.ins.src)).length;
    let h='<div class="bp-mg-n">配車表の'+A.length+'台'+(BP_CFG.addCars.length?'＋2027年に増やす車':'')+'。リース・保険の仮置き（記録が0円・無い車は同じブランド×クラスの0円でない車の平均。計画の中だけで、車両マスター・PLには書いていません）。HANDYMANの保険は「業務委託費（HDM保険料分）」に入ります。</div><table class="bp-pl"><tr><th>車</th><th>クラス</th><th>リース（月・税別）</th><th>保険（月）</th><th>車検（2027）</th><th>半年点検（2027）</th></tr>';
    A.forEach(x=>{const ph=/仮置き/.test(x.ins.src);h+='<tr><td class="bp-it">'+esc(x.code)+' '+esc(x.name)+'</td><td>'+bl(x.k)+'</td><td>'+(x.ls?num(x.ls.v)+'<br><small'+(/仮置き/.test(x.ls.src)?' class="neg"':'')+'>'+esc(x.ls.src)+'</small>':'–')+'</td><td>'+(x.ins.v?num(x.ins.v):'0')+'<br><small'+(ph?' class="neg"':'')+'>'+esc(x.ins.src)+'</small></td><td>'+(x.skip?'<small>入れない（AAで原価なし）</small>':ml(x.sh))+'</td><td>'+(x.skip?'<small>入れない（AAで原価なし）</small>':x.na?'<small>期日の記録なし</small>':ml(x.tk))+'</td></tr>';});
    BP_CFG.addCars.forEach(a=>{const c=D.B.c[a.k];for(let i=1;i<=a.n;i++)h+='<tr><td class="bp-it">追加'+i+'（'+(+a.from.slice(5))+'月〜）</td><td>'+bl(a.k)+'</td><td>'+num(a.lease!=null?a.lease:c?Math.round(c.leaseOf(a.from)):0)+'<br><small class="neg">仮置き（クラス平均）</small></td><td>'+num(a.ins!=null?a.ins:c?c.ins:0)+'<br><small class="neg">仮置き（クラス平均）</small></td><td>なし（新規登録の12か月後）</td><td>'+(+F().addYm(a.from,6).slice(5))+'月</td></tr>';});
    return h+'</table>';}
  function vehBrand(V,ym,all){
    const f=F(), s={BT:{lease:0,ins:0},HDM:{lease:0,ins:0}}, k0=Object.keys(V.K).sort()[0];
    bpFleet(V,ym).forEach(v=>{const b=brOf(v), a=all||f.isAct(V,ym,v.code);   // PL（vehCost）と同じ isAct。前は actOf（前の月の未稼働を引き継ぐ）で、PLと食い違うと目標の保険料を二重に数えていた（2026-12-27 P0000055665 の月12,000円）
      if(!k0||ym<k0)return;
      const fa=a?null:f.firstAct(V,v.code), got=a||(fa&&fa<=ym);if(got)s[b].lease+=all?leasePlan(V,v,ym).v:f.leaseAt(v,ym);
      const ins=all?insPlan(V,v).v:f.costParts(v).ins;if(b==="HDM"){if(all||f.insOn(v,ym,got))s[b].ins+=ins;}else if(a)s[b].ins+=ins;});   // 目標（all）は保険期間が切れた後も同じ額で続ける前提（更新後の額は未確認）
    return s;
  }
  const FEE={BT:0.16,HDM:0.18};   // OTA手数料率（PLと同じ）

  // 入力（全端末共通）：bt_plan_scenario id='shared' の data.bizPlan={v:1,cls:{"BT|A":{n,occ,price}},at}。初期値と同じ値は持たない
  const plainObject=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
  let IN_READY=false;
  async function loadIn(){
    try{const {data:row,error}=await sb.from("bt_plan_scenario").select("data").eq("id","shared").maybeSingle();if(error)throw error;
      const bp=row&&plainObject(row.data)&&plainObject(row.data.bizPlan)?row.data.bizPlan:{};IN=plainObject(bp.cls)?bp.cls:{};IN_READY=true;FIX=row&&plainObject(row.data)&&plainObject(row.data.bizPlanFix)?row.data.bizPlanFix:null;}
    catch(e){IN={};IN_READY=false;}
  }
  // 「計画と実績」で比べる計画を固定（2026-12-27「今日の計画で固定」）：bt_plan_scenario id='shared' の data.bizPlanFix={at,s4:{ym:{s,pf,n,o1,o2,c}},s8:{…}}（税込）。計画を変えたら「今の計画で固定し直す」
  let FIX=null, FIX_TRY=false;
  function snapPlan(){const keep=SCN, out={at:new Date().toISOString()};
    try{Object.keys(BP_CFG.scenarios).forEach(k=>{setScn(k);const t={};D.M.forEach(m=>{const p=monthRow(m,true), A=p.b['BT|AA']||{rd:0,ad:0};
      t[m]={s:Math.round(p.pl.inc["売上高"]||0),pf:Math.round(p.pl.inc["営業利益"]||0),n:p.b.ALL.n,o1:p.b.ALL.ad?p.b.ALL.rd/p.b.ALL.ad:0,o2:(p.b.ALL.ad-A.ad)?(p.b.ALL.rd-A.rd)/(p.b.ALL.ad-A.ad):0,c:p.ct||0,
        // ★2026-12-28 代表「計算した計画を表に残す」（オムニが読む）：PLの全科目（税込）とクラス別の台数・売上も一緒に残す。比べる画面は s/pf/n/o1/o2/c だけを使うので表示は変わらない
        pl:Object.fromEntries(Object.entries(p.pl.inc||{}).map(([q,v])=>[q,Math.round(+v||0)])),
        cls:Object.fromEntries(Object.entries(p.b||{}).filter(([q])=>q!=="ALL").map(([q,v])=>[q,{n:v.n||0,s:Math.round(+v.sales||0),c:v.c||0}]))};});out[k]=t;});}
    finally{setScn(keep);}return out;}
  async function saveFix(){
    if(RO||!IN_READY)throw Error("not ready");const fx=snapPlan();
    for(let i=0;i<5;i++){
      const {data:row,error:re}=await sb.from("bt_plan_scenario").select("data,updated_at").eq("id","shared").maybeSingle();if(re)throw re;
      const data=row&&plainObject(row.data)?JSON.parse(JSON.stringify(row.data)):{version:2};data.bizPlanFix=fx;
      const r=row?await sb.from("bt_plan_scenario").update({data}).eq("id","shared").eq("updated_at",row.updated_at).select("updated_at")
                 :await sb.from("bt_plan_scenario").insert({id:"shared",data}).select("updated_at");
      if(r.error){if(!row&&r.error.code==="23505")continue;throw r.error;}
      if(r.data&&r.data.length){FIX=fx;return;}
    }
    throw Error("conflict");
  }
  async function saveIn(){
    if(RO)return;
    if(!IN_READY)throw Error("not loaded");
    for(let i=0;i<5;i++){
      const {data:row,error:re}=await sb.from("bt_plan_scenario").select("data,updated_at").eq("id","shared").maybeSingle();if(re)throw re;
      const data=row&&plainObject(row.data)?JSON.parse(JSON.stringify(row.data)):{version:2};
      if(Object.keys(IN).length)data.bizPlan={v:1,cls:IN,at:new Date().toISOString()};else delete data.bizPlan;
      const r=row?await sb.from("bt_plan_scenario").update({data}).eq("id","shared").eq("updated_at",row.updated_at).select("updated_at")
                 :await sb.from("bt_plan_scenario").insert({id:"shared",data}).select("updated_at");
      if(r.error){if(!row&&r.error.code==="23505")continue;throw r.error;}
      if(r.data&&r.data.length)return;
    }
    throw Error("conflict");
  }

  async function load(P0){
    const P=P0||await F().loadPL(); const M=months(), cur=F().ymNow(), bm=BP_CFG.base;
    if(!P0)await loadIn();
    const R={}, A={};
    M.concat(bm,BP_CFG.dpbBase,M.map(m=>F().addYm(m,-12)).filter(m=>P.sales[m])).forEach(m=>{if(A[m])return;R[m]=F().plMonth(P,m);const mt=P.sales[m]||null, c=clsOf(mt), fb=P.feeB&&P.feeB[m]||{};
      const br={BT:{n:0,ad:0,rd:0,sales:0,c:0},HDM:{n:0,ad:0,rd:0,sales:0,c:0}};
      Object.keys(c).forEach(k=>{const b=br[k.split("|")[0]];["n","ad","rd","sales","c"].forEach(f=>b[f]+=c[k][f]);});
      br.BT.fee=(+fb.b||0)*FEE.BT;br.HDM.fee=(+fb.h||0)*FEE.HDM;
      A[m]={mt,R:R[m],vb:vehBrand(P.V,m),vbAll:vehBrand(P.V,m,true),c,br,bs:brandSales(mt),other:(R[m].o["売上高"]||0)-br.BT.sales-br.HDM.sales};});
    // クラスの初期値（11・12月の実績）
    // 単価の倍率を実績・予約に合わせる（11・12月を1とした倍率で）
    SIX=null;{const bp={};bm.forEach(m=>Object.keys(A[m].c).forEach(k=>{const x=A[m].c[k];const t=(bp[k]=bp[k]||{s:0,r:0});t.s+=x.sales;t.r+=x.rd;}));
      const p={}, info={};
      M.forEach(m=>{const cm=+m.slice(5), c=A[m]&&A[m].c||{};let S=0,E=0,R=0;Object.keys(c).forEach(k=>{const b=bp[k];if(!b||!b.r||!c[k].rd)return;S+=c[k].sales;E+=c[k].rd*b.s/b.r;R+=c[k].rd;});
        const obs=E?S/E:null, w=obs!=null?R/(R+BP_CFG.calK):0;p[cm]=w*(obs||0)+(1-w)*SST[cm];info[cm]={stat:SST[cm],obs,w,rd:R,m};});
      SIX={p,info};}
    // 目標の台数の初期値＝今の配車表に出ている車の台数（未稼働の車も含む・ブランド×クラス）。稼働率・単価は11・12月の稼働車の実績
    const fm=cur>bm[bm.length-1]?cur:bm[bm.length-1], FL={}, FLi={};
    bpFleet(P.V,fm).forEach(v=>{const k=brOf(v)+"|"+String(v.type||"");FL[k]=(FL[k]||0)+1;if(!actOf(P.V,fm,v))FLi[k]=(FLi[k]||0)+1;});
    // 車検・点検の予定（月→クラス→{s:車検の台数,t:点検の回数}）
    const MT={}, MTna=[], MTover=[], MTc={}, MTskip=[];
    try{const {data:dv}=await sb.from("bt_vehicles").select("code,inspection_due_date,tenken_due_date");const due={};(dv||[]).forEach(x=>due[x.code]=x);
      const pm=M.filter(m=>m>=BP_CFG.targetFrom), nx=F().addYm(cur,1), ymd=d=>d?String(d).slice(0,7):null;
      bpFleet(P.V,fm).forEach(v=>{const k=brOf(v)+"|"+String(v.type||""), x=due[v.code]||{}, sd=ymd(x.inspection_due_date), td=ymd(x.tenken_due_date), sm=new Set();
        // AAは原価（リース料・保険料）の入っている車だけ車検・点検を入れる（オーナー 2026-12-27「AAの車検台は含まないで 原価の入ってるもの以外」「点検も」「ただ運用台数には入れておいて」）
        if(BP_CFG.mtCostOnlyCls.indexOf(String(v.type))>=0&&!(F().leaseAt(v,fm)>0)&&!(+(F().costParts(v)||{}).ins>0)){MTskip.push(v.code);return;}
        if(!sd&&!td){MTna.push(v.code);return;}
        if(sd){let y=sd;if(y<=cur){MTover.push(v.code);y=nx;}const kei=BP_CFG.shakenKei.indexOf(String(v.type))>=0;while(y<=M[M.length-1]){if(y>=BP_CFG.targetFrom)sm.add(y);y=F().addYm(y,kei?24:12);}}
        sm.forEach(y=>{((MT[y]=MT[y]||{})[k]=MT[y][k]||{s:0,t:0}).s++;(MTc[y]=MTc[y]||[]).push({code:v.code,k,s:1});});
        if(td)pm.forEach(y=>{const d=(+y.slice(0,4)*12+ +y.slice(5))-(+td.slice(0,4)*12+ +td.slice(5));if(((d%6)+6)%6===0&&!sm.has(y)){((MT[y]=MT[y]||{})[k]=MT[y][k]||{s:0,t:0}).t++;(MTc[y]=MTc[y]||[]).push({code:v.code,k,s:0});}});});
    }catch(e){console.warn("[BP] 車検・点検",e&&e.message);}
    // 電話予約の二重計上（会計の予約外売上「現地決済(電話予約)」＝同じ予約の金額をもう一度足している）。店舗KPI・PLは変えず、「計画と実績」の実績だけ除く（2026-12-27 確認、修正はオーナー判断待ち）
    const DUP={};try{const {data:dd}=await sb.from("bt_accounting").select("date,amount,memo").eq("type","extra_sales").like("memo","現地決済(電話予約)%");(dd||[]).forEach(x=>{const y=String(x.date||"").slice(0,7);if(y)DUP[y]=(DUP[y]||0)+(+x.amount||0);});}catch(e){console.warn("[BP] 二重計上",e&&e.message);}
    const AUD=bpFleet(P.V,fm).map(v=>{const sh=[],tk=[];Object.keys(MTc).sort().forEach(y=>MTc[y].forEach(x=>{if(x.code===v.code)(x.s?sh:tk).push(y);}));
      return {code:v.code,name:v.name||'',k:brOf(v)+'|'+String(v.type||''),ins:insPlan(P.V,v),ls:leasePlan(P.V,v,fm),sh,tk,skip:MTskip.indexOf(v.code)>=0,na:MTna.indexOf(v.code)>=0};});
    const B={c:{},fee:{},fm,MT,MTna,MTover,MTc,MTskip,AUD}, keys={};
    bm.forEach(m=>Object.keys(A[m].c).forEach(k=>keys[k]=1));Object.keys(FL).forEach(k=>keys[k]=1);
    Object.keys(keys).sort(clsSort).forEach(k=>{
      const xs=bm.map(m=>A[m].c[k]||{n:0,ad:0,rd:0,sales:0,c:0}), rd=xs.reduce((s,x)=>s+x.rd,0), dx=BP_CFG.dpbBase.map(m=>A[m].c[k]||{rd:0,c:0}), drd=dx.reduce((s,x)=>s+x.rd,0), cn=dx.reduce((s,x)=>s+(x.c||0),0), ad=xs.reduce((s,x)=>s+x.ad,0), sales=xs.reduce((s,x)=>s+x.sales,0), cap=xs.reduce((s,x,i)=>s+x.n*dim(bm[i]),0);
      const sw=rd?xs.reduce((s,x,i)=>s+x.rd*sIdx(bm[i]),0)/rd:1;   // 11・12月の山谷の位置（貸出日数で重み）
      const last=xs[xs.length-1];
      B.c[k]={br:k.split("|")[0],ns:xs.map(x=>x.n),nAct:last.n,n0:FL[k]||0,nIn:FLi[k]||0,occ0:ad?rd/ad:0,price:rd?sales/rd:0,price0:rd?Math.round(sales/rd/sw/10)*10:0,avail:cap?Math.min(1,ad/cap):1,rd,ad,sales,cn,drd,dpb:cn&&drd?drd/cn:0,few:rd<BP_CFG.fewDays};});
    // リース料・保険料の1台あたり（オーナー 2026-12-27「実績からクラス別で平均値で試算」）：今の配車表の車（未稼働も含む）をブランド×クラスで集め、
    //   リース料＝車両リストの月額の平均（0円の車も含む＝PLと同じ数え方）、保険料＝保険料の記録がある車だけの平均（空欄は「記録なし」で0円ではないので除く）。
    //   目標の台数が実績（初期値）と違う時だけ、差の台数×平均を支出に足し引き（初期値のままなら支出は今と同じ）
    // 実績の無いクラス（配車表にあるが11・12月に稼働なし）は同じブランドの平均の稼働率・単価
    ["BT","HDM"].forEach(br=>{const ks=Object.keys(B.c).filter(k=>B.c[k].br===br&&B.c[k].rd>0), rd=ks.reduce((s,k)=>s+B.c[k].rd,0), ad=ks.reduce((s,k)=>s+B.c[k].ad,0), pp=rd?ks.reduce((s,k)=>s+B.c[k].rd*B.c[k].price0,0)/rd:0;
      const cn=ks.reduce((s,k)=>s+B.c[k].cn,0), drd=ks.reduce((s,k)=>s+B.c[k].drd,0);Object.keys(B.c).forEach(k=>{const c=B.c[k];if(c.br===br&&!c.dpb){c.dpb=cn?drd/cn:3;c.dpbBr=true;}});
      Object.keys(B.c).forEach(k=>{const c=B.c[k];if(c.br!==br||c.rd>0)return;c.occ0=ad?rd/ad:0;c.price0=Math.round(pp/10)*10;c.avail=1;c.noAct=true;});});
    B.dpm={};M.forEach(m=>{if(m<cur)return;const c=A[m]&&A[m].c||{};let R=0,E=0,C=0;Object.keys(c).forEach(k=>{const b=B.c[k];if(!b||!b.dpb||!c[k].c)return;R+=c[k].rd;E+=c[k].c*b.dpb;C+=c[k].c;});
      const w=C/(C+BP_CFG.dpbK);B.dpm[m]={x:E?w*(R/E)+(1-w):1,obs:E?R/E:null,c:C,w};});
    const lb=bm[bm.length-1], CARS={};
    bpFleet(P.V,fm).forEach(v=>{const k=brOf(v)+"|"+String(v.type||"");(CARS[k]=CARS[k]||[]).push(v);});
    Object.keys(B.c).forEach(k=>{const L=CARS[k]||[], br=k.split("|")[0], BL=[].concat(...Object.keys(CARS).filter(x=>x.indexOf(br+"|")===0).map(x=>CARS[x]));
      const src=L.length?L:BL, ins=src.map(v=>F().costParts(v).ins).filter(x=>x>0);
      B.c[k].cars=L.length; B.c[k].carsSrc=L.length?"class":"brand"; B.c[k].leaseOf=m=>src.length?src.reduce((t,v)=>t+leasePlan(P.V,v,m).v,0)/src.length:0;   // 0円の車は仮置き（leasePlan）で数える
      B.c[k].leaseNow=B.c[k].leaseOf(lb); B.c[k].ins=ins.length?ins.reduce((a,b)=>a+b,0)/ins.length:0; B.c[k].insN=ins.length;});
    // 支払手数料の率（ブランドの直接利益用）：支出の基準の月の OTA手数料÷予約のブランドの売上
    const fx=A[BP_CFG.fixedFrom];BR.forEach(([k])=>{B.fee[k]=fx&&fx.bs[k]?fx.br[k].fee/fx.bs[k]:FEE[k]*0.6;});
    B.other=bm.reduce((s,m)=>s+A[m].other,0)/bm.length;
    B.oc=bm.reduce((s,m)=>{const t=+(A[m].mt&&A[m].mt.tot_c)||0, c=Object.values(A[m].c).reduce((u,x)=>u+(x.c||0),0);return s+Math.max(0,t-c);},0)/bm.length;   // クラスに入らない予約（未配車）の件数の月平均
    {const fm0=A[BP_CFG.floorFrom], u=fm0?fm0.br:null, rd=u?u.BT.rd+u.HDM.rd:0, ad=u?u.BT.ad+u.HDM.ad:0;B.floor={occ:BP_CFG.occFloor!=null?BP_CFG.occFloor:(ad?rd/ad:0),rpb:BP_CFG.rpbFloor};}
    const fr=R[BP_CFG.fixedFrom]; const feeRate=fr&&fr.inc["売上高"]?(fr.inc["支払手数料"]||0)/fr.inc["売上高"]:0;
    return {P,M,cur,R,A,B,feeRate,DUP};
  }
  // 入力を反映したクラスの値
  const addN=(k,m)=>m?BP_CFG.addCars.reduce((t,a)=>t+(a.k===k&&m>=a.from?+a.n||0:0),0):0;
  function par(k,m){const b=D.B.c[k], x=IN[k]||{};
    return {n:(x.n!=null?+x.n:b.n0)+addN(k,m), occ:x.occ!=null?+x.occ/100:b.occ0, price:x.price!=null?+x.price:b.price0, avail:b.avail};}
  const seg=x=>({n:x.n,rd:x.rd,ad:x.ad,c:x.c||0,occ:x.ad?x.rd/x.ad:0,sales:x.sales,price:x.rd?x.sales/x.rd:0,pc:x.n?x.sales/x.n:0});
  const add=(t,x)=>{["n","rd","ad","sales","c"].forEach(f=>t[f]=(t[f]||0)+(x[f]||0));return t;};

  // 1か月分。plan=true＝目標（クラスごとに 台数×日数×稼働率×1日単価×山谷）、false＝実績
  // 計画のパターン（s4／s8）。addCars を切り替える。46台売上にそろえる割合（capPlan）はいつも s4 で出す
  const ADD_BASE=BP_CFG.addCars.slice();let SCN="s4";
  function setScn(k){SCN=BP_CFG.scenarios[k]?k:"s4";BP_CFG.addCars=SCN==="s8"?ADD_BASE.concat(BP_CFG.scenarios.s8.extra||[]):ADD_BASE.slice();}
  let CAP=null, CAPK="", CAPOFF=false;
  function capPlan(){
    const AC=BP_CFG.addCars;BP_CFG.addCars=ADD_BASE;try{return capPlan0();}finally{BP_CFG.addCars=AC;}}
  function capPlan0(){
    const k=JSON.stringify([IN,BP_CFG.addCars,BP_CFG.salesCap,BP_CFG.capOrder,BP_CFG.upJScale,LAND&&Object.keys(LAND)]);if(CAP&&CAPK===k)return CAP;
    CAP={g:{},cut:{},left:0};CAPK=k;if(!BP_CFG.salesCap||!D)return CAP;
    CAPOFF=true;let S=0;const R={};try{D.M.forEach(m=>{const o=monthRow(m,m>=D.cur);S+=o.pl.inc["売上高"]||0;if(m>=D.cur&&!o.land&&o._SC)R[m]={SC:o._SC,room:Math.max(0,o._SC-(D.B.floor.rpb?D.B.floor.rpb*o._ct-D.B.other:0))};});}finally{CAPOFF=false;}
    let ex=S-BP_CFG.salesCap;
    BP_CFG.capOrder.forEach(gr=>{if(ex<=0)return;const ms=Object.keys(R).filter(m=>gr.indexOf(+m.slice(5))>=0), RT=ms.reduce((t,m)=>t+R[m].room,0);if(!RT)return;const take=Math.min(ex,RT);
      ms.forEach(m=>{const c=R[m].room*take/RT;CAP.cut[m]=(CAP.cut[m]||0)+c;CAP.g[m]=1-CAP.cut[m]/R[m].SC;});ex-=take;});
    CAP.left=Math.max(0,ex);return CAP;}
  function monthRow(m,plan){
    const {B}=D, a=D.A[m], r=a.R;
    const o={b:{},pl:{inc:{},ex:{}}}, br={BT:{n:0,rd:0,ad:0,sales:0,c:0},HDM:{n:0,rd:0,ad:0,sales:0,c:0}};
    if(!plan)Object.keys(a.c).forEach(k=>{o.b[k]=seg(a.c[k]);add(br[k.split("|")[0]],a.c[k]);});
    else{const X={};Object.keys(B.c).forEach(k=>{const p=par(k,m), ad=p.n*dim(m)*p.avail, ow=p.occ*oIdx(m), cap=ow>1, bk=(a.c[k]||{}).rd||0;let rd=ad*Math.min(1,ow);const floor=bk>rd+0.5;if(floor)rd=bk;X[k]={p,ad,rd,rd0:rd,cap,floor,bk};});
      // 下限（オーナー 2026-12-27「12・1は最も低いと考えるなら」「26000円が下限」「12・1の稼働率を下限」）：
      //   ① 全体の稼働率が下限（12月の実績＝店舗KPIのサマリと同じ全体の稼働率）を下回る月は、各クラスの稼働率を同じ割合で上げる（100%まで）
      //   ② 予約単価（売上高÷予約件数、サマリと同じ全体の数え方）が下限を下回る月は、1日単価を同じ割合で上げる
      const LD=landOf(m);o.land=LD?LD.L:0;
      const fl=LD?{}:(B.floor||{});let RD=0,AD=0;Object.values(X).forEach(x=>{RD+=x.rd;AD+=x.ad;});o.occUp=0;
      if(fl.occ&&AD&&RD/AD<fl.occ-1e-9){for(let it=0;it<5;it++){let fr=0,lk=0;Object.values(X).forEach(x=>{if(x.rd<x.ad-1e-6)fr+=x.rd;else lk+=x.rd;});const need=fl.occ*AD-lk;if(!fr)break;const g=need/fr;let done=true;Object.values(X).forEach(x=>{if(x.rd<x.ad-1e-6){x.rd=Math.min(x.ad,x.rd*g);if(x.rd>=x.ad-1e-6)done=false;}});if(done)break;}
        let R2=0;Object.values(X).forEach(x=>R2+=x.rd);o.occUp=R2-RD;}
      Object.keys(X).forEach(k=>{const x=X[k];x.sales=x.rd*x.p.price*sIdx(m);x.c=B.c[k].dpb?x.rd/(B.c[k].dpb*((B.dpm[m]||{}).x||1)):0;});
      if(LD){let SC=0,CC=0;Object.values(X).forEach(x=>{SC+=x.sales;CC+=x.c;});const mt=a.mt||{}, rb=(+mt.tot_c||0)>=BP_CFG.landMinC?(+mt.tot_r||0)/(+mt.tot_c):null;
        const gS=SC?(LD.L-B.other)/SC:1, gC=rb&&CC?Math.max(0,(LD.L/rb-(B.oc||0))/CC):gS;o.landRb=rb;
        Object.values(X).forEach(x=>{x.sales*=gS;x.c*=gC;x.rd=Math.min(x.ad,x.rd*gC);});}
      const cm=+m.slice(5);o.upD=0;o.upJ=0;
      if(!LD&&BP_CFG.priceUpMonths.indexOf(cm)>=0){let S1=0;Object.values(X).forEach(x=>{S1+=x.sales;});Object.values(X).forEach(x=>x.sales*=BP_CFG.priceUpData);o.upD=S1*(BP_CFG.priceUpData-1);
        let S2=0,C2=0;Object.values(X).forEach(x=>{S2+=x.sales;C2+=x.c;});const ct2=C2+(B.oc||0), tg=BP_CFG.rpbTarget[cm];
        if(tg&&ct2&&(S2+B.other)/ct2<tg&&S2){const f=1+((tg*ct2-B.other)/S2-1)*BP_CFG.upJScale;Object.values(X).forEach(x=>x.sales*=f);o.upJ=S2*(f-1);}}
      {let S3=0,C3=0;Object.values(X).forEach(x=>{S3+=x.sales;C3+=x.c;});o._SC=S3;o._ct=C3+(B.oc||0);o.capCut=0;
        const rs=(BP_CFG.rpbSet||{})[cm];o.rpbSet=0;
        if(!CAPOFF&&!LD){const g=capPlan().g[m];if(g!=null&&g<1){Object.values(X).forEach(x=>x.sales*=g);o.capCut=S3*(1-g);}
          // 予約単価をそろえた月は、そろえた後（売上そろえの後）からの増減を別の行に出す
          if(rs&&o._ct&&S3){const S4=S3-o.capCut, f=(rs*o._ct-B.other)/S4;Object.values(X).forEach(x=>x.sales*=f);o.rpbSet=S4*(f-1);o.rpbSetV=rs;}}}
      o.boostS=0;o.boostC=0;
      if(!LD&&!CAPOFF&&BP_CFG.occBoost>1&&m>=BP_CFG.occBoostFrom){let R0=0,A0=0,S0=0,C0=0;Object.values(X).forEach(x=>{R0+=x.rd;A0+=x.ad;S0+=x.sales;C0+=x.c;});
        const bm=A0&&R0?Math.max(1,Math.min(BP_CFG.occBoost,BP_CFG.occBoostMax*A0/R0)):1;
        if(bm>1){Object.values(X).forEach(x=>{const r1=Math.min(x.ad,x.rd*bm), q=x.rd?r1/x.rd:1;x.rd=r1;x.c*=q;x.sales*=q;});
          let S1=0,C1=0;Object.values(X).forEach(x=>{S1+=x.sales;C1+=x.c;});
          if(o.rpbSetV&&S1){const f=(o.rpbSetV*(C1+(B.oc||0))-B.other)/S1;Object.values(X).forEach(x=>x.sales*=f);S1*=f;}
          o.boostS=S1-S0;o.boostC=C1-C0;}}
      o.upR=0;if(!LD&&!CAPOFF&&BP_CFG.rpbUp>1&&m>=BP_CFG.rpbUpFrom){let S5=0;Object.values(X).forEach(x=>{S5+=x.sales;x.sales*=BP_CFG.rpbUp;});o.upR=S5*(BP_CFG.rpbUp-1);}
      let SC=0,CC=0;Object.values(X).forEach(x=>{SC+=x.sales;CC+=x.c;});const ct=CC+(B.oc||0);o.prUp=0;
      if(fl.rpb&&ct&&(SC+B.other)/ct<fl.rpb&&SC){const f=(fl.rpb*ct-B.other)/SC;Object.values(X).forEach(x=>x.sales*=f);o.prUp=SC*(f-1);}
      o.floorS=LD?0:Object.values(X).reduce((t,x)=>t+x.sales-x.rd0*x.p.price*sIdx(m),0)-(o.upD||0)-(o.upJ||0)+(o.capCut||0)-(o.rpbSet||0)-(o.boostS||0)-(o.upR||0);if(Math.abs(o.floorS)<1)o.floorS=0;
      Object.keys(X).forEach(k=>{const x=X[k], y={n:x.p.n,ad:x.ad,rd:x.rd,sales:x.sales,c:x.c};o.b[k]=Object.assign(seg(y),{cap:x.cap,floor:x.floor,bk:x.bk});add(br[B.c[k].br],y);});}
    const dv={BT:{l:0,i:0},HDM:{l:0,i:0}};   // 台数を変えた分のリース料（税別）・保険料
    // 目標は配車表の車を全部稼働として数えた費用（vbAll）を基準に、PL（vb）との差も支出に足す。台数を変えた分は差の台数×クラスの1台平均
    if(plan){BR.forEach(([k])=>{dv[k].l+=a.vbAll[k].lease-a.vb[k].lease;dv[k].i+=a.vbAll[k].ins-a.vb[k].ins;});
      Object.keys(B.c).forEach(k=>{const c=B.c[k], dn=par(k).n-c.n0;if(dn){dv[c.br].l+=dn*c.leaseOf(m);dv[c.br].i+=dn*c.ins;}
        BP_CFG.addCars.forEach(a=>{if(a.k!==k||m<a.from)return;dv[c.br].l+=(+a.n||0)*(a.lease!=null?+a.lease:c.leaseOf(m));dv[c.br].i+=(+a.n||0)*(a.ins!=null?+a.ins:c.ins);});});}
    BR.forEach(([k])=>{o.b[k]=seg(br[k]);o.b[k].fee=plan?o.b[k].sales*B.fee[k]:a.br[k].fee;o.b[k].lease=a.vb[k].lease+dv[k].l;o.b[k].ins=a.vb[k].ins+dv[k].i;});
    o.b.ALL=seg(add(add({n:0,rd:0,ad:0,sales:0},br.BT),br.HDM));
    o.ct=plan?o.b.ALL.c+(B.oc||0):(+(a.mt&&a.mt.tot_c)||0);   // 予約件数の全体（未配車の予約も含む、店舗KPIのサマリの件数）
    if(!plan){o.other=a.other;o.pl.inc=Object.assign({},r.inc);o.pl.ex=Object.assign({},r.ex);const S=F().spSplit(D.P,m);o.sp={G:S.G,T:S.T};}
    else{
      o.other=B.other; const sInc=o.b.BT.sales+o.b.HDM.sales+o.other, sEx=sInc/TX;
      o.pl.inc["売上高"]=sInc;o.pl.ex["売上高"]=sEx;
      // 支出＝支出タブと同じ科目・分け方。基準の月の額で固定、支払手数料だけ売上に連動、車両リストの分は月ごとの車両リスト
      const S0=D.S0||(D.S0=F().spSplit(D.P,BP_CFG.fixedFrom)), Sm=D["Sm"+m]||(D["Sm"+m]=F().spSplit(D.P,m)), fx=S0.P, fs={i:fx.inc["売上高"]||0,e:fx.ex["売上高"]||0};
      const VEH=new Set(["リース料","保険料","業務委託費（HDM保険料分）"]), G={};
      const tot0={};Object.keys(S0.G).forEach(g=>Object.keys(S0.G[g]).forEach(ac=>{const t=(tot0[ac]=tot0[ac]||{i:0,e:0});t.i+=S0.G[g][ac].i;t.e+=S0.G[g][ac].e;}));
      Object.keys(S0.G).forEach(g=>{G[g]={};Object.keys(S0.G[g]).forEach(ac=>{const v=S0.G[g][ac];let i,e;
        if(ac==="支払手数料"){i=fs.i?v.i*sInc/fs.i:0;e=fs.e?v.e*sEx/fs.e:0;}
        else if(VEH.has(ac)&&g!=="acct"&&g!=="man"){const w=Sm.G[g]&&Sm.G[g][ac];i=w?w.i:0;e=w?w.e:0;}
        else if(BP_CFG.fixedSkip.indexOf(ac)>=0){i=0;e=0;}
        else if(BP_CFG.fixedOverride[ac]!=null){const t=tot0[ac],ov=+BP_CFG.fixedOverride[ac];i=t.i?v.i*ov/t.i:0;e=t.e?v.e*(F().TAX_FREE.has(ac)?ov:ov/TX)/t.e:0;}
        else{i=v.i;e=v.e;}
        G[g][ac]={i,e};});});
      Object.keys(Sm.G).forEach(g=>{if(g==="acct"||g==="man")return;Object.keys(Sm.G[g]).forEach(ac=>{if(VEH.has(ac)&&!(G[g]&&G[g][ac])){(G[g]=G[g]||{})[ac]={i:Sm.G[g][ac].i,e:Sm.G[g][ac].e};}});});
      const addAc=(ac,i,e,g0)=>{if(!i&&!e)return;let g=Object.keys(G).find(g=>g!=="acct"&&g!=="man"&&G[g][ac]);if(!g){g=g0;(G[g]=G[g]||{})[ac]={i:0,e:0};}G[g][ac]={i:G[g][ac].i+i,e:G[g][ac].e+e};};
      {let si=0,ti=0;const mt=B.MT&&B.MT[m]||{}, scost=k=>BP_CFG.shakenSmall.cls.indexOf(k.split("|")[1])>=0?BP_CFG.shakenSmall.cost:BP_CFG.shakenCost;
        // 台数を画面で変えた分だけ割合で増減（2027年に増やす車は下で別に数える）
        Object.keys(mt).forEach(k=>{const c=B.c[k], f=c&&c.n0?(par(k,m).n-addN(k,m))/c.n0:1;si+=mt[k].s*f*scost(k);ti+=mt[k].t*f*BP_CFG.tenkenCost;});
        // 2027年に増やす車（オーナー 2026-12-27「はい」）：新しく登録するので最初の車検は登録の12か月後、半年点検は登録から6か月ごと（車検の月は除く）
        BP_CFG.addCars.forEach(a=>{if(m<=a.from)return;const d=(+m.slice(0,4)*12+ +m.slice(5))-(+a.from.slice(0,4)*12+ +a.from.slice(5)), n=+a.n||0;if(d%12===0)si+=n*scost(a.k);else if(d%6===0)ti+=n*BP_CFG.tenkenCost;});
        addAc("車検",si,si/TX,"acct");addAc("点検",ti,ti/TX,"acct");}
      addAc("リース料",(dv.BT.l+dv.HDM.l)*TX,dv.BT.l+dv.HDM.l,"veh");addAc("保険料",dv.BT.i,dv.BT.i,"veh");addAc("業務委託費（HDM保険料分）",dv.HDM.i,dv.HDM.i,"itaku");
      const T={i:0,e:0};Object.keys(G).forEach(g=>Object.keys(G[g]).forEach(ac=>{T.i+=G[g][ac].i;T.e+=G[g][ac].e;}));
      o.sp={G,T};
    }
    o.pl.inc["支出合計"]=o.sp.T.i;o.pl.ex["支出合計"]=o.sp.T.e;
    o.pl.inc["営業利益"]=(o.pl.inc["売上高"]||0)-o.sp.T.i;o.pl.ex["営業利益"]=(o.pl.ex["売上高"]||0)-o.sp.T.e;
    return o;
  }
  function tgtOf(m){if(m>=BP_CFG.targetFrom)return monthRow(m,true);const v=BP_CFG.pastTarget[m];return v==null?null:{onlySales:true,pl:{inc:{"売上高":v},ex:{"売上高":v/TX}},b:{}};}
  const actOfM=m=>m<=D.cur?monthRow(m,false):null;

  const num=n=>F().num(n), esc=s=>F().esc(s);
  const ovTxt=()=>{const k=Object.keys(BP_CFG.fixedOverride);return k.length?'（'+k.map(a=>a+'は月'+num(BP_CFG.fixedOverride[a])+'円に指定').join('・')+'）':'';};
  const pct=v=>(v*100).toFixed(1)+'%';
  const mlb=m=>(+m.slice(5))+'月';

  // クラスの入力表（台数・稼働率・1日単価）。brs＝出すブランド
  function inputsHtml(brs,T){
    const bm=BP_CFG.base, tm=D.M.filter(m=>m>=BP_CFG.targetFrom), ks=Object.keys(D.B.c);
    const ysum=(k)=>T.reduce((s,o)=>s+(o&&!o.onlySales&&o.b[k]?o.b[k].sales:0),0);
    let h='<div class="bp-set"><div class="bp-set-h"><b>クラス別の目標（台数・稼働率・1日単価）</b><span>数字を変えると、下の表の売上・支払手数料・利益がその場で変わります（全員共通で保存）。</span>'
      +(RO?'<span class="fn-note">本部からは見るだけです。変えるときは高松アプリの「🗓 事業計画」で（1分ごとに自動で読み直します）</span>':'<button class="btn" id="bpReset"'+(Object.keys(IN).length?'':' disabled')+'>すべて実績に戻す</button>')+'</div>'
      +(MSG?'<div class="bp-msg">'+esc(MSG)+'</div>':'')
      +'<div class="fn-tw"><table class="fn-t bp-in"><thead><tr><th rowspan="2">クラス</th><th colspan="3">台数</th><th colspan="2">稼働率</th><th colspan="2">1日単価（税込）</th><th rowspan="2">1台あたり<br>月売上<br><small>目標・年平均</small></th><th rowspan="2">1台あたり<br>リース料・保険料<br><small>月・実績の平均</small></th><th rowspan="2">売上目標<br><small>'+mlb(tm[0])+'〜'+mlb(tm[tm.length-1])+'</small></th></tr>'
      +'<tr><th class="bp-it">稼働 '+bm.map(mlb).join('→')+'</th><th class="bp-it">配車表<br><small>'+mlb(D.B.fm)+'・未稼働</small></th><th>目標</th><th class="bp-it">実績</th><th>目標</th><th class="bp-it">実績<br><small>'+bm.map(mlb).join('・')+'</small></th><th>目標<br><small>年平均</small></th></tr></thead><tbody>';
    brs.forEach(([b,lb])=>{const K=ks.filter(k=>D.B.c[k].br===b);let sN=0,sY=0,sN0=bm.map(()=>0),sRd=0,sAd=0,sS=0;
      h+='<tr class="bp-g"><th colspan="11">'+lb+'</th></tr>';let sF=0,sFi=0;
      K.forEach(k=>{const c=D.B.c[k], p=par(k), x=IN[k]||{}, y=ysum(k), pc=p.n?y/p.n/tm.length:0;sN+=p.n;sY+=y;c.ns.forEach((n,i)=>sN0[i]+=n);sRd+=c.rd;sAd+=c.ad;sS+=c.sales;sF+=c.n0;sFi+=c.nIn;
        const inp=(f,v,w,ph)=>'<input class="fn-in bp-i'+(x[f]!=null?' on':'')+'" data-k="'+esc(k)+'" data-f="'+f+'" inputmode="decimal" style="width:'+w+'px" value="'+v+'" placeholder="'+ph+'"'+(RO?' disabled':'')+'>';
        h+='<tr><th>'+esc(clsLb(k))+(c.few?' <span class="bp-few" title="11・12月の貸出日数が'+BP_CFG.fewDays+'日未満。初期値のぶれが大きい">実績少</span>':'')+'</th>'
          +'<td class="bp-it">'+c.ns.join('→')+'台</td><td class="bp-it">'+c.n0+'台'+(c.nIn?'<br><small>うち未稼働'+c.nIn+'</small>':'')+'</td><td>'+inp('n',p.n,44,c.n0)+'台</td>'
          +'<td class="bp-it">'+(c.noAct?'<small>実績なし<br>ブランド平均</small>':pct(c.occ0)+'<br><small>'+c.rd+'/'+c.ad+'日</small>')+'</td><td>'+inp('occ',(Math.round(p.occ*1000)/10),52,(Math.round(c.occ0*1000)/10))+'%</td>'
          +'<td class="bp-it">'+num(c.price)+'</td><td>'+inp('price',num(p.price),72,num(c.price0))+'</td>'
          +'<td>'+num(pc)+'</td><td class="bp-it">リース '+num(c.leaseNow*TX)+'<br>保険 '+(c.insN?num(c.ins):'記録なし')+'<br><small>'+(c.carsSrc==='class'?c.cars+'台の平均':'ブランドの平均')+'</small></td><td class="b">'+num(y)+'</td></tr>';});
      h+='<tr class="bp-st"><th>'+lb+' 計</th><td class="bp-it">'+sN0.join('→')+'台</td><td class="bp-it">'+sF+'台'+(sFi?'<br><small>うち未稼働'+sFi+'</small>':'')+'</td><td class="b">'+num(sN)+'台</td><td class="bp-it">'+(sAd?pct(sRd/sAd):'')+'</td><td></td><td class="bp-it">'+(sRd?num(sS/sRd):'')+'</td><td></td><td>'+(sN?num(sY/sN/tm.length):'')+'</td><td></td><td class="b">'+num(sY)+'</td></tr>';});
    h+='</tbody></table></div><div class="bp-in-ft">・台数の目標の初期値＝今の配車表（'+mlb(D.B.fm)+'）に出ている車の全部（未稼働の車も含む）。全部が稼働している前提で、稼働率・単価は11・12月に稼働した車の実績（オーナー 2026-12-27「配車表でミカドになってるやつも入れて…稼働してる前提で」）。リース料・保険料も全車を稼働として数えます。<br>・黄色の欄＝実績から変えた値。空欄にすると実績（11・12月）に戻ります。単価の目標は年平均の額で、月ごとに観光の流入の山谷（'+esc(BP_CFG.seasonSrc)+'）の山谷のおよそ半分（那覇店の実績で、売上の山谷に対して単価が動いた割合 '+BP_CFG.seasonBeta+'）だけ月ごとに上下します。'
      +'<br>・台数を変えると、リース料・保険料も 差の台数×1台あたりの平均 だけ動きます（オーナー 2026-12-27「実績からクラス別で平均値で試算」）。平均＝今の配車表にあるそのクラスの車（未稼働も含む）：リース料は車両リストの月額（0円の車も含む・税込で表示）、保険料は記録がある車だけ（空欄＝記録なしは除く）。クラスに車が無い時はブランドの平均。'
      +'<br>・稼働率＝貸出日数÷貸出できた日数（店舗KPIと同じ）。貸出できた日数は、11・12月の 貸出できた日数÷（台数×日数）の割合で置いています。</div></div>';
    return h;
  }

  // 目標との差を埋める提案（オーナー 2026-12-27「目標まで乖離してる場合は　単価　稼働率　どちらか具体な数値提案をする仕様に」）
  //   画面の中だけで計算（実際の販売価格は変えない）。今月＝今日までの実績＋入っている予約と、残りの日数で。先月＝翌月への参考。
  //   今月は「残りの空き（台数×残り日数×貸出できる割合 と 空いている日数 の小さい方）を目標の稼働率・単価で埋めれば届く」クラスは提案しない（月初に全部「未達」にしない）。
  const PRICE_CAP=1.5;   // 単価の上げ幅がこれ（実績の1.5倍）を超える案は「現実的でない」として勧めない
  function propose(m,kind,brs){
    const t=monthRow(m,true), a=monthRow(m,false), dm=dim(m), today=new Date(), rem=kind==="cur"?Math.max(0,dm-today.getDate()):0;
    const out=[];
    Object.keys(D.B.c).filter(k=>brs.some(b=>b[0]===D.B.c[k].br)).forEach(k=>{
      const T=t.b[k], A=a.b[k]||{n:0,rd:0,ad:0,sales:0,price:0,occ:0}, c=D.B.c[k];if(!T||T.sales<=0)return;
      const gap=T.sales-A.sales;if(gap<=0)return;
      const pRef=A.rd?A.price:T.price, ad=A.ad||T.ad;
      // 残りの空き（今月のみ）
      const C=kind==="cur"?Math.max(0,Math.min(Math.max(0,ad-A.rd),T.n*c.avail*rem)):0;
      if(kind==="cur"&&gap<=C*T.occ*pRef)return;   // 残りの空きを目標の稼働率・今の単価で埋めれば届く
      const r={k,lb:(c.br==="BT"?"BUDDICA ":"HANDYMAN ")+clsLb(k),few:c.few,T,A,gap,rem,C};
      // 稼働率で埋める（単価は実績のまま）
      if(kind==="cur"){const x=pRef?gap/pRef:Infinity;r.occ={x,to:ad?(A.rd+Math.min(x,C))/ad:0,ok:x<=C,max:A.sales+C*pRef};}
      else{const x=pRef?gap/pRef:Infinity, to=ad?(A.rd+x)/ad:9;r.occ={x,to,ok:to<=1,max:pRef*ad};}
      // 単価で埋める（稼働は目標の稼働率で）
      if(kind==="cur"){const y=C*T.occ, np=y?gap/y:Infinity;r.pr={y,to:np,ok:y>0&&np<=pRef*PRICE_CAP};}
      else{const np=A.rd?T.sales/A.rd:Infinity;r.pr={y:A.rd,to:np,ok:A.rd>0&&np<=pRef*PRICE_CAP};}
      // どちらを勧めるか：目標より低い割合が大きい方（稼働率は 実績÷目標、単価は 実績÷目標）
      const oR=T.occ?A.occ/T.occ:1, pR=T.price&&A.rd?A.price/T.price:1;
      let pick=oR<=pR?"occ":"pr";if(!r[pick].ok)pick=r[pick==="occ"?"pr":"occ"].ok?(pick==="occ"?"pr":"occ"):null;
      r.pick=pick;r.why='稼働率は目標の'+Math.round(oR*100)+'%（'+pct(A.occ)+'／目標'+pct(T.occ)+'）、1日単価は目標の'+Math.round(pR*100)+'%（'+num(A.rd?A.price:0)+'円／目標'+num(T.price)+'円）';
      out.push(r);});
    return out.sort((x,y)=>y.gap-x.gap);
  }
  // 営業利益率の目標（BP_CFG.marginTarget）への道筋。期＝10・11月は実績、12月〜は目標。打ち手は来月から期末までの月で。
  //  単価を上げる／稼働率を上げる／コストを減らす／組み合わせ を比べる。入力値は変えず、案として出すだけ
  function marginInfo(){
    const R0=BP_CFG.marginTarget, cur=D.cur, M=D.M, rows=M.map(m=>m<BP_CFG.targetFrom?monthRow(m,false):monthRow(m,true));
    const S=rows.reduce((t,o)=>t+o.pl.inc["売上高"],0), P=rows.reduce((t,o)=>t+o.pl.inc["営業利益"],0);
    const tm=M.filter(m=>m>=BP_CFG.targetFrom), tr=tm.map(m=>monthRow(m,true)), tS=tr.reduce((t,o)=>t+o.pl.inc["売上高"],0), tP=tr.reduce((t,o)=>t+o.pl.inc["営業利益"],0);
    const am=M.filter(m=>m>cur&&m>=BP_CFG.targetFrom), ar=am.map(m=>monthRow(m,true));
    const cS=ar.reduce((t,o)=>t+o.b.BT.sales+o.b.HDM.sales,0), fr=D.feeRate||0;
    const need=Math.max(0,R0*S-P);                         // 足りない営業利益
    const dS=need/(1-fr-R0);                                // 売上で埋める時の必要な売上増（手数料は売上に連動・目標の率も売上に連動）
    const x=cS?dS/cS:0;                                     // クラスの売上を何%上げるか（単価だけ・稼働率だけ どちらでも同じ率）
    let rd=0,ad=0,sl=0;ar.forEach(o=>["BT","HDM"].forEach(k=>{rd+=o.b[k].rd;ad+=o.b[k].ad;sl+=o.b[k].sales;}));
    const occ=ad?rd/ad:0, pr=rd?sl/rd:0;
    const over=Object.keys(D.B.c).filter(k=>par(k).occ*(1+x)>0.95).map(clsLb);
    const cut=need/(1-R0)*(1-R0)/am.length;                 // コストだけ：減らした分がそのまま利益（売上は不変）→月あたり
    // 科目ごとの1か月（来月の目標の支出）
    const o1=ar[0], acs=[];if(o1)Object.keys(o1.sp.G).forEach(g=>Object.keys(o1.sp.G[g]).forEach(ac=>{const v=o1.sp.G[g][ac].i;if(v>0)acs.push({g,ac,v});}));
    acs.sort((a,b)=>b.v-a.v);
    // クラスごとの1台あたりの月の直接利益（売上−OTA手数料−リース料−保険料、来月〜期末の平均）
    const cls=Object.keys(D.B.c).map(k=>{const c=D.B.c[k], p=par(k);if(!p.n)return null;let s=0;ar.forEach(o=>{s+=o.b[k]?o.b[k].sales:0;});const pc=am.length?s/p.n/am.length:0;
      const ls=am.reduce((t,m)=>t+c.leaseOf(m),0)/(am.length||1)*TX, fee=pc*(D.B.fee[c.br]||0);return {k,n:p.n,pc,fee,ls,ins:c.ins,insN:c.insN,dp:pc-fee-ls-c.ins};}).filter(Boolean).sort((a,b)=>a.dp-b.dp);
    return {R0,S,P,mg:S?P/S:0,tS,tP,tmg:tS?tP/tS:0,need,dS,x,occ,pr,over,cut,am,acs,cls,fr};
  }
  function marginHtml(){
    const I=marginInfo(), R0=I.R0, pc=v=>(v*100).toFixed(1)+'%', n=I.am.length, a0=I.am[0], a1=I.am[n-1];
    const per=a0?mlb(a0)+'〜'+mlb(a1)+'（'+n+'か月）':'';
    let h='<div class="bp-mg"><div class="bp-mg-h"><b>営業利益率の目標 '+pc(R0)+'</b>　<small>（オーナー 2026-12-27「利益を売上の15%に」「営業利益として残ればいい」。法人税は見ない）</small></div>'
      +'<div class="bp-mg-s">今の計画の期（'+mlb(D.M[0])+'〜'+mlb(D.M[D.M.length-1])+(D.M.some(m=>m<BP_CFG.targetFrom)?'、'+D.M.filter(m=>m<BP_CFG.targetFrom).map(mlb).join('・')+'は実績':'')+'）：売上 '+num(I.S)+'円・営業利益 '+num(I.P)+'円＝<b class="'+(I.mg<R0?'neg':'pos')+'">'+pc(I.mg)+'</b>'
      +(I.need>0?'　→ '+pc(R0)+'まで <b class="neg">あと '+num(I.need)+'円</b>':'　→ 届いています')
      +(!D.M.some(m=>m<BP_CFG.targetFrom)?'':'<br><small>参考：目標の月（'+mlb(BP_CFG.targetFrom)+'〜）だけなら '+pc(I.tmg)+'（売上 '+num(I.tS)+'・営業利益 '+num(I.tP)+'）。実績の月の赤字の分を残りの月で取り返す計算です。</small>')+'</div>';
    if(I.need>0&&n){
      const xp=(I.x*100).toFixed(1), half=I.x/2, cutM=Math.round(I.need/n), cutH=Math.round(I.need/2/n);
      h+='<div class="bp-mg-h">届かせる案（'+per+'で埋める。税込・入力値は変えていません）</div><div class="fn-tw"><table class="fn-t bp-pp"><thead><tr><th>案</th><th>やること</th><th>中身</th></tr></thead><tbody>'
        +'<tr><th>① 単価だけ</th><td>全クラスの1日単価 <b>+'+xp+'%</b></td><td class="bp-why">平均 '+num(I.pr)+'円 → '+num(I.pr*(1+I.x))+'円。売上 +'+num(I.dS)+'円（OTA手数料 '+pc(I.fr)+' も売上に連動して増える分を含めた額）。</td></tr>'
        +'<tr><th>② 稼働率だけ</th><td>全クラスの稼働率 <b>×'+(1+I.x).toFixed(3)+'</b></td><td class="bp-why">平均 '+pc(I.occ)+' → '+pc(I.occ*(1+I.x))+'。'+(I.over.length?'<b class="neg">95%を超えるクラスあり：'+esc(I.over.join('・'))+'</b>':'')+'</td></tr>'
        +'<tr><th>③ コストだけ</th><td>支出を <b>月 '+num(cutM)+'円</b> 減らす</td><td class="bp-why">売上は今の計画のまま。下の「支出の大きい科目」から。</td></tr>'
        +'<tr><th>④ 組み合わせ</th><td>単価 <b>+'+(half*100).toFixed(1)+'%</b> ＋ 支出 <b>月 '+num(cutH)+'円</b> 減</td><td class="bp-why">半分ずつ。平均単価 '+num(I.pr)+'円 → '+num(I.pr*(1+half))+'円。</td></tr>'
        +'</tbody></table></div>';
      const neg=I.cls.filter(c=>c.dp<0);
      h+='<div class="bp-mg-h">クラスの1台あたり月の直接利益（売上−OTA手数料−リース料−保険料、'+per+'の目標の平均）</div><div class="fn-tw"><table class="fn-t bp-pp"><thead><tr><th>クラス</th><th>台数</th><th>1台の売上</th><th>手数料</th><th>リース料</th><th>保険料</th><th>直接利益</th></tr></thead><tbody>'
        +I.cls.map(c=>'<tr><th>'+(c.k.split("|")[0]==="HDM"?"HDM ":"BT ")+esc(clsLb(c.k))+'</th><td>'+c.n+'台</td><td>'+num(c.pc)+'</td><td>'+num(c.fee)+'</td><td>'+num(c.ls)+'</td><td>'+(c.insN?num(c.ins):'記録なし')+'</td><td class="'+(c.dp<0?'neg':'')+'">'+num(c.dp)+'</td></tr>').join('')
        +'</tbody></table></div>'
        +(neg.length?'<div class="bp-mg-n">直接利益がマイナスのクラス：'+neg.map(c=>esc((c.k.split("|")[0]==="HDM"?"HDM ":"BT ")+clsLb(c.k))+'（1台減らすと月 +'+num(-c.dp)+'円、ただしリースの解約条件は未確認）').join('、')+'。</div>':'');
      const top=I.acs.slice(0,8);
      h+='<div class="bp-mg-h">支出の大きい科目（'+mlb(a0)+'の目標・税込）と、③をその科目だけで減らす時の割合</div><div class="fn-tw"><table class="fn-t bp-pp"><thead><tr><th>科目</th><th>月の額</th><th>③をこの科目だけで</th><th>減らせる根拠</th></tr></thead><tbody>'
        +top.map(a=>{const r=cutM/a.v, why=a.ac==="支払手数料"?'OTAの割合を下げる（公式サイト経由を増やす）と下がる。売上に連動':a.ac==="リース料"?'上のクラス表で直接利益がマイナスの車を減らす。解約・返却の条件は未確認':a.ac==="減価償却費"?'お金は出ていかない費用（帳簿上）。減らす対象外':'未確認（契約・中身を確かめていない）';
          return '<tr><th>'+esc(F().itkT&&F().itkT(a.ac)?F().itkLbl(a.ac):a.ac)+'</th><td>'+num(a.v)+'</td><td>'+(r>1?'<b class="neg">足りない（'+pc(r)+'）</b>':pc(r)+'減')+'</td><td class="bp-why">'+why+'</td></tr>';}).join('')
        +'</tbody></table></div>';
    }
    {const MT=D.B.MT||{};let sN=0,tN=0;Object.keys(MT).forEach(m=>Object.keys(MT[m]).forEach(k=>{sN+=MT[m][k].s;tN+=MT[m][k].t;}));
      const sc=k=>BP_CFG.shakenSmall.cls.indexOf(k.split("|")[1])>=0?BP_CFG.shakenSmall.cost:BP_CFG.shakenCost;let sY=0;Object.keys(MT).forEach(m=>Object.keys(MT[m]).forEach(k=>{sY+=MT[m][k].s*sc(k);}));
      const by=Object.keys(MT).sort().map(m=>{let s=0,t=0;Object.values(MT[m]).forEach(x=>{s+=x.s;t+=x.t;});return mlb(m)+(s?' 車検'+s:'')+(t?' 点検'+t:'');}).join('・');
      h+='<div class="bp-mg-n">車検・半年点検を支出に入れています（仮置き・税込：車検1回 '+BP_CFG.shakenSmall.cls.join('・')+'クラス（軽・コンパクト・コンパクトSUV）'+num(BP_CFG.shakenSmall.cost)+'円、ほかのクラス '+num(BP_CFG.shakenCost)+'円、半年点検1回 '+num(BP_CFG.tenkenCost)+'円）：'+mlb(D.M[0]>BP_CFG.targetFrom?D.M[0]:BP_CFG.targetFrom)+'〜 車検 '+sN+'台・点検 '+tN+'回＝'+num(sY+tN*BP_CFG.tenkenCost)+'円（'+by+'）。時期は車両マスターの車検満了日・点検期日から、車ごとに発生する月に入れています。半年点検は1台年2回が基本で、車検の月はその車の点検を入れません（12か月点検は車検で一緒に行う前提）。'
        +'<details><summary>全台の車検・点検・保険（計画に入っているか）</summary>'+audit()+'</details>'+'<details><summary>車ごとの予定（月別）</summary>'+(D.B.MTskip&&D.B.MTskip.length?'<div><b>対象外</b>：'+D.B.MTskip.map(esc).join('・')+'（AAで原価＝リース料・保険料が0円の車。車検・点検は入れない、台数・売上には入れる）</div>':'')+(BP_CFG.excludeCodes.length?'<div><b>稼働に入れない車</b>：'+BP_CFG.excludeCodes.map(esc).join('・')+'（台数・売上・費用すべて外す）</div>':'')+Object.keys(D.B.MTc).sort().map(m=>'<div><b>'+mlb(m)+'</b>：'+D.B.MTc[m].map(x=>esc(x.code)+'（'+(x.k.split("|")[0]==="HDM"?"HDM ":"BT ")+esc(x.k.split("|")[1])+'・'+(x.s?'車検 '+num(sc(x.k)):'点検 '+num(BP_CFG.tenkenCost))+'）').join('、')+'</div>').join('')+'</details>'
        +(D.B.MTover.length?'満了日が過ぎている車（'+esc(D.B.MTover.join('・'))+'）は来月に車検。':'')+(D.B.MTna.length?'日付の記録がない車（'+esc(D.B.MTna.join('・'))+'）は入っていません（未確認）。':'')+'</div>';}
    h+='<div class="bp-mg-n">注：台数を増やした車の多くは保険料の記録がなく、保険料がほぼ0円で入っています（未確認）。実際の保険料の分だけ営業利益は少なくなります。</div></div>';
    return h;
  }
  function proposeHtml(brs){
    const cur=D.cur, prev=F().addYm(cur,-1), blocks=[];
    const one=(m,kind)=>{
      if(m<BP_CFG.targetFrom)return '<div class="bp-pp-h">'+mlb(m)+'：クラス別の目標がない月なので提案なし（'+mlb(BP_CFG.targetFrom)+'から）</div>';
      const L=propose(m,kind,brs), rem=kind==="cur"?Math.max(0,dim(m)-new Date().getDate()):0;
      let h='<div class="bp-pp-h"><b>'+(kind==="cur"?'今月 '+mlb(m)+'（途中・残り'+rem+'日）':'先月 '+mlb(m)+'（終わった月・翌月への参考）')+'</b>'
        +(kind==="cur"?'　今日までの実績＋入っている予約で比べ、残りの空きを目標どおり埋めれば届くクラスは出していません。':'　実績が目標に届かなかったクラス。')+'</div>';
      if(!L.length)return h+'<div class="bp-pp-ok">目標に届かない見込みのクラスはありません。</div>';
      h+='<div class="fn-tw"><table class="fn-t bp-pp"><thead><tr><th>クラス</th><th>目標売上</th><th>実績'+(kind==="cur"?'（予約込み）':'')+'</th><th>差</th><th>おすすめ</th><th>稼働率で埋めるなら</th><th>単価で埋めるなら</th><th>理由</th></tr></thead><tbody>';
      L.forEach(r=>{
        const oc=r.occ.ok?('稼働率 '+pct(r.A.occ)+'→<b>'+pct(r.occ.to)+'</b>（あと貸出 '+Math.ceil(r.occ.x)+'日'+(kind==="cur"?'／空き '+Math.floor(r.C)+'日':'')+'）')
          :('届かない：'+(kind==="cur"?'残りの空き '+Math.floor(r.C)+'日を全部埋めても 最大 '+num(r.occ.max)+'円':'稼働率100%でも 最大 '+num(r.occ.max)+'円'));
        const pc=r.pr.ok?('1日単価 '+num(r.A.rd?r.A.price:r.T.price)+'円→<b>'+num(r.pr.to)+'円</b>'+(kind==="cur"?'（これからの予約 約'+Math.round(r.pr.y)+'日分）':'（同じ貸出 '+r.A.rd+'日で）'))
          :(r.pr.y>0&&isFinite(r.pr.to)?'現実的でない：'+num(r.pr.to)+'円（実績の'+(r.pr.to/(r.A.rd?r.A.price:r.T.price)).toFixed(1)+'倍）':'届かない：これからの空きがない');
        const pk=r.pick==="occ"?'<span class="bp-pk o">稼働率</span>':r.pick==="pr"?'<span class="bp-pk p">単価</span>':'<span class="bp-pk n">この月は届かない</span>';
        h+='<tr><th>'+esc(r.lb)+(r.few?' <span class="bp-few" title="11・12月の貸出が少なく、数字の振れが大きい">実績少・振れ大</span>':'')+'</th><td>'+num(r.T.sales)+'</td><td>'+num(r.A.sales)+'</td><td class="neg">−'+num(r.gap)+'</td><td>'+pk+'</td>'
          +'<td class="'+(r.pick==="occ"?'bp-pick':'')+'">'+oc+'</td><td class="'+(r.pick==="pr"?'bp-pick':'')+'">'+pc+'</td><td class="bp-why">'+r.why+'</td></tr>';});
      return h+'</tbody></table></div>';};
    return '<div class="bp-pp-w"><div class="bp-set-h"><b>目標との差を埋める提案（稼働率か単価か）</b><span>目標に届かないクラスごとに、稼働率で埋める場合と単価で埋める場合の数字を出し、目標より低い方を勧めます（画面の中の計算で、実際の価格は変えません）。単価で'+PRICE_CAP+'倍を超える案や、空きが足りない案は勧めません。</span></div>'
      +one(cur,"cur")+one(prev,"prev")+'</div>';
  }
  // 単価のレビュー（月別）（オーナー 2026-12-27「単価のレビューを月別で」）：クラスごと・月ごとの1日単価を 目標 と 実績（先の月は入っている予約）で比べる。
  //   判定：差が ±REV_TH 以内＝目標どおり、それより低い/高い。貸出日数が クラス REV_MIN_C 日・月 REV_MIN_M 日 未満は「件数が少なく判断できない」。画面の計算だけで価格は変えない
  const REV_TH=0.05, REV_MIN_C=10, REV_MIN_M=30;
  let RVSORT=(()=>{try{return localStorage.getItem("bt_bp_rvsort")||"m";}catch(e){return "m";}})();
  function reviewHtml(brs,ex){
    const ks=Object.keys(D.B.c).filter(k=>brs.some(b=>b[0]===D.B.c[k].br)), cur=D.cur, sg=v=>(v>=0?'+':'−')+num(Math.abs(v));
    // 波の整合（オーナー 2026-12-27「波の整合性を」）：実績・予約の倍率が統計の倍率と ±WAVE_TH 以内なら「合う」。貸出が REV_MIN_M 日未満は「未確認」
    const WAVE_TH=0.10;
    const waveOf=I=>!I||I.obs==null||I.rd<REV_MIN_M?'u':Math.abs(I.obs-I.stat)<=WAVE_TH?'ok':I.obs>I.stat?'hi':'lo';
    const waveTag=I=>{const w=waveOf(I);return w==='u'?'<span class="bp-wv u">波：未確認（貸出 '+(I?I.rd:0)+'日）</span>':w==='ok'?'<span class="bp-wv ok">波：統計と合う（差 '+(I.obs-I.stat>=0?'+':'−')+Math.abs(I.obs-I.stat).toFixed(2)+'）</span>':'<span class="bp-wv ng">波：実績・予約が統計より'+(w==='hi'?'高い':'低い')+'（'+(I.obs-I.stat>=0?'+':'−')+Math.abs(I.obs-I.stat).toFixed(2)+'）</span>';};
    const inRank={};Object.keys(BP_CFG.season).map(Number).sort((x,y)=>BP_CFG.season[y]-BP_CFG.season[x]).forEach((cm,i)=>inRank[cm]=i+1);
    const MS=RVSORT==="in"?D.M.slice().sort((x,y)=>BP_CFG.season[+y.slice(5)]-BP_CFG.season[+x.slice(5)]):D.M;
    const cards=MS.map(m=>{
      const T=m>=BP_CFG.targetFrom?monthRow(m,true):null, a=D.A[m]||{c:{}}, st=m<cur?'実績':m===cur?'途中（実績＋予約）':'入っている予約';
      let tS=0,tR=0,aS=0,aR=0;const rows=[];
      ks.forEach(k=>{const x=a.c[k]||{rd:0,sales:0}, t=T&&T.b[k];if(t){tS+=t.sales;tR+=t.rd;}aS+=x.sales;aR+=x.rd;
        const tp=t&&t.rd?t.price:null, ap=x.rd?x.sales/x.rd:null;
        rows.push({k,lb:(D.B.c[k].br==="BT"?"BT ":"HDM ")+k.split("|")[1],tp,ap,rd:x.rd,d:tp!=null&&ap!=null?ap-tp:null,r:tp&&ap!=null?ap/tp-1:null,few:x.rd<REV_MIN_C});});
      const tp=tR?tS/tR:null, ap=aR?aS/aR:null, r=tp&&ap!=null?ap/tp-1:null;
      let ev,cl;
      if(!T){ev='クラス別の目標なし（'+mlb(BP_CFG.targetFrom)+'から）';cl='n';}
      else if(aR<REV_MIN_M){ev='件数が少なく判断できない（貸出 '+aR+'日）';cl='n';}
      else if(r<-REV_TH){ev='目標より '+num(ex(Math.abs(ap-tp)))+'円（'+Math.round(-r*100)+'%）低い';cl='lo';}
      else if(r>REV_TH){ev='目標より '+num(ex(ap-tp))+'円（'+Math.round(r*100)+'%）高い';cl='hi';}
      else{ev='目標どおり（±'+Math.round(REV_TH*100)+'%以内）';cl='ok';}
      const ok=rows.filter(x=>x.r!=null&&!x.few), lo=ok.filter(x=>x.r<-REV_TH).sort((x,y)=>x.d*x.rd-y.d*y.rd).slice(0,3), hi=ok.filter(x=>x.r>REV_TH).sort((x,y)=>y.d*y.rd-x.d*x.rd).slice(0,3);
      const lst=L=>L.map(x=>esc(x.lb)+'（'+sg(ex(x.d))+'円・'+x.rd+'日）').join('、');
      let h='<div class="bp-rv-c '+cl+(m===cur?' now':'')+'"><div class="bp-rv-h"><b>'+m.slice(2,4)+'年'+mlb(m)+'</b><span>'+st+'</span></div>'
        +'<div class="bp-rv-n">目標 <b>'+(tp?num(ex(tp)):'—')+'</b>　'+(m<cur?'実績':'実績・予約')+' <b>'+(ap!=null?num(ex(ap)):'—')+'</b>（'+aR+'日）</div>'
        +'<div class="bp-rv-i">'+(()=>{const cm=+m.slice(5), I=SIX&&SIX.info[cm];return '香川の宿泊者数 <b>'+(BP_CFG.season[cm]/10000).toFixed(1)+'万人</b>（'+(inRank[cm])+'位）・単価の倍率 <b>×'+(SIX?SIX.p[cm]:SST[cm]).toFixed(2)+'</b><br><small>統計 ×'+SST[cm].toFixed(2)+(I&&I.obs!=null?'、実績・予約 ×'+I.obs.toFixed(2)+'（'+I.rd+'日）を '+Math.round(I.w*100)+'% 反映':'、実績・予約なし＝統計のまま')+'</small><br>'+waveTag(I)+'';})()+'</div>'
        +'<div class="bp-rv-e">'+ev+'</div>'
        +(cl!=='n'&&lo.length?'<div class="bp-rv-l">低い：'+lst(lo)+'</div>':'')
        +(cl!=='n'&&hi.length?'<div class="bp-rv-g">高い：'+lst(hi)+'</div>':'');
      h+='<details><summary>クラス別</summary><table class="bp-rv-t"><tr><th>クラス</th><th>目標</th><th>'+(m<cur?'実績':'実績・予約')+'</th><th>差</th></tr>'
        +rows.filter(x=>x.tp!=null||x.rd).map(x=>'<tr><td>'+esc(x.lb)+'</td><td>'+(x.tp!=null?num(ex(x.tp)):'—')+'</td><td>'+(x.ap!=null?num(ex(x.ap)):'—')+'<small>'+x.rd+'日</small></td><td class="'+(x.r==null||x.few?'':x.r<-REV_TH?'neg':x.r>REV_TH?'pos':'')+'">'+(x.r==null?'':x.few?'<small>少</small>':Math.round(x.r*100)+'%')+'</td></tr>').join('')+'</table></details></div>';
      return h;});
    return '<details class="bp-rv" open><summary><b>単価のレビュー（月別）</b></summary><div class="bp-rv-note">1日単価（'+(TAXV==="inc"?'税込':'税抜')+'）＝売上÷貸出日数。目標＝クラスの1日単価×単価の山谷。終わった月は実績、今月と先の月は入っている予約で比べます。差が±'+Math.round(REV_TH*100)+'%を超えたら「低い／高い」。貸出がクラスで'+REV_MIN_C+'日未満・月で'+REV_MIN_M+'日未満は「件数が少なく判断できない」。低い・高いクラスは差×日数の大きい順に3つまで。売上は返却月・貸出日数はその月の日数で数えるので（店舗KPIと同じ）、月をまたぐ予約がある月は単価が上下に振れます。単価の倍率＝香川の宿泊者数（観光庁）から出した倍率に、実績・予約の倍率を 貸出日数÷（日数＋'+BP_CFG.calK+'）の重みで混ぜた値（11・12月＝1）。予約が少ない月はほぼ統計のままです。画面の計算だけで、実際の価格は変えません。</div>'+(()=>{const g={ok:[],hi:[],lo:[],u:[]};D.M.forEach(m=>{const cm=+m.slice(5);g[waveOf(SIX&&SIX.info[cm])].push(mlb(m));});return '<div class="bp-wv-s"><b>波の整合（香川の統計 と 高松の実績・予約）</b><br>合う：'+(g.ok.join('・')||'なし')+'<br>実績・予約が高い：'+(g.hi.join('・')||'なし')+'　低い：'+(g.lo.join('・')||'なし')+'<br>未確認（貸出'+REV_MIN_M+'日未満）：'+(g.u.join('・')||'なし')+'<br><small>判定：実績・予約の倍率と統計の倍率の差が ±'+WAVE_TH.toFixed(2)+' 以内＝合う。ずれた月は、上の重みの分だけ実績・予約に寄せて計画の単価に入れています。</small></div>';})()+'<div class="bp-seg" id="bpRvSort"><button data-s="m" class="'+(RVSORT==="m"?'on':'')+'">月の順</button><button data-s="in" class="'+(RVSORT==="in"?'on':'')+'">香川の流入が多い順</button></div><div class="bp-rv-w">'+cards.join('')+'</div></details>';
  }
  let COLS=(()=>{try{return localStorage.getItem("bt_bp_cols")||"3";}catch(e){return "3";}})();
  // 中のタブ（オーナー 2026-12-27「みづらい ベースフォーマと違うだろ」「試算などは別タブで」「事業計画はシンプルベースフォーマット」）
  //   plan＝本部の資金繰りページのPLと同じ形（月が横・過去は実績・今月から目標・合計・構成比）、sim＝試算（クラス別の目標入力・目標/実績/差異・15%・提案・レビュー・車検点検）
  let SUB=(()=>{try{return localStorage.getItem("bt_bp_sub")||"plan";}catch(e){return "plan";}})();
  const subBar=()=>'<div class="bp-sub" id="bpSub">'+[["plan","事業計画"],["track","計画と実績"],["msum","内訳サマリ"],["mix","売上の内訳"],["sim","試算"]].map(([k,l])=>'<button data-s="'+k+'" class="'+(SUB===k?'on':'')+'">'+l+'</button>').join('')+'</div>';
  const bindSub=body=>body.querySelectorAll("#bpSub button").forEach(b=>b.onclick=()=>{SUB=b.dataset.s;try{localStorage.setItem("bt_bp_sub",SUB);}catch(e){}render();});
  // 上の操作とまとめを1行に（オーナー 2026-12-27「ここ大きすぎで邪魔」「画面に合わせて全体を」「できるだけ1画面に収めて」）。4つのタブで同じ形
  function topBar(extra){
    const tv=TAXV, ex=v=>tv==="inc"?v:v/TX, P=D.M.map(m=>m<D.cur?monthRow(m,false):monthRow(m,true));
    const S=P.reduce((t,o)=>t+(o.pl[tv]["売上高"]||0),0), C=P.reduce((t,o)=>t+(o.pl[tv]["支出合計"]||0),0), PF=S-C, mg=S?PF/S:0;
    const bs=k=>P.reduce((t,o)=>t+(o.b[k]?ex(o.b[k].sales):0),0), ot=P.reduce((t,o)=>t+ex(o.other||0),0), n=k=>P[P.length-1].b[k]?P[P.length-1].b[k].n:0;
    const seg=(id,a,cur,attr)=>'<span class="bp-seg" id="'+id+'">'+a.map(([k,l])=>'<button '+attr+'="'+k+'" class="'+(cur===k?'on':'')+'">'+l+'</button>').join('')+'</span>';
    return '<div class="bp-top">'+(RO?'':seg('bpScn',Object.keys(BP_CFG.scenarios).map(k=>[k,BP_CFG.scenarios[k].label]),SCN,'data-n'))+seg('bpTax',[["inc","税込"],["ex","税抜"]],tv,'data-t')+seg('bpView',[["all","全体"]].concat(BR.map(([k,lb])=>[k,lb])),VIEW,'data-v')+(extra||'')+'<button class="btn" id="bpReload" title="最新に更新">🔄</button>'
      +'<span class="bp-line">'+mlb(D.M[0])+'〜'+mlb(D.M[D.M.length-1])+'・'+(tv==="inc"?'税込':'税抜')+'　営業利益 <b class="'+(PF<0?'neg':'')+'">'+num(PF)+'</b>（<b class="'+(mg<BP_CFG.marginTarget?'neg':'')+'">'+pct(mg)+'</b>・目標'+(BP_CFG.marginTarget*100)+'%）'
      +'　売上 <b>'+num(S)+'</b>＝BUDDICA '+num(bs('BT'))+'（'+n('BT')+'台）＋HANDYMAN '+num(bs('HDM'))+'（'+n('HDM')+'台）＋未配車など '+num(ot)+'　費用 <b>'+num(C)+'</b></span></div>';
  }
  function bindTop(body){
    body.querySelectorAll("#bpTax button").forEach(b=>b.onclick=()=>{TAXV=b.dataset.t;render();});
    body.querySelectorAll("#bpScn button").forEach(b=>b.onclick=()=>{setScn(b.dataset.n);render();});
    body.querySelectorAll("#bpView button").forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render();});
    const r=$("bpReload");if(r)r.onclick=()=>show();
  }
  // 計画と実績（オーナー 2026-12-27「実績を追えるタブを追加 計画 実績 差異 を１画面で」）：月が横。計画＝事業計画と同じ（4台／8台の切り替えに従う）。
  //   終わった月＝実績と差異。今月と先の月＝今入っている予約（途中）と計画に対する進み具合（差額は出さない）。実績から電話予約の二重計上を除く
  function renderTrack(){
    const body=$("finBP"); if(!body||!D)return;
    const {M,cur}=D, tv=TAXV, ex=v=>tv==="inc"?v:v/TX, DUP=D.DUP||{};
    const aa=o=>o.b['BT|AA']||{rd:0,ad:0,n:0};
    const C=M.map(m=>{const p=monthRow(m,true), a=D.A[m], st=m<cur?'done':(m===cur?'now':'fut'), mt=(a&&a.mt)||{}, dp=DUP[m]||0;
      const fz=FIX&&FIX[SCN]&&FIX[SCN][m], pl=fz?{s:ex(fz.s),pf:ex(fz.pf),n:fz.n,o1:fz.o1,o2:fz.o2,c:fz.c}:{s:ex(p.pl.inc["売上高"]||0),pf:ex(p.pl.inc["営業利益"]||0),n:p.b.ALL.n,o1:p.b.ALL.ad?p.b.ALL.rd/p.b.ALL.ad:0,o2:(p.b.ALL.ad-aa(p).ad)?(p.b.ALL.rd-aa(p).rd)/(p.b.ALL.ad-aa(p).ad):0,c:p.ct||0};
      pl.r=pl.c?pl.s/pl.c:0;pl.m=pl.s?pl.pf/pl.s:0;
      let ac=null;if(a&&a.mt){const o=monthRow(m,false), s=(+mt.tot_r||0)-dp, c=+mt.tot_c||0;
        ac={s:ex(s),pf:st==='done'?ex((o.pl.inc["営業利益"]||0)-dp):null,n:o.b.ALL.n,o1:o.b.ALL.ad?o.b.ALL.rd/o.b.ALL.ad:0,o2:(o.b.ALL.ad-aa(o).ad)?(o.b.ALL.rd-aa(o).rd)/(o.b.ALL.ad-aa(o).ad):0,c,dp:ex(dp)};
        ac.r=c?ac.s/c:0;ac.m=ac.pf!=null&&ac.s?ac.pf/ac.s:null;if(st!=='done')ac.n=pl.n;}
      return {m,st,pl,ac};});
    const yen=v=>num(Math.round(v)), sg=v=>(v>0?'+':v<0?'−':'')+num(Math.abs(Math.round(v)));
    const pp=v=>(v*100).toFixed(1)+'%', pt=v=>(v>0?'+':v<0?'−':'')+Math.abs(v*100).toFixed(1)+'pt';
    // kind: y=円（合計あり） r=率 n=台 c=件（合計あり） p=予約単価
    const MET=[["売上高","s","y"],["営業利益","pf","y"],["利益率","m","r"],["運用台数","n","n"],["稼働率（AA含む）","o1","r"],["稼働率（AA除く）","o2","r"],["予約件数","c","c"],["予約単価","r","p"]];
    const fmt=(k,v)=>v==null?'–':k==="r"?pp(v):k==="n"?num(v)+'台':k==="c"?num(Math.round(v))+'件':yen(v);
    const df=(k,a,p)=>k==="r"?pt(a-p):k==="n"?(a-p?sg(a-p)+'台':'±0'):k==="c"?sg(a-p)+'件':sg(a-p);
    const tot=(f,k,src,only)=>{const xs=C.filter(x=>!only||only(x));if(k==="y"||k==="c")return xs.reduce((t,x)=>t+((src(x)||{})[f]||0),0);return null;};
    let h='<thead><tr><th>（'+(tv==="inc"?'税込':'税抜')+'）</th>'+C.map(x=>'<th class="'+(x.st==='done'?'pa':'')+(x.st==='now'?' now':'')+'">'+mlb(x.m)+'<small>'+(x.st==='done'?'確定':x.st==='now'?'今月・途中':'予約済み')+'</small></th>').join('')+'<th class="tc">合計</th></tr></thead><tbody>';
    MET.forEach(([lb,f,k])=>{
      h+='<tr class="b"><th>'+lb+'<small>　計画</small></th>'+C.map(x=>'<td class="'+(x.st==='done'?'pa':'')+'">'+fmt(k,x.pl[f])+'</td>').join('')+'<td class="tc">'+(k==="y"||k==="c"?fmt(k,tot(f,k,x=>x.pl)):k==="r"&&f==="m"?(()=>{const s=tot("s","y",x=>x.pl),q=tot("pf","y",x=>x.pl);return s?pp(q/s):'–';})():'')+'</td></tr>';
      h+='<tr><th>　実績<small>（先の月は予約済み）</small></th>'+C.map(x=>{const v=x.ac?x.ac[f]:null;const show=x.ac&&!(f==="n"&&x.st!=='done');return '<td class="'+(x.st==='done'?'pa':'bp-tk-f')+'">'+(show?fmt(k,v):'–')+'</td>';}).join('')+'<td class="tc">'+((k==="y"||k==="c")&&f!=="pf"?fmt(k,tot(f,k,x=>x.ac)):'')+'</td></tr>';
      h+='<tr class="s bp-tk-d"><th>　差異<small>（先の月は計画に対する進み）</small></th>'+C.map(x=>{const a=x.ac&&x.ac[f], p=x.pl[f];let t='–',c='';
        if(x.ac&&a!=null&&p!=null){if(x.st==='done'){t=df(k,a,p);c=(k==="r"||k==="n"?a-p:a-p)<0?'neg':'pos';}else if((k==="y"||k==="c")&&p){t=Math.round(a/p*100)+'%';c='bp-tk-f';}}
        return '<td class="'+c+'">'+t+'</td>';}).join('')+'<td class="tc"></td></tr>';});
    h+='</tbody>';
    const dpT=Object.keys(D.DUP||{}).filter(m=>m>=M[0]).reduce((t,m)=>t+D.DUP[m],0);
    const fd=FIX&&FIX[SCN]?new Date(FIX.at):null, fdl=fd?fd.getFullYear()+'/'+(fd.getMonth()+1)+'/'+fd.getDate()+' '+String(fd.getHours()).padStart(2,'0')+':'+String(fd.getMinutes()).padStart(2,'0'):'';
    const fixBar='<div class="bp-tk-fx">'+(fd?'計画は <b>'+fdl+' 時点</b> で固定した数字です。':'計画はまだ固定していません（今の計算をそのまま表示）。')+(RO?'':' <button class="btn" id="bpFix">'+(fd?'今の計画で固定し直す':'今の計画で固定する')+'</button>')+'</div>';
    body.innerHTML=subBar()+topBar()+fixBar
      +'<div class="fn-tw bp-tw"><table class="fn-t bp-pl bp-tk">'+h+'</table></div>'
      +'<div class="bp-foot">計画＝「事業計画」と同じ数字（上の 4台追加／8台追加 に従う）。全体の数字です。終わった月は実績と差異（実績−計画）。今月と先の月は、今入っている予約の数字（途中）と、計画に対する進み具合（予約済み÷計画）で、差額は出しません。営業利益は終わった月だけ。実績の売上高は店舗KPIと同じ数え方（返却月・予約＋予約外）から、会計の予約外売上「現地決済(電話予約)」（同じ予約の金額を二重に数えている分）を除いています。そのため店舗KPI・PLの売上高より、この分だけ小さくなります'+(dpT?'（この期間 '+yen(ex(dpT))+'）':'')+'。</div>';
    bindSub(body);bindTop(body);
    const fb=$("bpFix");if(fb)fb.onclick=async()=>{fb.disabled=true;fb.textContent='保存中…';try{await saveFix();renderTrack();}catch(e){fb.disabled=false;fb.textContent='保存できませんでした（もう一度）';}};
    // まだ固定が無ければ、着地見込みが読み込まれた後に一度だけ自動で固定（本部の見るだけ画面ではしない）
    if(!FIX&&!FIX_TRY&&!RO&&IN_READY&&LAND&&Object.keys(LAND).length){FIX_TRY=true;saveFix().then(()=>{if(SUB==="track")renderTrack();}).catch(e=>console.warn("[BP] 計画の固定",e&&e.message));}
  }
  function render(){if(SUB==="track")renderTrack();else if(SUB==="plan")renderPlan();else if(SUB==="mix")renderPlan(true);else if(SUB==="msum")renderPlan(true,true);else renderSim();}
  // 内訳サマリ（オーナー 2026-12-27「内訳のサマリを新規タブで追加」→同日「それぞれの合計とグロスだけ」）：renderPlan(true,true)＝ブランド計とグロスだけ、月が横

  // mix=true＝売上の内訳（オーナー 2026-12-27「各月の売上の内訳を追加して 車両クラス別で年間追える形で 別タブで そこに 稼働率 単価 など」）：同じ様式でクラスごとに 売上・台数・稼働率・1日単価・1台あたり月売上
  // 計画の要点（オーナー 2026-12-27「2027計画の要点を…トリガーとなるワードのエビデンスを数字で」「計画の要点として クリックすると出る仕様に」）。実績の数字は 2026/12/27 に高松DBで確かめた値（AAと、会計の「現地決済(電話予約)」の二重計上は除く）。計画の数字は画面の計算をそのまま使う
  function keyPts(P){
    const sm=(f,ps)=>(ps||P).reduce((t,o)=>t+f(o),0), S=sm(o=>o.pl.inc["売上高"]||0), ct=sm(o=>o.ct||0);
    const aa=o=>o.b['BT|AA']||{rd:0,ad:0}, rd=sm(o=>o.b.ALL.rd-aa(o).rd), ad=sm(o=>o.b.ALL.ad-aa(o).ad);
    const mo=k=>P.find(o=>o.m.endsWith('-'+k)), occ=o=>o?pct((o.b.ALL.rd-aa(o).rd)/(o.b.ALL.ad-aa(o).ad)):'–';
    const nd=[mo('11'),mo('12')].filter(Boolean), ndr=nd.length?sm(o=>o.pl.inc["売上高"]||0,nd)/sm(o=>o.ct||0,nd):0;
    const addN=(BP_CFG.addCars||[]).reduce((t,a)=>t+(+a.n||0),0), fromA=(BP_CFG.addCars[0]||{}).from||'2027-04';
    let crd=0,cad=0,cs=0,fee=0,fs=0,cdays=0;P.forEach(o=>{['BT','HDM'].forEach(k=>{fee+=o.b[k].fee||0;fs+=o.b[k].sales||0;});if(o.m>=fromA){['BT|C','HDM|C'].forEach(k=>{const x=o.b[k];if(x){crd+=x.rd;cad+=x.ad;cs+=x.sales;}});cdays+=addN*(x=>x.ad/x.n)(o.b['HDM|C']||{ad:30,n:1});}});
    const cOcc=cad?crd/cad:0, cRpd=crd?cs/crd:0, fr=fs?fee/fs:0.11, PF=sm(o=>o.pl.inc["営業利益"]||0);
    const cost=(BP_CFG.addCars||[]).reduce((t,a)=>t+(+a.n||0)*((a.k.startsWith('BT')?28200:25800)*1.1+(+a.ins||11342)),0)/(addN||1);
    const be=cRpd?cost/(30.4*cRpd*(1-fr)):0, dlt=(PF-0.15*S)/(0.85-fr), o15=cOcc-(cdays&&cRpd?dlt/(cdays*cRpd):0);
    const sc=BP_CFG.scenarios[SCN]||{}, li=s=>'<li>'+s+'</li>', ev=s=>'<div class="bp-kp-e">'+s+'</div>';
    const sm2=x=>'<small class="bp-kp-s">'+x+'</small>', mi=((13+addN)/(42+addN)*100).toFixed(1)+'%';
    return '<details class="bp-rv bp-kp"><summary><b>📌 計画の要点（2027年）</b>　<small>クリックで開く</small></summary><ol>'
     +li('<b>Cクラス（ノア・ヴォクシー）を増やし、平均単価を上げる。</b>12月に2台、4月から'+addN+'台。'+ev('Cの予約単価 44,416円 ＝ ほかのクラス 21,458円の約2.1倍'+sm2('2026年10〜12月・AA除く・40件／462件')))
     +li('<b>コンパクト寄りの構成をミニバン寄りに。</b>'+ev('ミニバン比率 31.0% → '+mi+'。構成が変わるだけで平均単価 約'+(addN>=8?'+2,580円':'+1,370円')+sm2('ミニバン＝A・C・K、コンパクト・軽＝G〜J（今47.6%）。11〜12月の実績で計算')))
     +li('<b>稼働率を保ったまま、予約単価を上げる。</b>'+ev('稼働率 62.7% → '+pct(ad?rd/ad:0)+'、予約単価 24,618円 → '+num(ct?S/ct:0)+'円'+sm2('実績＝2026年11〜12月・AA除く、計画＝年間')))
     +li('<b>OTAは上位を保ちつつ、高めの価格に。</b>'+ev('今は平均3.4位・価格は中央値の72%（安い側）。前年と比べるデータはありません'+sm2('高松の価格調査 2026年11月・89件')))
     +li('<b>公式サイトからの獲得を強化する。</b>'+ev('公式 25,052円 ＞ OTA平均 22,295円。ただし、たびらい（35,025円）は公式より高い'+sm2('BUDDICA公式・2026年10〜12月・AA除く。OTAはさらに手数料16〜18%')))
     +li('<b>Trip.comで海外のお客様（長期・高単価）を取る。</b>'+ev('海外とみられる予約 57,154円・平均6.6日（ほか 22,415円・3.3日）。Trip.comは契約済みで、2027年1月中旬に開始予定'+sm2('ローマ字氏名の23件・2026年8〜12月')))
     +li('<b>課題：コンパクトの需要は取れている。足すミニバンの稼働率が課題。</b>'+ev('稼働率 コンパクト 62.2%・ミニバン 49.2%。計画は足すCを'+pct(cOcc)+'で置いていて、利益率15%には'+(o15>=cOcc?'この稼働率がぎりぎり必要':pct(o15)+'以上が必要')+sm2('実績＝2026年10〜12月。1台が赤字になるのは稼働率 約'+pct(be)+'未満')))
     +'</ol></details>';
  }
  function renderPlan(mix,sumOnly){
    const body=$("finBP"); if(!body||!D)return;
    const {M,cur}=D, tv=TAXV, ex=v=>tv==="inc"?v:v/TX, fy=M[0], ly=M[M.length-1];
    const P=M.map(m=>{const o=m<cur?monthRow(m,false):monthRow(m,true);o.m=m;return o;}), isA=M.map(m=>m<cur);
    const pl=a=>o=>o.pl[tv][a]||0, bv=(k,f)=>o=>o.b&&o.b[k]?f(o.b[k]):0;
    const sum=f=>P.reduce((t,o)=>t+f(o),0);
    const S=sum(pl("売上高")), C=sum(pl("支出合計")), PF=sum(pl("営業利益"));
    const R=[];   // [ラベル, 値の関数, 種類 sum|avg|rate|price, 行の見た目]
    // 前年（オーナー 2026-12-27「昨対で出せるとこは単価出しておいて」「サマリも計画も」）：前年同月の予約単価（全体＝売上高÷件数、ブランド＝クラスに入った予約）と件数、昨対
    const pyOf=(o,k)=>{const a=D.A[F().addYm(o.m,-12)];if(!a||!a.mt)return null;if(k==='ALL'){const c=+a.mt.tot_c||0;return c?{v:(+a.mt.tot_r||0)/c,c}:null;}const b=a.br[k];return b&&b.c?{v:b.sales/b.c,c:b.c}:null;};
    const curRpb=(o,k)=>k==='ALL'?(o.ct?(o.pl.inc['売上高']||0)/o.ct:0):(o.b[k]&&o.b[k].c?o.b[k].sales/o.b[k].c:0);
    const pyTxt=k=>o=>{const y=pyOf(o,k);if(!y)return '–';return num(ex(y.v))+'<small>（'+y.c+'件'+(F().addYm(o.m,-12)>=cur?'・途中':'')+'）</small>';};
    const yoyFmt=(r,o)=>'<span class="'+(r<1?'neg':'')+'">'+pct(r)+'</span>'+(F().addYm(o.m,-12)>=cur?'<small>（途中）</small>':'');
    const yoyTxt=k=>o=>{const y=pyOf(o,k), v=curRpb(o,k);if(!y||!v)return '–';return yoyFmt(v/y.v,o);};
    // 事業計画は昨対だけ（オーナー 2026-12-27「計画にここ不要 昨対だけ」）、内訳サマリは前年の予約単価も
    const pyRows=()=>{if(sumOnly){R.push(['前年の予約単価（件数）',pyTxt('ALL'),'txt','s']);BR.forEach(([k,lb])=>R.push(['　'+lb,pyTxt(k),'txt','s']));}R.push(['昨対（予約単価）',yoyTxt('ALL'),'txt','s']);BR.forEach(([k,lb])=>R.push(['　'+lb,yoyTxt(k),'txt','s']));};
    // 上がる見込み（オーナー 2026-12-27「上がる見込みのある箇所だけバッジつけたい」「計画の出所は定義が曖昧なのでここに」）：計画より上の実データがある月だけ。根拠の数字を添える
    //   ① 入っている予約の単価（landMinC 件以上）＞計画の予約単価　② 前年同月の予約単価（実績）＞計画　③ 前年同月の稼働率（AA含む）＞計画
    const upBadge=o=>{if(o.m<cur||!o.ct)return '';const R2=[], rp=(o.pl.inc['売上高']||0)/o.ct, a=D.A[o.m]||{}, mt=a.mt||{}, bc=+mt.tot_c||0;
      if(!o.land&&bc>=BP_CFG.landMinC&&(+mt.tot_r||0)/bc>rp+0.5)R2.push('予約 '+num(ex((+mt.tot_r)/bc))+'（'+bc+'件）');
      const y=pyOf(o,'ALL');if(y&&y.v>rp+0.5&&F().addYm(o.m,-12)<cur)R2.push('前年単価 '+num(ex(y.v)));
      const pa=D.A[F().addYm(o.m,-12)];if(pa&&pa.mt&&F().addYm(o.m,-12)<cur){const pr=pa.br.BT.rd+pa.br.HDM.rd, pd=pa.br.BT.ad+pa.br.HDM.ad, po=pd?pr/pd:0, oo=o.b.ALL&&o.b.ALL.ad?o.b.ALL.rd/o.b.ALL.ad:0;if(po>oo+0.0005)R2.push('前年稼働 '+pct(po));}
      return R2.length?'<b class="bp-tag g">↑見込み</b><br><small>'+R2.join('<br>')+'</small>':'';};
    const basis=o=>o.m<cur?'実績':o.land?'<b class="bp-tag l">着地見込み</b>':o.rpbSetV?'<b class="bp-tag u">予約単価'+num(o.ct?Math.round((o.pl.inc['売上高']||0)/o.ct):o.rpbSetV)+'</b>':o.capCut>1?'<b class="bp-tag f">単価↓売上そろえ</b>':(o.upD||o.upJ)?'<b class="bp-tag u">単価↑'+(o.upJ?'見立て':'データ')+'</b>':(o.prUp||o.occUp)?'<b class="bp-tag f">下限↑'+(o.occUp?'稼働':'')+(o.prUp?'単価':'')+'</b>':'観光の波';
    // 根拠（mix のみ。オーナー 同日「事業計画のエビデンスとして」「単価 稼働率 台数」）：目標の売上＝台数×日数×貸出できる割合×稼働率×1日単価×月の倍率
    const ev=k=>{const c=D.B.c[k];if(!c)return {};const x=IN[k]||{}, bm=BP_CFG.base.map(mlb).join('・'), p=par(k);
      return {t:'売上＝台数×日数'+(c.avail<0.999?'×貸出できる割合 '+pct(c.avail):'')+'×稼働率×稼働率の月の倍率（上限100%）×1日単価×単価の月の倍率'+(()=>{const f=[];D.M.forEach(m=>{if(m<D.cur)return;const o=monthRow(m,true).b[k];if(o&&o.cap)f.push(mlb(m)+'は100%で頭打ち');if(o&&o.floor)f.push(mlb(m)+'は予約済み'+Math.round(o.bk)+'日に合わせた');});return f.length?'<br><b class="neg">'+f.join('・')+'</b>':'';})(),
        n:x.n!=null?'<b class="in">入力 '+p.n+'台</b>（配車表 '+c.n0+'台）':'配車表（'+mlb(D.B.fm)+'）の全車 '+c.n0+'台'+(c.nIn?'（うち未稼働'+c.nIn+'台も稼働の前提）':''),
        o:x.occ!=null?'<b class="in">入力 '+pct(p.occ)+'</b>（実績 '+pct(c.occ0)+'）':c.noAct?'実績なし→同じブランドの平均 '+pct(c.occ0)+'（仮置き）':bm+'の実績 '+pct(c.occ0)+'（貸出 '+c.rd+'日÷貸出できた '+c.ad+'日）'+(c.few?'・貸出30日未満でぶれが大きい':''),
        p:x.price!=null?'<b class="in">入力 '+num(ex(p.price))+'円</b>（実績から '+num(ex(c.price0))+'円）×月の倍率':c.noAct?'実績なし→同じブランドの平均 '+num(ex(c.price0))+'円（仮置き）×月の倍率':bm+'の実績 '+num(ex(c.price))+'円（売上 '+num(ex(c.sales))+'÷貸出 '+c.rd+'日）を山谷で割り戻した年平均 '+num(ex(c.price0))+'円×月の倍率'};};
    const kpi=(k,title,st)=>{const e=ev(k);R.push([title,bv(k,x=>ex(x.sales)),'sum',st,e.t]);R.push(['台数',bv(k,x=>x.n),'avg','s',e.n]);const aa=sumOnly&&(k==='BT'||k==='ALL');R.push([aa?'稼働率（AA含む）':'稼働率',bv(k,x=>({n:x.rd,d:x.ad})),'rate','s',e.o]);
      // オーナー 2026-12-27「AAを含む稼働率と含まない稼働率どちらも出して」
      if(aa)R.push(['稼働率（AA除く）',o=>{const x=o.b&&o.b[k], y=o.b&&o.b['BT|AA']||{rd:0,ad:0};return x?{n:x.rd-y.rd,d:x.ad-y.ad}:{n:0,d:0};},'rate','s']);
      R.push(['1日単価',bv(k,x=>({n:ex(x.sales),d:x.rd})),'price','s',e.p]);R.push([k==='ALL'?'予約単価（売上高÷予約件数）':'予約単価',k==='ALL'?(o=>({n:o.pl[tv]['売上高']||0,d:o.ct||0})):bv(k,x=>({n:ex(x.sales),d:x.c})),'price','s']);R.push(['1台あたり月売上',bv(k,x=>({n:ex(x.sales),d:x.n})),'price','s']);};
    if(mix){
      const ks=Object.keys(D.B.c).sort(clsSort);
      if(sumOnly){R.push(['上がる見込み',upBadge,'txt','s']);pyRows();}
      BR.filter(x=>VIEW==="all"||x[0]===VIEW).forEach(([b,lb])=>{if(!sumOnly)ks.filter(k=>D.B.c[k].br===b).forEach(k=>kpi(k,lb+' '+clsLb(k),'b'));kpi(b,'【'+lb+' 計】','t');});
      if(VIEW==="all"){kpi('ALL','【BUDDICA＋HANDYMAN】','g');R.push(['未配車・予約外売上',o=>ex(o.other||0),'sum','b',BP_CFG.base.map(mlb).join('・')+'の平均（月 '+num(ex(D.B.other))+'円）。クラスに分けられない未配車の予約・予約外売上・売上枠']);R.push(['【売上高】（事業計画の売上高と同じ）',pl("売上高"),'sum','g']);}
      if(!sumOnly){R.push(['稼働率の月の倍率',o=>({n:o.m>=D.cur?oIdx(o.m):1,d:1}),'idx','b','香川県の延べ宿泊者数の11・12月比×'+BP_CFG.occBeta+'（那覇店の2026年2〜12月の実績で、売上の山谷に対して稼働率が動いた割合）。11・12月の稼働率に掛ける。上限100%、予約済みの日数が上回る月は予約に合わせる']);
      R.push(['月の倍率（1日単価の山谷）',o=>({n:sIdx(o.m||''),d:1}),'idx','b','香川県の延べ宿泊者数（観光庁 宿泊旅行統計、2024・25年平均）×0.52（那覇店の実績で単価が動いた割合）を、高松の実績・予約の単価と貸出日数の重みで混ぜた値（年平均＝1）。詳しくは「試算」の単価のレビュー']);}
    }else if(VIEW==="all"){
      R.push(['上がる見込み',upBadge,'txt','s']);
      R.push(['運用台数',bv('ALL',x=>x.n),'avg','b']);
      if(BP_CFG.addCars.length)R.push(['　うち2027年に増やす車'+(BP_CFG.addCars.some(a=>a.tentative)?'（時期は仮置き）':''),o=>{const n=BP_CFG.addCars.reduce((t,a)=>t+(o.m>=a.from&&o.m>=cur?+a.n||0:0),0);return n?n+'台':'–';},'txt','s']);
      BR.forEach(([k,lb])=>R.push([lb,bv(k,x=>x.n),'avg','s']));
      // 予約単価（オーナー 2026-12-27「運用台数の下に 予約単価 追加」）＝予約1件あたりの売上（クラスに入った予約の売上÷件数、店舗KPIのクラス別の件数）。目標の件数＝貸出日数÷1予約あたりの平均貸出日数（11・12月の実績）
      R.push(['予約単価（全体＝売上高÷予約件数）',o=>({n:o.pl[tv]['売上高']||0,d:o.ct||0}),'price','b']);
      // 事業計画は全体だけ（オーナー 2026-12-27「予約単価も昨対追加 ブランド内訳不要」「全体（AA含む）と除外 と昨対」）。ブランド別は内訳サマリ
      // 前年度実績（オーナー 2026-12-27「前年度実績 に表示変更」「昨対」）：％ではなく前年の実際の数字
      const pyMark=o=>F().addYm(o.m,-12)>=cur?'<small>（途中）</small>':'';
      R.push(['　前年度実績',o=>{const y=pyOf(o,'ALL');return y?num(ex(y.v))+pyMark(o):'–';},'txt','s']);
      // 稼働率（オーナー 2026-12-27「計画 予約単価の下に稼働率追加」）：内訳サマリと同じ数字（貸出日数÷貸出可能日数）。AA含む・AA除く
      const exAA=k=>o=>{const x=o.b&&o.b[k], y=o.b&&o.b['BT|AA']||{rd:0,ad:0};return x?{n:x.rd-y.rd,d:x.ad-y.ad}:{n:0,d:0};};
      // 稼働率の昨対＝計画÷前年の割合（予約単価と同じ％）。前年は稼働車だけ、計画は全車（未稼働込み）が分母
      const occOf=(rd,ad,a,aa)=>{if(aa&&a){rd-=a.rd;ad-=a.ad;}return ad?rd/ad:0;};
      const occYoy=aa=>o=>{const a=D.A[F().addYm(o.m,-12)];if(!a||!a.mt)return '–';const py=occOf(a.br.BT.rd+a.br.HDM.rd,a.br.BT.ad+a.br.HDM.ad,a.c['BT|AA'],aa);
        return py?pct(py)+pyMark(o):'–';};
      R.push(['稼働率（全体・AA含む）',bv('ALL',x=>({n:x.rd,d:x.ad})),'rate','b']);R.push(['　前年度実績',occYoy(false),'txt','s']);
      R.push(['稼働率（全体・AA除く）',exAA('ALL'),'rate','b']);R.push(['　前年度実績',occYoy(true),'txt','s']);
      // 想定予約件数（オーナー 2026-12-27「稼働率の下に 想定予約件数を追加」「計画」）＝予約単価と同じ数え方（売上高÷予約単価＝全体の予約件数、未配車の予約も含む）
      R.push(['想定予約件数（全体）',o=>o.ct?num(Math.round(o.ct))+'件':'–','txt','b']);R.push(['　前年度実績',o=>{const y=pyOf(o,'ALL');return y?num(y.c)+'件'+pyMark(o):'–';},'txt','s']);
      R.push(['【売上高】',pl("売上高"),'sum','g']);
      BR.forEach(([k,lb])=>R.push([lb,bv(k,x=>ex(x.sales)),'sum','s']));
      R.push(['未配車・予約外売上',o=>ex(o.other||0),'sum','s']);
      if(BP_CFG.showAdjRows&&P.some(o=>o.upD||o.upJ)){R.push(['└ うち8〜11月の単価の上乗せ（データ分 ×'+BP_CFG.priceUpData+'）',o=>ex(o.upD||0),'sum','s']);R.push(['└ うち8〜11月の単価の上乗せ（見立て分）',o=>ex(o.upJ||0),'sum','s']);}
      if(BP_CFG.showAdjRows&&P.some(o=>o.capCut>1))R.push(['└ うち46台の時の売上（'+num(BP_CFG.salesCap)+'）にそろえて下げた分',o=>ex(-(o.capCut||0)),'sum','s']);
      if(BP_CFG.showAdjRows&&P.some(o=>o.boostS))R.push(['└ うち予約件数（稼働率）を増やした分（×'+BP_CFG.occBoost+'、稼働率は'+pct(BP_CFG.occBoostMax)+'まで）',o=>ex(o.boostS||0),'sum','s']);
      if(BP_CFG.showAdjRows&&P.some(o=>o.rpbSetV))R.push(['└ うち予約単価を目安の額（出どころの欄）にした分',o=>ex(o.rpbSet||0),'sum','s']);
      if(P.some(o=>o.occUp||o.prUp)){R.push(['└ うち下限で引き上げた分（稼働率・予約単価の下限）',o=>ex(o.floorS||0),'sum','s']);}
      F().SP_GRP.forEach(([g,lb])=>{const kk={};P.forEach(o=>Object.keys(o.sp.G[g]||{}).forEach(ac=>kk[ac]=(kk[ac]||0)+Math.abs(o.sp.G[g][ac].i)));
        const K=F().spKeys(g,Object.keys(kk).sort((x,y)=>kk[y]-kk[x])).filter(ac=>kk[ac]);if(!K.length)return;
        const gv=o=>Object.keys(o.sp.G[g]||{}).reduce((t,ac)=>t+o.sp.G[g][ac][tv==="inc"?"i":"e"],0);
        R.push([g==="itaku"?'業務委託費（'+esc(F().ITK_CO)+'）':esc(lb),gv,'sum','b']);
        K.forEach(ac=>R.push([esc(F().itkT&&F().itkT(ac)?F().itkLbl(ac):ac),o=>o.sp.G[g]&&o.sp.G[g][ac]?o.sp.G[g][ac][tv==="inc"?"i":"e"]:0,'sum','s']));});
      R.push(['【支出合計】',pl("支出合計"),'sum','g']);
      R.push(['【営業利益】',pl("営業利益"),'sum','g']);
      R.push(['営業利益率（目標 '+(BP_CFG.marginTarget*100)+'%）',o=>({n:o.pl[tv]["営業利益"],d:o.pl[tv]["売上高"]}),'rate','b']);
    }else{
      const k=VIEW, lb=BR.find(x=>x[0]===k)[1];
      R.push([lb+' 売上',bv(k,x=>ex(x.sales)),'sum','t']);
      R.push(['運用台数',bv(k,x=>x.n),'avg','b']);
      R.push(['予約単価',bv(k,x=>({n:ex(x.sales),d:x.c})),'price','b']);
      R.push(['予約件数',bv(k,x=>x.c),'sum','s']);
      R.push(['稼働率',bv(k,x=>({n:x.rd,d:x.ad})),'rate','b']);
      R.push(['1日単価',bv(k,x=>({n:ex(x.sales),d:x.rd})),'price','b']);
      R.push(['支払手数料（OTA手数料）',bv(k,x=>ex(x.fee)),'sum','s']);
      R.push(['リース料',bv(k,x=>tv==="inc"?x.lease*TX:x.lease),'sum','s']);
      R.push(['保険料'+(k==="HDM"?'（PLでは業務委託費の立替分）':''),bv(k,x=>x.ins),'sum','s']);
      R.push(['【'+lb+'の直接利益】',bv(k,x=>ex(x.sales)-ex(x.fee)-(tv==="inc"?x.lease*TX:x.lease)-x.ins),'sum','t']);
    }
    const tS=VIEW==="all"?S:sum(bv(VIEW,x=>ex(x.sales)));
    const fmt=(kind,v)=>{if(kind==='txt')return v||'';if(kind==='idx')return v&&v.n?'×'+v.n.toFixed(2):'';if(kind==='rate'||kind==='price'){if(!v||!v.d)return '';return kind==='rate'?pct(v.n/v.d):num(v.n/v.d);}return kind==='avg'?num(v)+'台':num(v);};
    const tot=(kind,f)=>{if(kind==='txt')return '';if(kind==='idx')return {n:1,d:1};if(kind==='sum')return sum(f);if(kind==='avg')return P.reduce((t,o)=>t+f(o),0)/P.length;const n=P.reduce((t,o)=>t+(f(o).n||0),0),d=P.reduce((t,o)=>t+(f(o).d||0),0);return {n,d};};
    let h='<thead><tr><th>（'+(tv==="inc"?'税込':'税抜')+'）（単位：円）</th>'+M.map((m,i)=>'<th class="'+(isA[i]?'pa':'')+(m===cur?' now':'')+'">'+(+m.slice(5))+'月<small>'+(isA[i]?'実績':'目標')+'</small></th>').join('')+'<th class="tc">合計</th><th class="tr">構成比</th>'+(mix&&!sumOnly?'<th class="ev">根拠（目標の数字の出どころ）</th>':'')+'</tr></thead><tbody>';
    R.forEach(([lb,f,kind,st,evs])=>{const t=tot(kind,f);
      h+='<tr class="'+st+'"><th>'+lb+'</th>'+P.map((o,i)=>{const v=f(o);const neg=kind==='sum'&&v<0;return '<td class="'+(isA[i]?'pa':'')+(neg?' neg':'')+'">'+fmt(kind,v)+'</td>';}).join('')
        +'<td class="tc'+(kind==='sum'&&t<0?' neg':'')+'">'+fmt(kind,t)+'</td><td class="tr">'+(kind==='sum'&&st!=='s'&&tS?pct(t/tS):'')+'</td>'+(mix&&!sumOnly?'<td class="ev">'+(evs||'')+'</td>':'')+'</tr>';});
    h+='</tbody>';
    const kv=(l,v,c)=>'<span class="kv"><small>'+l+'</small><b class="'+(c||'')+'">'+v+'</b></span>';
    const mg=S?PF/S:0;
    body.innerHTML=subBar()+topBar()+(!mix&&!sumOnly?keyPts(P):'')
      +'<div class="fn-tw bp-tw"><table class="fn-t bp-pl'+(mix&&!sumOnly?' bp-mx':'')+'">'+h+'</table></div>'
      +'<div class="bp-foot">'+(sumOnly?'ブランド計とグロス（全体）だけ。クラス別は「売上の内訳」。':'')+(mix&&!sumOnly?'クラス＝車のブランド×クラス（店舗KPIのクラス別と同じ）。稼働率＝貸出日数÷貸出できた日数、1日単価＝売上÷貸出日数、1台あたり月売上＝売上÷台数。合計の列は年間（台数は平均、率・単価は年間の合計どうしで割った値）。':'予約単価＝予約1件あたりの売上（クラスに入った予約の売上÷件数、店舗KPIのクラス別と同じ数え方・未配車は除く）。全体の予約単価＝売上高÷予約件数（サマリと同じ。未配車の予約・予約外売上も含む）、ブランド別はクラスに入った予約だけ。目標の件数＝貸出日数÷1予約あたりの平均貸出日数（クラスごとに'+BP_CFG.dpbBase.map(mlb).join('・')+'の実績・予約）。上がる見込み＝計画より上の実データがある月だけ（予約＝入っている予約の単価が'+BP_CFG.landMinC+'件以上で計画より高い、前年単価・前年稼働＝前年同月の実績が計画より高い）。計画の作り方：着地見込み＝サマリの着地見込みを売上に（予約単価は入っている予約の単価）、下限↑＝稼働率が12月の実績'+pct((D.B.floor||{}).occ||0)+'・予約単価が'+num(BP_CFG.rpbFloor)+'円を下回るので引き上げ、予約単価○○＝予約単価の目安（6・7・11・12月 27,500円、8月36,000円・9月29,000円・10月28,500円＝那覇の2026年の予約単価 8月36,345円・9月23,103円・10月22,675円、11・12月比 約1.75倍・1.1倍・1.1倍を参考に、8月は高松の前年実績34,424円寄り）。さらに3〜12月は'+(BP_CFG.rpbUp>1?'予約単価を×'+BP_CFG.rpbUp+'（利益率15%に届くよう、件数はそのまま）':'')+'）、観光の波＝台数×稼働率×1日単価×月の波。')+(M.some(m=>m<cur)?M.filter(m=>m<cur).map(mlb).join('・')+'＝実績（PL・店舗KPIと同じ）、'+mlb(M.find(m=>m>=cur))+'〜＝':'全部の月が')+'目標（台数×稼働率×1日単価×月の山谷、支出は支出タブの科目で'+mlb(BP_CFG.fixedFrom)+'の額'+ovTxt()+'＋売上連動の手数料＋車検・半年点検）。前年度実績＝前年同月の実績（8〜12月だけ、12月は途中＝予約込み）。稼働率の前年は稼働車だけ、計画は'+(P[0]&&P[0].b.ALL?P[0].b.ALL.n:'')+'台すべて（未稼働込み、'+BP_CFG.excludeCodes.length+'台は稼働に入れない）が分母なので、計画の稼働率は低めに出ます。目標の中身・入力・利益率15%の案は「試算」タブ。</div>';
    bindSub(body);
    body.querySelectorAll("#bpTax button").forEach(b=>b.onclick=()=>{TAXV=b.dataset.t;render();});
    body.querySelectorAll("#bpScn button").forEach(b=>b.onclick=()=>{setScn(b.dataset.n);render();});
    body.querySelectorAll("#bpView button").forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render();});
    $("bpReload").onclick=()=>show();
  }
  function renderSim(){
    const body=$("finBP"); if(!body||!D)return;
    const {M,B,cur}=D, tv=TAXV, ex=v=>tv==="inc"?v:v/TX;
    const T=M.map(tgtOf), A=M.map(actOfM);
    const pl=a=>o=>o&&o.pl[tv][a]!=null?o.pl[tv][a]:(o&&!o.onlySales&&a!=="売上高"?0:null);
    const bv=(k,f)=>o=>o&&o.b&&o.b[k]?f(o.b[k]):null;
    const R=[];
    const cnt=v=>num(v)+'台', dd=v=>num(v)+'日';
    // クラスごとに同じKPIの行（オーナー 2026-12-27「クラス別に並べて実績も含めて KPI は全部一緒で最後グロスにする」「どこのクラスが上がってないとか」）
    const blk=(k,title,cls0)=>{
      R.push([title+'　売上',bv(k,x=>ex(x.sales)),{t:'sum',flag:1},cls0]);
      R.push(['　台数',bv(k,x=>x.n),{t:'avgN',fmt:cnt,k},'sub']);
      R.push(['　稼働率',bv(k,x=>x.occ),{t:'rate',fmt:pct,k,flag:1},'sub']);
      R.push(['　1日単価',bv(k,x=>ex(x.price)),{t:'price',k,flag:1},'sub']);
      R.push(['　1台あたり月売上',bv(k,x=>ex(x.pc)),{t:'pc',k,flag:1},'sub']);};
    const ks=Object.keys(B.c);
    const brBlocks=brs=>brs.forEach(([b,lb])=>{R.push(['§'+lb+'（クラス別。目標＝台数×稼働率×1日単価、'+mlb(BP_CFG.targetFrom)+'から）']);
      ks.filter(c=>B.c[c].br===b).forEach(c=>blk(c,lb+' '+clsLb(c),'bp-ck'));
      blk(b,lb+' 計','bp-k');});
    let SF,PF;
    if(VIEW==="all"){
      brBlocks(BR);
      R.push(['§全体（グロス：BUDDICA＋HANDYMAN、売上・費用は差し引き前の総額）']);
      blk('ALL','BUDDICA＋HANDYMAN','bp-k gr');
      R.push(['【売上高】（店舗KPIの売上）',pl("売上高"),{t:'sum'},'tot']);SF=R[R.length-1][1];
      BR.forEach(([k,lb])=>R.push(['└ '+lb,bv(k,x=>ex(x.sales)),{t:'sum'},'sub']));
      R.push(['└ 未配車・予約外売上・売上枠',o=>o&&!o.onlySales?ex(o.other):null,{t:'sum'},'sub']);
      R.push(['【支出合計】',pl("支出合計"),{t:'sum',c:1},'tot']);
      const sv=(g,ac)=>o=>o&&o.sp?(o.sp.G[g]&&o.sp.G[g][ac]?o.sp.G[g][ac][tv==="inc"?"i":"e"]:0):null;
      const gs=g=>o=>o&&o.sp?Object.keys(o.sp.G[g]||{}).reduce((t,ac)=>t+o.sp.G[g][ac][tv==="inc"?"i":"e"],0):null;
      const L=T.concat(A).filter(o=>o&&o.sp);
      F().SP_GRP.forEach(([g,lb])=>{const kk={};L.forEach(o=>Object.keys(o.sp.G[g]||{}).forEach(ac=>kk[ac]=(kk[ac]||0)+Math.abs(o.sp.G[g][ac].i)));
        const K=F().spKeys(g,Object.keys(kk).sort((x,y)=>kk[y]-kk[x])).filter(ac=>kk[ac]);if(!K.length)return;
        R.push([g==="itaku"?'業務委託費（'+esc(F().ITK_CO)+'）':esc(lb),gs(g),{t:'sum',c:1},'bp-g']);
        if(g==="itaku"){const TT=K.filter(F().itkT);K.filter(ac=>!F().itkT(ac)).forEach(ac=>R.push(['　'+esc(F().itkLbl(ac)),sv(g,ac),{t:'sum',c:1},'']));
          if(TT.length){R.push(['　'+esc(F().ITK_T),o=>o&&o.sp?TT.reduce((t,ac)=>t+(sv(g,ac)(o)||0),0):null,{t:'sum',c:1},'']);TT.forEach(ac=>R.push(['　└ '+esc(F().itkLbl(ac)),sv(g,ac),{t:'sum',c:1},'sub']));}
          return;}
        K.forEach(ac=>R.push(['　'+esc(ac),sv(g,ac),{t:'sum',c:1},'']));});
      R.push(['【営業利益】（売上−支出合計）',pl("営業利益"),{t:'sum'},'tot pf']);PF=R[R.length-1][1];
      R.push(['営業利益率（目標 '+(BP_CFG.marginTarget*100)+'%）',o=>{if(!o||o.onlySales)return null;const s=o.pl[tv]["売上高"];return s?o.pl[tv]["営業利益"]/s:null;},{t:'mg',fmt:pct,flag:1},'sub']);
    }else{
      const k=VIEW;
      brBlocks(BR.filter(x=>x[0]===k));
      R.push(['§このブランドに直接かかる費用と利益（給与・家賃などは全体に）']);
      const sl=o=>o&&o.b&&o.b[k]?ex(o.b[k].sales):null, fe=o=>o&&o.b&&o.b[k]?ex(o.b[k].fee):null, ls=o=>o&&o.b&&o.b[k]?(tv==="inc"?o.b[k].lease*TX:o.b[k].lease):null, ins=o=>o&&o.b&&o.b[k]?o.b[k].ins:null;
      SF=sl;
      R.push(['支払手数料（OTA手数料）',fe,{t:'sum',c:1},'']);
      R.push(['リース料（車両リスト＋台数の増減×1台平均）',ls,{t:'sum',c:1},'']);
      R.push(['保険料（同上）'+(k==="HDM"?'・PLでは業務委託費の立替分':''),ins,{t:'sum',c:1},'']);
      R.push(['【ブランドの直接利益】',o=>{const v=sl(o);return v==null?null:v-fe(o)-ls(o)-ins(o);},{t:'sum'},'tot pf']);PF=R[R.length-1][1];
    }
    const tot=(def,f,list)=>{const L=list.filter(o=>o&&f(o)!=null);if(!L.length)return null;
      if(def.t==='sum')return L.reduce((s,o)=>s+f(o),0);
      if(def.t==='avgN')return L.reduce((s,o)=>s+f(o),0)/L.length;
      if(def.t==='mg'){const s=L.reduce((t,o)=>t+o.pl[tv]["売上高"],0);return s?L.reduce((t,o)=>t+o.pl[tv]["営業利益"],0)/s:null;}
      const k=def.k, X=L.filter(o=>o.b&&o.b[k]);if(!X.length)return null;
      if(def.t==='rate'){const ad=X.reduce((s,o)=>s+o.b[k].ad,0);return ad?X.reduce((s,o)=>s+o.b[k].rd,0)/ad:0;}
      if(def.t==='price'){const rd=X.reduce((s,o)=>s+o.b[k].rd,0);return rd?ex(X.reduce((s,o)=>s+o.b[k].sales,0)/rd):0;}
      if(def.t==='pc'){const n=X.reduce((s,o)=>s+o.b[k].n,0);return n?ex(X.reduce((s,o)=>s+o.b[k].sales,0)/n):0;}
      return null;};
    const fmtOf=def=>def.fmt||num;
    const dfmt=(def,v)=>v==null?'':(def.t==='rate'||def.t==='mg')?((v>=0?'+':'−')+(Math.abs(v)*100).toFixed(1)+'pt'):((v>=0?'+':'−')+(def.fmt===cnt?num(Math.abs(v))+'台':def.fmt===dd?num(Math.abs(v))+'日':num(Math.abs(v))));
    const show3=COLS==="3", kinds=show3?["t","a","d"]:[COLS];
    const KL={t:"目標",a:"実績",d:"差異"};
    const cellsFor=(def,f,i)=>kinds.map(kd=>{const t=T[i]?f(T[i]):null, a=A[i]?f(A[i]):null;
      let v=kd==="t"?t:kd==="a"?a:(t!=null&&a!=null?a-t:null);
      const cls='bp-'+kd+(M[i]===cur?' bp-now':'')+(kd==="d"&&v!=null&&Math.round(v*1000)!==0?((v<0)!==!!def.c?' neg':' pos'):'');
      return '<td class="'+cls+'">'+(v==null?'':kd==="d"?dfmt(def,v):fmtOf(def)(v))+'</td>';}).join('');
    const both=f=>M.map((m,i)=>T[i]&&A[i]&&f(T[i])!=null&&f(A[i])!=null);
    const totCells=(def,f)=>{const tt=tot(def,f,T), ta=tot(def,f,A), bb=both(f), tm=tot(def,f,T.filter((o,i)=>bb[i])), am=tot(def,f,A.filter((o,i)=>bb[i]));
      const d=(am!=null&&tm!=null)?am-tm:null, fm=v=>v==null?'':(def.t==='avgN'?'平均 '+(Math.round(v*10)/10)+'台':fmtOf(def)(v));
      return kinds.map(kd=>'<td class="b bp-'+kd+(kd==="d"&&d!=null&&Math.round(d*1000)!==0?((d<0)!==!!def.c?' neg':' pos'):'')+'">'+(kd==="t"?fm(tt):kd==="a"?fm(ta):dfmt(def,d))+'</td>').join('');};
    const tSales=tot({t:'sum'},SF,T.filter(o=>o&&!o.onlySales))||0;
    const ncol=1+M.length*kinds.length+kinds.length+1;
    let h='<thead><tr><th rowspan="'+(show3?2:1)+'">（'+(tv==="inc"?'税込':'税抜')+'）（単位：円）</th>'+M.map(m=>'<th colspan="'+kinds.length+'" class="bp-mh'+(m===cur?' bp-now':'')+'">'+m.slice(2,4)+'年'+(+m.slice(5))+'月'+(m===cur?'<small>（途中）</small>':'')+(show3?'':'<br><small>'+KL[COLS]+'</small>')+'</th>').join('')
      +'<th colspan="'+kinds.length+'" class="bp-mh">合計'+(show3?'':'<br><small>'+KL[COLS]+'</small>')+'</th><th rowspan="'+(show3?2:1)+'">構成比<br><small>目標</small></th></tr>';
    if(show3)h+='<tr>'+M.concat(["tot"]).map(()=>kinds.map(kd=>'<th class="bp-sh bp-'+kd+'">'+KL[kd]+'</th>').join('')).join('')+'</tr>';
    h+='</thead><tbody>';
    R.forEach(r=>{if(r[0].charAt(0)==='§'){h+='<tr class="cg"><th colspan="'+ncol+'">'+r[0].slice(1)+'</th></tr>';return;}
      const [lb,f,def,cls]=r, tt=tot(def,f,T.filter(o=>o&&!o.onlySales));
      let bad=false;if(def.flag){const bb=both(f), tm=tot(def,f,T.filter((o,i)=>bb[i])), am=tot(def,f,A.filter((o,i)=>bb[i]));bad=tm!=null&&am!=null&&Math.round((am-tm)*1000)<0;}
      h+='<tr class="'+(cls||'')+(bad?' bp-bad':'')+'"><th>'+lb+(bad?' <span class="bp-few">未達</span>':'')+'</th>'+M.map((m,i)=>cellsFor(def,f,i)).join('')+totCells(def,f)+'<td class="bp-r">'+(def.t==='sum'&&!def.nr&&tSales&&tt!=null?pct(tt/tSales):'')+'</td></tr>';});
    h+='</tbody>';
    const sf=SF, pf=PF;
    const card=(lb,f)=>{const tt=tot({t:'sum'},f,T), ta=tot({t:'sum'},f,A), bb=both(f), tm=tot({t:'sum'},f,T.filter((o,i)=>bb[i])), am=tot({t:'sum'},f,A.filter((o,i)=>bb[i])), d=am!=null&&tm!=null?am-tm:null;
      return '<div class="bp-card"><span>'+lb+'の目標（年間・'+(tv==="inc"?'税込':'税抜')+'）</span><b>'+num(tt||0)+'</b><small>月平均 '+num((tt||0)/12)+'</small><small>実績（今月まで）'+num(ta||0)+'　差異 <em class="'+(d!=null&&d<0?'neg':'pos')+'">'+dfmt({t:'sum'},d)+'</em>（目標のある月どうし）</small></div>';};
    const lbV=VIEW==="all"?"":BR.find(x=>x[0]===VIEW)[1]+" ";
    const cards=card(lbV+'売上',sf)+card(VIEW==="all"?'営業利益':lbV+'直接利益',pf);
    const bm=BP_CFG.base.map(mlb).join('・');
    body.innerHTML=subBar()+topBar('<span class="bp-seg" id="bpCols">'+[["3","目標・実績・差異"],["t","目標"],["a","実績"],["d","差異"]].map(([k,l])=>'<button data-c="'+k+'" class="'+(COLS===k?'on':'')+'">'+l+'</button>').join('')+'</span>')
      +(VIEW==="all"?marginHtml():'')
      +proposeHtml(VIEW==="all"?BR:BR.filter(x=>x[0]===VIEW))
      +reviewHtml(VIEW==="all"?BR:BR.filter(x=>x[0]===VIEW),ex)
      +inputsHtml(VIEW==="all"?BR:BR.filter(x=>x[0]===VIEW),T)
      +'<p class="mobile-table-help">表を横にスワイプすると、月別と合計を確認できます。</p>'
      +'<div class="fn-tw bp-tw"><table class="fn-t fn-m bp-t'+(show3?' bp-3':'')+'">'+h+'</table></div>'
      +'<div class="fn-note"><b>目標・実績・差異</b>：差異＝実績−目標（稼働率はポイント）。緑＝目標より良い、赤＝目標より悪い（支出は少ない方が良い）。実績は今月まで（今月は今日までの実績＋入っている予約で、途中の数字）。合計の差異は、目標と実績の両方がある月どうしで比べています。'
      +'<br><b>売上の目標</b>：'+mlb(BP_CFG.targetFrom)+'以降は、ブランド×クラスごとに 台数 × 日数 × 稼働率 × 1日単価（×月の山谷）の合計（上の表で変えられます。初期値＝'+bm+'の実績）。'+(M.some(m=>m<BP_CFG.targetFrom)?'10月・11月は当時の売上の目標（店舗KPI画面：10月 '+num(BP_CFG.pastTarget["2026-10"])+'円・11月 '+num(BP_CFG.pastTarget["2026-11"])+'円、税込）だけで、ほかの行は空欄です。':'')
      +'<br>・クラスは車のブランド×クラス（店舗KPIのクラス別と同じ）。未配車の予約・予約外売上・売上枠はクラスに分けられないので、'+bm+'の平均（月 '+num(B.other)+'円）を全体にだけ足しています。'
      +'<br>・支出＝支出タブと同じ科目・並び（支出合計はPLの支出合計と同じ）。目標は支出タブの'+mlb(BP_CFG.fixedFrom)+'の額で毎月固定'+ovTxt()+'。売上で自動に変わる支払手数料（OTA手数料）だけ売上に連動（'+mlb(BP_CFG.fixedFrom)+'の 支払手数料÷売上＝'+pct(D.feeRate||0)+'）。リース料・保険料は車両リストの月ごとの額（PLと同じ）に、台数を変えた分だけ 差の台数×クラスの1台平均 を足し引き。'+esc(BP_CFG.fixedSkip.join('・'))+'は'+mlb(BP_CFG.fixedFrom)+'だけの支出なので入れていません。'
      +'<br>・2026年12月は途中なので、12月が締まるまでは初期値（11・12月の実績）も少し動きます。'
      +'<br>出所：実績はPLタブ・店舗KPIと同じ（bt_mtg_h2 '+esc(D.P.gen||'')+'・bt_ota_brand_split・bt_accounting・bt_vehicles×bt_vehicle_monthly_kpi・bt_pl_manual）。</div>';
    bindSub(body);
    body.querySelectorAll("#bpTax button").forEach(b=>b.onclick=()=>{TAXV=b.dataset.t;render();});
    body.querySelectorAll("#bpScn button").forEach(b=>b.onclick=()=>{setScn(b.dataset.n);render();});
    body.querySelectorAll("#bpView button").forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render();});
    body.querySelectorAll("#bpRvSort button").forEach(b=>b.onclick=()=>{RVSORT=b.dataset.s;try{localStorage.setItem("bt_bp_rvsort",RVSORT);}catch(e){}render();});
    body.querySelectorAll("#bpCols button").forEach(b=>b.onclick=()=>{COLS=b.dataset.c;try{localStorage.setItem("bt_bp_cols",COLS);}catch(e){}render();});
    body.querySelectorAll(".bp-i").forEach(el=>el.onchange=()=>setIn(el.dataset.k,el.dataset.f,el.value));
    if($("bpReset"))$("bpReset").onclick=()=>{IN={};persist();};
    $("bpReload").onclick=()=>show();
  }
  // 入力1つを反映（初期値と同じ・空欄なら持たない）→ その場で再計算 → 保存
  function setIn(k,f,raw){
    if(RO)return;
    const c=D.B.c[k];if(!c)return;const s=String(raw).replace(/[,，円%台\s]/g,"");const x=Object.assign({},IN[k]||{});
    if(s===""||!isFinite(+s))delete x[f];
    else{let v=+s;if(f==="n")v=Math.max(0,Math.round(v));if(f==="occ")v=Math.max(0,Math.min(100,Math.round(v*10)/10));if(f==="price")v=Math.max(0,Math.round(v));
      const d0=f==="n"?c.n0:f==="occ"?Math.round(c.occ0*1000)/10:c.price0;if(v===d0)delete x[f];else x[f]=v;}
    if(Object.keys(x).length)IN[k]=x;else delete IN[k];
    persist();
  }
  let SAVE_T=null;
  function persist(){MSG="";render();clearTimeout(SAVE_T);SAVE_T=setTimeout(async()=>{try{await saveIn();}catch(e){console.error(e);MSG="保存できませんでした（"+(e&&e.message||e)+"）。この画面では反映されていますが、他の端末には出ません。🔄で読み直すと元に戻ります。";render();}},400);}
  let RAW=null;
  let LAND=null, landOn=false;
  function loadLand(){
    if(landOn)return;landOn=true;
    window.addEventListener('message',e=>{if(e.origin!=='https://nosh2318.github.io')return;const d=e.data;if(!d||d.type!=='hdm-land'||d.store!=='bt'||!d.mon||!d.ready)return;
      const prev=JSON.stringify(LAND);LAND=d.mon;if(prev!==JSON.stringify(LAND)&&D)render();});
    const f=document.createElement('iframe');f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.style.cssText='position:absolute;left:-9999px;top:0;width:1200px;height:800px;border:0;visibility:hidden';
    f.src=BP_CFG.landPage+'?embed=1&tab=land&landpost=1&_='+Date.now();document.body.appendChild(f);
  }
  const landOf=m=>{if(!LAND||!D||m<=D.cur||m>F().addYm(D.cur,BP_CFG.landMonths))return null;const x=LAND[m];return x&&x.L>0?x:null;};
  let RO_T=null;
  async function show(keep){
    try{loadLand();}catch(e){}
    if(RO&&!RO_T)RO_T=setInterval(async()=>{if(document.hidden)return;try{const d=await load();D=d;RAW=d.P;render();}catch(e){}},60000);
    const body=$("finBP"); if(!body)return;
    if(!keep||!RAW)body.innerHTML='<div class="fn-empty">読み込み中…</div>';
    try{D=await load(keep?RAW:null);RAW=D.P;render();}catch(e){console.error(e);body.innerHTML='<div class="fn-empty">読み込めませんでした：'+esc(e.message||e)+'</div>';}
  }
  return {show,CFG:BP_CFG,_load:load,_render:render,_scn:setScn,_set:d=>{D=d;},_in:()=>IN,_row:(m,p)=>monthRow(m,p),_D:()=>D,_land:x=>{LAND=x;}};
})();
