/* 自動生成（build.js）：index.html.bak の事故タブ部品。直接編集しない */
const BT_ACC_EF = "https://ggqugvyskyiblxiycpci.supabase.co/functions/v1/bt-accident-sync";
async function btAccFetch(body) {
  const s = await sb.auth.getSession();
  const tk = s && s.data && s.data.session && s.data.session.access_token;
  if (!tk) throw new Error("ログインが切れています。再ログインしてください");
  return fetch(BT_ACC_EF, { method: "POST", headers: { "Authorization": "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
function btAccClean(t) {
  return String(t || "").replace(/<tel:[^|>]*\|([^>]*)>/g, "$1").replace(/<(https?:[^|>]*)\|([^>]*)>/g, "$2").replace(/<(https?:[^>]*)>/g, "$1").replace(/<@[A-Z0-9]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function BtAccidentPhotos({ files }) {
  const [urls, setUrls] = React.useState(null);
  const [err, setErr] = React.useState("");
  const imgs = (files || []).filter((f) => /^image\//.test(f.mimetype || ""));
  React.useEffect(() => () => {
    (urls || []).forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {
      }
    });
  }, [urls]);
  if (!imgs.length) return /* @__PURE__ */ React.createElement("span", { style: { color: "#94a3b8" } }, "なし");
  if (!urls) return /* @__PURE__ */ React.createElement("button", { onClick: async () => {
    setErr("");
    try {
      const out = [];
      for (const f of imgs) {
        const r = await btAccFetch({ action: "image", file_id: f.id });
        if (r.ok) out.push(URL.createObjectURL(await r.blob()));
      }
      setUrls(out);
      if (!out.length) setErr("写真を開けませんでした");
    } catch (e) {
      setErr(e.message || String(e));
    }
  }, style: { fontSize: 12, padding: "4px 10px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 700 } }, "📷 写真を見る（", imgs.length, "枚）");
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 } }, urls.map((u, i) => /* @__PURE__ */ React.createElement("a", { key: i, href: u, target: "_blank", rel: "noopener" }, /* @__PURE__ */ React.createElement("img", { src: u, style: { width: 96, height: 96, objectFit: "cover", borderRadius: 6, border: "1px solid #e2e8f0" } }))), err && /* @__PURE__ */ React.createElement("span", { style: { color: "#b91c1c", fontSize: 11 } }, err));
}
const BT_ACC_REPAIR = ["未着手", "見積中", "修理中", "修理完了", "修理しない"];
const BT_ACC_INS = ["未確認", "不要", "対応中", "完了"];
const btAccDone = (c) => !!c && (c.repair_status === "修理完了" || c.repair_status === "修理しない") && (c.insurance_status === "不要" || c.insurance_status === "完了") && (c.repair_cost != null || c.repair_status === "修理しない");
function BtAccidentTab({ sb: sb2, vehicles: vehP, staff, data: dataP, fleet: fleetP, pub }) {
  const [pubD, setPubD] = React.useState(null);
  const vehicles = pub ? pubD && pubD.vehicles || [] : vehP;
  const pubRent = React.useMemo(() => {
    if (!pub) return null;
    const d = [], f = {};
    (pubD && pubD.rentals || []).forEach((x, i) => {
      const id = "p" + i;
      d.push({ id, lendDate: String(x[0] || ""), status: "confirmed" });
      if (x[1]) f[id] = x[1];
    });
    return { d, f };
  }, [pub, pubD]);
  const data = pub ? pubRent.d : dataP;
  const fleet = pub ? pubRent.f : fleetP;
  const [rows, setRows] = React.useState(null);
  const [resv, setResv] = React.useState({});
  const [msg, setMsg] = React.useState("Slackから取り込み中…");
  const [open, setOpen] = React.useState({});
  const [cases, setCases] = React.useState({});
  const [onlyOpen, setOnlyOpen] = React.useState(false);
  const [saving, setSaving] = React.useState("");
  const [caseErr, setCaseErr] = React.useState({});
  const load = React.useCallback(async () => {
    if (pub) {
      const { data: j, error: error2 } = await sb2.rpc("bt_accident_board");
      if (error2 || !j) {
        setMsg("読み込めませんでした" + (error2 ? ": " + error2.message : ""));
        return;
      }
      const rs = (j.reports || []).map((r) => ({ ...r, id: r.k, slack_ts: r.k, _replies: [] }));
      const cm2 = {};
      rs.forEach((r) => {
        if (r.case) cm2[r.k] = r.case;
      });
      setPubD(j);
      setCases(cm2);
      setRows(rs);
      return;
    }
    const { data: a, error } = await sb2.from("bt_accident_reports").select("*").eq("deleted", false).order("posted_at", { ascending: false }).limit(1e3);
    if (error) {
      setMsg("読み込めませんでした: " + error.message);
      return;
    }
    const { data: rp } = await sb2.from("bt_accident_replies").select("parent_ts,slack_ts,text_raw,files,posted_at").eq("deleted", false).order("posted_at", { ascending: true }).limit(5e3);
    const g = {};
    (rp || []).forEach((x) => {
      (g[x.parent_ts] = g[x.parent_ts] || []).push(x);
    });
    setRows((a || []).map((r) => ({ ...r, _replies: g[r.slack_ts] || [] })));
    const { data: cs } = await sb2.from("bt_accident_cases").select("*").limit(5e3);
    const cm = {};
    (cs || []).forEach((c) => {
      cm[c.id] = c;
    });
    setCases(cm);
    const ids = [...new Set((a || []).map((r) => r.reservation_id).filter(Boolean))];
    if (ids.length) {
      const { data: rv } = await sb2.from("bt_reservations").select("id,name,insurance").in("id", ids);
      const m = {};
      (rv || []).forEach((x) => {
        m[x.id] = x;
      });
      setResv(m);
    }
  }, [sb2, pub]);
  React.useEffect(() => {
    if (!sb2) return;
    let on = true;
    (async () => {
      if (pub) {
        try {
          await fetch(BT_ACC_EF, { method: "POST", headers: { "Authorization": "Bearer " + pub.anon, "apikey": pub.anon, "Content-Type": "application/json" }, body: JSON.stringify({ action: "sync_public" }) });
        } catch (e) {
        }
        if (on) {
          setMsg("");
          await load();
        }
        return;
      }
      try {
        const r = await btAccFetch({ action: "sync" });
        const j = await r.json().catch(() => ({}));
        if (on) setMsg(j && j.ok ? "" : "Slackの取り込みに失敗しました（表示は前回までの記録です）" + (j && j.failed ? "：" + j.failed + "件" : "") + (j && j.error ? "：" + j.error : ""));
      } catch (e) {
        if (on) setMsg("Slackの取り込みに失敗しました（表示は前回までの記録です）：" + (e.message || e));
      }
      if (on) await load();
    })();
    return () => {
      on = false;
    };
  }, [sb2, load]);
  const setCase = async (id, field, val) => {
    setSaving(id + field);
    setCaseErr((x) => ({ ...x, [id]: "" }));
    let ok = false;
    try {
      let { data: data2, error } = await sb2.from("bt_accident_cases").update({ [field]: val }).eq("id", id).select("*");
      if (!error && (!data2 || !data2.length)) {
        const ins = await sb2.from("bt_accident_cases").insert({ id, [field]: val }).select("*");
        data2 = ins.data;
        error = ins.error;
        if (error && error.code === "23505") {
          const u2 = await sb2.from("bt_accident_cases").update({ [field]: val }).eq("id", id).select("*");
          data2 = u2.data;
          error = u2.error;
        }
      }
      if (error) throw error;
      if (data2 && data2[0]) setCases((c) => ({ ...c, [id]: data2[0] }));
      ok = true;
    } catch (e) {
      setCaseErr((x) => ({ ...x, [id]: "保存できませんでした（元に戻しました）：" + (e.message || e) }));
    }
    setSaving("");
    return ok;
  };
  const vByCode = React.useMemo(() => {
    const m = {};
    (vehicles || []).forEach((v) => {
      m[v.code] = v;
    });
    return m;
  }, [vehicles]);
  const list = rows || [];
  const seq = React.useMemo(() => {
    const c = {}, o = {};
    [...list].sort((a, b) => String(a.posted_at).localeCompare(String(b.posted_at))).forEach((r) => {
      if (!r.reservation_id) return;
      c[r.reservation_id] = (c[r.reservation_id] || 0) + 1;
      o[r.slack_ts] = c[r.reservation_id];
    });
    return o;
  }, [list]);
  const monthKey = (r) => String(r.occurred_on || new Date(new Date(r.posted_at).getTime() + 9 * 36e5).toISOString().slice(0, 10)).slice(0, 7);
  const [mode, setMode] = React.useState("月");
  const [openG, setOpenG] = React.useState({});
  const clsRep = React.useMemo(() => {
    const m = {};
    (vehicles || []).forEach((v) => {
      if (!v || v.active === false || !v.type) return;
      const c = m[v.type] = m[v.type] || {};
      c[v.name] = (c[v.name] || 0) + 1;
    });
    const o = {};
    Object.entries(m).forEach(([t, c]) => {
      const ns = Object.entries(c).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
      o[t] = ns.slice(0, 2).join("・") + (ns.length > 2 ? "など" : "");
    });
    return o;
  }, [vehicles]);
  const clsName = (c) => clsRep[c] ? c + "（" + clsRep[c] + "）" : c;
  const clsOf = (r) => {
    const v = r.vehicle_code && vByCode[r.vehicle_code];
    return v && v.type || "不明";
  };
  const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  const thisMonth = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 7);
  const rentals = React.useMemo(() => {
    const m = {};
    (data || []).forEach((x) => {
      if (!x || x.status === "cancelled") return;
      const d = String(x.lendDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today) return;
      const k = mode === "年" ? d.slice(0, 4) : d.slice(0, 7);
      const t = m[k] = m[k] || { n: 0, cls: {} };
      t.n++;
      const v = fleet && fleet[x.id] && vByCode[fleet[x.id]];
      const c = v && v.type || "不明";
      t.cls[c] = (t.cls[c] || 0) + 1;
    });
    return m;
  }, [data, fleet, vByCode, mode, today]);
  const [view, setView] = React.useState("解析");
  const [anaYear, setAnaYear] = React.useState("");
  const ana = React.useMemo(() => {
    const mon = {}, yr = {};
    const add = (o, k) => o[k] = o[k] || { k, rent: 0, n: 0, done: 0, stop: 0, light: 0, cost: 0, inc: 0, noCost: 0, cls: {} };
    const ac = (o, c) => o.cls[c] = o.cls[c] || { rent: 0, n: 0, cost: 0, inc: 0 };
    list.forEach((r) => {
      const mk = monthKey(r);
      const cs = cases[r.id] || {};
      const c = clsOf(r);
      [add(mon, mk), add(yr, mk.slice(0, 4))].forEach((o) => {
        o.n++;
        if (btAccDone(cases[r.id])) o.done++;
        if (r.stop_sale === "する") o.stop++;
        else if (r.stop_sale === "しない") o.light++;
        if (cs.repair_cost != null) o.cost += cs.repair_cost;
        else if (cs.repair_status !== "修理しない") o.noCost++;
        o.inc += cs.claim_amount || 0;
        const x = ac(o, c);
        x.n++;
        x.cost += cs.repair_cost || 0;
        x.inc += cs.claim_amount || 0;
      });
    });
    const first = Object.keys(mon).sort()[0];
    if (!first) return { months: [], years: [] };
    (data || []).forEach((x) => {
      if (!x || x.status === "cancelled") return;
      const d = String(x.lendDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today || d.slice(0, 7) < first) return;
      const v = fleet && fleet[x.id] && vByCode[fleet[x.id]];
      const c = v && v.type || "不明";
      [add(mon, d.slice(0, 7)), add(yr, d.slice(0, 4))].forEach((o) => {
        o.rent++;
        ac(o, c).rent++;
      });
    });
    const months = [];
    for (let y = +first.slice(0, 4), m = +first.slice(5); ; ) {
      const k = y + "-" + String(m).padStart(2, "0");
      if (k > thisMonth) break;
      months.push(add(mon, k));
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
    return { months: months.reverse(), years: Object.values(yr).filter((o) => o.k >= first.slice(0, 4)).sort((a, b) => b.k.localeCompare(a.k)) };
  }, [list, cases, data, fleet, vByCode, today, thisMonth]);
  const rate = (n, d) => d ? (Math.round(n / d * 1e3) / 10).toFixed(1) + "%" : "—";
  const groups = React.useMemo(() => {
    const m = {};
    list.forEach((r) => {
      const mk = monthKey(r);
      const k = mode === "年" ? mk.slice(0, 4) : mk;
      const g = m[k] = m[k] || { k, items: [], all: 0, cost: 0, inc: 0, noCost: 0, stop: 0, light: 0, cls: {}, act: 0 };
      g.all++;
      if (!btAccDone(cases[r.id])) g.act++;
      const cs = cases[r.id] || {};
      if (cs.repair_cost != null) g.cost += cs.repair_cost;
      else if (cs.repair_status !== "修理しない") g.noCost++;
      g.inc += cs.claim_amount || 0;
      if (r.stop_sale === "する") g.stop++;
      else if (r.stop_sale === "しない") g.light++;
      const c = clsOf(r);
      const cc = g.cls[c] = g.cls[c] || { n: 0, cost: 0 };
      cc.n++;
      cc.cost += cs.repair_cost || 0;
      if (!(onlyOpen && btAccDone(cases[r.id]))) g.items.push(r);
    });
    return Object.values(m).filter((g) => g.items.length).sort((a, b) => b.k.localeCompare(a.k));
  }, [list, mode, vByCode, cases, onlyOpen]);
  const nActive = list.filter((r) => !btAccDone(cases[r.id])).length;
  const nThisMonth = list.filter((r) => monthKey(r) === thisMonth).length;
  const yen = (n) => "¥" + Number(n || 0).toLocaleString();
  const sgn = (n) => (n < 0 ? "−" : n > 0 ? "+" : "") + "¥" + Math.abs(Number(n || 0)).toLocaleString();
  const fmtD = (s) => {
    if (!s) return "";
    const p = String(s).slice(0, 10).split("-");
    return Number(p[1]) + "/" + Number(p[2]);
  };
  const Row = ({ k, v }) => /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, fontSize: 13, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("div", { style: { width: 84, flexShrink: 0, color: "#64748b" } }, k), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, minWidth: 0, wordBreak: "break-word" } }, v || /* @__PURE__ */ React.createElement("span", { style: { color: "#cbd5e1" } }, "—")));
  return /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 760, margin: "0 auto", padding: "4px 0 24px" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, margin: "4px 0 8px" } }, /* @__PURE__ */ React.createElement("h2", { style: { fontSize: 16, fontWeight: 800, margin: 0 } }, "🚨 事故"), ["解析", "案件"].map((x) => /* @__PURE__ */ React.createElement("button", { key: x, onClick: () => setView(x), style: { fontSize: 13, fontWeight: 800, padding: "4px 16px", borderRadius: 16, border: "1px solid " + (view === x ? "#1e293b" : "#cbd5e1"), background: view === x ? "#1e293b" : "#fff", color: view === x ? "#fff" : "#334155" } }, x))), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, marginBottom: 8 } }, /* @__PURE__ */ React.createElement("div", { style: { flex: 1, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: "8px 12px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: "#64748b" } }, "累計"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 22, fontWeight: 900 } }, list.length, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700 } }, " 件"))), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: "8px 12px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: "#64748b" } }, "うち対応完了"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 22, fontWeight: 900, color: "#16a34a" } }, list.length - nActive, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700 } }, " 件"))), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: "8px 12px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: "#64748b" } }, "うち対応中"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 22, fontWeight: 900, color: nActive ? "#b45309" : "#16a34a" } }, nActive, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700 } }, " 件")))), view === "案件" && list.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, marginBottom: 8 } }, ["月", "年"].map((x) => /* @__PURE__ */ React.createElement("button", { key: x, onClick: () => {
    setMode(x);
    setOpenG({});
  }, style: { fontSize: 12, fontWeight: 800, padding: "4px 14px", borderRadius: 16, border: "1px solid " + (mode === x ? "#1e293b" : "#cbd5e1"), background: mode === x ? "#1e293b" : "#fff", color: mode === x ? "#fff" : "#334155" } }, x, "別")), /* @__PURE__ */ React.createElement("button", { onClick: () => setOnlyOpen((v) => !v), style: { marginLeft: "auto", fontSize: 12, fontWeight: 800, padding: "4px 14px", borderRadius: 16, border: "1px solid " + (onlyOpen ? "#b45309" : "#cbd5e1"), background: onlyOpen ? "#b45309" : "#fff", color: onlyOpen ? "#fff" : "#334155" } }, "対応中のみ")), msg && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, color: msg.indexOf("失敗") >= 0 || msg.indexOf("読み込めません") >= 0 ? "#b91c1c" : "#64748b", marginBottom: 8 } }, msg), rows && !list.length && /* @__PURE__ */ React.createElement("div", { style: { padding: 24, textAlign: "center", color: "#94a3b8", fontSize: 13 } }, "事故の記録はまだありません"), view === "解析" && list.length > 0 && (() => {
    const th = { padding: "6px 6px", fontSize: 11, color: "#64748b", fontWeight: 700, textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid #e2e8f0" };
    const td = { padding: "6px 6px", fontSize: 12, textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid #f1f5f9" };
    const Tbl = ({ rows: rows2, label }) => /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, overflowX: "auto", marginBottom: 12 } }, /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, [label, "貸出", "事故", "事故率", "対応完了", "売り止め", "軽傷", "支出（修理費）", "収入（補償請求）", "収支"].map((h, i) => /* @__PURE__ */ React.createElement("th", { key: h, style: { ...th, textAlign: i ? "right" : "left" } }, h)))), /* @__PURE__ */ React.createElement("tbody", null, rows2.map((o) => /* @__PURE__ */ React.createElement("tr", { key: o.k }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 800 } }, o.k.length > 4 ? o.k.slice(0, 4) + "/" + Number(o.k.slice(5)) : o.k + "年"), /* @__PURE__ */ React.createElement("td", { style: td }, o.rent), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 800 } }, o.n), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 800, color: o.n ? "#b91c1c" : "#16a34a" } }, rate(o.n, o.rent)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, color: o.done < o.n ? "#b45309" : "#16a34a" } }, o.done, "/", o.n), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: "#b91c1c" } }, o.stop), /* @__PURE__ */ React.createElement("td", { style: { ...td, color: "#16a34a" } }, o.light, o.n - o.stop - o.light > 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10, color: "#94a3b8", fontWeight: 700 } }, "未記入 ", o.n - o.stop - o.light)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, yen(o.cost), o.noCost > 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10, color: "#b91c1c", fontWeight: 700 } }, "未入力 ", o.noCost, "件")), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, color: "#2563eb" } }, yen(o.inc)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 900, color: o.inc - o.cost < 0 ? "#b91c1c" : "#16a34a" } }, sgn(o.inc - o.cost)))))));
    const y = anaYear || ana.years[0] && ana.years[0].k || "";
    const yo = ana.years.find((o) => o.k === y);
    return /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, fontWeight: 800, margin: "4px 0 6px" } }, "年間"), /* @__PURE__ */ React.createElement(Tbl, { rows: ana.years, label: "年" }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, fontWeight: 800, margin: "4px 0 6px" } }, "月別"), /* @__PURE__ */ React.createElement(Tbl, { rows: ana.months, label: "月" }), yo && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, margin: "4px 0 6px" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13, fontWeight: 800 } }, "クラス別"), ana.years.length > 1 && /* @__PURE__ */ React.createElement("select", { value: y, onChange: (e) => setAnaYear(e.target.value), style: { fontSize: 12 } }, ana.years.map((o) => /* @__PURE__ */ React.createElement("option", { key: o.k, value: o.k }, o.k, "年"))), ana.years.length <= 1 && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: "#64748b" } }, y, "年")), /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, overflowX: "auto", marginBottom: 12 } }, /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, ["クラス", "貸出", "事故", "事故率", "支出", "収入", "収支"].map((h, i) => /* @__PURE__ */ React.createElement("th", { key: h, style: { ...th, textAlign: i ? "right" : "left" } }, h)))), /* @__PURE__ */ React.createElement("tbody", null, Object.entries(yo.cls).sort((a, b) => b[1].n - a[1].n || b[1].rent - a[1].rent).map(([c, x]) => /* @__PURE__ */ React.createElement("tr", { key: c }, /* @__PURE__ */ React.createElement("td", { style: { ...td, textAlign: "left", fontWeight: 800, whiteSpace: "normal" } }, clsName(c)), /* @__PURE__ */ React.createElement("td", { style: td }, x.rent), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 800 } }, x.n), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 800, color: x.n ? "#b91c1c" : "#16a34a" } }, c === "不明" ? "—" : rate(x.n, x.rent)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700 } }, yen(x.cost)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 700, color: "#2563eb" } }, yen(x.inc)), /* @__PURE__ */ React.createElement("td", { style: { ...td, fontWeight: 900, color: x.inc - x.cost < 0 ? "#b91c1c" : "#16a34a" } }, sgn(x.inc - x.cost)))))))), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: "#94a3b8", lineHeight: 1.6 } }, "事故率＝事故件数÷貸出件数（貸出はキャンセル以外の予約を貸出日で数え、今日まで）。支出＝入力済みの修理費、収入＝入力済みの補償請求（お客様への請求）、収支＝収入−支出。軽傷＝売り止め「しない」（稼働に問題なし）。売り止めが書かれていない事故は「未記入」で、どちらにも数えません。貸出は事故の記録を始めた月（", ana.months.length ? ana.months[ana.months.length - 1].k.replace("-", "/") : "", "）から数えます。"));
  })(), view === "案件" && groups.map((g, gi) => {
    const isOpen = openG[g.k] !== void 0 ? openG[g.k] : gi === 0;
    return /* @__PURE__ */ React.createElement("div", { key: g.k, style: { marginBottom: 10 } }, /* @__PURE__ */ React.createElement("button", { onClick: () => setOpenG((o) => ({ ...o, [g.k]: !isOpen })), style: { width: "100%", textAlign: "left", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: isOpen ? 6 : 0 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 15, fontWeight: 900 } }, g.k.slice(0, 4), "年", g.k.length > 4 ? Number(g.k.slice(5)) + "月" : ""), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 14, fontWeight: 800 } }, g.all, "件"), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13, fontWeight: 700 } }, "事故率 ", rate(g.all, (rentals[g.k] || {}).n), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 400, color: "#64748b" } }, "（貸出 ", (rentals[g.k] || {}).n || 0, "件）")), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13, fontWeight: 700 } }, "支出 ", yen(g.cost), "／", /* @__PURE__ */ React.createElement("span", { style: { color: "#2563eb" } }, "収入 ", yen(g.inc)), "／", /* @__PURE__ */ React.createElement("span", { style: { color: g.inc - g.cost < 0 ? "#b91c1c" : "#16a34a" } }, "収支 ", sgn(g.inc - g.cost))), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12 } }, /* @__PURE__ */ React.createElement("span", { style: { color: "#b91c1c", fontWeight: 700 } }, "売り止め ", g.stop), "／", /* @__PURE__ */ React.createElement("span", { style: { color: "#16a34a", fontWeight: 700 } }, "軽傷（稼働OK） ", g.light), g.all - g.stop - g.light > 0 && /* @__PURE__ */ React.createElement("span", { style: { color: "#94a3b8", fontWeight: 700 } }, "／未記入 ", g.all - g.stop - g.light)), g.noCost > 0 && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700, color: "#b91c1c" } }, "修理費未入力 ", g.noCost, "件"), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700, color: "#16a34a" } }, "対応完了 ", g.all - g.act, "件"), g.act > 0 && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 700, color: "#b45309" } }, "対応中 ", g.act, "件"), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", color: "#64748b" } }, isOpen ? "▲" : "▼")), isOpen && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 6, margin: "0 0 8px", fontSize: 12 } }, /* @__PURE__ */ React.createElement("span", { style: { color: "#64748b", fontWeight: 700 } }, "クラス別"), Object.entries(g.cls).sort((a, b) => b[1].n - a[1].n || b[1].cost - a[1].cost).map(([c, x]) => /* @__PURE__ */ React.createElement("span", { key: c, style: { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, padding: "1px 8px" } }, /* @__PURE__ */ React.createElement("b", null, clsName(c)), " ", x.n, "件 ", yen(x.cost), c !== "不明" && /* @__PURE__ */ React.createElement(React.Fragment, null, " 事故率 ", rate(x.n, ((rentals[g.k] || {}).cls || {})[c]))))), isOpen && g.items.map((r) => {
      const rv = r.reservation_id && resv[r.reservation_id];
      const v = r.vehicle_code && vByCode[r.vehicle_code];
      const car = v ? v.name + " " + (v.no || r.plate4 || "") + (v.type ? "（" + v.type + "）" : "") : r.plate4 || "";
      const n = pub ? r.seq : seq[r.slack_ts];
      const warn = r.match_status === "食い違い" || r.match_status === "不明";
      return /* @__PURE__ */ React.createElement("div", { key: r.slack_ts, style: { background: "#fff", border: "1px solid " + (warn ? "#fca5a5" : "#e2e8f0"), borderRadius: 12, padding: 12, marginBottom: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 14, fontWeight: 800 } }, r.occurred_on ? fmtD(r.occurred_on) : fmtD(new Date(new Date(r.posted_at).getTime() + 9 * 36e5).toISOString()) + "（投稿日）", "　", car || "車両?"), n > 1 && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 800, color: "#fff", background: "#dc2626", borderRadius: 4, padding: "1px 6px" } }, n, "回目"), r.stop_sale === "する" && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 800, color: "#b91c1c", border: "1px solid #b91c1c", borderRadius: 4, padding: "0 6px" } }, "売り止め"), warn && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 700, color: "#b91c1c" } }, "⚠️ ", r.match_note || "予約と照合できません"), r.match_status === "推定" && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#a16207" } }, "（予約は推定）")), pub && (() => {
        const c = cases[r.id] || {};
        const done = btAccDone(cases[r.id]);
        const it = (k, v2) => /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, color: "#64748b" } }, k, " ", /* @__PURE__ */ React.createElement("b", { style: { color: "#1e293b" } }, v2));
        return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: done ? "#f0fdf4" : "#fffbeb", border: "1px solid " + (done ? "#bbf7d0" : "#fde68a"), borderRadius: 8, padding: "6px 8px", marginBottom: 8 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 900, color: done ? "#16a34a" : "#b45309" } }, done ? "✅ 対応完了" : "🟡 対応中"), it("担当", c.assignee || "未定"), it("修理", c.repair_status || "未着手"), it("保険・請求", c.insurance_status || "未確認"), it("修理費", c.repair_cost == null ? "未入力" : yen(c.repair_cost)), it("補償請求", c.claim_amount == null ? "—" : yen(c.claim_amount)));
      })(), !pub && (() => {
        const c = cases[r.id] || {};
        const done = btAccDone(cases[r.id]);
        const sel = { fontSize: 12, padding: "3px 4px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 700 };
        const busy = saving.indexOf(r.id) === 0;
        return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: done ? "#f0fdf4" : "#fffbeb", border: "1px solid " + (done ? "#bbf7d0" : "#fde68a"), borderRadius: 8, padding: "6px 8px", marginBottom: 8, opacity: busy ? 0.6 : 1 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 12, fontWeight: 900, color: done ? "#16a34a" : "#b45309" } }, done ? "✅ 対応完了" : "🟡 対応中"), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 12, color: "#64748b" } }, "担当 ", /* @__PURE__ */ React.createElement("select", { disabled: busy, value: c.assignee || "", onChange: (e) => setCase(r.id, "assignee", e.target.value || null), style: sel }, /* @__PURE__ */ React.createElement("option", { value: "" }, "未定"), [.../* @__PURE__ */ new Set([...(staff || []).map((x) => x.name), ...c.assignee ? [c.assignee] : []])].filter(Boolean).map((n2) => /* @__PURE__ */ React.createElement("option", { key: n2, value: n2 }, n2)))), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 12, color: "#64748b" } }, "修理 ", /* @__PURE__ */ React.createElement("select", { disabled: busy, value: c.repair_status || "未着手", onChange: (e) => setCase(r.id, "repair_status", e.target.value), style: sel }, BT_ACC_REPAIR.map((x) => /* @__PURE__ */ React.createElement("option", { key: x }, x)))), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 12, color: "#64748b" } }, "保険・請求 ", /* @__PURE__ */ React.createElement("select", { disabled: busy, value: c.insurance_status || "未確認", onChange: (e) => setCase(r.id, "insurance_status", e.target.value), style: sel }, BT_ACC_INS.map((x) => /* @__PURE__ */ React.createElement("option", { key: x }, x)))), [["repair_cost", "修理費", c.repair_status !== "修理しない"], ["claim_amount", "補償請求", false]].map(([f, lb, req]) => {
          const cur = c[f] == null ? null : c[f];
          return /* @__PURE__ */ React.createElement("label", { key: f, style: { fontSize: 12, color: "#64748b" } }, lb, " ", /* @__PURE__ */ React.createElement("input", { key: r.id + ":" + f + ":" + (cur == null ? "" : cur), readOnly: saving === r.id + f, inputMode: "numeric", placeholder: req ? "必須" : "", defaultValue: cur == null ? "" : Number(cur).toLocaleString(), onKeyDown: (e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }, onBlur: async (e) => {
            const el = e.target;
            const back = () => {
              el.value = cur == null ? "" : Number(cur).toLocaleString();
            };
            const t = el.value.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 65248)).replace(/[,，、\s円¥￥]/g, "");
            if (t !== "" && !/^[0-9]+$/.test(t)) {
              back();
              setCaseErr((x) => ({ ...x, [r.id]: lb + "は数字だけで入れてください（例 85000）" }));
              return;
            }
            const n2 = t === "" ? null : parseInt(t, 10);
            if (n2 === cur) {
              back();
              return;
            }
            if (n2 != null && !(n2 < 1e8)) {
              back();
              setCaseErr((x) => ({ ...x, [r.id]: lb + "が大きすぎます" }));
              return;
            }
            const ok = await setCase(r.id, f, n2);
            if (!ok) back();
          }, style: { ...sel, width: 96, textAlign: "right", border: "1px solid " + (req && cur == null ? "#ef4444" : "#cbd5e1") } }), " 円");
        }), caseErr[r.id] && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, fontWeight: 700, color: "#b91c1c", width: "100%" } }, caseErr[r.id]), c.updated_at && /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: "#94a3b8" } }, "更新 ", fmtD(new Date(new Date(c.updated_at).getTime() + 9 * 36e5).toISOString()), " ", String(c.updated_by || "").split("@")[0]));
      })(), !pub && /* @__PURE__ */ React.createElement(Row, { k: "予約番号", v: r.booking_raw || rv && rv.id }), !pub && /* @__PURE__ */ React.createElement(Row, { k: "お客様", v: r.match_status === "一致" && rv ? rv.name : rv ? /* @__PURE__ */ React.createElement("span", { style: { color: "#94a3b8" } }, "（車と予約が一致した時だけ表示）") : "" }), /* @__PURE__ */ React.createElement(Row, { k: "補償", v: pub ? r.insurance : rv && rv.insurance }), /* @__PURE__ */ React.createElement(Row, { k: "事故箇所", v: r.damage_part }), /* @__PURE__ */ React.createElement(Row, { k: "売り止め", v: r.stop_sale && r.stop_sale + "（記録のみ・ブロックは配車表で）" }), /* @__PURE__ */ React.createElement(Row, { k: "今後の対応", v: r.next_action }), /* @__PURE__ */ React.createElement(Row, { k: "写真", v: pub ? r.photos ? r.photos + "枚（APPで見られます）" : "なし" : /* @__PURE__ */ React.createElement(BtAccidentPhotos, { files: [...r.files || [], ...r._replies.flatMap((x) => x.files || [])] }) }), pub && r.replies > 0 && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 6, fontSize: 12, color: "#64748b" } }, "続報 ", r.replies, "件（本文はAPPで見られます）"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 12, marginTop: 6, fontSize: 12 } }, r._replies.length > 0 && /* @__PURE__ */ React.createElement("button", { onClick: () => setOpen((o) => ({ ...o, [r.slack_ts]: !o[r.slack_ts] })), style: { background: "none", border: "none", color: "#2563eb", padding: 0, fontWeight: 700 } }, "続報 ", r._replies.length, "件 ", open[r.slack_ts] ? "▲" : "▼"), r.permalink && /* @__PURE__ */ React.createElement("a", { href: r.permalink, target: "_blank", rel: "noopener", style: { color: "#2563eb" } }, "Slackで開く")), open[r.slack_ts] && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 6, borderTop: "1px dashed #e2e8f0", paddingTop: 6 } }, r._replies.map((x) => /* @__PURE__ */ React.createElement("div", { key: x.slack_ts, style: { fontSize: 12, color: "#334155", whiteSpace: "pre-wrap", marginBottom: 6 } }, /* @__PURE__ */ React.createElement("span", { style: { color: "#94a3b8" } }, fmtD(new Date(new Date(x.posted_at).getTime() + 9 * 36e5).toISOString())), " ", btAccClean(x.text_raw) || ((x.files || []).length ? "（写真 " + x.files.length + "枚）" : "")))));
    }));
  }));
}
