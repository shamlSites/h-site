"use strict";
/* الملاحظات والأشكال والرسم الحر: طبقة فوق/تحت العقد. تعتمد على متغيرات app.js (S, sel, ...) وقت التشغيل فقط. */
const NOTE_COLORS = ["#ffa52f", "#a4e048", "#f4f23c", "#ff3d8b", "#7cc7ff"];
const SH_COLORS = ["#8f9ab0", "#ff5d6c", "#f2c14e", "#5ec27a", "#6cb2ff", "#c58af9", "#ffffff"];
const MAXI = 150, SVGNS = "http://www.w3.org/2000/svg";
const itemById = (id) => S.items.find((i) => i.id === id);
let penKind = "pen", penMode = false, penColor = "#ff5d6c", penW = 3, ig = null; // ig: الإيماءة الجارية
const num = (v, d, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const rot = (x, y, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; };

const smooth = (pts) => {
  if (pts.length < 3) return "M" + pts.map((p) => p.join(",")).join(" L");
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let n = 1; n < pts.length - 1; n++) { const m = [(pts[n][0] + pts[n + 1][0]) / 2, (pts[n][1] + pts[n + 1][1]) / 2]; d += ` Q${pts[n][0]},${pts[n][1]} ${m[0]},${m[1]}`; }
  const l = pts[pts.length - 1]; return d + ` L${l[0]},${l[1]}`;
};
const dashOf = (i) => (i.dash ? `${i.sw * 3} ${i.sw * 2}` : "none");
function cleanItems(arr) {
  const out = [], seen = new Set();
  (Array.isArray(arr) ? arr : []).slice(0, MAXI).forEach((i) => {
    if (!i || typeof i !== "object" || !["note", "rect", "circle", "line", "pen", "text"].includes(i.k)) return;
    const id = String(i.id || uid()).slice(0, 20); if (seen.has(id)) return; seen.add(id);
    const c = okColor(i.c) ? i.c : i.k === "note" ? NOTE_COLORS[0] : SH_COLORS[0], B = 100000;
    const o = { id, k: i.k, c, sw: num(i.sw, 3, 1, 40), dash: !!i.dash };
    if (i.k === "text") {
      o.x = num(i.x, 0, -B, B); o.y = num(i.y, 0, -B, B); o.text = String(i.text || "").slice(0, 300); o.size = num(i.size, 24, 10, 120);
    } else if (i.k === "pen") {
      o.hl = !!i.hl;
      o.pts = (Array.isArray(i.pts) ? i.pts : []).slice(0, 500).map((p) => [num(p && p[0], 0, -B, B), num(p && p[1], 0, -B, B)]);
      if (o.pts.length < 2) return;
    } else if (i.k === "line") {
      o.x = num(i.x, 0, -B, B); o.y = num(i.y, 0, -B, B); o.x2 = num(i.x2, 0, -B, B); o.y2 = num(i.y2, 0, -B, B); o.arrow = !!i.arrow;
    } else {
      o.x = num(i.x, 0, -B, B); o.y = num(i.y, 0, -B, B); o.w = num(i.w, 140, 30, 2000); o.h = num(i.h, 100, 30, 2000); o.r = num(i.r, 0, -360, 360);
      if (i.k === "note") { o.text = String(i.text || "").slice(0, 600); o.min = !!i.min; } else { o.f = !!i.f; o.text = String(i.text || "").slice(0, 60); }
    }
    out.push(o);
  });
  return out;
}

/* ---------- الهيكل ---------- */
function itemsInit() {
  const world = $("#world"), mk = (tag, id, cls) => { const e = tag === "svg" ? document.createElementNS(SVGNS, "svg") : document.createElement(tag); e.id = id; if (cls) e.setAttribute("class", cls); return e; };
  const sh = mk("svg", "shapes", "shapes"); sh.setAttribute("width", 1); sh.setAttribute("height", 1); sh.setAttribute("overflow", "visible");
  $("#edges").before(sh); $("#nodes").after(mk("div", "notes"), mk("div", "hd"));
  // أدوات الإضافة
  const tm = $("#toolmenu"), tb = $("#tools");
  tb.onclick = () => { tm.hidden = !tm.hidden; };
  tm.onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; tm.hidden = true; addItem(b.dataset.t); };
  document.addEventListener("pointerdown", (e) => { if (!tm.hidden && !e.target.closest("#toolmenu,#tools")) tm.hidden = true; }, true);
  // شريط القلم
  const bar = $("#penbar");
  bar.innerHTML = `<span class="pm"><button type="button" class="btn on" data-m="pen">قلم</button><button type="button" class="btn" data-m="hl">تظليل</button><button type="button" class="btn" data-m="erase">ممحاة</button></span>${SH_COLORS.map((c) => `<button type="button" class="sw" data-c="${c}" style="--c:${c}" aria-label="لون"></button>`).join("")}<button type="button" class="btn" id="penw" aria-label="السماكة">●</button><button type="button" class="btn pri" id="pendone">تم</button>`;
  bar.onclick = (e) => {
    const m = e.target.closest("[data-m]"); if (m) { penKind = m.dataset.m; paintBar(); }
    const s = e.target.closest(".sw"); if (s) { penColor = s.dataset.c; paintBar(); }
    if (e.target.closest("#penw")) { penW = penW >= 9 ? 2 : penW + 2; paintBar(); }
    if (e.target.closest("#pendone")) setPen(false);
  };
  window.__itemsHandle = onDown;
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
    if (e.key === "Escape") { if (penMode) setPen(false); else if (sel) select(null); return; }
    if (!sel) return;
    const st = (e.shiftKey ? 10 : 1) * (sel.kind === "node" ? 20 : 1), d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (d) {
      e.preventDefault();
      if (sel.kind === "item") { const i = itemById(sel.id); if (i) { moveItem(i, d[0], d[1], JSON.parse(JSON.stringify(i))); renderItems(); commitSoon(); } }
      else if (sel.kind === "node") { const n = nodeById(sel.id); if (n) { n.x += d[0]; n.y += d[1]; renderNodes(); drawEdges(); commitSoon(); } }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && sel.kind === "item") { e.preventDefault(); const b = $("#f-dup"); b && b.click(); }
  });
  board.addEventListener("pointermove", onMove); board.addEventListener("pointerup", onUp); board.addEventListener("pointercancel", onUp);
  renderItems();
}
function paintBar() { $$("#penbar [data-m]").forEach((b) => b.classList.toggle("on", b.dataset.m === penKind)); $$("#penbar .sw").forEach((b) => (b.hidden = penKind === "erase")); const pw = $("#penw"); if (pw) pw.hidden = penKind === "erase"; $$("#penbar .sw").forEach((b) => b.classList.toggle("on", b.dataset.c === penColor)); const w = $("#penw"); if (w) w.style.fontSize = 6 + penW * 2 + "px"; }
function setPen(on) { penMode = on; $("#penbar").hidden = !on; $("#board").classList.toggle("pen", on); if (on) { select(null); paintBar(); } }

/* ---------- إضافة ---------- */
function addItem(kind) {
  if (kind === "pen") return setPen(true);
  if (kind === "erase") { penKind = "erase"; return setPen(true); }
  if (S.items.length >= MAXI) return toast("وصلت للحد الأقصى");
  const c = boardCenter(), j = () => Math.round((Math.random() - 0.5) * 40), id = uid();
  const base = kind === "note" ? { id, k: "note", x: c.x - 85 + j(), y: c.y - 75 + j(), w: 170, h: 150, r: Math.round((Math.random() - 0.5) * 12), c: NOTE_COLORS[S.items.filter((i) => i.k === "note").length % NOTE_COLORS.length], sw: 3, text: "", min: false }
    : kind === "text" ? { id, k: "text", x: c.x - 40, y: c.y - 15, text: "نص", size: 28, c: "#ffffff", sw: 3, dash: false }
    : kind === "line" || kind === "arrow" ? { id, k: "line", arrow: kind === "arrow", x: c.x - 90, y: c.y, x2: c.x + 90, y2: c.y, c: SH_COLORS[0], sw: 3, dash: false }
    : { id, k: kind, dash: false, text: "", x: c.x - (kind === "rect" ? 80 : 60), y: c.y - (kind === "rect" ? 50 : 60), w: kind === "rect" ? 160 : 120, h: kind === "rect" ? 100 : 120, r: 0, c: SH_COLORS[4], sw: 3, f: false };
  S.items.push(base); commit(); select({ kind: "item", id }); renderItems();
  if (kind === "note" || kind === "text") setTimeout(() => { const t = $("#f-it"); t && (t.focus(), t.select()); }, 40);
}

/* ---------- الرسم ---------- */
const bbox = (i) => {
  if (i.k === "line") return { x: Math.min(i.x, i.x2), y: Math.min(i.y, i.y2), w: Math.abs(i.x2 - i.x), h: Math.abs(i.y2 - i.y) };
  if (i.k === "text") { const el = document.querySelector(`.ti.it[data-i="${i.id}"]`); return { x: i.x, y: i.y, w: el ? el.offsetWidth : 60, h: el ? el.offsetHeight : 30 }; }
  if (i.k === "pen") { const xs = i.pts.map((p) => p[0]), ys = i.pts.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
  return { x: i.x, y: i.y, w: i.min ? 36 : i.w, h: i.min ? 36 : i.h };
};
function renderItems() {
  const sh = $("#shapes"), nt = $("#notes"); if (!sh) return;
  $("#world").classList.toggle("items-off", !!S.itemsOff);
  sh.innerHTML = ""; nt.innerHTML = "";
  const add = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); (parent || sh).appendChild(e); return e; };
  S.items.forEach((i) => {
    if (i.k === "text") {
      const d = document.createElement("div"); d.className = "ti it" + (sel && sel.id === i.id ? " sel" : ""); d.dataset.i = i.id;
      d.style.cssText = `left:${i.x}px;top:${i.y}px;font-size:${i.size}px;color:${i.c}`; d.textContent = i.text || " "; nt.appendChild(d); return;
    }
    if (i.k === "note") {
      const d = document.createElement("div"); d.className = "stk it" + (i.min ? " min" : "") + (sel && sel.id === i.id ? " sel" : ""); d.dataset.i = i.id;
      d.style.cssText = `left:${i.x}px;top:${i.y}px;width:${i.min ? 36 : i.w}px;height:${i.min ? 36 : i.h}px;transform:rotate(${i.r}deg);--nc:${i.c}`;
      d.innerHTML = i.min ? "🗒" : `<div class="ntx">${esc(i.text || "")}</div>`; nt.appendChild(d); return;
    }
    const g = add("g", { "data-i": i.id, class: "it" });
    if (i.k === "rect" || i.k === "circle") {
      const cx = i.x + i.w / 2, cy = i.y + i.h / 2; g.setAttribute("transform", `rotate(${i.r} ${cx} ${cy})`);
      const f = i.f ? i.c : "none", at = i.k === "rect" ? { x: i.x, y: i.y, width: i.w, height: i.h, rx: 8 } : { cx, cy, rx: i.w / 2, ry: i.h / 2 };
      add(i.k === "rect" ? "rect" : "ellipse", { ...at, fill: i.f ? i.c : "none", "fill-opacity": i.f ? 0.2 : 0, stroke: i.c, "stroke-width": i.sw, "stroke-dasharray": dashOf(i), class: "vis" }, g);
      if (i.text) { const t = add("text", { x: cx, y: cy, "text-anchor": "middle", "dominant-baseline": "central", fill: i.c, class: "vis lbl" }, g); t.textContent = i.text; }
      add(i.k === "rect" ? "rect" : "ellipse", { ...at, fill: i.f ? "#000" : "none", "fill-opacity": 0, stroke: "transparent", "stroke-width": Math.max(i.sw, 18), class: "hit", "pointer-events": i.f ? "all" : "stroke" }, g);
    } else if (i.k === "line") {
      add("line", { x1: i.x, y1: i.y, x2: i.x2, y2: i.y2, stroke: i.c, "stroke-width": i.sw, "stroke-linecap": "round", "stroke-dasharray": dashOf(i), class: "vis" }, g);
      if (i.arrow) { const a = Math.atan2(i.y2 - i.y, i.x2 - i.x), s = 8 + i.sw * 2; add("polygon", { points: `${i.x2},${i.y2} ${i.x2 - s * Math.cos(a - 0.45)},${i.y2 - s * Math.sin(a - 0.45)} ${i.x2 - s * Math.cos(a + 0.45)},${i.y2 - s * Math.sin(a + 0.45)}`, fill: i.c, class: "vis" }, g); }
      add("line", { x1: i.x, y1: i.y, x2: i.x2, y2: i.y2, stroke: "transparent", "stroke-width": 20, class: "hit", "pointer-events": "stroke" }, g);
    } else {
      const d = smooth(i.pts);
      add("path", { d, fill: "none", stroke: i.c, "stroke-width": i.sw, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-opacity": i.hl ? 0.38 : 1, "stroke-dasharray": dashOf(i), class: "vis" }, g);
      add("path", { d, fill: "none", stroke: "transparent", "stroke-width": Math.max(i.sw, 20), class: "hit", "pointer-events": "stroke" }, g);
    }
  });
  renderHandles();
}
function renderHandles() {
  const hd = $("#hd"); if (!hd) return; hd.innerHTML = "";
  if (!sel || sel.kind !== "item" || S.itemsOff) return;
  const i = itemById(sel.id); if (!i) return;
  if (i.k === "line") {
    [["pt1", i.x, i.y], ["pt2", i.x2, i.y2]].forEach(([t, x, y]) => { const h = document.createElement("div"); h.className = "hd pt"; h.dataset.h = t; h.style.cssText = `left:${x}px;top:${y}px`; hd.appendChild(h); });
    return;
  }
  const b = bbox(i), w = document.createElement("div"); w.className = "selbox";
  w.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;transform:rotate(${i.r || 0}deg)`;
  if ((i.k === "note" && !i.min) || i.k === "rect" || i.k === "circle") w.innerHTML = `<div class="hd rs" data-h="rs"></div><div class="hd ro" data-h="ro"></div><div class="rl"></div>`;
  hd.appendChild(w);
}

/* ---------- لوحة العنصر ---------- */
function itemPanel(p, i) {
  const name = { note: "ملاحظة", rect: "مربع", circle: "دائرة", line: "خط", pen: i.hl ? "تظليل" : "رسم حر", text: "نص" }[i.k], pal = i.k === "note" ? NOTE_COLORS : SH_COLORS;
  const textLike = i.k === "note" || i.k === "text";
  p.innerHTML = `<h3>${name} <button class="x" id="px" aria-label="إغلاق">×</button></h3>
    ${textLike ? `<div><label for="f-it">النص</label><textarea id="f-it" maxlength="${i.k === "note" ? 600 : 300}" placeholder="اكتب هنا">${esc(i.text || "")}</textarea></div>` : ""}
    ${i.k === "rect" || i.k === "circle" ? `<div><label for="f-lb">نص داخل الشكل</label><input id="f-lb" maxlength="60" value="${esc(i.text || "")}" placeholder="مثال: مجموعة المواقع"></div>` : ""}
    <div><label>اللون</label><div class="sws">${pal.map((c) => `<button type="button" class="sw${c === i.c ? " on" : ""}" data-c="${c}" style="--c:${c}" aria-label="لون"></button>`).join("")}</div></div>
    ${i.k === "text" ? `<div><label for="f-sz">حجم الخط</label><input id="f-sz" type="range" min="12" max="96" value="${i.size}"></div>` : ""}
    ${!textLike ? `<div><label for="f-sw">السماكة</label><input id="f-sw" type="range" min="1" max="${i.hl ? 40 : 14}" value="${i.sw}"></div>` : ""}
    ${["note", "rect", "circle"].includes(i.k) ? `<div><label for="f-r">الميلان</label><input id="f-r" type="range" min="-45" max="45" value="${Math.max(-45, Math.min(45, Math.round(i.r || 0)))}"></div>` : ""}
    <div class="acts">
      ${i.k === "rect" || i.k === "circle" ? `<button class="btn" id="f-f">${i.f ? "بدون تعبئة" : "تعبئة"}</button>` : ""}
      ${["rect", "circle", "line", "pen"].includes(i.k) && !i.hl ? `<button class="btn" id="f-ds">${i.dash ? "خط متصل" : "خط متقطع"}</button>` : ""}
      ${i.k === "line" ? `<button class="btn" id="f-ar">${i.arrow ? "بدون سهم" : "إضافة سهم"}</button>` : ""}
      ${i.k === "note" ? `<button class="btn" id="f-mn">${i.min ? "إظهار" : "إخفاء (طي)"}</button>` : ""}
    </div>
    <div class="acts"><button class="btn" id="f-up">للأمام</button><button class="btn" id="f-dn">للخلف</button><button class="btn" id="f-dup">نسخ</button><button class="btn danger" id="f-del">حذف</button></div>`;
  const upd = () => { renderItems(); }, fin = () => { commit(); };
  $("#px").onclick = () => select(null);
  const t = $("#f-it"); if (t) { t.oninput = () => { i.text = t.value; upd(); commitSoon(); }; }
  const lb = $("#f-lb"); if (lb) { lb.oninput = () => { i.text = lb.value.replace(/\n/g, " "); upd(); commitSoon(); }; }
  $$("#panel .sw").forEach((b) => (b.onclick = () => { i.c = b.dataset.c; $$("#panel .sw").forEach((x) => x.classList.toggle("on", x === b)); upd(); fin(); }));
  const sw = $("#f-sw"); if (sw) { sw.oninput = () => { i.sw = +sw.value; upd(); commitSoon(); }; }
  const sz = $("#f-sz"); if (sz) { sz.oninput = () => { i.size = +sz.value; upd(); commitSoon(); }; }
  const rr2 = $("#f-r"); if (rr2) { rr2.oninput = () => { i.r = +rr2.value; upd(); commitSoon(); }; }
  const f = $("#f-f"); if (f) f.onclick = () => { i.f = !i.f; fin(); upd(); renderPanel(); };
  const ds = $("#f-ds"); if (ds) ds.onclick = () => { i.dash = !i.dash; fin(); upd(); renderPanel(); };
  const ar = $("#f-ar"); if (ar) ar.onclick = () => { i.arrow = !i.arrow; fin(); upd(); renderPanel(); };
  const mn = $("#f-mn"); if (mn) mn.onclick = () => { i.min = !i.min; fin(); upd(); renderPanel(); };
  const order = (toEnd) => { S.items = S.items.filter((x) => x !== i); toEnd ? S.items.push(i) : S.items.unshift(i); fin(); upd(); };
  $("#f-up").onclick = () => order(true); $("#f-dn").onclick = () => order(false);
  $("#f-dup").onclick = () => {
    if (S.items.length >= MAXI) return toast("وصلت للحد الأقصى");
    const c = JSON.parse(JSON.stringify(i)); c.id = uid(); moveItem(c, 24, 24, c); S.items.push(c); commit(); select({ kind: "item", id: c.id }); renderItems();
  };
  $("#f-del").onclick = () => delSel();
}
function moveItem(i, dx, dy, o) {
  if (i.k === "pen") i.pts = o.pts.map((p) => [p[0] + dx, p[1] + dy]);
  else { i.x = o.x + dx; i.y = o.y + dy; if (i.k === "line") { i.x2 = o.x2 + dx; i.y2 = o.y2 + dy; } }
}

/* ---------- المؤشر ---------- */
function onDown(ev) {
  if (ig) return true;
  if (S.itemsOff && !penMode) return false;
  const w = toWorld(ev.clientX, ev.clientY);
  if (penMode) { try { board.setPointerCapture(ev.pointerId); } catch (e) {} ig = penKind === "erase" ? { t: "erase", id: ev.pointerId, n: 0 } : { t: "pen", id: ev.pointerId, pts: [[w.x, w.y]], el: null }; if (ig.t === "erase") erase(ev); return true; }
  const h = ev.target.closest(".hd");
  if (h && sel && sel.kind === "item") { const i = itemById(sel.id); if (!i) return false; try { board.setPointerCapture(ev.pointerId); } catch (e) {} ig = { t: h.dataset.h, id: ev.pointerId, i, o: JSON.parse(JSON.stringify(i)) }; return true; }
  const el = ev.target.closest(".stk.it, .ti.it, #shapes g.it"), i = el && itemById(el.dataset.i);
  if (!i) return false;
  try { board.setPointerCapture(ev.pointerId); } catch (e) {}
  if (!(sel && sel.kind === "item" && sel.id === i.id)) select({ kind: "item", id: i.id });
  ig = { t: "move", id: ev.pointerId, i, o: JSON.parse(JSON.stringify(i)), sx: w.x, sy: w.y, moved: false, sc: { x: ev.clientX, y: ev.clientY } };
  return true;
}
function onMove(ev) {
  if (!ig || ev.pointerId !== ig.id) return;
  const w = toWorld(ev.clientX, ev.clientY), i = ig.i, k = S.view.k;
  if (ig.t === "erase") return erase(ev);
  if (ig.t === "pen") {
    const l = ig.pts[ig.pts.length - 1];
    if (Math.hypot(w.x - l[0], w.y - l[1]) * k >= 3) ig.pts.push([Math.round(w.x * 10) / 10, Math.round(w.y * 10) / 10]);
    if (!ig.el) { ig.el = document.createElementNS(SVGNS, "path"); ig.el.setAttribute("fill", "none"); ig.el.setAttribute("stroke", penColor); ig.el.setAttribute("stroke-opacity", penKind === "hl" ? 0.38 : 1); ig.el.setAttribute("stroke-width", penKind === "hl" ? penW * 4 : penW); ig.el.setAttribute("stroke-linecap", "round"); ig.el.setAttribute("stroke-linejoin", "round"); $("#shapes").appendChild(ig.el); }
    ig.el.setAttribute("d", smooth(ig.pts));
    return;
  }
  if (ig.t === "move") {
    if (!ig.moved && Math.hypot(ev.clientX - ig.sc.x, ev.clientY - ig.sc.y) < 4) return;
    ig.moved = true; moveItem(i, w.x - ig.sx, w.y - ig.sy, ig.o); renderItems(); return;
  }
  if (ig.t === "pt1" || ig.t === "pt2") {
    const a = ig.t === "pt1" ? [i.x2, i.y2] : [i.x, i.y]; let x = w.x, y = w.y; const T = 7 / k;
    if (Math.abs(y - a[1]) < T) y = a[1]; if (Math.abs(x - a[0]) < T) x = a[0]; // محاذاة تلقائية أفقية/رأسية
    if (ig.t === "pt1") { i.x = x; i.y = y; } else { i.x2 = x; i.y2 = y; }
    renderItems(); return;
  }
  const o = ig.o, c = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
  if (ig.t === "ro") {
    let a = (Math.atan2(w.y - c.y, w.x - c.x) * 180) / Math.PI + 90; a = ((a + 540) % 360) - 180;
    const s = Math.round(a / 15) * 15; if (Math.abs(a - s) < 4) a = s; i.r = Math.round(a); renderItems(); return;
  }
  if (ig.t === "rs") {
    const lp = rot(w.x - c.x, w.y - c.y, -(o.r || 0)), nw = Math.max(40, lp.x + o.w / 2), nh = Math.max(40, lp.y + o.h / 2);
    const tl = rot(-o.w / 2, -o.h / 2, o.r || 0), nc = rot(nw / 2, nh / 2, o.r || 0);
    i.w = Math.round(nw); i.h = Math.round(nh); i.x = c.x + tl.x + nc.x - nw / 2; i.y = c.y + tl.y + nc.y - nh / 2; renderItems();
  }
}
function erase(ev) {
  const el = document.elementFromPoint(ev.clientX, ev.clientY), t = el && el.closest && el.closest(".stk.it, .ti.it, #shapes g.it");
  if (!t) return; const id = t.dataset.i, n = S.items.length; S.items = S.items.filter((i) => i.id !== id);
  if (S.items.length !== n) { ig.n++; if (sel && sel.id === id) sel = null; renderItems(); }
}
function straighten(pts) {
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 24) return null;
  let dev = 0; pts.forEach((p) => { dev = Math.max(dev, Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L); });
  if (dev > Math.max(6, L * 0.045)) return null;
  let x2 = b[0], y2 = b[1]; const ang = Math.abs((Math.atan2(y2 - a[1], x2 - a[0]) * 180) / Math.PI);
  if (ang < 6 || ang > 174) y2 = a[1]; else if (Math.abs(ang - 90) < 6) x2 = a[0];
  return { x: a[0], y: a[1], x2, y2 };
}
function onUp(ev) {
  if (!ig || ev.pointerId !== ig.id) return;
  const g = ig; ig = null;
  if (g.t === "erase") { if (g.n) { commit(); renderPanel(); } return; }
  if (g.t === "pen") {
    if (g.el) g.el.remove();
    if (g.pts.length < 2 || S.items.length >= MAXI) return;
    let pts = g.pts; while (pts.length > 400) pts = pts.filter((_, n) => n % 2 === 0 || n === pts.length - 1);
    const s = penKind === "hl" ? null : straighten(pts), hl = penKind === "hl", it = s ? { id: uid(), k: "line", c: penColor, sw: penW, arrow: false, dash: false, ...s } : { id: uid(), k: "pen", c: penColor, sw: hl ? penW * 4 : penW, hl, dash: false, pts };
    S.items.push(it); commit(); renderItems(); return;
  }
  if (g.t === "move" && !g.moved) { renderItems(); renderPanel(); return; }
  commit(); renderItems(); renderPanel();
}

function toggleItems() { S.itemsOff = !S.itemsOff; if (S.itemsOff && sel && sel.kind === "item") sel = null; commit(); renderItems(); renderPanel(); toast(S.itemsOff ? "الملاحظات والرسم مخفية" : "الملاحظات والرسم ظاهرة"); }

/* ---------- تصدير PNG ---------- */
function itemsBounds() {
  if (!S.items.length || S.itemsOff) return null; let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
  S.items.forEach((i) => { const b = bbox(i), m = Math.max(b.w, b.h) * 0.2 + 20; x1 = Math.min(x1, b.x - m); y1 = Math.min(y1, b.y - m); x2 = Math.max(x2, b.x + b.w + m); y2 = Math.max(y2, b.y + b.h + m); });
  return [x1, y1, x2, y2];
}
function itemsPNG(c, V, phase) {
  if (S.itemsOff) return;
  S.items.forEach((i) => {
    if ((i.k === "note") !== (phase === "notes")) return;
    c.save(); c.lineCap = "round"; c.lineJoin = "round";
    if (i.k === "note") {
      const w = i.min ? 36 : i.w, h = i.min ? 36 : i.h; c.translate(i.x + w / 2, i.y + h / 2); c.rotate(((i.r || 0) * Math.PI) / 180);
      c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 12; c.shadowOffsetY = 4; c.fillStyle = i.c; c.fillRect(-w / 2, -h / 2, w, h); c.shadowColor = "transparent";
      if (!i.min) {
        c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = 1; c.beginPath(); for (let y = 26; y < h; y += 26) { c.moveTo(-w / 2, -h / 2 + y); c.lineTo(w / 2, -h / 2 + y); } c.stroke();
        c.fillStyle = "#222"; c.font = "600 15px Cairo, sans-serif"; c.textAlign = "right"; c.direction = "rtl";
        wrap(c, i.text || "", w - 20).slice(0, Math.floor(h / 26) - 0).forEach((ln, n) => c.fillText(ln, w / 2 - 10, -h / 2 + 20 + n * 26, w - 20));
      }
    } else if (i.k === "rect" || i.k === "circle") {
      c.translate(i.x + i.w / 2, i.y + i.h / 2); c.rotate(((i.r || 0) * Math.PI) / 180); c.lineWidth = i.sw; c.strokeStyle = i.c; c.fillStyle = i.c; c.beginPath();
      if (i.k === "rect") rr(c, -i.w / 2, -i.h / 2, i.w, i.h, 8); else c.ellipse(0, 0, i.w / 2, i.h / 2, 0, 0, 7);
      if (i.f) { c.globalAlpha = 0.2; c.fill(); c.globalAlpha = 1; } c.stroke();
    } else if (i.k === "line") {
      c.strokeStyle = i.c; c.lineWidth = i.sw; c.beginPath(); c.moveTo(i.x, i.y); c.lineTo(i.x2, i.y2); c.stroke();
      if (i.arrow) { const a = Math.atan2(i.y2 - i.y, i.x2 - i.x), s = 8 + i.sw * 2; c.fillStyle = i.c; c.beginPath(); c.moveTo(i.x2, i.y2); c.lineTo(i.x2 - s * Math.cos(a - 0.45), i.y2 - s * Math.sin(a - 0.45)); c.lineTo(i.x2 - s * Math.cos(a + 0.45), i.y2 - s * Math.sin(a + 0.45)); c.fill(); }
    } else { c.strokeStyle = i.c; c.lineWidth = i.sw; c.beginPath(); i.pts.forEach((p, n) => (n ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
    c.restore();
  });
}
