// ban-do.js — trang thử bộ tự xếp bản đồ với nhiều kho lớn nhỏ (kho mẫu, 12, 20, 30, 45 ý tưởng). Bản đồ trong app nằm ở js/map.js; trang này chỉ để soi bố cục.
// Mở: http://localhost:8797/tools/ban-do.html
//   ?data=kho (mặc định: kho của app trên máy này) | mau (9 ý tưởng mẫu của app) | thu12, thu20, thu30… (kho thử; thu20-3 = hạt giống 3)
//   ?still tắt chuyển động · ?tron trải hết bản đồ ra trang · ?tu=3 coi như lần trước mở là 3 ngày trước
import * as M from "../js/model.js";
import * as S from "../js/store.js";
import { sampleIdeas } from "../js/samples.js";
import { layout, check } from "../js/layout.js";
import { testIdeas } from "./ban-do-du-lieu.js";

const NS = "http://www.w3.org/2000/svg";
const $ = (q, el = document) => el.querySelector(q);
const svg = $("#map"), meas = $("#meas"), head = $("#head"), foot = $("#foot"), sheet = $("#sheet"), phone = $(".phone"), scroller = $("#scroll"), toastEl = $("#toast"), spacer = $("#spacer");
const Q = new URLSearchParams(location.search), still = Q.has("still"), tron = Q.has("tron");
if (tron) document.documentElement.classList.add("tron");
const PAPER = "#f3eee3", CARD = "#fffdf8", INK = "#23232b", GOLD = "#c99a2e", GREY = "#9aa2b2";
const PALETTE = ["#d8433f", "#2f8fd8", "#f0803c", "#3f9d7a", "#7a5cd6", "#e0559a", "#1fae8c", "#4a63c9", "#5c9e4a", "#b0508f", "#2aa3b8", "#9a78d0"];
const F_NAME = "700 11.5px Quicksand, system-ui, sans-serif", F_STAT = "600 9.5px Nunito, system-ui, sans-serif";
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => { const p = hex(a), q = hex(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const pen = document.createElement("canvas").getContext("2d");
const tw = (t, font) => { pen.font = font; return pen.measureText(t).width; };
function fit(t, font, max) {   // cắt chữ cho vừa bề rộng, thêm dấu ba chấm
  if (tw(t, font) <= max) return t;
  let lo = 0, hi = t.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tw(t.slice(0, m).trimEnd() + "…", font) <= max) lo = m; else hi = m - 1; }
  return t.slice(0, lo).trimEnd() + "…";
}
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

/* ---------- nguồn ý tưởng ---------- */
const T0 = Date.now();
let src = Q.get("data") || "kho", warn = "", local = null;
if (src === "kho") { S.load(); if (!S.active().length) { src = "mau"; warn = "Kho của app trên máy này đang trống, nên bản đồ đang vẽ 9 ý tưởng mẫu của app. Ghi ý tưởng trong app rồi mở lại trang này là thấy tuyến của mình."; } }
if (src !== "kho") {
  const m = /^thu(\d+)(?:-(\d+))?$/.exec(src);
  local = (m ? testIdeas(Math.max(1, Math.min(60, +m[1])), +(m[2] || 1), T0) : sampleIdeas(T0)).map((o) => M.normalizeIdea(o)).filter(Boolean);
  M.repairLinks(local);
}
const ideasNow = () => (local ? local.filter((i) => i.status === "active") : S.active());
const everyIdea = () => local || S.all();
const api = local ? {
  toggle(id, sid) { const i = local.find((x) => x.id === id), s = i && i.steps.find((x) => x.id === sid); if (!s) return; s.done = !s.done; s.doneAt = s.done ? Date.now() : 0; i.touched = Date.now(); },
  dragon(id) { const i = local.find((x) => x.id === id); if (i && M.isReady(i)) { i.dragonAt = Date.now(); i.touched = i.dragonAt; } },
} : { toggle: (id, sid) => S.toggleStep(id, sid), dragon: (id) => S.makeDragon(id) };
// "Từ lần trước": mốc là lần mở bản đồ gần nhất (kho thử thì coi như 2 ngày rưỡi trước)
const K_SEEN = "byt:bando:seen";
let since = T0;
if (Q.has("tu")) since = T0 - Number(Q.get("tu")) * M.DAY;
else if (local) since = T0 - 2.5 * M.DAY;
else { try { since = Number(localStorage.getItem(K_SEEN)) || T0; localStorage.setItem(K_SEEN, String(T0)); } catch { /* không đọc được thì coi như mới mở lần đầu */ } }

/* ---------- từ ý tưởng ra tuyến ---------- */
let LINES = [], byId = {}, MAP = null, LINKS = [];
const lead = (idea, before = Infinity) => { let i = 0; while (i < idea.steps.length && idea.steps[i].done && (idea.steps[i].doneAt || 0) <= before) i++; return i; };   // số ga đã qua liền nhau từ đầu tuyến: tàu đậu ở đó
const colorOf = (l) => (l.complete ? GOLD : l.stalled ? GREY : l.col);
const inkOf = (l) => mixHex(colorOf(l), "#000000", 0.3);
const parkAt = (l) => (l.ring ? 24 : 18);                 // tàu chưa khởi hành thì đậu ngay sau biển số tuyến
const trainLen = (l, p) => Math.max(l.sl[p], parkAt(l));
function statusText(l) {
  const n = l.total;
  if (l.draft) return "mới ghi · chưa vạch tuyến";
  if (l.complete) return `${n}/${n} ga · đã thông tuyến`;
  if (l.ready) return `${n}/${n} ga · tới ga cuối, chờ cắt băng`;
  if (l.stalled) return `${l.done}/${n} ga · tàu nằm ga ${l.stalled} ngày`;
  return l.done ? `${l.done}/${n} ga · ga tới: ${M.nextStep(l.idea).text}` : `0/${n} ga · chưa khởi hành`;
}
function pathD(pts, r = 9) {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const b = pts[i], u = unit(b, pts[i - 1]), v = unit(b, pts[i + 1]);
    d += ` L${(b[0] + u[0] * r).toFixed(1)} ${(b[1] + u[1] * r).toFixed(1)} Q${b[0].toFixed(1)} ${b[1].toFixed(1)} ${(b[0] + v[0] * r).toFixed(1)} ${(b[1] + v[1] * r).toFixed(1)}`;
  }
  const e = pts[pts.length - 1];
  return d + ` L${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
}
function unit(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; }

function build() {
  const t = Date.now(), keep = new Map(LINES.map((l) => [l.id, l._s]));
  const num = new Map([...everyIdea()].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1)).map((i, k) => [i.id, k + 1]));
  LINES = ideasNow().map((idea) => {
    const p = M.progress(idea), n = num.get(idea.id), now = lead(idea);
    const l = { id: idea.id, idea, n, name: idea.title, steps: idea.steps, total: p.total, done: p.done, lead: now, prev: Math.min(now, lead(idea, since)), col: PALETTE[(n - 1) % PALETTE.length],
      draft: !p.total, complete: !!idea.dragonAt, ready: M.isReady(idea), stalled: M.sleepLevel(idea, t) === 2 ? M.restDays(idea, t) : 0, touched: M.agoText(idea.touched, t) };
    l.status = statusText(l);
    return l;
  });
  byId = Object.fromEntries(LINES.map((l) => [l.id, l]));
  MAP = layout(LINES.map((l) => ({ id: l.id, steps: l.total, cat: l.idea.cat, created: l.idea.created, links: l.idea.links, nameW: tw((l.complete ? "✦ " : "") + l.name, F_NAME), statW: tw(l.status, F_STAT) })));
  const bad = check(MAP); if (bad.length) console.warn("Bản đồ có chỗ đè nhau:", bad);
  // màu: mỗi tuyến có màu riêng theo số thứ tự, nhưng trong cùng một cụm thì không để hai tuyến trùng màu (tuyến cũ được giữ màu)
  const units = new Map();
  for (const g of MAP.lines) { if (!units.has(g.unit)) units.set(g.unit, []); units.get(g.unit).push(byId[g.id]); }
  for (const group of units.values()) {
    const used = new Set();
    for (const l of group.sort((a, b) => a.n - b.n)) { let k = (l.n - 1) % PALETTE.length; while (used.has(k)) k = (k + 1) % PALETTE.length; used.add(k); l.col = PALETTE[k]; }
  }
  meas.innerHTML = "";
  for (const g of MAP.lines) {
    const l = byId[g.id];
    Object.assign(l, { pts: g.pts, st: g.st, label: g.label, box: g.box, ring: g.ring, d: pathD(g.pts) });
    const m = document.createElementNS(NS, "path"); m.setAttribute("d", l.d); meas.append(m);
    l._m = m; l.len = m.getTotalLength();
    // ga nằm ở đâu dọc đường ray đã bo góc
    const N = Math.ceil(l.len), sm = new Float32Array((N + 1) * 2);
    for (let k = 0; k <= N; k++) { const p = m.getPointAtLength(Math.min(l.len, k)); sm[k * 2] = p.x; sm[k * 2 + 1] = p.y; }
    let from = 0;
    l.sl = l.st.map(([x, y], i) => {
      if (!i) return 0; if (i === l.total) return l.len;
      let best = from, bd = 1e9;
      for (let k = from; k <= N; k++) { const d = (sm[k * 2] - x) ** 2 + (sm[k * 2 + 1] - y) ** 2; if (d < bd) { bd = d; best = k; } }
      return (from = best);
    });
    l.xy = l.sl.map((s) => { const p = m.getPointAtLength(s); return [p.x, p.y]; });
    const had = keep.get(l.id);
    l._s = l.complete ? l.len : had != null ? Math.min(had, l.len) : trainLen(l, still ? l.lead : l.prev);
  }
  // mọi mối nối, gom về một danh sách để tấm chi tiết dùng chung
  LINKS = [...MAP.joints.map((j) => ({ ...j })), ...MAP.walks.map((w) => ({ ...w, kind: "walk" })), ...MAP.hidden.map((h) => ({ ...h, kind: "far" }))];
}
const linksOf = (id) => LINKS.map((k, i) => ({ k, i })).filter(({ k }) => k.a === id || k.b === id).map(({ k, i }) => ({ i, kind: k.kind, why: k.why, line: byId[k.a === id ? k.b : k.a] }));

/* ---------- vẽ ---------- */
let state = null;   // { kind: "line" | "link", key, ids: [tuyến đang soi], near: [tuyến có nối với tuyến đang soi] }
const badge = (l, cls = "bd") => `<span class="${cls}" style="background:${colorOf(l)}">${l.n}</span>`;
const dot = (x, y, r, fill, stroke, w) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ""}/>`;
const numCls = (n) => (n > 9 ? "bn s" : "bn");

function renderHead() {
  const real = LINES.filter((l) => !l.draft), total = real.reduce((a, l) => a + l.total, 0), done = real.reduce((a, l) => a + l.done, 0);
  const moved = real.filter((l) => l.lead > l.prev), stuck = real.filter((l) => l.stalled);
  const some = (list) => list.slice(0, 6).map((l) => `<button type="button" data-act="goto:${l.id}">${badge(l)}</button>`).join("") + (list.length > 6 ? `<span>+${list.length - 6}</span>` : "");
  head.innerHTML = `<h1>Bản đồ ý tưởng</h1><p>${LINES.length} tuyến · ${done}/${total} ga đã qua · ${real.filter((l) => l.complete).length} tuyến đã thông</p>
    ${warn ? `<p class="warn">${esc(warn)}</p>` : ""}
    <div class="news"><div><small>Từ lần trước</small><span>${moved.length ? some(moved) + " đã nhích" : "chưa tàu nào nhích"}${stuck.length ? " · " + some(stuck) + " đang nằm ga" : ""}</span></div>${moved.length ? '<button class="again" data-act="replay" type="button">↻ Xem lại</button>' : ""}</div>`;
  const opts = [["kho", "Kho của tôi"], ["mau", "9 ý tưởng mẫu"], ["thu12", "12"], ["thu20", "20"], ["thu30", "30"], ["thu45", "45 ý tưởng"]];
  foot.innerHTML = `Bản thử: xem máy tự xếp bản đồ ra sao với kho lớn nhỏ khác nhau<div>${opts.map(([k, t]) => `<a href="?data=${k}"${k === src ? ' class="on"' : ""}>${t}</a>`).join("")}</div>`;
}

function render() {
  const H = MAP.height + 74;
  let under = `<path d="${MAP.river}" fill="none" stroke="#e2ecef" stroke-width="18" stroke-linecap="round"/>`;
  for (const d of MAP.districts) under += `<text class="dist" x="${d.x.toFixed(1)}" y="${d.y.toFixed(1)}">${d.text}</text>`;
  let tracks = "", walks = "", stn = "", rings = "", chips = "", trains = "", labels = "", hits = "", hitsTop = "";
  const round = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  for (const l of LINES) {
    const c = colorOf(l), ink = inkOf(l), n = l.total, E = `data-lines="${l.id}"`;
    if (l.draft) tracks += `<path class="e" ${E} d="${l.d}" ${round} stroke="${mixHex(c, PAPER, 0.3)}" stroke-width="4" stroke-dasharray="2 8"/>`;
    else {
      if (l.complete) tracks += `<path class="e" ${E} d="${l.d}" ${round} stroke="#f0c45a" stroke-opacity=".38" stroke-width="11"/>`;
      tracks += `<path class="e" ${E} d="${l.d}" ${round} stroke="${mixHex(c, PAPER, 0.68)}" stroke-width="5"${l.stalled ? ' stroke-dasharray="1 8"' : ""}/>`;
      tracks += `<path class="e" ${E} id="so-${l.id}" d="${l.d}" ${round} stroke="${c}" stroke-width="5"/>`;
    }
    // biển số tuyến ở ga xuất phát; tuyến nhánh thì biển nằm ngay trên tuyến mẹ, có vòng mực bao quanh
    const [ox, oy] = l.st[0];
    if (!l.ring) stn += `<g class="e" ${E}>${l.draft ? dot(ox, oy, 7.4, PAPER, c, 1.6) : dot(ox, oy, 8, c)}<text class="${numCls(l.n)}" x="${ox}" y="${oy + 3.5}"${l.draft ? ` style="fill:${ink}"` : ""}>${l.n}</text></g>`;
    const next = !l.complete && !l.stalled && !l.draft ? l.steps.findIndex((s) => !s.done) + 1 : 0;
    for (let i = 1; i <= n; i++) {
      const [x, y] = l.xy[i], on = l.steps[i - 1].done, nx = i === next;
      if (l.complete && i === n) { stn += `<g class="e" ${E}>${dot(x, y, 7.5, "#fff6dc", GOLD, 1.4)}<text x="${x}" y="${y + 3.4}" text-anchor="middle" style="font:700 9px Quicksand;fill:#84610c">✦</text></g>`; continue; }
      stn += `<g class="e" ${E}>${nx ? dot(x, y, 8.6, "rgba(255,255,255,.55)", mixHex(c, PAPER, 0.35), 1.3) : ""}${dot(x, y, nx ? 4.4 : 3.7, on || nx ? "#fff" : PAPER, on || nx ? c : mixHex(c, PAPER, 0.45), 2)}</g>`;
    }
    if (!l.complete && !l.draft) {
      trains += `<g class="e train" ${E} id="tr-${l.id}"><rect x="-11" y="-6.5" width="22" height="13" rx="6.5" fill="${ink}" stroke="#fff" stroke-width="1.6"/>${[-6.4, -1.6, 3.2].map((dx) => `<rect x="${dx}" y="-2.6" width="3.2" height="4.2" rx="1" fill="#fff" fill-opacity=".94"/>`).join("")}</g>`;
      if (l.stalled) {   // tàu ngủ: chữ z bay lên, trừ khi chỗ đó đang là tên tuyến thì cho rơi xuống dưới
        const q = l._m.getPointAtLength(l._s), b = l.box, up = !(q.x + 22 > b.x0 && q.x + 6 < b.x1 && q.y - 22 < b.y1 && q.y - 4 > b.y0);
        trains += `<g class="e" ${E}><text class="zz" x="${q.x + 10}" y="${q.y + (up ? -8 : 15)}">z</text><text class="zz" x="${q.x + 16}" y="${q.y + (up ? -14 : 21)}" style="font-size:6.5px">z</text></g>`;
      }
    }
    // tên tuyến + tiến độ
    const lb = l.label, nm = fit((l.complete ? "✦ " : "") + l.name, F_NAME, lb.maxW), stt = fit(l.status, F_STAT, lb.maxW), w = Math.max(tw(nm, F_NAME), tw(stt, F_STAT));
    labels += `<g class="e lab" ${E} data-line="${l.id}"><rect x="${(lb.anchor === "start" ? lb.x : lb.x - w) - 4}" y="${lb.y1 - 13}" width="${w + 8}" height="${lb.y2 - lb.y1 + 19}" fill="transparent"/><text class="nm" x="${lb.x}" y="${lb.y1}" text-anchor="${lb.anchor}">${esc(nm)}</text><text class="stt" x="${lb.x}" y="${lb.y2}" text-anchor="${lb.anchor}" fill="${ink}">${esc(stt)}</text></g>`;
    hits += `<path class="hit" data-line="${l.id}" d="${l.d}" fill="none" stroke="transparent" stroke-width="22"/>`;
  }
  LINKS.forEach((k, i) => {
    const a = byId[k.a], b = byId[k.b], both = `data-lines="${k.a} ${k.b}"`;
    if (k.kind === "branch") {   // b tách ra từ a
      rings += `<g class="e" ${both}>${dot(k.x, k.y, 11, "#fff", INK, 1.9)}${b.draft ? dot(k.x, k.y, 7.2, PAPER, colorOf(b), 1.6) : dot(k.x, k.y, 7.6, colorOf(b))}<text class="${numCls(b.n)}" x="${k.x}" y="${k.y + 3.5}"${b.draft ? ` style="fill:${inkOf(b)}"` : ""}>${b.n}</text></g>`;
      hitsTop += `<circle data-link="${i}" cx="${k.x}" cy="${k.y}" r="15" fill="transparent"/>`;
    } else if (k.kind === "cross") {
      rings += `<g class="e" ${both}>${dot(k.x, k.y, 6.4, "#fff", INK, 1.9)}</g>`;
      hitsTop += `<circle data-link="${i}" cx="${k.x}" cy="${k.y}" r="15" fill="transparent"/>`;
    } else if (k.kind === "walk") {
      walks += `<g class="e" ${both}><line x1="${k.x}" y1="${k.y1 + 7}" x2="${k.x}" y2="${k.y2 - 7}" stroke="#8a857a" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="0.1 5"/></g>`;
      rings += `<g class="e" ${both}>${dot(k.x, k.y1, 3.3, "#fff", "#6f6b62", 1.7)}${dot(k.x, k.y2, 3.3, "#fff", "#6f6b62", 1.7)}</g>`;
      hitsTop += `<line data-link="${i}" x1="${k.x}" y1="${k.y1}" x2="${k.x}" y2="${k.y2}" stroke="transparent" stroke-width="20"/>`;
    }
  });
  for (const c of MAP.chips) {   // biển "sang tuyến khác": mối nối tới một tuyến ở xa, không kéo đường nối tới được
    const on = byId[c.on], to = c.to && byId[c.to], E = `data-lines="${c.on}${to ? " " + c.to : ""}"`;
    chips += `<g class="e" ${E}><line x1="${c.x}" y1="${c.ty + 4}" x2="${c.x}" y2="${c.y - 6}" stroke="#8a857a" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0.1 3.2"/>${to ? dot(c.x, c.y, 5.7, colorOf(to), "#fff", 1) + `<text class="cn" x="${c.x}" y="${c.y + 2.6}">${to.n}</text>` : dot(c.x, c.y, 5.7, "#b9b2a3", "#fff", 1) + `<text class="cn" x="${c.x}" y="${c.y + 2.6}">+${c.more}</text>`}</g>`;
    const li = to ? LINKS.findIndex((k) => k.kind === "far" && ((k.a === c.on && k.b === c.to) || (k.b === c.on && k.a === c.to))) : -1;
    hitsTop += li >= 0 ? `<circle data-link="${li}" cx="${c.x}" cy="${c.y}" r="9" fill="transparent"/>` : `<circle data-line="${on.id}" cx="${c.x}" cy="${c.y}" r="9" fill="transparent"/>`;
  }
  // chú giải
  let ly = MAP.height + 14, lg = "", x = 16;
  const word = (t, gap = 12) => { lg += `<text class="lg" x="${x}" y="${ly + 3}">${t}</text>`; x += t.length * 4.3 + gap; };
  lg += dot(x + 4, ly, 3.4, "#fff", "#8a857a", 1.8); x += 12; word("đã qua");
  lg += dot(x + 6, ly, 6.4, "rgba(255,255,255,.6)", "#c9c3b6", 1.1) + dot(x + 6, ly, 3.4, "#fff", "#8a857a", 1.8); x += 17; word("ga tới");
  lg += dot(x + 4, ly, 3.4, PAPER, "#c9c3b6", 1.8); x += 12; word("chưa tới");
  lg += `<rect x="${x}" y="${ly - 4}" width="14" height="8" rx="4" fill="#6c6a66"/>`; x += 19; word("ý tưởng đang ở đây");
  ly += 20; x = 16;
  lg += dot(x + 6, ly, 6.2, "#fff", INK, 1.5) + dot(x + 6, ly, 3.6, "#8a857a") + `<text class="lg" x="${x + 17}" y="${ly + 3}">tách nhánh hoặc cắt nhau: hai ý tưởng có liên quan</text>`;
  ly += 19;
  lg += `<line x1="${x + 1}" y1="${ly}" x2="${x + 19}" y2="${ly}" stroke="#8a857a" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="0.1 5"/><text class="lg" x="${x + 26}" y="${ly + 3}">lối đi bộ</text>`;
  lg += dot(x + 82, ly, 5.2, "#8a857a", "#fff", 1) + `<text class="cn" x="${x + 82}" y="${ly + 2.6}">7</text><text class="lg" x="${x + 92}" y="${ly + 3}">biển số: nối với một tuyến không nằm sát bên</text>`;

  svg.setAttribute("viewBox", `0 0 390 ${H}`);
  svg.innerHTML = under + tracks + walks + stn + rings + chips + trains + labels + lg + hits + hitsTop;
  for (const l of LINES) place(l);
  applyFocus(); renderHead();
}

function place(l) {   // đặt tàu và đoạn ray đã đi theo l._s
  const so = $("#so-" + CSS.escape(l.id)), tr = $("#tr-" + CSS.escape(l.id));
  if (so) { so.setAttribute("stroke-dasharray", `${l._s.toFixed(1)} 4000`); so.setAttribute("stroke-opacity", l._s > parkAt(l) + 0.5 || l.lead > 0 ? 1 : 0); }
  if (!tr) return;
  const p = l._m.getPointAtLength(l._s), a = l._m.getPointAtLength(Math.max(0, l._s - 1.5)), b = l._m.getPointAtLength(Math.min(l.len, l._s + 1.5));
  let ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
  tr.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
}
function glide(l, to) {   // tàu lướt dọc ray tới vị trí mới
  const from = l._s, dist = Math.abs(to - from);
  if (still || dist < 0.5) { l._s = to; place(l); return Promise.resolve(); }
  const ms = Math.min(1700, 520 + dist * 5), t0 = performance.now();
  return new Promise((res) => {
    let over = false; const end = () => { if (over) return; over = true; l._s = to; place(l); res(); };
    const tick = (now) => { if (over) return; const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; l._s = from + (to - from) * e; place(l); k < 1 ? requestAnimationFrame(tick) : end(); };
    requestAnimationFrame(tick); setTimeout(end, ms + 500);
  });
}
function applyFocus() {
  const ids = state ? state.ids : [], near = state ? state.near : [];
  svg.classList.toggle("focus", ids.length > 0);
  for (const el of svg.querySelectorAll(".e")) {
    const mine = (el.dataset.lines || "").split(" ");
    el.classList.toggle("on", mine.some((id) => ids.includes(id)));
    el.classList.toggle("near", mine.some((id) => near.includes(id)));
  }
}

/* ---------- tấm chi tiết ---------- */
function strip(l) {   // sơ đồ tuyến duỗi thẳng, như tấm dán trong toa tàu
  const n = l.total, p = l.lead, c = colorOf(l), step = n ? Math.min(58, 250 / n) : 0, x0 = 20, yL = 100;
  const next = !l.complete && !l.stalled ? l.steps.findIndex((s) => !s.done) + 1 || -1 : -1;
  let h = `<svg class="strip" viewBox="0 0 358 128" xmlns="${NS}">`;
  if (l.draft) h += `<line x1="${x0}" y1="${yL}" x2="${x0 + 150}" y2="${yL}" stroke="${mixHex(c, CARD, 0.3)}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 8"/>`;
  if (n) h += `<line x1="${x0}" y1="${yL}" x2="${x0 + n * step}" y2="${yL}" stroke="${mixHex(c, CARD, 0.68)}" stroke-width="5" stroke-linecap="round"/>`;
  if (p) h += `<line x1="${x0}" y1="${yL}" x2="${x0 + p * step}" y2="${yL}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * step, on = i === 0 || l.steps[i - 1].done, nx = i === next, name = i ? l.steps[i - 1].text : "Ghi lại ý tưởng";
    if (i === 0) h += dot(x, yL, 4.6, c) + dot(x, yL, 1.7, CARD);
    else h += (nx ? dot(x, yL, 8.4, "rgba(255,255,255,.6)", mixHex(c, CARD, 0.35), 1.3) : "") + dot(x, yL, nx ? 4.4 : 3.7, on || nx ? "#fff" : CARD, on || nx ? c : mixHex(c, CARD, 0.45), 2);
    h += `<text transform="translate(${(x + 3).toFixed(1)} ${yL - 13}) rotate(-38)" fill="${nx ? INK : on ? "#6d6960" : "#a8a297"}"${nx ? ' style="font-weight:800"' : ""}>${esc(cut(name, n > 8 ? 18 : 22))}</text>`;
  }
  if (!l.complete && !l.draft) { const x = x0 + p * step; h += `<rect x="${x - 9}" y="${yL - 5.5}" width="18" height="11" rx="5.5" fill="${inkOf(l)}" stroke="#fff" stroke-width="1.5"/>`; }
  return h + "</svg>";
}
function sheetLine(l) {
  const n = l.total, c = colorOf(l), nx = M.nextStep(l.idea), rel = linksOf(l.id);
  let h = `<div class="sh-head">${badge(l)}<div class="sh-t"><b>${esc(l.name)}</b><small>${l.draft ? "chưa vạch tuyến" : `${l.done}/${n} ga`} · đụng lần cuối ${esc(l.touched)}</small></div><button class="x" data-act="close" type="button" aria-label="Đóng">×</button></div>${strip(l)}`;
  if (l.draft) h += `<div class="next"><div><small>Chưa có ga nào</small><b>Mới ghi lại, chưa vạch tuyến</b></div><button class="go" data-act="plan" type="button" style="background:${c}">Nhờ AI vạch tuyến</button></div>`;
  else if (l.complete) h += `<div class="next"><div><small>Đã thông tuyến ${esc(M.agoText(l.idea.dragonAt))}</small><b>✦ Cả ${n} ga đều đã qua</b></div></div>`;
  else if (l.ready) h += `<div class="next"><div><small>Tàu đã tới ga cuối</small><b>Xong hết rồi, chốt lại thôi</b></div><button class="go" data-act="cut" type="button" style="background:${GOLD}">Cắt băng thông tuyến ✦</button></div>`;
  else {
    h += `<div class="next"><div><small>Ga tới</small><b>${esc(nx.text)}</b></div><button class="go" data-act="advance" type="button" style="background:${l.stalled ? l.col : c}">Tàu tới ga này ✓</button></div>`;
    if (l.stalled) h += `<p class="note">Tàu nằm ga ${l.stalled} ngày nên tuyến ngả xám. Qua thêm một ga là tuyến có màu lại.</p>`;
  }
  if (rel.length) h += `<div class="rel"><span>Nối với</span>${rel.map((r) => `<button type="button" data-act="link:${r.i}" title="${esc(r.why)}">${badge(r.line)}${esc(cut(r.line.name, 30))}</button>`).join("")}</div>`;
  return h;
}
function sheetLink(k) {
  const a = byId[k.a], b = byId[k.b];
  const title = k.kind === "branch" ? `Tuyến ${b.n} tách nhánh từ tuyến ${a.n}` : k.kind === "cross" ? `Tuyến ${a.n} và tuyến ${b.n} cắt nhau` : k.kind === "walk" ? `Lối đi bộ giữa tuyến ${a.n} và tuyến ${b.n}` : `Tuyến ${a.n} nối với tuyến ${b.n}`;
  const why = k.why ? k.why[0].toUpperCase() + k.why.slice(1) + (/[.!?…]$/.test(k.why) ? "" : ".") : "App chưa ghi lý do cho mối nối này.";
  return `<div class="sh-head">${k.kind === "walk" || k.kind === "far" ? '<span class="dots">···</span>' : '<span class="cps"></span>'}<div class="sh-t"><b>${title}</b><small>${k.kind === "far" ? "Hai ý tưởng có liên quan · hai tuyến không nằm sát nhau nên ghi bằng biển số" : "Hai ý tưởng có liên quan với nhau"}</small></div><button class="x" data-act="close" type="button" aria-label="Đóng">×</button></div>
    <p class="note">${esc(why)}</p><div class="rows">${[a, b].map((l) => `<button type="button" data-act="goto:${l.id}">${badge(l)}<div><b>${esc(l.name)}</b><small>${esc(l.status)}</small></div></button>`).join("")}</div>`;
}
function open(kind, key) {
  const lines = kind === "line" ? [byId[key]] : [byId[LINKS[key].a], byId[LINKS[key].b]];
  if (lines.some((l) => !l)) return close();
  const ids = lines.map((l) => l.id);
  state = { kind, key, ids, near: kind === "line" ? linksOf(key).map((r) => r.line.id) : [] };
  sheet.innerHTML = kind === "line" ? sheetLine(lines[0]) : sheetLink(LINKS[key]);
  phone.classList.add("open"); applyFocus();
  if (tron) return;
  // cuộn cho phần đang soi nằm giữa khoảng trống phía trên tấm chi tiết
  const ys = lines.flatMap((l) => l.pts.map((p) => p[1])), mid = (Math.min(...ys) + Math.max(...ys)) / 2, k = svg.clientWidth / 390, sh = sheet.offsetHeight;
  spacer.style.height = sh + "px";
  scroller.scrollTo({ top: Math.max(0, head.offsetHeight + mid * k - (scroller.clientHeight - sh) / 2), behavior: still ? "auto" : "smooth" });
}
function close() { state = null; phone.classList.remove("open"); spacer.style.height = "0px"; applyFocus(); }
let toastTimer = 0;
function toast(t) { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("on"), 2600); }

/* ---------- hành động ---------- */
let busy = false;
async function refresh() {   // kho vừa đổi: xếp lại, vẽ lại, tàu nào đổi chỗ thì lướt tới
  const before = new Map(LINES.map((l) => [l.id, l.lead]));
  build(); render();
  if (state) { state.kind === "line" && byId[state.key] ? open("line", state.key) : close(); }
  const movers = LINES.filter((l) => before.has(l.id) && before.get(l.id) !== l.lead && !l.complete && !l.draft);
  await Promise.all(movers.map((l) => glide(l, trainLen(l, l.lead))));
}
async function replay() {
  const movers = LINES.filter((l) => !l.complete && !l.draft && l.lead > l.prev);
  for (const l of movers) { l._s = trainLen(l, l.prev); place(l); }
  await new Promise((r) => setTimeout(r, 450));
  await Promise.all(movers.map((l) => glide(l, trainLen(l, l.lead))));
}
async function act(name) {
  if (name === "close") return close();
  if (name === "replay") { close(); scroller.scrollTo({ top: 0, behavior: "smooth" }); return replay(); }
  if (name.startsWith("goto:")) return open("line", name.slice(5));
  if (name.startsWith("link:")) return open("link", +name.slice(5));
  if (name === "plan") return toast("Trong app, AI sẽ vạch các ga cho ý tưởng này");
  if (!state || state.kind !== "line") return;
  const l = byId[state.key]; if (!l) return;
  busy = true;
  try {
    if (name === "advance") { const nx = M.nextStep(l.idea); if (nx) { api.toggle(l.id, nx.id); await refresh(); } }
    if (name === "cut") { api.dragon(l.id); await refresh(); if (byId[l.id] && byId[l.id].complete) toast(`✦ Thông tuyến ${l.n}: ${l.name}`); }
  } finally { busy = false; }
}
svg.addEventListener("click", (e) => {
  const t = e.target, k = t.closest("[data-link]"), ln = t.closest("[data-line]");
  if (k) open("link", +k.dataset.link); else if (ln) open("line", ln.dataset.line); else close();
});
for (const el of [sheet, head]) el.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) act(b.dataset.act); });
$("#cap").addEventListener("click", () => toast("Bản thử: ghi ý tưởng mới thì vẫn làm trong app"));
if (!local) S.subscribe(() => { if (!busy) refresh(); });   // app ở cửa sổ khác vừa ghi: vẽ lại

try { await Promise.all([document.fonts.load("700 12px Quicksand"), document.fonts.load("600 12px Nunito")]); } catch (e) { /* thiếu phông thì dùng phông máy */ }
build(); render();
if (!still) replay();
globalThis.__map = { get LINES() { return LINES; }, get MAP() { return MAP; }, get LINKS() { return LINKS; }, open, close, act, check: () => check(MAP) };
