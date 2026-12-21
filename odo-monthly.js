/* ★2026-12-22 車両リストの「📏 走行距離」（オーナー指示：店舗別に毎月整理・車両別＋クラス別・最新距離と平均を常に見られる）
   データ＝洗車・返却などで入れたメーターの記録（DB）。開くたび・🔄で読み直す。
   月の走行＝月初と月末のメーターの差。記録の日と日の間は均等に走ったとみなして按分。今月は最後の記録までの途中値。
   月平均（直近）＝車両マスターの値（最新の記録と90日前以降で一番古い記録の差÷日数×30）。
   使い方: ODOM.show("要素id", ()=>Promise<{vehicles:[{code,name,type,plate,active,km,km_date,kpm}], points:[[code,"YYYY-MM-DD",km],...]}>) */
(function(){
  var DAY=864e5;
  function dn(s){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||""));return m?Date.UTC(+m[1],+m[2]-1,+m[3])/DAY:null;}
  function ymStart(y,m){return Date.UTC(y,m,1)/DAY;}
  function fmt(n){return n==null?"":Number(n).toLocaleString();}
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c];});}
  function series(pts){ // 打ち間違い（桁違い・減っている点）を外す＝日付順で「減らない・1日1,000km（最低5,000km）を超えて飛ばない並び」を一番長く取れる点だけ使う（DBの odo_summary と同じ）
    var a=[];pts.forEach(function(p){var d=dn(p[1]),k=Number(p[2]);if(d!=null&&k>0)a.push([d,k]);});
    a.sort(function(x,y){return x[0]-y[0]||x[1]-y[1];});
    var n=a.length,L=new Array(n),P=new Array(n),best=-1;
    for(var i=0;i<n;i++){L[i]=1;P[i]=-1;for(var j=0;j<i;j++){if(a[j][0]<a[i][0]&&a[j][1]<=a[i][1]&&a[i][1]-a[j][1]<=Math.max(5000,1000*(a[i][0]-a[j][0]))&&L[j]+1>L[i]){L[i]=L[j]+1;P[i]=j;}}if(best<0||L[i]>L[best]||(L[i]===L[best]&&a[i][0]>a[best][0]))best=i;}
    var out=[];for(var k=best;k>=0;k=P[k])out.unshift(a[k]);return out;}
  function at(s,d){if(!s.length||d<s[0][0]||d>s[s.length-1][0])return null;for(var i=1;i<s.length;i++){if(d<=s[i][0]){var a=s[i-1],b=s[i];return a[1]+(b[1]-a[1])*(d-a[0])/((b[0]-a[0])||1);}}return s[0][1];}
  function show(elId,fetchFn,opt){
    opt=opt||{};var el=document.getElementById(elId);if(!el)return;
    var nM=+(localStorage.getItem("odom_n")||6)||6;
    el.innerHTML='<div style="color:#64748b;font-size:13px;padding:8px">📏 走行距離を読み込み中…</div>';
    Promise.resolve().then(fetchFn).then(function(d){
      if(!d||!d.vehicles)throw new Error("読めませんでした");
      var now=new Date(Date.now()+9*36e5),ty=now.getUTCFullYear(),tm=now.getUTCMonth(),today=Date.UTC(ty,tm,now.getUTCDate())/DAY;
      var months=[];for(var i=nM-1;i>=0;i--){var y=ty,m=tm-i;while(m<0){m+=12;y--;}months.push({y:y,m:m,s:ymStart(y,m),e:ymStart(m===11?y+1:y,(m+1)%12),cur:i===0,label:y+"/"+(m+1)+"月"});}
      var P={};(d.points||[]).forEach(function(p){(P[p[0]]=P[p[0]]||[]).push(p);});
      var vs=(d.vehicles||[]).filter(function(v){return v.active!==false&&String(v.type||"")!=="送迎";});
      var rows=vs.map(function(v){var s=series(P[v.code]||[]);var last=s.length?s[s.length-1]:null;
        var mk=months.map(function(M){var a=at(s,M.s);if(a==null)return null;var endD=Math.min(M.e,last?last[0]:M.s);var b=M.e<=(last?last[0]:-1)?at(s,M.e):(last&&last[0]>=M.s?last[1]:null);if(b==null)return null;var km=Math.round(b-a);return {km:km<0?0:km,part:M.e>(last?last[0]:0),endD:endD};});
        return {v:v,mk:mk,last:last};});
      var cls={};rows.forEach(function(r){var k=r.v.type||"他";(cls[k]=cls[k]||[]).push(r);});
      var th='style="padding:6px 8px;font-size:11px;color:#475569;background:#f1f5f9;border-bottom:1px solid #cbd5e1;white-space:nowrap;text-align:right"';
      var thl='style="padding:6px 8px;font-size:11px;color:#475569;background:#f1f5f9;border-bottom:1px solid #cbd5e1;white-space:nowrap;text-align:left"';
      var td='style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap"';
      var h='<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:18px 0 6px"><b style="font-size:16px">📏 走行距離（車両別・クラス別・月別）</b>'+
        '<select id="'+elId+'_n" style="font-size:13px;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px">'+[6,12].map(function(n){return '<option value="'+n+'"'+(n===nM?' selected':'')+'>直近'+n+'か月</option>';}).join("")+'</select>'+
        '<button class="btn" id="'+elId+'_r">🔄 最新に更新</button><span style="font-size:11px;color:#94a3b8">読込 '+new Date(Date.now()).toLocaleTimeString("ja-JP",{hour:"2-digit",minute:"2-digit"})+'</span></div>'+
        '<div style="font-size:11px;color:#64748b;margin-bottom:6px;line-height:1.6">3か月後・6か月後・12か月後＝今日から数えた予想（最新の日から今日までも月平均で走ったとみなす）。到達の見込み＝リミット（設定がある車）か次の節目（10万km・15万km…）に、今のペースで何か月後に届くか。最新km＝一番新しいメーター（洗車・返却などで入力）。月平均＝直近90日の増え方÷日数×30。月の走行＝月初と月末のメーターの差（記録の間は均等に走ったとみなして按分）。<span style="color:#b45309">途中</span>＝今月など最後の記録までの値。クラス行＝1台あたり平均（記録のある車だけ）。</div>'+
        '<div class="fn-tw" style="overflow-x:auto"><table style="border-collapse:collapse;font-size:12px;min-width:100%"><thead><tr><th '+thl+'>クラス</th><th '+thl+'>車両</th><th '+th+'>最新km</th><th '+th+'>最新の日</th><th '+th+'>月平均</th><th '+th+'>3か月後</th><th '+th+'>6か月後</th><th '+th+'>12か月後</th><th '+th+'>到達の見込み</th>'+months.map(function(M){return '<th '+th+'>'+(M.y!==ty?M.y+"/":"")+M.label+(M.cur?"<br><span style=\"font-weight:400\">途中</span>":"")+'</th>';}).join("")+'</tr></thead><tbody>';
      function avg(a){a=a.filter(function(x){return x!=null;});return a.length?Math.round(a.reduce(function(s,x){return s+x;},0)/a.length):null;}
      function lim(v,k){var L=Number(v.limit||0);if(L>k)return L;return Math.max(100000,Math.ceil((k+1)/50000)*50000);}
      function proj(v){if(!v.km||!v.kpm)return '<td '+td+'></td><td '+td+'></td><td '+td+'></td><td '+td+' title="最新kmと月平均がそろうと出ます"><span style="color:#cbd5e1">—</span></td>';
        // 起点は今日＝最新の記録の日から今日までも同じペースで走ったとみなした推定（古い記録の車で「到達の見込み」が過去の日付にならないように）
        var est=Number(v.km)+Number(v.kpm)*Math.max(0,today-(v.km_date?dn(v.km_date):today))/30.44;
        var c=[3,6,12].map(function(n){return '<td '+td+'>'+fmt(Math.round(est+Number(v.kpm)*n))+'</td>';}).join("");
        var L=lim(v,est),mo=(L-est)/Number(v.kpm),dt=new Date((today+mo*30.44)*DAY),ym=dt.getUTCFullYear()+"/"+(dt.getUTCMonth()+1);
        return c+'<td '+td.replace('text-align:right','text-align:right;color:'+(mo<=6?'#dc2626':'#0f172a'))+' title="'+(v.limit?'リミット（車両マスター）':'リミット未設定のため次の節目')+'">'+(L/1e4)+'万km：あと'+(mo<10?mo.toFixed(1):Math.round(mo))+'か月（'+ym+'頃）</td>';}
      var all=[];
      Object.keys(cls).sort().forEach(function(k){var rs=cls[k];all=all.concat(rs);
        h+='<tr style="background:#eff6ff;font-weight:800"><td style="padding:5px 8px;border-bottom:1px solid #dbeafe">'+esc(k)+'</td><td style="padding:5px 8px;border-bottom:1px solid #dbeafe;color:#475569">クラス平均（'+rs.length+'台）</td><td '+td+'></td><td '+td+'></td><td '+td+'>'+fmt(avg(rs.map(function(r){return r.v.kpm;})))+'</td><td '+td+'></td><td '+td+'></td><td '+td+'></td><td '+td+'></td>'+
          months.map(function(M,i){return '<td '+td+'>'+fmt(avg(rs.map(function(r){return r.mk[i]&&!r.mk[i].part?r.mk[i].km:(r.mk[i]&&M.cur?r.mk[i].km:null);})))+'</td>';}).join("")+'</tr>';
        rs.forEach(function(r){var v=r.v,kd=v.km_date?String(v.km_date).slice(0,10).replace(/-/g,"/"):"",old=v.km_date&&(today-dn(v.km_date))>14;
          h+='<tr><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9"></td><td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;white-space:nowrap">'+esc(v.name||v.code)+' <span style="color:#94a3b8;font-size:11px">'+esc(v.plate||"")+'</span></td>'+
            '<td '+td+'><b>'+(v.km?fmt(v.km):'<span style="color:#cbd5e1">記録なし</span>')+'</b></td><td '+td.replace('text-align:right','text-align:right;color:'+(old?'#dc2626':'#64748b'))+' title="'+(old?'14日以上メーターの記録がありません':'')+'">'+kd+'</td><td '+td+'>'+(v.kpm?fmt(v.kpm):'<span style="color:#cbd5e1" title="記録が14日分たまると出ます">—</span>')+'</td>'+proj(v)+
            r.mk.map(function(x){return '<td '+td+'>'+(x==null?'<span style="color:#e2e8f0">—</span>':fmt(x.km)+(x.part?'<span style="color:#b45309;font-size:10px"> 途中</span>':''))+'</td>';}).join("")+'</tr>';});
      });
      h+='<tr style="background:#0f172a;color:#fff;font-weight:800"><td style="padding:6px 8px">全体</td><td style="padding:6px 8px">1台あたり平均（'+all.length+'台）</td><td style="padding:6px 8px"></td><td style="padding:6px 8px"></td><td style="padding:6px 8px;text-align:right">'+fmt(avg(all.map(function(r){return r.v.kpm;})))+'</td><td colspan="4"></td>'+
        months.map(function(M,i){return '<td style="padding:6px 8px;text-align:right">'+fmt(avg(all.map(function(r){return r.mk[i]&&(!r.mk[i].part||M.cur)?r.mk[i].km:null;})))+'</td>';}).join("")+'</tr>';
      h+='</tbody></table></div>';
      el.innerHTML=h;
      var sel=document.getElementById(elId+"_n");if(sel)sel.onchange=function(){try{localStorage.setItem("odom_n",sel.value);}catch(e){}show(elId,fetchFn,opt);};
      var rb=document.getElementById(elId+"_r");if(rb)rb.onclick=function(){show(elId,fetchFn,opt);};
    }).catch(function(e){el.innerHTML='<div style="color:#b91c1c;font-size:13px;padding:8px">📏 走行距離を読めませんでした（'+esc((e&&e.message)||e)+'）</div>';});
  }
  window.ODOM={show:show};
})();
