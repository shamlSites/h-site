"use strict";
/* خريطتي — خريطة مفاهيمية شخصية. كل شيء محلي في المتصفح. */
const TYPES = {
  ai:      { name: "ذكاء اصطناعي", em: "🧠" },
  account: { name: "حساب",         em: "👤" },
  project: { name: "مشروع",        em: "🛠️" },
  app:     { name: "موقع / تطبيق", em: "🌐" },
  image:   { name: "صور",          em: "🖼️" },
  idea:    { name: "فكرة",         em: "💡" },
};
const TYPE_DEF = JSON.parse(JSON.stringify(TYPES));
const isCustom = (k) => /^c_[a-z0-9]{1,10}$/.test(k), okColor = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
function applyTypes() {
  Object.keys(TYPES).forEach((k) => { if (isCustom(k)) delete TYPES[k]; });
  Object.keys(TYPE_DEF).forEach((k) => { const o = (S.types || {})[k] || {}; TYPES[k].name = o.name || TYPE_DEF[k].name; TYPES[k].em = o.em || TYPE_DEF[k].em; });
  Object.keys(S.types || {}).filter(isCustom).forEach((k) => { const o = S.types[k]; TYPES[k] = { name: o.name || "تصنيف", em: o.em || "🏷️" }; document.documentElement.style.setProperty("--t-" + k, okColor(o.color) ? o.color : "#8f9ab0"); });
}
const KEY = "khareeta-v1";
const NW = 190, SNAP = 20, MAXN = 400;
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);

let S = { nodes: [], edges: [], accounts: [], types: {}, tasks: [], items: [], itemsOff: false, t: 0, view: { x: 0, y: 0, k: 1 }, theme: "dark" };
let sel = null;               // {kind:"node"|"edge", id}
let off = new Set();          // أنواع مخفية بالفلتر
let query = "";
let undoStack = [], last = "";
let storageWarned = false;

/* ---------- التخزين ---------- */
const snap = () => JSON.stringify({ nodes: S.nodes, edges: S.edges, accounts: S.accounts, types: S.types, tasks: S.tasks, items: S.items });
function persist() {} // لا شيء يُحفظ في المتصفح؛ الحفظ على الحساب فقط
const legacy = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && Array.isArray(d.nodes) && d.nodes.length ? d : null; } catch (e) { return null; } };
function clean(d) {
  const aids = new Set(), accounts = [];
  (d.accounts || []).slice(0, 80).forEach((a) => { if (!a || typeof a.id !== "string" || aids.has(a.id)) return; aids.add(a.id); accounts.push({ id: a.id.slice(0, 20), name: String(a.name || "").slice(0, 40) }); });
  const types = {};
  Object.keys(d.types || {}).slice(0, 40).forEach((k) => { const o = d.types[k]; if (!(TYPE_DEF[k] || isCustom(k)) || !o || typeof o !== "object") return; types[k] = { name: String(o.name || "").slice(0, 24), em: String(o.em || "").slice(0, 4) }; if (isCustom(k)) types[k].color = okColor(o.color) ? o.color : "#8f9ab0"; });
  const tOk = (t) => !!(TYPE_DEF[t] || (isCustom(t) && types[t]));
  const ids = new Set(), nodes = [];
  (d.nodes || []).slice(0, MAXN).forEach((n) => {
    if (!n || typeof n.id !== "string" || ids.has(n.id)) return;
    ids.add(n.id);
    nodes.push({ id: n.id.slice(0, 20), x: +n.x || 0, y: +n.y || 0, title: String(n.title || "").slice(0, 80), type: tOk(n.type) ? n.type : "idea",
      account: aids.has(n.account) ? n.account : "", emoji: String(n.emoji || "").slice(0, 4), url: String(n.url || "").slice(0, 300), note: String(n.note || "").slice(0, 600), collapsed: !!n.collapsed, tags: [...new Set((Array.isArray(n.tags) ? n.tags : []).filter((k) => typeof k === "string" && tOk(k) && k !== (tOk(n.type) ? n.type : "idea")))].slice(0, 6), tasks: (Array.isArray(n.tasks) ? n.tasks : []).slice(0, 30).map((t) => ({ t: String((t && t.t) || "").slice(0, 100), d: !!(t && t.d), p: [1, 2, 3].includes(+(t && t.p)) ? +t.p : 1 })).filter((t) => t.t) });
  });
  const seen = new Set(), edges = [];
  (d.edges || []).slice(0, MAXN * 3).forEach((e) => {
    if (!e || !ids.has(e.a) || !ids.has(e.b) || e.a === e.b) return;
    const k = e.a + ">" + e.b; if (seen.has(k)) return; seen.add(k);
    edges.push({ id: String(e.id || uid()).slice(0, 20), a: e.a, b: e.b, p: e.p === e.b ? e.b : e.a, label: String(e.label || "").slice(0, 40), dash: !!e.dash, straight: !!e.straight, path: Array.isArray(e.path) && e.path.length ? e.path.slice(0, 14).map((p) => [Math.max(-1e5, Math.min(1e5, +(p && p[0]) || 0)), Math.max(-1e5, Math.min(1e5, +(p && p[1]) || 0))]) : null, w: [1, 2, 3, 5].includes(+e.w) ? +e.w : 2, account: aids.has(e.account) ? e.account : "" });
  });
  const v = d.view || {};
  return { items: cleanItems(d.items), itemsOff: !!d.itemsOff, nodes, edges, accounts, types, tasks: (Array.isArray(d.tasks) ? d.tasks : []).slice(0, 60).map((t) => ({ t: String((t && t.t) || "").slice(0, 100), d: !!(t && t.d), p: [1, 2, 3].includes(+(t && t.p)) ? +t.p : 1 })).filter((t) => t.t), t: +d.t || 0, view: { x: +v.x || 0, y: +v.y || 0, k: Math.min(3, Math.max(0.15, +v.k || 1)) }, theme: d.theme === "light" ? "light" : "dark" };
}
function commit() {
  const now = snap();
  if (now !== last) { undoStack.push(last); if (undoStack.length > 40) undoStack.shift(); last = now; touch(); }
  persist(); $("#undo").disabled = !undoStack.length;
}
function undo() {
  if (!undoStack.length) return;
  const prev = JSON.parse(undoStack.pop() || '{"nodes":[],"edges":[]}');
  S.nodes = prev.nodes || []; S.edges = prev.edges || []; S.accounts = prev.accounts || []; S.types = prev.types || {}; S.tasks = prev.tasks || []; S.items = prev.items || []; applyTypes(); renderChips(); last = snap();
  if (sel && !find(sel)) sel = null;
  touch(); persist(); renderAll(); sideBadge(); $("#undo").disabled = !undoStack.length;
}
let ct; const commitSoon = () => { clearTimeout(ct); ct = setTimeout(commit, 600); };

/* ---------- أدوات ---------- */
const nodeById = (id) => S.nodes.find((n) => n.id === id);
const find = (s) => (s.kind === "node" ? nodeById(s.id) : s.kind === "item" ? S.items.find((i) => i.id === s.id) : S.edges.find((e) => e.id === s.id));
const nel = (id) => document.getElementById("n-" + id);
function safeUrl(u) {
  u = (u || "").trim(); if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch (e) { return ""; }
}
const host = (u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch (e) { return u; } };
let tt; function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 2600); }
const color = (t) => `var(--t-${t})`;
const par = (e) => e.p || e.a, chi = (e) => (par(e) === e.a ? e.b : e.a);
const accName = (id) => { const a = S.accounts.find((x) => x.id === id); return a ? a.name : ""; };

/* ---------- الفروع المطوية ---------- */
function hiddenSet() {
  const hid = new Set(), kids = {};
  S.edges.forEach((e) => (kids[par(e)] = kids[par(e)] || []).push(chi(e)));
  S.nodes.filter((n) => n.collapsed).forEach((r) => {
    const q = [...(kids[r.id] || [])], vis = new Set([r.id]);
    while (q.length) { const c = q.pop(); if (vis.has(c)) continue; vis.add(c); hid.add(c); (kids[c] || []).forEach((x) => q.push(x)); }
  });
  return hid;
}

/* ---------- الرسم ---------- */
function applyView() {
  const { x, y, k } = S.view;
  $("#world").style.transform = `translate(${x}px,${y}px) scale(${k})`; $("#world").style.setProperty("--ik", 1 / k);
  const b = $("#board").style, g = k < 0.5 ? 100 * k : SNAP * k;
  b.setProperty("--g", g + "px"); b.setProperty("--G", 100 * k + "px");
  b.setProperty("--bx", x + "px"); b.setProperty("--by", y + "px");
}
function renderChips() {
  const c = $("#chips"); c.innerHTML = "";
  Object.entries(TYPES).forEach(([k, v]) => {
    const b = document.createElement("button"); b.className = "chip" + (off.has(k) ? " off" : "");
    b.style.setProperty("--c", color(k)); b.innerHTML = `<i></i>${esc(v.name)}`;
    b.onclick = () => { off.has(k) ? off.delete(k) : off.add(k); renderChips(); updateDim(); };
    c.appendChild(b);
  });
}
const PCOL = { 1: "#ff5d6c", 2: "#f2c14e", 3: "#5ec27a" }, PNAME = { 1: "مهمة", 2: "يمكن تأجيلها", 3: "كماليات" };
const tagsOf = (n) => [n.type, ...(n.tags || [])].filter((k) => TYPES[k]);
const allOff = (n) => tagsOf(n).every((k) => off.has(k));
const tysHtml = (n) => tagsOf(n).map((k) => `<span class="ty" style="--c:${color(k)}">${esc(TYPES[k].name)}</span>`).join("");
const openTasks = (n) => (n.tasks || []).filter((t) => !t.d).length;
const minP = (a) => a.filter((t) => !t.d).reduce((m, t) => Math.min(m, t.p || 1), 9);
const taskDot = (attr, p) => `<button type="button" class="pr p${p || 1}" ${attr} title="${PNAME[p || 1]} (اضغط للتغيير)" aria-label="الأولوية: ${PNAME[p || 1]}"></button>`;
function renderNodes() {
  const hid = hiddenSet(), wrap = $("#nodes"); wrap.innerHTML = "";
  const hp = {}, ht = {}, count = {}, hasKid = new Set(S.edges.map(par)); // عدد الفروع المخفية لكل جذر
  if (S.nodes.some((n) => n.collapsed)) {
    const kids = {}; S.edges.forEach((e) => (kids[par(e)] = kids[par(e)] || []).push(chi(e)));
    S.nodes.filter((n) => n.collapsed).forEach((r) => {
      const q = [...(kids[r.id] || [])], vis = new Set([r.id]); let c = 0;
      while (q.length) { const x = q.pop(); if (vis.has(x)) continue; vis.add(x); c++; (kids[x] || []).forEach((y) => q.push(y)); }
      count[r.id] = c; const hs = [...vis].filter((i) => i !== r.id).map((i) => nodeById(i)).filter(Boolean); ht[r.id] = hs.reduce((a, x) => a + openTasks(x), 0); hp[r.id] = hs.reduce((m, x) => Math.min(m, minP(x.tasks || [])), 9);
    });
  }
  S.nodes.forEach((n) => {
    if (hid.has(n.id)) return;
    const el = document.createElement("div"); el.className = "node" + (accName(n.account) ? " has-acc" : ""); el.id = "n-" + n.id; el.dataset.id = n.id;
    el.style.cssText = `left:${n.x}px;top:${n.y}px;--c:${color(n.type)}`;
    const url = safeUrl(n.url);
    el.innerHTML = `<div class="tt"><span class="em">${esc(n.emoji || TYPES[n.type].em)}</span><span>${esc(n.title || "بدون اسم")}</span></div>
      <div class="tys">${tysHtml(n)}</div>
      ${n.note ? `<div class="nt">${esc(n.note)}</div>` : ""}
      ${url ? `<a class="lk" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(host(url))}</a>` : ""}
      ${hasKid.has(n.id) ? `<button class="fold${n.collapsed ? " on" : ""}" type="button" title="${n.collapsed ? "إظهار الفروع" : "إخفاء الفروع"}" aria-label="${n.collapsed ? "إظهار الفروع" : "إخفاء الفروع"}">${n.collapsed ? "+" + (count[n.id] || "") : "−"}</button>` : ""}
      ${openTasks(n) + (ht[n.id] || 0) ? `<span class="todo p${Math.min(minP(n.tasks || []), hp[n.id] || 9)}${ht[n.id] ? " in" : ""}" title="${ht[n.id] ? "تشمل مهام داخل الفروع المطوية" : "مهام غير مكتملة"}">${openTasks(n) + (ht[n.id] || 0)}</span>` : ""}
      ${accName(n.account) ? `<span class="acc" title="الحساب">${esc(accName(n.account))}</span>` : ""}
      <div class="dot" title="اسحب لربطها بعقدة أخرى"></div>`;
    wrap.appendChild(el);
  });
  drawEdges(); updateDim();
}
function rect(id) { const el = nel(id), n = nodeById(id); if (!el || !n) return null; return { x: n.x, y: n.y, w: NW, h: el.offsetHeight }; }
function anchors(A, B) {
  const ac = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, bc = { x: B.x + B.w / 2, y: B.y + B.h / 2 };
  const dx = bc.x - ac.x, dy = bc.y - ac.y;
  const gapX = dx > 0 ? B.x - (A.x + A.w) : A.x - (B.x + B.w), gapY = dy > 0 ? B.y - (A.y + A.h) : A.y - (B.y + B.h);
  let vertical = Math.abs(dy) > Math.abs(dx) * 0.55 + (A.h + B.h) / 4;
  if (vertical && gapY < 24 && gapX > 0) vertical = false;   // متداخلان رأسيًا: نربط من الجنب
  if (!vertical && gapX < 24 && gapY > 0) vertical = true;   // متداخلان أفقيًا: نربط من فوق/تحت
  let p1, p2, c1, c2;
  if (vertical) {
    const down = dy > 0; p1 = { x: ac.x, y: down ? A.y + A.h : A.y }; p2 = { x: bc.x, y: down ? B.y : B.y + B.h };
    const o = Math.min(120, Math.max(24, Math.max(gapY, 0) / 2)); c1 = { x: p1.x, y: p1.y + (down ? o : -o) }; c2 = { x: p2.x, y: p2.y + (down ? -o : o) };
  } else {
    const right = dx > 0; p1 = { x: right ? A.x + A.w : A.x, y: ac.y }; p2 = { x: right ? B.x : B.x + B.w, y: bc.y };
    const o = Math.min(120, Math.max(24, Math.max(gapX, 0) / 2)); c1 = { x: p1.x + (right ? o : -o), y: p1.y }; c2 = { x: p2.x + (right ? -o : o), y: p2.y };
  }
  return [p1, c1, c2, p2];
}
const bez = (p, t) => { const u = 1 - t; return { x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x, y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y }; };
function edgeText(e, m) {
  const ac = accName(e.account);
  if (!e.label && !ac) return "";
  if (e.label && ac) return `<text x="${m.x}" y="${m.y - 2}">${esc(e.label)}</text><text class="ac" x="${m.x}" y="${m.y + 15}">${esc(ac)}</text>`;
  return `<text class="${ac && !e.label ? "ac" : ""}" x="${m.x}" y="${m.y + 4}">${esc(e.label || ac)}</text>`;
}
function borderPt(R, x, y) {
  const cx = R.x + R.w / 2, cy = R.y + R.h / 2, dx = x - cx, dy = y - cy; if (!dx && !dy) return { x: cx, y: cy };
  const t = Math.min(dx ? R.w / 2 / Math.abs(dx) : 1e9, dy ? R.h / 2 / Math.abs(dy) : 1e9); return t >= 1 ? { x: cx, y: cy } : { x: cx + dx * t, y: cy + dy * t };
}
function pathPts(e, A, B) { const w = e.path, s0 = borderPt(A, w[0][0], w[0][1]), t0 = borderPt(B, w[w.length - 1][0], w[w.length - 1][1]); return [[s0.x, s0.y], ...w, [t0.x, t0.y]]; }
function polyMid(q) {
  let L = 0; for (let n = 1; n < q.length; n++) L += Math.hypot(q[n][0] - q[n - 1][0], q[n][1] - q[n - 1][1]);
  let h = L / 2; for (let n = 1; n < q.length; n++) { const sg = Math.hypot(q[n][0] - q[n - 1][0], q[n][1] - q[n - 1][1]); if (h <= sg && sg) return { x: q[n - 1][0] + (q[n][0] - q[n - 1][0]) * (h / sg), y: q[n - 1][1] + (q[n][1] - q[n - 1][1]) * (h / sg) }; h -= sg; }
  return { x: q[0][0], y: q[0][1] };
}
function edgeGeom(e, A, B) {
  if (e.path && e.path.length) { const q = pathPts(e, A, B), l = q[q.length - 1], pv = q[q.length - 2]; return { d: smooth(q), end: { x: l[0], y: l[1] }, ang: Math.atan2(l[1] - pv[1], l[0] - pv[0]), m: polyMid(q) }; }
  const p = anchors(A, B);
  if (e.straight) { p[1] = { x: p[0].x + (p[3].x - p[0].x) / 3, y: p[0].y + (p[3].y - p[0].y) / 3 }; p[2] = { x: p[0].x + (p[3].x - p[0].x) * 2 / 3, y: p[0].y + (p[3].y - p[0].y) * 2 / 3 }; }
  const a = bez(p, 0.97), d = e.straight ? `M${p[0].x},${p[0].y} L${p[3].x},${p[3].y}` : `M${p[0].x},${p[0].y} C${p[1].x},${p[1].y} ${p[2].x},${p[2].y} ${p[3].x},${p[3].y}`;
  return { d, end: p[3], ang: Math.atan2(p[3].y - a.y, p[3].x - a.x), m: bez(p, 0.5), p };
}
function drawEdges() {
  const svg = $("#edges"); let h = "";
  S.edges.forEach((e) => {
    const A = rect(e.a), B = rect(e.b); if (!A || !B) return;
    const G = edgeGeom(e, A, B), d = G.d, s = 10, ang = G.ang, m = G.m;
    const ar = `M${G.end.x},${G.end.y} L${G.end.x - s * Math.cos(ang - 0.45)},${G.end.y - s * Math.sin(ang - 0.45)} L${G.end.x - s * Math.cos(ang + 0.45)},${G.end.y - s * Math.sin(ang + 0.45)}Z`;
    const ec = `var(--t-${(nodeById(e.a) || {}).type || "idea"})`;
    h += `<g data-e="${e.id}" data-c="${ec}" class="${sel && sel.kind === "edge" && sel.id === e.id ? "sel" : ""}"><path class="vis" style="stroke:${ec};stroke-width:${e.w || 2}px;${e.dash ? "stroke-dasharray:" + (6 + (e.w || 2) * 2) + " " + (5 + (e.w || 2) * 2) : ""}" d="${d}"/><path d="${ar}" class="vis ah"/><path class="hit" d="${d}"/>${edgeText(e, m)}</g>`;
  });
  svg.innerHTML = h;
  svg.querySelectorAll("g").forEach((g) => { const ah = g.querySelector(".ah"); if (ah) { ah.style.fill = g.classList.contains("sel") ? "var(--acc)" : g.dataset.c; ah.style.stroke = "none"; } });
  svg.querySelectorAll("path.hit").forEach((p) => (p.style.pointerEvents = "stroke"));
}
function updateDim() {
  const q = query.trim().toLowerCase(), nb = new Set(), ne = new Set();
  if (sel && sel.kind === "node") {
    nb.add(sel.id); S.edges.forEach((e) => { if (e.a === sel.id || e.b === sel.id) { nb.add(e.a); nb.add(e.b); ne.add(e.id); } });
  } else if (sel && sel.kind === "edge") {
    const e = S.edges.find((x) => x.id === sel.id); if (e) { nb.add(e.a); nb.add(e.b); ne.add(e.id); }
  }
  S.nodes.forEach((n) => {
    const el = nel(n.id); if (!el) return;
    const text = (n.title + " " + n.note + " " + n.url + " " + tagsOf(n).map((k) => TYPES[k].name).join(" ") + " " + accName(n.account)).toLowerCase();
    const match = q && text.includes(q);
    let dim = allOff(n) || (q && !match) || (sel && sel.kind !== "item" && !q && !nb.has(n.id));
    el.classList.toggle("dim", !!dim); el.classList.toggle("hit", !!match && !allOff(n));
    el.classList.toggle("sel", !!(sel && sel.kind === "node" && sel.id === n.id));
  });
  document.querySelectorAll("#edges g").forEach((g) => {
    const id = g.dataset.e, e = S.edges.find((x) => x.id === id); if (!e) return;
    const na = nodeById(e.a), nb2 = nodeById(e.b), txt = (n) => (n.title + " " + n.note + " " + n.url + " " + tagsOf(n).map((k) => TYPES[k].name).join(" ") + " " + accName(n.account)).toLowerCase();
    const dimmed = allOff(na) || allOff(nb2) || (q && !(txt(na).includes(q) && txt(nb2).includes(q))) || (sel && sel.kind !== "item" && !q && !ne.has(id));
    g.classList.toggle("dim", !!dimmed);
    g.classList.toggle("sel", !!(sel && sel.kind === "edge" && sel.id === id));
  });
  $("#hint").hidden = S.nodes.length > 0;
}
function setTheme() { document.documentElement.dataset.theme = S.theme; const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = S.theme === "dark" ? "#14171f" : "#f4f2ec"; }
function renderAll() { renderChips(); renderNodes(); applyView(); renderPanel(); setTheme(); renderItems(); }

/* ---------- اللوحة الجانبية ---------- */
function renderPanel() {
  const p = $("#panel");
  if (!sel || !find(sel)) { p.hidden = true; p.innerHTML = ""; return; }
  p.hidden = false;
  if (sel.kind === "item") return itemPanel(p, find(sel));
  if (sel.kind === "node") {
    const n = nodeById(sel.id), hasKids = S.edges.some((e) => par(e) === n.id);
    p.innerHTML = `<h3>عقدة <button class="x" id="px" aria-label="إغلاق">×</button></h3>
      <div><label for="f-t">الاسم</label><input id="f-t" maxlength="80" value="${esc(n.title)}"></div>
      <div class="row"><div><label for="f-e">رمز</label><input id="f-e" maxlength="4" value="${esc(n.emoji)}" placeholder="${esc(TYPES[n.type].em)}"></div>
        <div><label for="f-y">النوع</label><select id="f-y">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === n.type ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select></div></div>
      <div><label>تصنيفات إضافية</label><div class="xt" id="f-xt"></div></div>
      <div><label for="f-a">الحساب المستخدم</label>${accSelect(n.account, "f-a")}</div>
      <div><label for="f-u">الرابط (اختياري)</label><input id="f-u" dir="ltr" maxlength="300" value="${esc(n.url)}" placeholder="example.com"></div>
      <div><label for="f-n">ملاحظة</label><textarea id="f-n" maxlength="600" placeholder="لا تكتب كلمات مرور أو مفاتيح هنا">${esc(n.note)}</textarea></div>
      <div><label>مهام غير مكتملة</label><div id="tk"></div></div>
      <div class="acts">${hasKids ? `<button class="btn" id="f-c">${n.collapsed ? "فتح الفروع" : "طيّ الفروع"}</button>` : ""}<button class="btn" id="f-d">نسخ</button><button class="btn danger" id="f-x">حذف</button></div>`;
    const bind = (id, key, after) => { const el = $(id); el.addEventListener("input", () => { n[key] = el.value; after && after(); commitSoon(); }); el.addEventListener("change", () => { commit(); }); };
    bind("#f-t", "title", refreshNode); bind("#f-e", "emoji", refreshNode); bind("#f-u", "url", refreshNode); bind("#f-n", "note", refreshNode);
    wireAcc("#f-a", (v) => { n.account = v; commit(); renderNodes(); });
    drawTasks(n);
    const drawXt = () => { $("#f-xt").innerHTML = Object.keys(TYPES).filter((k) => k !== n.type).map((k) => `<button type="button" class="xc${(n.tags || []).includes(k) ? " on" : ""}" data-k="${k}" style="--c:${color(k)}">${esc(TYPES[k].name)}</button>`).join(""); $$("#f-xt .xc").forEach((b) => (b.onclick = () => { n.tags = n.tags || []; const k = b.dataset.k, i = n.tags.indexOf(k); if (i >= 0) n.tags.splice(i, 1); else n.tags.push(k); commit(); renderNodes(); drawXt(); })); };
    drawXt();
    $("#f-y").onchange = (e) => { n.type = e.target.value; n.tags = (n.tags || []).filter((k) => k !== n.type); drawXt(); refreshNode(); commit(); $("#f-e").placeholder = TYPES[n.type].em; };
    if (hasKids) $("#f-c").onclick = () => { n.collapsed = !n.collapsed; commit(); renderNodes(); renderPanel(); };
    $("#f-d").onclick = () => { if (S.nodes.length >= MAXN) return toast("وصلت للحد الأقصى"); const c = { ...n, id: uid(), x: n.x + 40, y: n.y + 40, collapsed: false, tasks: (n.tasks || []).map((t) => ({ ...t })) }; S.nodes.push(c); sel = { kind: "node", id: c.id }; commit(); renderNodes(); renderPanel(); };
    $("#f-x").onclick = delSel;
  } else {
    const e = S.edges.find((x) => x.id === sel.id), A = nodeById(e.a), B = nodeById(e.b);
    p.innerHTML = `<h3>رابط <button class="x" id="px" aria-label="إغلاق">×</button></h3>
      <div class="note" style="font-size:13px;color:var(--mut)">${esc(A.title || "…")} ← ${esc(B.title || "…")}</div>
      <div><label for="f-a">الحساب المستخدم في هذا الربط</label>${accSelect(e.account, "f-a")}</div>
      <div><label for="f-l">اسم الرابط (اختياري)</label><input id="f-l" maxlength="40" value="${esc(e.label)}" placeholder="مثال: بناء، نشر، يستخدم"></div>
      <div class="acts"><button class="btn" id="f-ds">${e.dash ? "خط متصل" : "خط متقطع"}</button><button class="btn" id="f-st">${e.straight ? "منحني" : "مستقيم"}</button><button class="btn" id="f-w">السماكة: ${e.w || 2}</button></div>
      <div class="acts"><button class="btn" id="f-dr">✎ ارسم المسار بنفسي</button>${e.path ? '<button class="btn" id="f-auto">تلقائي</button>' : ""}</div>
      <div class="acts"><button class="btn" id="f-i">＋ مربع في المنتصف</button><button class="btn" id="f-r">عكس الاتجاه</button><button class="btn danger" id="f-x">حذف</button></div>`;
    $("#f-l").addEventListener("input", (ev) => { e.label = ev.target.value; drawEdges(); updateDim(); commitSoon(); });
    $("#f-l").addEventListener("change", commit);
    wireAcc("#f-a", (v) => { e.account = v; commit(); drawEdges(); updateDim(); });
    $("#f-dr").onclick = () => { $("#panel").hidden = true; setEdgeDraw(e.id); };
    const au = $("#f-auto"); if (au) au.onclick = () => { e.path = null; commit(); drawEdges(); renderPanel(); renderHandles(); };
    $("#f-ds").onclick = () => { e.dash = !e.dash; commit(); drawEdges(); renderPanel(); };
    $("#f-st").onclick = () => { e.straight = !e.straight; commit(); drawEdges(); renderPanel(); };
    $("#f-w").onclick = () => { const o = [1, 2, 3, 5]; e.w = o[(o.indexOf(e.w || 2) + 1) % o.length]; commit(); drawEdges(); renderPanel(); };
    $("#f-i").onclick = () => {
      const A2 = rect(e.a), B2 = rect(e.b); if (!A2 || !B2) return;
      const n = addNode((A2.x + A2.w / 2 + B2.x + B2.w / 2) / 2, (A2.y + A2.h / 2 + B2.y + B2.h / 2) / 2 + 40, (nodeById(par(e)) || {}).type);
      if (!n) return;
      const fromA = par(e) === e.a, oldB = e.b; e.path = null;
      e.b = n.id; e.p = fromA ? e.a : n.id;
      S.edges.push({ id: uid(), a: n.id, b: oldB, p: fromA ? n.id : oldB, label: "", account: "" });
      commit(); renderNodes(); select({ kind: "node", id: n.id }); setTimeout(() => { const t = $("#f-t"); t && t.focus(); }, 30);
    };
    $("#f-r").onclick = () => { const t = e.a; e.a = e.b; e.b = t; if (e.path) e.path = e.path.slice().reverse(); commit(); renderNodes(); renderPanel(); };
    $("#f-x").onclick = delSel;
  }
  $("#px").onclick = () => select(null);
}
function dlg(html) { const d = $("#dlg"); $("#dbox").innerHTML = html; d.hidden = false; d.onclick = (e) => { if (e.target === d) d.hidden = true; }; return d; }
function openAccounts() {
  const draw = () => {
    dlg(`<h3>إدارة الحسابات</h3><p class="note">أضف حساباتك هنا مرة واحدة، ثم اخترها لكل بطاقة أو ربط.</p>
      <div class="rows">${S.accounts.map((a) => `<div class="row"><input data-id="${esc(a.id)}" value="${esc(a.name)}" maxlength="40" aria-label="اسم الحساب"><button class="btn" data-del="${esc(a.id)}" title="حذف">✕</button></div>`).join("") || '<p class="note">لا توجد حسابات بعد.</p>'}</div>
      <div class="row"><input id="acNew" placeholder="حساب جديد (مثال: بريدي الشخصي)" maxlength="40"><button class="btn pri" id="acAdd">إضافة</button></div>
      <div class="row end"><button class="btn" id="dClose">تم</button></div>`);
    const add = () => { const v = $("#acNew").value.trim(); if (!v) return; S.accounts.push({ id: uid(), name: v }); commit(); renderNodes(); renderPanel(); draw(); $("#acNew").focus(); };
    $("#acAdd").onclick = add; $("#acNew").onkeydown = (e) => { if (e.key === "Enter") add(); };
    $("#dClose").onclick = () => ($("#dlg").hidden = true);
    $$("#dbox [data-id]").forEach((i) => (i.onchange = () => { const a = S.accounts.find((x) => x.id === i.dataset.id); if (a) { a.name = i.value.trim().slice(0, 40); commit(); renderNodes(); renderPanel(); } }));
    $$("#dbox [data-del]").forEach((b) => (b.onclick = () => {
      const id = b.dataset.del, used = S.nodes.filter((n) => n.account === id).length + S.edges.filter((e) => e.account === id).length;
      if (used && !confirm("هذا الحساب مستخدم في " + used + " عنصر. سيُزال منها. متابعة؟")) return;
      S.accounts = S.accounts.filter((x) => x.id !== id); S.nodes.forEach((n) => { if (n.account === id) n.account = ""; }); S.edges.forEach((e) => { if (e.account === id) e.account = ""; });
      commit(); renderNodes(); renderPanel(); draw();
    }));
  };
  draw();
}
function openTypes() {
  const draw = () => {
    const cs = Object.keys(S.types || {}).filter(isCustom);
    dlg(`<h3>التصنيفات</h3><p class="note">غيّر اسم كل تصنيف ورمزه، أو أضف تصنيفات جديدة بلونك.</p>
      <div class="rows">${Object.keys(TYPE_DEF).map((k) => `<div class="row"><input class="em" data-k="${k}" data-f="em" value="${esc(TYPES[k].em)}" maxlength="4" aria-label="الرمز"><input data-k="${k}" data-f="name" value="${esc(TYPES[k].name)}" maxlength="24" aria-label="الاسم"></div>`).join("")}
      ${cs.map((k) => `<div class="row"><input class="em" data-k="${k}" data-f="em" value="${esc(S.types[k].em || "")}" maxlength="4" aria-label="الرمز"><input data-k="${k}" data-f="name" value="${esc(S.types[k].name || "")}" maxlength="24" aria-label="الاسم"><input type="color" class="clr" data-k="${k}" data-f="color" value="${okColor(S.types[k].color) ? S.types[k].color : "#8f9ab0"}" aria-label="اللون"><button class="btn" data-del="${k}" title="حذف">✕</button></div>`).join("")}</div>
      <div class="row end"><button class="btn" id="tAdd">＋ تصنيف جديد</button><button class="btn" id="tReset">استعادة الأسماء</button><button class="btn pri" id="dClose">تم</button></div>`);
    const after = () => { applyTypes(); commit(); renderChips(); renderNodes(); renderPanel(); };
    $("#dClose").onclick = () => ($("#dlg").hidden = true);
    $("#tReset").onclick = () => { const keep = {}; cs.forEach((k) => (keep[k] = S.types[k])); S.types = keep; after(); draw(); };
    $("#tAdd").onclick = () => {
      if (cs.length >= 20) return toast("وصلت للحد الأقصى");
      const pal = ["#e5736b", "#5ec2b7", "#c58af9", "#f2c14e", "#6cb2ff", "#9be15d", "#ff8fc0", "#8fd3e8"], k = "c_" + uid().replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8);
      S.types[k] = { name: "تصنيف جديد", em: "🏷️", color: pal[cs.length % pal.length] }; after(); draw();
    };
    $$("#dbox [data-k]").forEach((i) => (i.onchange = () => {
      const k = i.dataset.k; S.types[k] = S.types[k] || {}; S.types[k][i.dataset.f] = i.value.trim(); after();
    }));
    $$("#dbox [data-del]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.del, used = S.nodes.filter((n) => n.type === k).length;
      if (used && !confirm("هذا التصنيف مستخدم في " + used + " عقدة وستتحول إلى «فكرة». متابعة؟")) return;
      S.nodes.forEach((n) => { if (n.type === k) n.type = "idea"; n.tags = (n.tags || []).filter((x) => x !== k); }); delete S.types[k]; off.delete(k); after(); draw();
    }));
  };
  draw();
}
let newP = 1;
function drawTasks(n) {
  n.tasks = n.tasks || []; const box = $("#tk");
  box.innerHTML = n.tasks.map((t, i) => `<div class="tk${t.d ? " done" : ""}"><input type="checkbox" data-i="${i}" ${t.d ? "checked" : ""} aria-label="منجزة">${taskDot(`data-pi="${i}"`, t.p)}<input class="tx" data-t="${i}" maxlength="100" value="${esc(t.t)}"><button class="x" data-r="${i}" aria-label="حذف المهمة">×</button></div>`).join("") +
    `<div class="tk">${taskDot('id="tkP"', newP)}<input class="tx" id="tkNew" maxlength="100" placeholder="مهمة جديدة ثم Enter"></div>`;
  const sync = () => { commit(); renderNodes(); };
  $$("#tk [data-i]").forEach((c) => (c.onchange = () => { n.tasks[+c.dataset.i].d = c.checked; sync(); drawTasks(n); }));
  $$("#tk [data-t]").forEach((c) => (c.onchange = () => { const v = c.value.trim(); if (v) n.tasks[+c.dataset.t].t = v; else n.tasks.splice(+c.dataset.t, 1); sync(); drawTasks(n); }));
  $$("#tk [data-r]").forEach((c) => (c.onclick = () => { n.tasks.splice(+c.dataset.r, 1); sync(); drawTasks(n); }));
  $$("#tk [data-pi]").forEach((c) => (c.onclick = () => { const t = n.tasks[+c.dataset.pi]; t.p = (t.p || 1) % 3 + 1; sync(); drawTasks(n); }));
  $("#tkP").onclick = () => { const v = $("#tkNew").value; newP = newP % 3 + 1; drawTasks(n); $("#tkNew").value = v; $("#tkNew").focus(); };
  $("#tkNew").onkeydown = (e) => { if (e.key !== "Enter") return; const v = e.target.value.trim(); if (!v) return; if (n.tasks.length >= 30) return toast("وصلت للحد الأقصى"); n.tasks.push({ t: v, d: false, p: newP }); sync(); drawTasks(n); $("#tkNew").focus(); };
}

/* ---------- المهام الجانبية ---------- */
$("#side").onclick = () => openSide();
function sideBadge() { const n = S.tasks.filter((t) => !t.d).length, b = $("#side"); if (!b) return; b.dataset.n = n || ""; b.dataset.p = n ? minP(S.tasks) : ""; b.setAttribute("aria-label", "المهام الجانبية" + (n ? " (" + n + ")" : "")); }
function openSide() {
  const draw = () => {
    dlg(`<h3>المهام الجانبية</h3><p class="note">مهام عامة غير مرتبطة بعقدة معينة.</p>
      <div class="rows">${S.tasks.map((t, i) => `<div class="tk${t.d ? " done" : ""}"><input type="checkbox" data-i="${i}" ${t.d ? "checked" : ""} aria-label="منجزة">${taskDot(`data-pi="${i}"`, t.p)}<input class="tx" data-t="${i}" maxlength="100" value="${esc(t.t)}"><button class="x" data-r="${i}" aria-label="حذف المهمة">×</button></div>`).join("") || '<p class="note">لا توجد مهام.</p>'}</div>
      <div class="row">${taskDot('id="stP"', newP)}<input id="stNew" placeholder="مهمة جديدة ثم Enter" maxlength="100"><button class="btn pri" id="stAdd">إضافة</button></div>
      <div class="row end">${S.tasks.some((t) => t.d) ? '<button class="btn" id="stClr">حذف المنجز</button>' : ""}<button class="btn" id="dClose">تم</button></div>`);
    const sync = () => { commit(); sideBadge(); };
    const add = () => { const v = $("#stNew").value.trim(); if (!v) return; if (S.tasks.length >= 60) return toast("وصلت للحد الأقصى"); S.tasks.push({ t: v, d: false, p: newP }); sync(); draw(); $("#stNew").focus(); };
    $("#stAdd").onclick = add; $("#stNew").onkeydown = (e) => { if (e.key === "Enter") add(); };
    $("#dClose").onclick = () => ($("#dlg").hidden = true);
    const clr = $("#stClr"); if (clr) clr.onclick = () => { S.tasks = S.tasks.filter((t) => !t.d); sync(); draw(); };
    $$("#dbox [data-i]").forEach((c) => (c.onchange = () => { S.tasks[+c.dataset.i].d = c.checked; sync(); draw(); }));
    $$("#dbox [data-t]").forEach((c) => (c.onchange = () => { const v = c.value.trim(); if (v) S.tasks[+c.dataset.t].t = v; else S.tasks.splice(+c.dataset.t, 1); sync(); draw(); }));
    $$("#dbox [data-r]").forEach((c) => (c.onclick = () => { S.tasks.splice(+c.dataset.r, 1); sync(); draw(); }));
    $$("#dbox [data-pi]").forEach((c) => (c.onclick = () => { const t = S.tasks[+c.dataset.pi]; t.p = (t.p || 1) % 3 + 1; sync(); draw(); }));
    $("#stP").onclick = () => { const v = $("#stNew").value; newP = newP % 3 + 1; draw(); $("#stNew").value = v; $("#stNew").focus(); };
  };
  draw();
}

/* ---------- الحساب والمزامنة (Firebase) ---------- */
const FB = { apiKey: "AIzaSyAi8Plts4jb8eY0WF0paob5Dt9DnSD3cQw", authDomain: "h-sync-c7b55.firebaseapp.com", databaseURL: "https://h-sync-c7b55-default-rtdb.europe-west1.firebasedatabase.app", projectId: "h-sync-c7b55", appId: "1:695525534615:web:4be083ad1561fceb8132d2" };
let user = null, ref = null, ready = false, syT, syState = "";
const touch = () => { S.t = Date.now(); syncSoon(); };
function syncSoon() { if (!ready) return; clearTimeout(syT); syT = setTimeout(push, 800); }
function payload() { return { t: S.t, d: JSON.stringify({ nodes: S.nodes, edges: S.edges, accounts: S.accounts, types: S.types, tasks: S.tasks, items: S.items, itemsOff: S.itemsOff, t: S.t, theme: S.theme }) }; }
function push() {
  if (!ref || !ready) return Promise.resolve();
  return ref.set(payload()).then(() => { syState = "تم الحفظ"; syUi(); }, (e) => { syState = /permission/i.test(e.message) ? "مرفوض (القواعد أو الحساب غير مسموح)" : "تعذّر الحفظ"; syUi(); toast(syState); });
}
function applyRemote(data, first) {
  const v = S.view; S = clean(data); S.view = v; applyTypes(); last = snap(); undoStack = []; $("#undo").disabled = true;
  setTheme(); $("#theme").textContent = S.theme === "dark" ? "☾" : "☀";
  sel = null; renderAll(); sideBadge(); if (first) fit();
}
function onValue(snapshot) {
  const v = snapshot.val(); let data = null;
  if (v && typeof v.d === "string") { try { data = JSON.parse(v.d); } catch (e) {} }
  if (!ready) {
    if (data) applyRemote(data, true);
    else { const old = legacy(); if (old) { S = clean(old); applyTypes(); last = snap(); setTheme(); renderAll(); sideBadge(); fit(); S.t = Date.now(); ready = true; push().then(() => { try { localStorage.removeItem(KEY); } catch (e) {} }); } else { renderAll(); fit(); } }
    ready = true; loginUi(false); return;
  }
  if (data && (+data.t || 0) > (S.t || 0)) applyRemote(data, false);
}
function loginUi(show, msg) { const l = $("#login"); l.hidden = !show; if (msg !== undefined) { $("#loginMsg").textContent = msg; $("#loginBtn").hidden = msg === "…" || msg.startsWith("جارٍ") || msg.startsWith("تعذّر تحميل"); } }
function syUi() { const el = $("#syState"); if (el) el.textContent = syState; }
function loadSdk(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("sdk")); document.head.appendChild(s); }); }
async function startAuth() {
  loginUi(true, "جارٍ التحميل…");
  try {
    const base = "https://www.gstatic.com/firebasejs/10.14.1/";
    await loadSdk(base + "firebase-app-compat.js"); await Promise.all([loadSdk(base + "firebase-auth-compat.js"), loadSdk(base + "firebase-database-compat.js")]);
  } catch (e) { return loginUi(true, "تعذّر تحميل خدمة الدخول. تحقق من الاتصال."); }
  firebase.initializeApp(FB);
  const auth = firebase.auth(), db = firebase.database();
  $("#loginBtn").onclick = () => { loginUi(true, "…"); auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch((e) => { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()); else loginUi(true, e.code === "auth/popup-closed-by-user" ? "" : "تعذّر الدخول: " + (e.code || e.message)); }); };
  auth.onAuthStateChanged((u) => {
    if (ref) { ref.off(); ref = null; }
    ready = false; user = u;
    if (!u) { S = { nodes: [], edges: [], accounts: [], types: {}, tasks: [], items: [], itemsOff: false, t: 0, view: { x: 0, y: 0, k: 1 }, theme: S.theme }; renderAll(); sideBadge(); return loginUi(true, ""); }
    loginUi(true, "جارٍ تحميل خريطتك…");
    ref = db.ref("users/" + u.uid);
    ref.on("value", onValue, (e) => { loginUi(true, /permission/i.test(e.message) ? "هذا الحساب غير مسموح له. جرّب حسابًا آخر." : "تعذّر التحميل"); $("#loginBtn").hidden = false; });
  });
  window.__auth = auth;
}
function openSync() {
  const draw = () => {
    dlg(`<h3>الحساب</h3><p class="note">${user ? "مسجّل الدخول: <b dir=\"ltr\">" + esc(user.email || "") + "</b>. خريطتك محفوظة على حسابك وتظهر في أي جهاز تدخل منه." : "غير مسجّل."}</p>
      <p class="note">الحالة: <b id="syState">${esc(syState)}</b></p>
      <div class="row end"><button class="btn" id="syNow">حفظ الآن</button><button class="btn danger" id="syOff">تسجيل الخروج</button><button class="btn" id="dClose">تم</button></div>`);
    $("#dClose").onclick = () => ($("#dlg").hidden = true);
    $("#syNow").onclick = () => { syState = "…"; syUi(); push(); };
    $("#syOff").onclick = async () => { await push(); $("#dlg").hidden = true; window.__auth && window.__auth.signOut(); };
  };
  draw();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && ready) { clearTimeout(syT); push(); } });
function accSelect(cur, id) {
  if (!S.accounts.length) return `<button class="btn" id="${id}-add" type="button" style="width:100%">＋ أضف حساباتك أولًا</button>`;
  return `<select id="${id}"><option value="">بدون</option>${S.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === cur ? "selected" : ""}>${esc(a.name || "بدون اسم")}</option>`).join("")}</select>`;
}
function wireAcc(sel2, fn) {
  const el = $(sel2); if (el) { el.onchange = (e) => fn(e.target.value); return; }
  const b = $(sel2 + "-add"); if (b) b.onclick = openAccounts;
}
function refreshNode() {
  const n = nodeById(sel.id), el = nel(n.id); if (!el) return;
  const url = safeUrl(n.url);
  el.style.setProperty("--c", color(n.type));
  el.querySelector(".em").textContent = n.emoji || TYPES[n.type].em;
  el.querySelector(".tt span:last-child").textContent = n.title || "بدون اسم";
  el.querySelector(".tys").innerHTML = tysHtml(n);
  let nt = el.querySelector(".nt"); if (n.note) { if (!nt) { nt = document.createElement("div"); nt.className = "nt"; el.querySelector(".tys").after(nt); } nt.textContent = n.note; } else if (nt) nt.remove();
  let lk = el.querySelector(".lk"); if (url) { if (!lk) { lk = document.createElement("a"); lk.className = "lk"; lk.target = "_blank"; lk.rel = "noopener noreferrer"; el.querySelector(".dot").before(lk); } lk.href = url; lk.textContent = host(url); } else if (lk) lk.remove();
  drawEdges(); updateDim();
}
function select(s) { sel = s; renderPanelAndMarks(); }
function renderPanelAndMarks() { drawEdges(); updateDim(); renderPanel(); renderItems(); }
function delSel() {
  if (!sel) return;
  if (sel.kind === "node") { S.edges = S.edges.filter((e) => e.a !== sel.id && e.b !== sel.id); S.nodes = S.nodes.filter((n) => n.id !== sel.id); }
  else if (sel.kind === "item") S.items = S.items.filter((i) => i.id !== sel.id);
  else S.edges = S.edges.filter((e) => e.id !== sel.id);
  sel = null; commit(); renderNodes(); renderPanel(); renderItems();
}

/* ---------- إضافة ---------- */
function boardCenter() { const b = $("#board").getBoundingClientRect(); return toWorld(b.left + b.width / 2, b.top + b.height / 2); }
function toWorld(px, py) { const b = $("#board").getBoundingClientRect(), v = S.view; return { x: (px - b.left - v.x) / v.k, y: (py - b.top - v.y) / v.k }; }
const snapv = (v) => Math.round(v / SNAP) * SNAP;
function addNode(x, y, type) {
  if (S.nodes.length >= MAXN) { toast("وصلت للحد الأقصى من العقد"); return null; }
  const n = { id: uid(), x: snapv(x - NW / 2), y: snapv(y - 40), title: "", type: type || "idea", emoji: "", url: "", note: "", collapsed: false };
  S.nodes.push(n); commit(); sel = { kind: "node", id: n.id }; renderNodes(); renderPanel();
  setTimeout(() => { const t = $("#f-t"); t && t.focus(); }, 30);
  return n;
}
function addEdge(a, b) {
  if (a === b) return null;
  let e = S.edges.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); if (e) { toast("الرابط موجود مسبقًا"); return e; }
  e = { id: uid(), a, b, p: a, label: "" }; S.edges.push(e); commit(); return e;
}

/* ---------- التفاعل ---------- */
const board = $("#board"), ptrs = new Map();
let mode = null, drag = null, pinch = null, moved = false;
board.addEventListener("pointerdown", (ev) => {
  if (ev.target.closest(".zoom,.hint,a.lk,.side,.fold,#tools,#toolmenu,#penbar")) return;
  if (window.__itemsHandle && window.__itemsHandle(ev)) return;
  board.setPointerCapture && board.setPointerCapture(ev.pointerId);
  ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (ptrs.size === 2) { startPinch(); return; }
  moved = false;
  const dot = ev.target.closest(".dot"), nodeEl = ev.target.closest(".node"), edgeEl = ev.target.closest("#edges g");
  if (dot && nodeEl) { const id = nodeEl.dataset.id; mode = "link"; drag = { from: id, x: ev.clientX, y: ev.clientY }; return; }
  if (nodeEl) { const n = nodeById(nodeEl.dataset.id); const w = toWorld(ev.clientX, ev.clientY); mode = "node"; drag = { n, ox: w.x - n.x, oy: w.y - n.y, sx: ev.clientX, sy: ev.clientY, el: nodeEl }; return; }
  if (edgeEl && ev.target.classList.contains("hit")) { mode = "edge"; drag = { id: edgeEl.dataset.e, sx: ev.clientX, sy: ev.clientY }; return; }
  mode = "pan"; drag = { sx: ev.clientX, sy: ev.clientY, vx: S.view.x, vy: S.view.y }; board.classList.add("pan");
});
board.addEventListener("pointermove", (ev) => {
  if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pinch && ptrs.size >= 2) { doPinch(); return; }
  if (!mode) return;
  const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
  if (!moved && Math.hypot(ev.clientX - (drag.sx ?? drag.x), ev.clientY - (drag.sy ?? drag.y)) > 4) moved = true;
  if (mode === "pan") { S.view.x = drag.vx + dx; S.view.y = drag.vy + dy; applyView(); }
  else if (mode === "node" && moved) {
    const w = toWorld(ev.clientX, ev.clientY); drag.n.x = w.x - drag.ox; drag.n.y = w.y - drag.oy;
    alignGuides(drag);
    drag.el.style.left = drag.n.x + "px"; drag.el.style.top = drag.n.y + "px"; drag.el.classList.add("drag"); drawEdges();
  } else if (mode === "link") { drawTmp(ev.clientX, ev.clientY); markTarget(ev.clientX, ev.clientY); }
});
/* خطوط المحاذاة: التصاق بحواف ومراكز العقد القريبة أثناء السحب */
function alignGuides(d) {
  const n = d.n, TH = 8 / S.view.k, hid = hiddenSet(), me = rect(n.id); if (!me) return;
  const others = S.nodes.filter((o) => o.id !== n.id && !hid.has(o.id)).map((o) => rect(o.id)).filter(Boolean);
  let bx = null, by = null;
  others.forEach((o) => {
    [[n.x, o.x], [n.x + NW / 2, o.x + o.w / 2], [n.x + NW, o.x + o.w], [n.x, o.x + o.w], [n.x + NW, o.x]].forEach(([a, b]) => { const dx = b - a; if (Math.abs(dx) < TH && (!bx || Math.abs(dx) < Math.abs(bx.d))) bx = { d: dx, at: b }; });
    [[n.y, o.y], [n.y + me.h / 2, o.y + o.h / 2], [n.y + me.h, o.y + o.h], [n.y, o.y + o.h], [n.y + me.h, o.y]].forEach(([a, b]) => { const dy = b - a; if (Math.abs(dy) < TH && (!by || Math.abs(dy) < Math.abs(by.d))) by = { d: dy, at: b }; });
  });
  if (bx) n.x += bx.d; if (by) n.y += by.d;
  d.gx = !!bx; d.gy = !!by;
  clearGuides();
  const wr = $("#world"), add = (css) => { const g = document.createElement("div"); g.className = "guide"; g.style.cssText = css; wr.appendChild(g); };
  if (bx) add(`left:${bx.at}px;top:${Math.min(n.y, ...others.map((o) => o.y)) - 20}px;width:0;height:${Math.max(n.y + me.h, ...others.map((o) => o.y + o.h)) - Math.min(n.y, ...others.map((o) => o.y)) + 40}px;border-left:1px dashed var(--acc)`);
  if (by) add(`top:${by.at}px;left:${Math.min(n.x, ...others.map((o) => o.x)) - 20}px;height:0;width:${Math.max(n.x + NW, ...others.map((o) => o.x + o.w)) - Math.min(n.x, ...others.map((o) => o.x)) + 40}px;border-top:1px dashed var(--acc)`);
}
function clearGuides() { document.querySelectorAll("#world .guide").forEach((g) => g.remove()); }
function end(ev) {
  const had = ptrs.delete(ev.pointerId);
  if (pinch) { if (ptrs.size < 2) { pinch = null; mode = null; commitView(); } return; }
  board.classList.remove("pan");
  if (!mode) return;
  if (mode === "pan") { if (!moved) select(null); commitView(); }
  else if (mode === "node") {
    if (moved) { clearGuides(); if (!drag.gx) drag.n.x = snapv(drag.n.x); if (!drag.gy) drag.n.y = snapv(drag.n.y); drag.el.style.left = drag.n.x + "px"; drag.el.style.top = drag.n.y + "px"; drag.el.classList.remove("drag"); commit(); drawEdges(); }
    else select({ kind: "node", id: drag.n.id });
  } else if (mode === "edge") { select({ kind: "edge", id: drag.id }); }
  else if (mode === "link") {
    clearTmp(); const el = document.elementFromPoint(ev.clientX, ev.clientY), t = el && el.closest(".node");
    if (moved) {
      if (t && t.dataset.id !== drag.from) { const e = addEdge(drag.from, t.dataset.id); renderNodes(); if (e) select({ kind: "edge", id: e.id }); }
      else if (!t && board.contains(el)) { const w = toWorld(ev.clientX, ev.clientY), src = nodeById(drag.from), n = addNode(w.x, w.y, src ? src.type : "idea"); if (n) { addEdge(drag.from, n.id); renderNodes(); } }
    } else select({ kind: "node", id: drag.from });
  }
  mode = null; drag = null;
}
$("#nodes").addEventListener("click", (ev) => {
  const fb = ev.target.closest(".fold"); if (!fb) return;
  const n = nodeById(fb.closest(".node").dataset.id); if (!n) return;
  n.collapsed = !n.collapsed; commit(); renderNodes(); renderPanel();
});
board.addEventListener("pointerup", end); board.addEventListener("pointercancel", end);
function commitView() { persist(); }
function drawTmp(px, py) {
  const A = rect(drag.from); if (!A) return; const w = toWorld(px, py), svg = $("#edges");
  let t = svg.querySelector(".tmp"); if (!t) { t = document.createElementNS("http://www.w3.org/2000/svg", "path"); t.setAttribute("class", "tmp"); svg.appendChild(t); }
  t.setAttribute("d", `M${A.x + A.w / 2},${A.y + A.h} L${w.x},${w.y}`);
}
function clearTmp() { const t = $("#edges .tmp"); t && t.remove(); document.querySelectorAll(".node.tgt").forEach((n) => n.classList.remove("tgt")); }
function markTarget(px, py) {
  document.querySelectorAll(".node.tgt").forEach((n) => n.classList.remove("tgt"));
  const el = document.elementFromPoint(px, py), t = el && el.closest(".node"); if (t && t.dataset.id !== drag.from) t.classList.add("tgt");
}
function startPinch() {
  const [a, b] = [...ptrs.values()]; mode = "pinch"; drag = null;
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: S.view.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: S.view.x, vy: S.view.y }; board.classList.remove("pan");
}
function doPinch() {
  const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), k = clampK(pinch.k * d / pinch.d), br = board.getBoundingClientRect();
  const wx = (pinch.cx - br.left - pinch.vx) / pinch.k, wy = (pinch.cy - br.top - pinch.vy) / pinch.k;
  const ncx = (a.x + b.x) / 2, ncy = (a.y + b.y) / 2;
  S.view.k = k; S.view.x = ncx - br.left - wx * k; S.view.y = ncy - br.top - wy * k; applyView();
}
const clampK = (k) => Math.min(3, Math.max(0.15, k));
function zoomAt(px, py, f) {
  const br = board.getBoundingClientRect(), v = S.view, k = clampK(v.k * f), wx = (px - br.left - v.x) / v.k, wy = (py - br.top - v.y) / v.k;
  v.k = k; v.x = px - br.left - wx * k; v.y = py - br.top - wy * k; applyView(); persist();
}
board.addEventListener("wheel", (ev) => { ev.preventDefault(); zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
function autoLayout() {
  if (!S.nodes.length) return toast("لا توجد عقد");
  const kids = {}, hasPar = new Set(); S.edges.forEach((e) => { (kids[par(e)] = kids[par(e)] || []).push(chi(e)); hasPar.add(chi(e)); });
  const seen = new Set(), pos = {}; let slot = 0;
  const walk = (id, d) => {
    seen.add(id); const ch = (kids[id] || []).filter((c) => !seen.has(c)); let xs = [];
    ch.forEach((c) => { if (!seen.has(c)) xs.push(walk(c, d + 1)); });
    const x = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : slot++;
    pos[id] = { x, d }; return x;
  };
  S.nodes.filter((n) => !hasPar.has(n.id)).forEach((n) => { if (!seen.has(n.id)) walk(n.id, 0); });
  S.nodes.forEach((n) => { if (!seen.has(n.id)) walk(n.id, 0); });
  S.nodes.forEach((n) => { const q = pos[n.id]; if (q) { n.x = snapv(q.x * 240); n.y = snapv(q.d * 200); } });
  commit(); renderNodes(); drawEdges(); fit(); toast("تم الترتيب. يمكنك التراجع بزر ↶");
}
function fit() {
  const hid = hiddenSet(), ns = S.nodes.filter((n) => !hid.has(n.id)); const br = board.getBoundingClientRect();
  if (!ns.length) { S.view = { x: br.width / 2, y: br.height / 2, k: 1 }; applyView(); return; }
  let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
  ns.forEach((n) => { const r = rect(n.id); if (!r) return; x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y); x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h + 14); });
  const ib = itemsBounds(); if (ib) { x1 = Math.min(x1, ib[0]); y1 = Math.min(y1, ib[1]); x2 = Math.max(x2, ib[2]); y2 = Math.max(y2, ib[3]); }
  const top = 110, pad = 30, w = x2 - x1, h = y2 - y1, k = clampK(Math.min((br.width - pad * 2) / w, (br.height - top - pad) / h, 1.2));
  S.view = { k, x: (br.width - w * k) / 2 - x1 * k, y: top + (br.height - top - pad - h * k) / 2 - y1 * k }; applyView(); persist();
}

/* ---------- القائمة والتصدير ---------- */
function download(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
async function pngExport() {
  const hid = hiddenSet(), ns = S.nodes.filter((n) => !hid.has(n.id)); if (!ns.length) return toast("لا توجد عقد للتصدير");
  try { await document.fonts.ready; } catch (e) {}
  const R = {}; let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
  ns.forEach((n) => { const r = rect(n.id); R[n.id] = r; x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y); x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h + 14); });
  const ib = itemsBounds(); if (ib) { x1 = Math.min(x1, ib[0]); y1 = Math.min(y1, ib[1]); x2 = Math.max(x2, ib[2]); y2 = Math.max(y2, ib[3]); }
  const pad = 60, W = x2 - x1 + pad * 2, H = y2 - y1 + pad * 2, sc = Math.min(2, 8000 / Math.max(W, H)), cv = document.createElement("canvas");
  cv.width = Math.round(W * sc); cv.height = Math.round(H * sc); const c = cv.getContext("2d"); c.scale(sc, sc); c.translate(pad - x1, pad - y1);
  const cs = getComputedStyle(document.documentElement), V = (n) => cs.getPropertyValue(n).trim(), tcol = (t) => V("--t-" + t);
  c.fillStyle = V("--bg"); c.fillRect(x1 - pad, y1 - pad, W, H);
  c.strokeStyle = V("--grid2"); c.lineWidth = 1; c.beginPath();
  for (let gx = Math.floor((x1 - pad) / 100) * 100; gx < x2 + pad; gx += 100) { c.moveTo(gx, y1 - pad); c.lineTo(gx, y2 + pad); }
  for (let gy = Math.floor((y1 - pad) / 100) * 100; gy < y2 + pad; gy += 100) { c.moveTo(x1 - pad, gy); c.lineTo(x2 + pad, gy); } c.stroke();
  c.direction = "rtl"; c.textBaseline = "alphabetic";
  itemsPNG(c, V, "shapes"); c.direction = "rtl"; c.textAlign = "right";
  S.edges.forEach((e) => {
    if (!R[e.a] || !R[e.b]) return; const G = edgeGeom(e, R[e.a], R[e.b]), col = tcol(nodeById(e.a).type);
    c.strokeStyle = col; c.lineWidth = e.w || 2; c.setLineDash(e.dash ? [6 + (e.w || 2) * 2, 5 + (e.w || 2) * 2] : []); c.stroke(new Path2D(G.d)); c.setLineDash([]);
    const s = 10, ang = G.ang; c.fillStyle = col; c.beginPath(); c.moveTo(G.end.x, G.end.y);
    c.lineTo(G.end.x - s * Math.cos(ang - 0.45), G.end.y - s * Math.sin(ang - 0.45)); c.lineTo(G.end.x - s * Math.cos(ang + 0.45), G.end.y - s * Math.sin(ang + 0.45)); c.fill();
    const ac = accName(e.account);
    if (e.label || ac) {
      const m = G.m; c.font = "600 13px Cairo, sans-serif"; c.textAlign = "center"; c.lineWidth = 5;
      const lines = e.label && ac ? [[e.label, m.y - 2, "--ink"], [ac, m.y + 15, "--acc"]] : [[e.label || ac, m.y + 4, e.label ? "--ink" : "--acc"]];
      lines.forEach(([t, y, col]) => { c.strokeStyle = V("--bg"); c.strokeText(t, m.x, y); c.fillStyle = V(col); c.fillText(t, m.x, y); });
    }
  });
  ns.forEach((n) => {
    const r = R[n.id], col = tcol(n.type); c.fillStyle = V("--card"); rr(c, r.x, r.y, r.w, r.h, 14); c.fill(); c.strokeStyle = V("--line"); c.lineWidth = 1.5; c.stroke();
    c.fillStyle = col; c.save(); rr(c, r.x, r.y, r.w, r.h, 14); c.clip(); c.fillRect(r.x, r.y, r.w, 5); c.restore();
    const rx = r.x + r.w - 11; let y = r.y + 30; c.textAlign = "right";
    const ot = openTasks(n);
    if (ot) { c.fillStyle = PCOL[minP(n.tasks)] || "#ff5d6c"; c.beginPath(); c.arc(r.x + r.w - 2, r.y + 2, 11, 0, 7); c.fill(); c.fillStyle = "#1b1206"; c.font = "800 12px Cairo, sans-serif"; c.textAlign = "center"; c.fillText(String(ot), r.x + r.w - 2, r.y + 6.5); c.textAlign = "right"; }
    const an = accName(n.account);
    if (an) { c.font = "600 11px Cairo, sans-serif"; const tw = Math.min(c.measureText(an).width, 90) + 14; c.fillStyle = V("--card2"); rr(c, r.x + 10, r.y + 11, tw, 20, 10); c.fill(); c.fillStyle = V("--mut"); c.textAlign = "left"; c.direction = "ltr"; c.fillText(an, r.x + 17, r.y + 25, 80); c.direction = "rtl"; c.textAlign = "right"; }
    c.fillStyle = V("--ink"); c.font = "800 15px Cairo, sans-serif"; c.fillText((n.emoji || TYPES[n.type].em) + " " + (n.title || "بدون اسم"), rx, y, r.w - 22);
    y += 18; c.font = "600 11px Cairo, sans-serif"; let tx = rx; tagsOf(n).forEach((k) => { c.fillStyle = tcol(k); c.fillText(TYPES[k].name, tx, y); tx -= c.measureText(TYPES[k].name).width + 10; });
    if (n.note) { c.fillStyle = V("--mut"); c.font = "400 12.5px Cairo, sans-serif"; wrap(c, n.note, r.w - 22).slice(0, 3).forEach((ln) => { y += 19; c.fillText(ln, rx, y); }); }
    const u = safeUrl(n.url); if (u) { y += 19; c.fillStyle = V("--acc"); c.font = "400 11.5px Cairo, sans-serif"; c.textAlign = "right"; c.direction = "ltr"; c.fillText(host(u), rx, y); c.direction = "rtl"; }
  });
  itemsPNG(c, V, "notes");
  cv.toBlob((b) => b && download("khareeta.png", b), "image/png");
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function wrap(c, text, maxW) {
  const words = text.split(/\s+/), lines = []; let cur = "";
  words.forEach((w) => { const t = cur ? cur + " " + w : w; if (c.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur); return lines;
}
const menu = $("#menuBox");
$("#menu").onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !e.target.closest("#menuBox,#menu")) menu.hidden = true; });
menu.addEventListener("click", (e) => {
  const a = e.target.dataset.a; if (!a) return; menu.hidden = true;
  if (a === "json") download("khareeta-backup.json", new Blob([JSON.stringify({ app: "khareeta", v: 3, nodes: S.nodes, edges: S.edges, accounts: S.accounts, types: S.types, tasks: S.tasks, items: S.items, itemsOff: S.itemsOff }, null, 1)], { type: "application/json" }));
  if (a === "import") $("#file").click();
  if (a === "png") pngExport();
  if (a === "accounts") openAccounts();
  if (a === "items") toggleItems();
  if (a === "layout") autoLayout();
  if (a === "types") openTypes();
  if (a === "side") openSide();
  if (a === "sync") openSync();
  if (a === "clear") { if (!confirm("سيُمسح كل شيء من هذا المتصفح. هل صدّرت نسخة احتياطية؟")) return; S.nodes = []; S.edges = []; S.accounts = []; S.tasks = []; S.items = []; sel = null; sideBadge(); commit(); renderNodes(); renderPanel(); fit(); }
});
$("#file").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    if (f.size > 2e6) throw 0; const d = JSON.parse(await f.text()); if (!d || !Array.isArray(d.nodes)) throw 0;
    const c = clean(d); if (!c.nodes.length) throw 0;
    if (S.nodes.length && !confirm("سيستبدل الاستيراد خريطتك الحالية. متابعة؟")) return;
    S.nodes = c.nodes; S.edges = c.edges; S.accounts = c.accounts; S.types = c.types; S.tasks = c.tasks; S.items = c.items; S.itemsOff = c.itemsOff; applyTypes(); sel = null; commit(); renderChips(); renderNodes(); renderPanel(); fit(); toast("تم الاستيراد");
  } catch (er) { toast("الملف غير صالح"); }
};

/* ---------- أزرار وكيبورد ---------- */
$("#add").onclick = () => { const c = boardCenter(); addNode(c.x + (Math.random() - 0.5) * 60, c.y + (Math.random() - 0.5) * 60); };
$("#undo").onclick = undo;
$("#theme").onclick = () => { S.theme = S.theme === "dark" ? "light" : "dark"; setTheme(); $("#theme").textContent = S.theme === "dark" ? "☾" : "☀"; touch(); };
$("#zin").onclick = () => { const b = board.getBoundingClientRect(); zoomAt(b.left + b.width / 2, b.top + b.height / 2, 1.25); };
$("#zout").onclick = () => { const b = board.getBoundingClientRect(); zoomAt(b.left + b.width / 2, b.top + b.height / 2, 0.8); };
$("#zfit").onclick = fit;
$("#q").addEventListener("input", (e) => { query = e.target.value; updateDim(); });
document.addEventListener("keydown", (e) => {
  const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); undo(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && !inField && sel) { e.preventDefault(); delSel(); }
  else if (e.key === "Escape") { if (!menu.hidden) menu.hidden = true; else { select(null); if (inField) document.activeElement.blur(); } }
});

/* ---------- البدء ---------- */
(function init() {
  applyTypes();
  setTheme(); $("#theme").textContent = S.theme === "dark" ? "☾" : "☀";
  last = snap();
  itemsInit(); renderAll(); sideBadge(); applyView(); startAuth();
  undoStack = [];
  window.__k = { renderItems, addItem, S: () => S, alignGuides, onValue, S: () => S, addNode, addEdge, renderNodes, fit, select, undo, commit, openAccounts, openTypes, openSide, drawEdges };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { drawEdges(); });
})();
