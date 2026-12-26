// 開いたままの画面を、自動で新しい版に替える（オーナー 2026-12-26「変化なし」：直しを出しても、開いたままの画面は古い版のままだった。🔄は数字だけを読み直す）
//   1分ごと・画面に戻った時・タブを押した時に、本番の HTML を読み、部品（script）の ?v= が今の画面と違えば読み直す。開いていたタブに戻る。
//   入力の途中では替えない：入力欄・埋め込みの中を触っている時、窓が開いている時、数値計画のタブ、最後の操作から30秒以内（画面に戻った時・タブを押した時は除く）
(function(){
  const PAGE=location.pathname, KEY="page_fresh_tried";
  const mine=[...document.querySelectorAll("script[src]")].map(s=>s.getAttribute("src")).filter(s=>s.includes("?v=")).sort().join("|");
  let last=Date.now(), busy=false, next=null;
  ["pointerdown","keydown","wheel","touchstart"].forEach(e=>addEventListener(e,()=>{last=Date.now();},{passive:true,capture:true}));
  const tab=()=>{const b=document.querySelector(".tabbtn.on");return b?b.dataset.v:"";};
  const editing=()=>{const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(a.tagName))||!!document.getElementById("bkOv")||tab()==="plan";};
  function go(){
    if(!next||editing())return;
    try{if(sessionStorage.getItem(KEY)===next)return;sessionStorage.setItem(KEY,next);}catch(e){return;}   // 同じ版への読み直しは1回だけ（くり返さない）
    const q=new URLSearchParams(location.search);if(tab())q.set("tab",tab());q.set("r",String(Date.now()));
    location.replace(PAGE+"?"+q+location.hash);
  }
  async function check(now){
    if(busy)return;busy=true;
    try{const r=await fetch(PAGE+"?r="+Date.now(),{cache:"no-store"});
      if(r.ok){const d=new DOMParser().parseFromString(await r.text(),"text/html"), v=[...d.querySelectorAll("script[src]")].map(s=>s.getAttribute("src")).filter(s=>s.includes("?v=")).sort().join("|");
        next=v&&v!==mine?v:null;if(next&&(now||Date.now()-last>30000))go();}
    }catch(e){}finally{busy=false;}
  }
  setInterval(()=>{if(document.visibilityState==="visible")check(false);},60000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")check(true);});
  document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest(".tabbtn"))setTimeout(()=>check(true),0);});
})();
