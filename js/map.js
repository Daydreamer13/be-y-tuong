// map.js — màn hình chính của app: BẢN ĐỒ TUYẾN TÀU.
// Mỗi ý tưởng là một tuyến, mỗi bước là một ga, con tàu đậu ở ga vừa làm xong. Ý tưởng liên quan thì tách nhánh, cắt nhau,
// nối bằng lối đi bộ, hoặc treo một biển số nhỏ. Bố cục do layout.js tự xếp; file này lo phần vẽ (SVG), cho tàu chạy,
// làm mờ các tuyến khác khi đang xem một tuyến, và cuộn tới đúng chỗ.

import * as M from "./model.js";
import { layout, check } from "./layout.js";

const NS = "http://www.w3.org/2000/svg";
export const PAPER = "#f3eee3", CARD = "#fffdf8", INK = "#23232b", GOLD = "#c99a2e", GREY = "#9aa2b2";
const PALETTE = ["#d8433f", "#2f8fd8", "#f0803c", "#3f9d7a", "#7a5cd6", "#e0559a", "#1fae8c", "#4a63c9", "#5c9e4a", "#b0508f", "#2aa3b8", "#9a78d0"];
const F_NAME = "700 11.5px Quicksand, system-ui, sans-serif", F_STAT = "600 9.5px Nunito, system-ui, sans-serif";
const DEV = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

/** Mọi chữ do người dùng nhập đều đi qua đây trước khi ghép vào SVG. */
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
const mixHex = (a, b, t) => { const p = hex(a), q = hex(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
let pen = null;
const tw = (t, font) => { if (!pen) pen = document.createElement("canvas").getContext("2d"); pen.font = font; return pen.measureText(t).width; };
/** Cắt chữ cho vừa bề rộng, thêm dấu ba chấm. */
function fit(t, font, max) {
  if (tw(t, font) <= max) return t;
  let lo = 0, hi = t.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tw(t.slice(0, m).trimEnd() + "…", font) <= max) lo = m; else hi = m - 1; }
  return t.slice(0, lo).trimEnd() + "…";
}
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; };
/** Đường ray đi qua các điểm gãy, bo tròn ở góc. */
function pathD(pts, r = 9) {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const b = pts[i], u = unit(b, pts[i - 1]), v = unit(b, pts[i + 1]);
    d += ` L${(b[0] + u[0] * r).toFixed(1)} ${(b[1] + u[1] * r).toFixed(1)} Q${b[0].toFixed(1)} ${b[1].toFixed(1)} ${(b[0] + v[0] * r).toFixed(1)} ${(b[1] + v[1] * r).toFixed(1)}`;
  }
  const e = pts[pts.length - 1];
  return d + ` L${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
}
const dot = (x, y, r, fill, stroke, w) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ""}/>`;
const numCls = (n) => (n > 9 ? "bn s" : "bn");

/* "Từ lần trước": mốc là lúc bắt đầu LƯỢT MỞ APP TRƯỚC. Mở lại trong vòng vài giờ vẫn tính là cùng một lượt,
   nên tải lại trang không làm mất phần "đã nhích". */
const K_SEEN = "byt:seen", VISIT_GAP = 3 * 3_600_000;
function sinceMark(now) {
  try {
    const o = JSON.parse(localStorage.getItem(K_SEEN) || "null") || {};
    let cur = Number(o.cur) || 0, prev = Number(o.prev) || 0;
    if (!cur || now - cur > VISIT_GAP) { prev = cur; cur = now; localStorage.setItem(K_SEEN, JSON.stringify({ cur, prev })); }
    return prev || now;
  } catch (e) { return now; }
}

/**
 * @param {object} o
 *   scroller  phần tử cuộn chứa bản đồ          svg, meas  hai thẻ <svg>: bản đồ, và chỗ đo đường ray (không hiện ra)
 *   statEl, newsEl  dòng số liệu và thẻ "Từ lần trước"   spaceEl  khoảng đệm cuối trang (nhường chỗ cho tấm chi tiết)
 *   source    { active(): ý tưởng đang mở, all(): mọi ý tưởng }
 *   onLine(id), onLink(mốiNối), onBlank()  người dùng chạm vào một tuyến, một nút nối, hay chỗ trống
 *   band()    khoảng màn hình đang nhìn thấy bản đồ: { top, bottom } (px)
 *   still     không cho tàu chạy lướt, không cuộn mượt        since  (chỉ để thử) coi lượt mở trước là lúc này
 */
export function createMap({ scroller, svg, meas, statEl, newsEl, spaceEl, source, onLine, onLink, onBlank, band, still = false, since = null }) {
  const sinceAt = since != null ? since : sinceMark(Date.now());
  let LINES = [], byId = new Map(), MAP = null, LINKS = [], nums = new Map();
  let state = null;          // { ids: [tuyến đang soi], near: [tuyến có nối với tuyến đang soi] }
  let visible = true, stale = true, dirty = true, first = true, gen = 0, lastScroll = "";
  const moves = new Set();   // những tuyến có tàu cần chạy tới chỗ mới

  /* ---------- từ ý tưởng ra tuyến ---------- */
  /** Số ga đã qua liền nhau tính từ đầu tuyến: tàu đậu ở đó. */
  const lead = (idea, before = Infinity) => { let i = 0; while (i < idea.steps.length && idea.steps[i].done && (idea.steps[i].doneAt || 0) <= before) i++; return i; };
  const colorOf = (l) => (l.complete ? GOLD : l.stalled ? GREY : l.col);
  const inkOf = (l) => mixHex(colorOf(l), "#000000", 0.3);
  const parkAt = (l) => (l.ring ? 24 : 18);                 // tàu chưa khởi hành thì đậu ngay sau biển số tuyến
  const trainLen = (l, p) => Math.max(l.sl[p], parkAt(l));
  function statusText(l) {
    const n = l.total;
    if (l.pending) return "đang vạch tuyến…";
    if (l.failed) return "mới ghi · chưa vạch được tuyến";
    if (l.draft) return "mới ghi · chưa vạch tuyến";
    if (l.complete) return `${n}/${n} ga · đã thông tuyến`;
    if (l.ready) return `${n}/${n} ga · tới ga cuối, chờ cắt băng`;
    if (l.stalled) return `${l.done}/${n} ga · tàu nằm ga ${l.stalled} ngày`;
    const nx = M.nextStep(l.idea);
    return l.done ? `${l.done}/${n} ga · ga tới: ${nx ? nx.text : ""}` : `0/${n} ga · chưa khởi hành`;
  }

  function build() {
    const t = Date.now(), old = byId;
    gen++;
    nums = new Map([...source.all()].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1)).map((i, k) => [i.id, k + 1]));
    LINES = source.active().map((idea) => {
      const p = M.progress(idea), n = nums.get(idea.id) || 0, now = lead(idea);
      const l = { id: idea.id, idea, n, name: idea.title, steps: idea.steps, total: p.total, done: p.done, lead: now, prev: Math.min(now, lead(idea, sinceAt)), col: PALETTE[Math.max(0, n - 1) % PALETTE.length],
        draft: !p.total, complete: !!idea.dragonAt, ready: M.isReady(idea), stalled: M.sleepLevel(idea, t) === 2 ? M.restDays(idea, t) : 0,
        pending: idea.ai === "pending" && !p.total, failed: idea.ai === "error" && !p.total };
      l.status = statusText(l);
      return l;
    });
    byId = new Map(LINES.map((l) => [l.id, l]));
    MAP = layout(LINES.map((l) => ({ id: l.id, steps: l.total, cat: l.idea.cat, created: l.idea.created, links: l.idea.links, nameW: tw((l.complete ? "✦ " : "") + l.name, F_NAME), statW: tw(l.status, F_STAT) })));
    if (DEV) { const bad = check(MAP); if (bad.length) console.warn("Bản đồ có chỗ đè nhau:", bad); }
    // màu: mỗi tuyến có màu riêng theo số thứ tự, nhưng trong cùng một cụm thì không để hai tuyến trùng màu (tuyến cũ được giữ màu)
    const units = new Map();
    for (const g of MAP.lines) { if (!units.has(g.unit)) units.set(g.unit, []); units.get(g.unit).push(byId.get(g.id)); }
    for (const group of units.values()) {
      const used = new Set();
      for (const l of group.sort((a, b) => a.n - b.n)) { let k = Math.max(0, l.n - 1) % PALETTE.length; while (used.has(k)) k = (k + 1) % PALETTE.length; used.add(k); l.col = PALETTE[k]; }
    }
    meas.innerHTML = "";
    for (const g of MAP.lines) {
      const l = byId.get(g.id);
      Object.assign(l, { pts: g.pts, st: g.st, label: g.label, box: g.box, ring: g.ring, d: pathD(g.pts), gen });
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
      // tàu đứng ở đâu: vừa qua thêm ga (hoặc đang chạy dở) thì giữ chỗ cũ rồi lướt tới; còn lại thì đứng đúng ga của nó
      const o = old.get(l.id), target = trainLen(l, l.lead);
      if (l.complete) l._s = l.len;
      else if (o && o._s != null && !o.complete && !o.draft && (o.lead !== l.lead || o.moving || moves.has(l.id))) { l._s = Math.min(o._s, l.len); moves.add(l.id); }
      else if (first && !still && l.prev < l.lead) { l._s = trainLen(l, l.prev); moves.add(l.id); }
      else l._s = target;
    }
    for (const id of [...moves]) { const l = byId.get(id); if (!l || l.complete || l.draft) moves.delete(id); }
    // mọi mối nối, gom về một danh sách
    LINKS = [...MAP.joints.map((j) => ({ ...j })), ...MAP.walks.map((w) => ({ ...w, kind: "walk", y: (w.y1 + w.y2) / 2 })), ...MAP.hidden.map((k) => ({ ...k, kind: "far" }))];
    first = false; stale = false; dirty = true;
  }
  const ensure = () => { if (stale) build(); };
  const linksOf = (id) => LINKS.filter((k) => k.a === id || k.b === id).map((k) => ({ kind: k.kind, why: k.why, line: byId.get(k.a === id ? k.b : k.a) })).filter((r) => r.line);

  /* ---------- vẽ ---------- */
  const badge = (l) => `<span class="bd${l.draft ? " bd--draft" : ""}" style="--bc:${colorOf(l)}">${l.n}</span>`;

  function renderHead() {
    const real = LINES.filter((l) => !l.draft), total = real.reduce((a, l) => a + l.total, 0), done = real.reduce((a, l) => a + l.done, 0), gold = real.filter((l) => l.complete).length;
    statEl.textContent = LINES.length ? `${LINES.length} tuyến` + (total ? ` · ${done}/${total} ga đã qua` : "") + (gold ? ` · ${gold} tuyến đã thông` : "") : "";
    // bốn loại tin, mỗi tuyến chỉ nằm ở một loại: vừa thông tuyến > vừa nhích > vừa mở; tàu nằm ga thì báo riêng
    const opened = real.filter((l) => l.complete && (l.idea.dragonAt || 0) > sinceAt);
    const moved = real.filter((l) => l.lead > l.prev && !opened.includes(l));
    const fresh = LINES.filter((l) => (l.idea.created || 0) > sinceAt && !opened.includes(l) && !moved.includes(l));
    const stuck = real.filter((l) => l.stalled);
    newsEl.hidden = !(opened.length || moved.length || fresh.length || stuck.length);
    if (newsEl.hidden) { newsEl.innerHTML = ""; return; }
    const some = (list) => list.slice(0, 5).map((l) => `<button type="button" data-act="goto:${l.id}" aria-label="Tuyến ${l.n}: ${esc(l.name)}">${badge(l)}</button>`).join("") + (list.length > 5 ? `<b>+${list.length - 5}</b>` : "");
    const parts = [];
    if (opened.length) parts.push(some(opened) + " đã thông tuyến");
    if (moved.length) parts.push(some(moved) + " đã nhích");
    if (fresh.length) parts.push(some(fresh) + " mới mở");
    if (!parts.length) parts.push("chưa tàu nào nhích");
    if (stuck.length) parts.push(some(stuck) + " đang nằm ga");
    newsEl.innerHTML = `<div><small>Từ lần trước</small><span>${parts.map((p) => `<i class="np">${p}</i>`).join("")}</span></div>${moved.some((l) => !l.complete) ? '<button class="again" data-act="replay" type="button">↻ Xem lại</button>' : ""}`;
  }

  function render() {
    dirty = false;
    renderHead();
    svg.style.display = LINES.length ? "" : "none";
    if (!LINES.length) { svg.innerHTML = ""; return; }
    const H = MAP.height + 74;
    let under = `<path d="${MAP.river}" fill="none" stroke="#e2ecef" stroke-width="18" stroke-linecap="round"/>`;
    for (const d of MAP.districts) under += `<text class="dist" x="${d.x.toFixed(1)}" y="${d.y.toFixed(1)}">${d.text}</text>`;
    let tracks = "", walks = "", stn = "", rings = "", chips = "", trains = "", labels = "", hits = "", hitsTop = "";
    const round = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    for (const l of LINES) {
      const c = colorOf(l), ink = inkOf(l), n = l.total, E = `data-lines="${l.id}"`;
      if (l.draft) tracks += `<path class="e${l.pending ? " pend" : ""}" ${E} d="${l.d}" ${round} stroke="${mixHex(c, PAPER, 0.3)}" stroke-width="4" stroke-dasharray="2 8"/>`;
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
      // tên tuyến + tiến độ (bấm được, và đi tới được bằng bàn phím)
      const lb = l.label, nm = fit((l.complete ? "✦ " : "") + l.name, F_NAME, lb.maxW), stt = fit(l.status, F_STAT, lb.maxW), w = Math.max(tw(nm, F_NAME), tw(stt, F_STAT));
      labels += `<g class="e lab" ${E} data-line="${l.id}" tabindex="0" role="button" aria-label="Tuyến ${l.n}: ${esc(l.name)}. ${esc(l.status)}"><rect x="${(lb.anchor === "start" ? lb.x : lb.x - w) - 4}" y="${lb.y1 - 13}" width="${w + 8}" height="${lb.y2 - lb.y1 + 19}" fill="transparent"/><text class="nm" x="${lb.x}" y="${lb.y1}" text-anchor="${lb.anchor}">${esc(nm)}</text><text class="stt" x="${lb.x}" y="${lb.y2}" text-anchor="${lb.anchor}" fill="${ink}">${esc(stt)}</text></g>`;
      hits += `<path class="hit" data-line="${l.id}" d="${l.d}" fill="none" stroke="transparent" stroke-width="22"/>`;
    }
    LINKS.forEach((k, i) => {
      const b = byId.get(k.b), both = `data-lines="${k.a} ${k.b}"`;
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
    for (const c of MAP.chips) {   // biển số: mối nối tới một tuyến không nằm sát bên, không kéo đường nối tới được
      const to = c.to && byId.get(c.to), E = `data-lines="${c.on}${to ? " " + c.to : ""}"`;
      chips += `<g class="e" ${E}><line x1="${c.x}" y1="${c.ty + 4}" x2="${c.x}" y2="${c.y - 6}" stroke="#8a857a" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="0.1 3.2"/>${to ? dot(c.x, c.y, 5.7, colorOf(to), "#fff", 1) + `<text class="cn" x="${c.x}" y="${c.y + 2.6}">${to.n}</text>` : dot(c.x, c.y, 5.7, "#b9b2a3", "#fff", 1) + `<text class="cn" x="${c.x}" y="${c.y + 2.6}">+${c.more}</text>`}</g>`;
      const li = to ? LINKS.findIndex((k) => k.kind === "far" && ((k.a === c.on && k.b === c.to) || (k.b === c.on && k.a === c.to))) : -1;
      hitsTop += li >= 0 ? `<circle data-link="${li}" data-y="${c.y}" cx="${c.x}" cy="${c.y}" r="9" fill="transparent"/>` : `<circle data-line="${c.on}" cx="${c.x}" cy="${c.y}" r="9" fill="transparent"/>`;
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
    applyFocus();
  }

  const el = (prefix, id) => svg.querySelector("#" + CSS.escape(prefix + id));
  /** Đặt tàu và đoạn ray đã đi theo l._s. */
  function place(l) {
    const so = el("so-", l.id), tr = el("tr-", l.id);
    if (so) { so.setAttribute("stroke-dasharray", `${l._s.toFixed(1)} 4000`); so.setAttribute("stroke-opacity", l._s > parkAt(l) + 0.5 || l.lead > 0 ? 1 : 0); }
    if (!tr) return;
    const p = l._m.getPointAtLength(l._s), a = l._m.getPointAtLength(Math.max(0, l._s - 1.5)), b = l._m.getPointAtLength(Math.min(l.len, l._s + 1.5));
    let ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
    tr.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
  }
  /** Tàu lướt dọc ray tới vị trí mới. Bản đồ vừa được xếp lại giữa chừng thì lượt chạy này dừng, lượt mới chạy tiếp từ chỗ đó. */
  function glide(l, to) {
    const from = l._s, dist = Math.abs(to - from), g = gen;
    if (still || dist < 0.5) { l._s = to; l.moving = false; place(l); return Promise.resolve(); }
    l.moving = true;
    const ms = Math.min(1700, 520 + dist * 5), t0 = performance.now();
    return new Promise((res) => {
      let over = false;
      const end = (snap) => { if (over) return; over = true; if (snap) { l._s = to; l.moving = false; place(l); } res(); };
      const tick = (now) => {
        if (over) return;
        if (g !== gen) return end(false);
        const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        l._s = from + (to - from) * e; place(l);
        if (k < 1) requestAnimationFrame(tick); else end(true);
      };
      requestAnimationFrame(tick); setTimeout(() => end(g === gen), ms + 500);
    });
  }
  function runMoves() {
    const list = [...moves].map((id) => byId.get(id)).filter(Boolean);
    moves.clear();
    return Promise.all(list.map((l) => glide(l, trainLen(l, l.lead))));
  }
  function applyFocus() {
    const ids = state ? state.ids : [], near = state ? state.near : [];
    svg.classList.toggle("focus", ids.length > 0);
    for (const e of svg.querySelectorAll(".e")) {
      const mine = (e.dataset.lines || "").split(" ");
      e.classList.toggle("on", mine.some((id) => ids.includes(id)));
      e.classList.toggle("near", mine.some((id) => near.includes(id)));
    }
  }

  /* ---------- cuộn tới chỗ đang soi ---------- */
  function scrollToLines(ids, b, at, force) {
    if (!visible || !b) return;
    const key = ids.join("|") + "@" + Math.round(b.top / 30) + ":" + Math.round(b.bottom / 30);
    if (!force && key === lastScroll) return;
    lastScroll = key;
    spaceEl.style.height = (b.pad || 0) + "px";
    const lines = ids.map((id) => byId.get(id));
    const ys = lines.flatMap((l) => l.pts.map((p) => p[1]));
    const r = svg.getBoundingClientRect(), k = r.width / 390, sr = scroller.getBoundingClientRect();
    const y0 = Math.min(...ys, ...lines.map((l) => l.label.y1 - 12)), y1 = Math.max(...ys) + 20;
    // Cả tuyến lọt trong khoảng nhìn thấy thì đặt nó vào giữa; tuyến quá cao thì ưu tiên chỗ có tên tuyến (hoặc nút nối đang xem).
    let mid = (y0 + y1) / 2;
    if ((y1 - y0) * k > b.bottom - b.top) mid = at != null ? at : lines.reduce((a, l) => a + (l.label.y1 + l.label.y2 + 20) / 2, 0) / lines.length;
    const top = r.top - sr.top + scroller.scrollTop + mid * k - ((b.top + b.bottom) / 2 - sr.top);
    scroller.scrollTo({ top: Math.max(0, top), behavior: still ? "auto" : "smooth" });
  }

  /**
   * Soi một tuyến ({ line: id }) hoặc một mối nối ({ link: [a, b], at: y }); null là thôi soi.
   * `b` là khoảng màn hình còn thấy bản đồ (kèm `pad`: phần cuối trang cần đệm thêm vì bị tấm chi tiết che).
   */
  function focus(target, b) {
    ensure();
    if (visible && dirty) render();
    const ids = target ? (target.line ? [target.line] : target.link) : null;
    if (!ids || ids.some((id) => !byId.has(id))) { state = null; lastScroll = ""; spaceEl.style.height = "0px"; applyFocus(); return; }
    state = { ids, near: target.line ? linksOf(target.line).map((r) => r.line.id) : [], at: target.at };
    applyFocus();
    scrollToLines(ids, b, target.at, false);
  }
  /** Cuộn tới một tuyến và làm nó nổi lên trong chốc lát (ý tưởng vừa ghi nằm ở đâu trên bản đồ). */
  function flash(id) {
    ensure();
    if (!visible || !byId.has(id)) return;
    if (dirty) render();
    const tmp = { ids: [id], near: [], temp: true };
    state = tmp; applyFocus();
    scrollToLines([id], band(), null, true);
    setTimeout(() => { if (state === tmp) { state = null; lastScroll = ""; applyFocus(); } }, 2000);
  }

  /* ---------- sơ đồ tuyến duỗi thẳng (dán trong tấm chi tiết, như tấm sơ đồ trong toa tàu) ---------- */
  function strip(id) {
    ensure();
    const l = byId.get(id);
    if (!l) return "";
    const n = l.total, p = l.lead, c = colorOf(l), step = n ? Math.min(58, 250 / n) : 0, x0 = 20, yL = 100;
    const next = !l.complete && !l.stalled ? l.steps.findIndex((s) => !s.done) + 1 || -1 : -1;
    let s = `<svg class="strip" viewBox="0 0 358 128" xmlns="${NS}" role="img" aria-label="Sơ đồ tuyến: ${l.done}/${n} ga đã qua">`;
    if (l.draft) s += `<line x1="${x0}" y1="${yL}" x2="${x0 + 150}" y2="${yL}" stroke="${mixHex(c, CARD, 0.3)}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 8"/>`;
    if (n) s += `<line x1="${x0}" y1="${yL}" x2="${x0 + n * step}" y2="${yL}" stroke="${mixHex(c, CARD, 0.68)}" stroke-width="5" stroke-linecap="round"/>`;
    if (p) s += `<line x1="${x0}" y1="${yL}" x2="${x0 + p * step}" y2="${yL}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * step, on = i === 0 || l.steps[i - 1].done, nx = i === next, name = i ? l.steps[i - 1].text : "Ghi lại ý tưởng";
      if (i === 0) s += dot(x, yL, 4.6, c) + dot(x, yL, 1.7, CARD);
      else s += (nx ? dot(x, yL, 8.4, "rgba(255,255,255,.6)", mixHex(c, CARD, 0.35), 1.3) : "") + dot(x, yL, nx ? 4.4 : 3.7, on || nx ? "#fff" : CARD, on || nx ? c : mixHex(c, CARD, 0.45), 2);
      s += `<text transform="translate(${(x + 3).toFixed(1)} ${yL - 13}) rotate(-38)" fill="${nx ? INK : on ? "#6d6960" : "#a8a297"}"${nx ? ' style="font-weight:800"' : ""}>${esc(cut(name, n > 8 ? 18 : 22))}</text>`;
    }
    if (!l.complete && !l.draft) { const x = x0 + p * step; s += `<rect x="${x - 9}" y="${yL - 5.5}" width="18" height="11" rx="5.5" fill="${inkOf(l)}" stroke="#fff" stroke-width="1.5"/>`; }
    return s + "</svg>";
  }

  /* ---------- chạm ---------- */
  function hit(t) {
    const k = t.closest("[data-link]"), ln = t.closest("[data-line]");
    if (k) { const link = LINKS[+k.dataset.link]; if (link) onLink({ a: link.a, b: link.b, kind: link.kind, why: link.why, at: k.dataset.y != null ? +k.dataset.y : link.y }); }
    else if (ln) onLine(ln.dataset.line);
    else onBlank();
  }
  svg.addEventListener("click", (e) => hit(e.target));
  svg.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".lab")) { e.preventDefault(); hit(e.target); } });
  newsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "replay") { onBlank(); scroller.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); replay(); }
    else if (b.dataset.act.startsWith("goto:")) onLine(b.dataset.act.slice(5));
  });

  /** Cho các tàu đã nhích từ lần trước chạy lại từ chỗ cũ tới chỗ hiện giờ. */
  async function replay() {
    ensure();
    if (!visible || still) return;
    if (dirty) render();
    const movers = LINES.filter((l) => !l.complete && !l.draft && l.lead > l.prev);
    for (const l of movers) { l._s = trainLen(l, l.prev); l.moving = true; moves.delete(l.id); place(l); }
    const g = gen;
    await new Promise((r) => setTimeout(r, 450));
    if (g !== gen) return;   // bản đồ vừa được xếp lại: lượt vẽ mới đã tự cho tàu chạy tiếp
    await Promise.all(movers.map((l) => glide(l, trainLen(l, l.lead))));
  }

  return {
    /** Kho vừa đổi: xếp lại, vẽ lại, tàu nào đổi chỗ thì lướt tới. Đang ở màn hình khác thì để dành tới lúc quay lại. */
    refresh() {
      stale = true;
      if (!visible) return;
      build(); render();
      if (state) { if (state.ids.every((id) => byId.has(id))) { if (state.ids.length === 1) state.near = linksOf(state.ids[0]).map((r) => r.line.id); applyFocus(); } else { state = null; applyFocus(); } }
      runMoves();
    },
    /** Báo rằng kho đã đổi mà chưa cần vẽ ngay (các màn hình khác hỏi số tuyến, màu tuyến thì sẽ được số mới). */
    invalidate() { stale = true; },
    show() { visible = true; ensure(); if (dirty) render(); runMoves(); },
    hide() { visible = false; },
    setStill(v) { still = !!v; },
    focus, flash, replay, strip,
    /** Biển số và màu của một ý tưởng (ý tưởng đã tạm đóng thì chỉ còn số, màu xám). */
    line(id) {
      ensure();
      const l = byId.get(id);
      if (l) return { n: l.n, color: colorOf(l), base: l.col, ink: inkOf(l), draft: l.draft, complete: l.complete, ready: l.ready, stalled: l.stalled, pending: l.pending, failed: l.failed, total: l.total, done: l.done, status: l.status };
      const n = nums.get(id);
      return n ? { n, color: GREY, base: GREY, ink: "#6b7280", off: true } : null;
    },
    /** Mối nối giữa hai tuyến đang được vẽ theo kiểu nào (nhánh, cắt nhau, lối đi bộ, biển số). */
    linkOf(a, b) { ensure(); const k = LINKS.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); return k ? { a: k.a, b: k.b, kind: k.kind, why: k.why, at: k.y } : null; },
    /** (để thử) số liệu thô của bản đồ đang vẽ */
    debug: () => ({ LINES, MAP, LINKS, problems: MAP ? check(MAP) : [] }),
  };
}
