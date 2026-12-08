// tank.js — bể cá: mô phỏng đàn cá và dựng từng khung hình. Mỗi ý tưởng là một sinh vật trong bể.
//
// Vị trí trong bể có nghĩa:
//   - trứng nằm trên cát; trứng đang được ấp thì lơ lửng giữa bể, có vệt sáng xoay quanh;
//   - cá càng lớn bơi càng cao; rồng lượn sát mặt nước;
//   - cá lâu không được chăm thì bơi chậm dần rồi nằm ngủ gần đáy;
//   - những ý tưởng có liên quan thì hay bơi gần nhau thành đàn.
//
// Cách vẽ: sinh vật và cảnh vật được vẽ bằng canvas 2D vào một lớp trong suốt (js/art.js); js/water.js dựng nước bằng WebGL
// rồi ghép lớp đó vào, rọi sáng, thêm quầng sáng và gợn sóng. Tên các ý tưởng nằm ở một lớp riêng phía trên cho sắc nét.
// Máy không có WebGL2 thì lớp 2D được vẽ thẳng lên màn hình với một nền nước đơn giản.

import { drawFish, drawEgg, drawDragon, drawKelp, drawAnemone, drawJelly, drawBubble, drawTinyFish, drawManta, paintScenery, species, mix, alpha } from "./art.js";
import { createWater } from "./water.js";
import { rng } from "../../js/model.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

/** Màu nước theo giờ trong ngày (h = giờ, 0–24). glow = màu phát quang của sinh vật phù du, rêu, san hô. */
const SKY = [
  { h: 0, top: "#1b5a94", mid: "#0c2966", deep: "#070a31", glow: "#5ef2d6", ray: 0.12, night: 1 },
  { h: 4.8, top: "#1f5f98", mid: "#0e2c69", deep: "#080c34", glow: "#5ef2d6", ray: 0.12, night: 1 },
  { h: 6.3, top: "#ffc9a3", mid: "#4f93bd", deep: "#123a70", glow: "#ffe0b0", ray: 0.2, night: 0.25 },
  { h: 8.5, top: "#8fe9f5", mid: "#1f93c9", deep: "#0a3f7a", glow: "#c9f8ff", ray: 0.24, night: 0 },
  { h: 16, top: "#8ae3f2", mid: "#1c8cc4", deep: "#0a3b75", glow: "#c9f8ff", ray: 0.23, night: 0 },
  { h: 17.8, top: "#ffa06e", mid: "#8a4fa0", deep: "#1d1f5c", glow: "#ffa8d8", ray: 0.2, night: 0.35 },
  { h: 19.3, top: "#1f5f98", mid: "#0d2b66", deep: "#070a31", glow: "#5ef2d6", ray: 0.12, night: 1 },
  { h: 24, top: "#1b5a94", mid: "#0c2966", deep: "#070a31", glow: "#5ef2d6", ray: 0.12, night: 1 },
];
export function skyAt(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  let i = 0;
  while (i < SKY.length - 2 && h >= SKY[i + 1].h) i++;
  const a = SKY[i], b = SKY[i + 1], k = clamp((h - a.h) / (b.h - a.h), 0, 1);
  return { top: mix(a.top, b.top, k), mid: mix(a.mid, b.mid, k), deep: mix(a.deep, b.deep, k), glow: mix(a.glow, b.glow, k), ray: lerp(a.ray, b.ray, k), night: lerp(a.night, b.night, k), key: Math.floor(h * 6) };
}

const SPEED = { fry: 44, young: 36, adult: 29, dragon: 26 };
const SIZE = { egg: 0.22, fry: 0.44, young: 0.7, adult: 1, dragon: 2.5 };
/** Mỗi loại sinh vật bơi trong một tầng nước (0 = sát mặt nước, 1 = sát cát). */
const BAND = { fry: [0.34, 0.86], young: [0.24, 0.8], adult: [0.16, 0.72], dragon: [0.04, 0.24], sleep: [0.84, 0.95] };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{onSelect:(id:string|null)=>void}} opt
 */
export function createTank(canvas, { onSelect }) {
  // Thêm ?nogl vào địa chỉ để tắt WebGL (xem thử kiểu vẽ dự phòng, hoặc khi máy vẽ WebGL bị lỗi).
  const water = /[?&]nogl(?:[&=]|$)/.test(location.search) ? null : createWater(canvas);
  // Không có WebGL2: vẽ thẳng lớp 2D lên màn hình. (Nếu canvas đã lỡ nhận ngữ cảnh WebGL thì thay bằng một canvas mới.)
  if (!water && !canvas.getContext("2d")) { const c2 = canvas.cloneNode(false); canvas.replaceWith(c2); canvas = c2; }
  const layer = water ? document.createElement("canvas") : canvas;
  const ctx = layer.getContext("2d");
  const labelCanvas = document.createElement("canvas");
  labelCanvas.className = "tank-labels"; labelCanvas.setAttribute("aria-hidden", "true");
  canvas.after(labelCanvas);
  const lctx = labelCanvas.getContext("2d");
  const scenery = document.createElement("canvas");
  let sceneryKey = "", scatterKey = "";

  let W = 0, H = 0, dpr = 1, dprCap = 2;
  let insets = { top: 64, bottom: 150 };
  let sandY = 0, swimTop = 0, swimH = 0, U = 60, crowd = 1;
  let sky = skyAt();
  let ents = new Map();
  let order = [];
  let selected = null, linkedSel = new Set(), hovered = null;
  let focusRect = null;
  let labels = "auto", calm = false;
  let running = false, raf = 0, last = 0, time = 0;
  let kelpBack = [], kelpFront = [], anemones = [], jellies = [], school = null;
  let bubbles = [], sparks = [], rings = [], ripples = [];
  let flash = null, dim = 0;
  let manta = null, mantaNext = 20 + Math.random() * 30; // cá đuối: lần đầu ghé qua trong phút đầu tiên
  const par = [0, 0], parTo = [0, 0];
  const labelW = new Map();
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let slowFrames = 0, frames = 0, qTime = 0, warm = false;
  const GFX_KEY = "byt:gfx";
  try {
    const g = JSON.parse(localStorage.getItem(GFX_KEY) || "null");
    if (g && Date.now() - g.at < 3 * 86_400_000) { if (water && g.q >= 0 && g.q <= 2) water.quality(g.q); if (g.cap >= 1 && g.cap <= 2) dprCap = g.cap; }
  } catch (e) { /* không đọc được thì cứ bắt đầu ở mức cao nhất */ }
  const saveGfx = () => { try { localStorage.setItem(GFX_KEY, JSON.stringify({ q: water ? water.quality() : 0, cap: dprCap, at: Date.now() })); } catch (e) { /* không lưu được cũng không sao */ } };
  /** Bể đông, hoặc máy đã phải hạ chi tiết: vẽ cá gọn hơn (bỏ vảy, tia vây). */
  const lite = () => order.length > 40 || dprCap < 2 || (!!water && water.quality() < 2);

  /* ------------------------------ Kích thước và cảnh vật ------------------------------ */

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Mỗi khung hình phải chép cả lớp sinh vật lên GPU, nên giới hạn tổng số điểm ảnh (màn hình rất lớn thì giảm độ nét).
    dpr = Math.min(dprCap, window.devicePixelRatio || 1, Math.max(1, Math.sqrt(2.6e6 / (r.width * r.height))));
    W = r.width; H = r.height;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    for (const c of [canvas, layer, labelCanvas, scenery]) { if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; } }
    if (water) water.resize(pw, ph);
    sceneryKey = "";
    metrics();
    // (chiều cao làm tròn theo bậc: thanh địa chỉ của trình duyệt điện thoại thụt ra thụt vào thì cảnh vật không bị rải lại)
    const key = W + "x" + Math.round(H / 150);
    if (key !== scatterKey) { scatterKey = key; scatter(); }
  }

  /** Tính lại vùng bơi theo kích thước màn hình và phần bị thanh trên, thanh dưới che. */
  function metrics() {
    sandY = H - insets.bottom - 34;
    swimTop = insets.top + 14;
    swimH = Math.max(120, sandY - 14 - swimTop);
    U = clamp(Math.min(W, swimH * 1.25) * 0.15, 46, 86);
    for (const e of ents.values()) { e.x = clamp(e.x, 20, W - 20); e.y = clamp(e.y, swimTop, sandY); e.tNext = 0; if (e.homeX != null) e.homeX = eggHome(e); }
  }

  /** Rải cảnh vật: rong, hải quỳ, sứa, đàn cá nhỏ phía xa. */
  function scatter() {
    const R = rng(7);
    kelpBack = []; kelpFront = [];
    const n = clamp(Math.round(W / 78), 5, 18);
    for (let i = 0; i < n; i++) {
      const edge = i % 2 ? 1 - Math.pow(R(), 1.7) * 0.5 : Math.pow(R(), 1.7) * 0.5; // mọc dày ở hai bên, thưa ở giữa
      kelpBack.push({ x: edge * W, h: swimH * (0.2 + R() * 0.36), w: 6 + R() * 7, ph: R() * TAU, blades: 2 + Math.floor(R() * 3), leafy: R() < 0.3, tone: R() });
    }
    kelpBack.sort((a, b) => b.h - a.h);
    // rong tiền cảnh: hai cụm cao, sẫm, mọc sát hai mép màn hình để đóng khung bể
    for (const sx of [0, 1]) for (let i = 0; i < 2; i++) {
      kelpFront.push({ x: sx ? W - 6 - R() * W * 0.06 : 6 + R() * W * 0.06, h: swimH * (0.42 + R() * 0.3), w: 10 + R() * 8, ph: R() * TAU, blades: 2 + Math.floor(R() * 2), leafy: i === 0 });
    }
    anemones = [];
    for (let i = 0; i < Math.max(1, Math.round(W / 420)); i++) {
      anemones.push({ x: (i % 2 ? 0.7 + R() * 0.2 : 0.1 + R() * 0.2) * W, r: U * (0.34 + R() * 0.14), ph: R() * TAU, hue: i % 3 });
    }
    jellies = [];
    for (let i = 0; i < 3; i++) jellies.push({ x: R() * W, y: swimTop + swimH * (0.15 + R() * 0.55), r: U * (0.16 + R() * 0.14), ph: R() * TAU, sp: 4 + R() * 6, hue: i });
    school = { x: R() * W, y: swimTop + swimH * (0.3 + R() * 0.3), dir: R() > 0.5 ? 1 : -1, fish: [] };
    for (let i = 0; i < 14; i++) school.fish.push({ ox: (R() - 0.5) * U * 3.2, oy: (R() - 0.5) * U * 1.3, ph: R() * TAU, s: 0.7 + R() * 0.6 });
  }

  function paintSceneryOnce() {
    const key = `${W}x${H}:${dpr}:${sky.key}:${insets.bottom}`;
    if (key === sceneryKey) return;
    sceneryKey = key;
    const c = scenery.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    paintScenery(c, { W, H, sandY, U, deep: sky.deep, glow: sky.glow, night: sky.night });
  }

  /** Nền nước đơn giản cho máy không có WebGL2. */
  function paintFallback() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top); g.addColorStop(0.4, sky.mid); g.addColorStop(1, sky.deep);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const R = rng(21);
    ctx.fillStyle = alpha(mix(sky.deep, "#000000", 0.3), 0.4);
    ctx.beginPath(); ctx.moveTo(0, sandY + 4);
    let x = 0;
    while (x < W + 60) { const w = 60 + R() * 120, h = swimH * (0.05 + R() * 0.22); ctx.quadraticCurveTo(x + w * 0.5, sandY - h * 2, x + w, sandY - h * 0.2); x += w; }
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    const sg = ctx.createLinearGradient(0, sandY, 0, H);
    sg.addColorStop(0, mix("#f0d9a8", sky.deep, 0.42 + sky.night * 0.3)); sg.addColorStop(1, mix("#b9925a", sky.deep, 0.6 + sky.night * 0.2));
    ctx.fillStyle = sg; ctx.fillRect(0, sandY + 4, W, H - sandY);
  }

  /* ------------------------------ Sinh vật ------------------------------ */

  function eggHome(e) {
    const R = rng(e.seed + 5);
    return clamp((0.1 + R() * 0.8) * W, 24, W - 24);
  }

  function bandOf(e) {
    const b = e.sleep === 2 ? BAND.sleep : BAND[e.kind] || BAND.adult;
    const d = e.sleep === 1 ? 0.12 : 0;
    return [swimTop + swimH * Math.min(0.9, b[0] + d), swimTop + swimH * Math.min(0.97, b[1] + d)];
  }

  function sizeOf(e) { return U * crowd * SIZE[e.kind]; }

  /**
   * Cập nhật đàn cá theo danh sách ý tưởng hiện có.
   * @param {Array<{id,title,cat,seed,stage,ready,sleep,pending,error,links:string[]}>} list
   * @param {{type:string,id?:string}|null} ev  sự kiện vừa xảy ra, để diễn hoạt cho đúng con
   */
  function sync(list, ev) {
    if (!W) resize();
    const seen = new Set();
    crowd = clamp(1.12 - list.length / 85, 0.6, 1.12);
    for (const v of list) {
      seen.add(v.id);
      let e = ents.get(v.id);
      if (!e) {
        const R = rng(v.seed);
        e = { id: v.id, x: (0.12 + R() * 0.76) * (W || 360), y: 0, vx: 0, vy: 0, face: R() > 0.5 ? 1 : -1, phase: R() * TAU, tx: 0, ty: 0, tNext: 0, grow: 1, pop: 0, fx: 0, fy: 0, born: time };
        Object.assign(e, v, { kind: v.stage });
        e.homeX = eggHome(e);
        const [y0, y1] = e.kind === "egg" ? [sandY - 12, sandY - 12] : bandOf(e);
        e.y = lerp(y0, y1, R());
        if (ev && ev.type === "add" && ev.id === v.id && !ev.restored) {
          // Ý tưởng vừa thả: trồi lên từ ô nhập ở đáy màn hình, kéo theo chuỗi bong bóng và một vòng gợn sóng.
          e.x = W / 2 + (Math.random() - 0.5) * 30; e.y = sandY + 6; e.vy = -170; e.grow = 0.2;
          for (let i = 0; i < 12; i++) bubbles.push(newBubble(e.x + (Math.random() - 0.5) * 40, sandY - Math.random() * 24, 1.5 + Math.random() * 3.4));
          ripple(e.x, sandY - 10, 1);
          burst(e.x, sandY - 8, species(e.cat).glow, 10, 0.8);
        }
        ents.set(v.id, e);
      } else {
        const was = e.kind;
        Object.assign(e, v, { kind: v.stage });
        if (was !== e.kind) {
          e.tNext = 0;
          const up = rankOf(e.kind) > rankOf(was);
          if (was === "egg") { burst(e.x, e.y, species(e.cat).glow, 26, 1.1); burst(e.x, e.y, "#ffffff", 10, 0.7); ripple(e.x, e.y, 0.9); flashAt(e.x, e.y, 0.8, species(e.cat).glow, 34); e.grow = 0.25; e.vy = -40; }
          else if (e.kind === "dragon") {
            burst(e.x, e.y, "#ffd76a", 70, 2); burst(e.x, e.y, "#fff3c4", 30, 1.2);
            rings.push({ x: e.x, y: e.y, r: 8, max: U * 2.6, life: 1, col: "255,215,106" }, { x: e.x, y: e.y, r: 4, max: U * 4.4, life: 1.3, col: "255,240,190" });
            ripple(e.x, e.y, 1.7); flashAt(e.x, e.y, 1.5, "#ffd76a", 5); e.grow = 0.2;
          }
          else if (up) { burst(e.x, e.y, "#ffffff", 14); burst(e.x, e.y, species(e.cat).glow, 10, 0.8); ripple(e.x, e.y, 0.5); e.pop = 1; }
          else e.pop = 0.5;
        }
      }
    }
    for (const id of [...ents.keys()]) {
      if (!seen.has(id)) { const e = ents.get(id); burst(e.x, e.y, "#ffffff", 10); ents.delete(id); labelW.delete(id); }
    }
    order = [...ents.values()];
    if (selected && !ents.has(selected)) selected = null;
    refreshLinked();
    if (ev && ev.type === "fed" && ents.has(ev.id)) { const e = ents.get(ev.id); e.pop = 0.6; burst(e.x, e.y - 6, "#ffe9a8", 8, 0.6); }
    if (ev && ev.type === "steps" && ev.ready && ents.has(ev.id)) { const e = ents.get(ev.id); burst(e.x, e.y, "#ffd76a", 26, 1.2); ripple(e.x, e.y, 0.6); }
  }
  const rankOf = (k) => ["egg", "fry", "young", "adult", "dragon"].indexOf(k);

  function refreshLinked() {
    linkedSel = new Set();
    const s = selected && ents.get(selected);
    if (s) for (const id of s.links) if (ents.has(id)) linkedSel.add(id);
  }

  function pickTarget(e) {
    const [y0, y1] = bandOf(e);
    const pad = Math.min(60, W * 0.1) + sizeOf(e) * 0.4;
    e.tx = pad + Math.random() * Math.max(10, W - pad * 2);
    e.ty = lerp(y0, y1, Math.random());
    // Hay ghé chỗ các ý tưởng có liên quan → thành đàn.
    if (e.links.length && Math.random() < 0.62) {
      const o = ents.get(e.links[Math.floor(Math.random() * e.links.length)]);
      if (o) {
        e.tx = clamp(o.x + (Math.random() - 0.5) * U * 2.6, pad, W - pad);
        e.ty = clamp(o.y + (Math.random() - 0.5) * U * 1.2, y0, y1);
      }
    }
    e.tNext = time + (e.sleep === 2 ? 9 + Math.random() * 12 : 3 + Math.random() * 6);
  }

  /** Khi một ý tưởng đang mở, nó và các ý tưởng liên quan bơi lên khoảng nước còn nhìn thấy phía trên tấm thông tin. */
  function focusSpot(e) {
    if (!focusRect || !selected) return null;
    const cx = focusRect.x + focusRect.w / 2, cy = focusRect.y + focusRect.h * 0.52;
    if (e.id === selected) return [cx, cy];
    if (!linkedSel.has(e.id)) return null;
    const ids = [...linkedSel], i = ids.indexOf(e.id), n = ids.length;
    const a = -Math.PI * 0.9 + (n === 1 ? 0.45 : i / (n - 1)) * Math.PI * 0.8 + (i % 2 ? Math.PI : 0);
    return [clamp(cx + Math.cos(a) * Math.min(focusRect.w * 0.34, U * 2.4), 30, W - 30), clamp(cy + Math.sin(a) * focusRect.h * 0.3, focusRect.y + 16, focusRect.y + focusRect.h - 10)];
  }

  function step(dt) {
    const slow = (calm || reduce) ? 0.45 : 1;
    for (const e of order) {
      e.phase += dt * (e.kind === "egg" ? 1.6 : (3.2 + Math.hypot(e.vx, e.vy) * 0.11) * (e.sleep === 2 ? 0.35 : 1)) * (reduce ? 0.6 : 1);
      if (e.grow < 1) e.grow = Math.min(1, e.grow + dt * 1.6);
      if (e.pop > 0) e.pop = Math.max(0, e.pop - dt * 1.8);
      const spot = focusSpot(e);
      if (e.kind === "egg") {
        let tx, ty;
        if (spot) { tx = spot[0]; ty = spot[1]; }
        else if (e.pending) { tx = e.homeX * 0.5 + W * 0.25; ty = swimTop + swimH * 0.56 + Math.sin(e.phase * 0.7) * 9; }
        else { tx = e.homeX + Math.sin(e.phase * 0.4) * 3; ty = sandY - sizeOf(e) * 0.9 + Math.sin(e.phase * 0.9) * 1.5; }
        const k = Math.min(1, dt * (spot ? 2.2 : 1.3));
        e.vx += ((tx - e.x) * 1.4 - e.vx) * k; e.vy += ((ty - e.y) * 1.4 - e.vy) * k;
        e.x += e.vx * dt; e.y += e.vy * dt;
        continue;
      }
      let speed = SPEED[e.kind] * slow * (e.sleep === 2 ? 0.16 : e.sleep === 1 ? 0.55 : 1) * (0.85 + 0.3 * ((e.seed % 100) / 100));
      if (spot) {
        const d = Math.hypot(spot[0] - e.x, spot[1] - e.y);
        // Tới nơi thì lượn quanh chỗ đó chứ không đứng im.
        e.tx = spot[0] + Math.sin(time * 0.6 + e.seed) * U * (e.id === selected ? 0.35 : 0.5);
        e.ty = spot[1] + Math.cos(time * 0.8 + e.seed) * 6;
        speed = Math.max(speed, Math.min(210, d * 1.5));
        if (d < U * 0.9) speed = Math.min(speed, 26);
      } else if (time > e.tNext || Math.hypot(e.tx - e.x, e.ty - e.y) < 14) pickTarget(e);

      const dx = e.tx - e.x, dy = e.ty - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, dt * 1.7);
      e.vx += ((dx / d) * speed - e.vx) * k;
      e.vy += ((dy / d) * speed * 0.6 - e.vy) * k;
      // giật mình khi có người chạm vào nước
      if (e.fx || e.fy) { e.vx += e.fx * dt * 6; e.vy += e.fy * dt * 6; e.fx *= Math.pow(0.02, dt); e.fy *= Math.pow(0.02, dt); if (Math.abs(e.fx) + Math.abs(e.fy) < 1) e.fx = e.fy = 0; }
      e.x += e.vx * dt; e.y += e.vy * dt;
      const m = sizeOf(e) * 0.3;
      if (e.x < m) { e.x = m; e.vx = Math.abs(e.vx) * 0.5; e.tNext = 0; } else if (e.x > W - m) { e.x = W - m; e.vx = -Math.abs(e.vx) * 0.5; e.tNext = 0; }
      const lo = swimTop - 4, hi = sandY - sizeOf(e) * 0.24;
      if (e.y < lo) { e.y = lo; e.vy = Math.abs(e.vy) * 0.4; } else if (e.y > hi) { e.y = hi; e.vy = -Math.abs(e.vy) * 0.4; }
      if (Math.abs(e.vx) > 4) e.face += (Math.sign(e.vx) - e.face) * Math.min(1, dt * 5.5);
      // rồng và cá sẵn sàng hoá rồng rắc bụi vàng phía sau
      if (!reduce && (e.kind === "dragon" || e.ready) && Math.random() < dt * (e.kind === "dragon" ? 9 : 3)) {
        const s = sizeOf(e), back = e.kind === "dragon" ? Math.random() * s * 0.8 : s * 0.3;
        sparks.push({ x: e.x - e.face * back + (Math.random() - 0.5) * s * 0.2, y: e.y + (Math.random() - 0.5) * s * 0.16, vx: -e.vx * 0.2, vy: -8 - Math.random() * 10, life: 1, dur: 0.9 + Math.random() * 0.8, r: 1 + Math.random() * 1.6, col: Math.random() < 0.5 ? "#ffe08a" : "#fff3c4" });
      }
    }
    // giữ khoảng cách: không con nào bơi đè lên con nào
    for (let i = 0; i < order.length; i++) {
      const a = order[i]; if (a.kind === "egg" && !a.pending) continue;
      for (let j = i + 1; j < order.length; j++) {
        const b = order[j]; if (b.kind === "egg" && !b.pending) continue;
        const dx = b.x - a.x, dy = (b.y - a.y) * 1.6, min = (sizeOf(a) + sizeOf(b)) * 0.36;
        const d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 0.01) {
          const d = Math.sqrt(d2), push = ((min - d) / d) * 0.5 * Math.min(1, dt * 4);
          a.x -= dx * push; a.y -= (dy / 1.6) * push; b.x += dx * push; b.y += (dy / 1.6) * push;
        }
      }
    }
    // bong bóng
    if (!reduce && Math.random() < dt * 1.5 && bubbles.length < 54 && kelpBack.length) {
      const p = kelpBack[Math.floor(Math.random() * kelpBack.length)];
      bubbles.push(newBubble(p.x + (Math.random() - 0.5) * 14, sandY - 4, 1 + Math.random() * 3));
    }
    for (const b of bubbles) { b.y -= b.vy * dt; b.ph += dt * 3; b.x += Math.sin(b.ph) * 12 * dt; }
    bubbles = bubbles.filter((b) => b.y > -10);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 14 * dt; s.vx *= Math.pow(0.25, dt); s.life -= dt / s.dur; }
    sparks = sparks.filter((s) => s.life > 0);
    for (const r of rings) { r.life -= dt * 1.5; r.r = lerp(r.max, r.r, Math.pow(0.02, dt)); }
    rings = rings.filter((r) => r.life > 0);
    for (const r of ripples) r.age += dt;
    ripples = ripples.filter((r) => r.age < 1.8);
    if (flash) { flash.k -= dt * 1.25; if (flash.k <= 0) flash = null; }
    dim += ((selected ? 1 : 0) - dim) * Math.min(1, dt * 4);
    par[0] += (parTo[0] - par[0]) * Math.min(1, dt * 3); par[1] += (parTo[1] - par[1]) * Math.min(1, dt * 3);
    // cá đuối: mỗi một hai phút lướt ngang phía xa một lần
    if (!manta && time > mantaNext && !reduce) { const dir = Math.random() < 0.5 ? 1 : -1, s = U * (1.5 + Math.random() * 0.9); manta = { x: dir > 0 ? -s * 1.4 : W + s * 1.4, y: swimTop + swimH * (0.1 + Math.random() * 0.32), dir, s, ph: Math.random() * TAU }; }
    if (manta) {
      manta.x += manta.dir * 20 * dt * slow; manta.y += Math.sin(time * 0.25 + manta.ph) * 4 * dt; manta.ph += dt * 1.5;
      if (manta.x < -manta.s * 1.6 || manta.x > W + manta.s * 1.6) { manta = null; mantaNext = time + 70 + Math.random() * 70; }
    }
    // đàn cá nhỏ phía xa và sứa
    if (school) {
      school.x += school.dir * 16 * dt * slow; school.y += Math.sin(time * 0.2) * 3 * dt;
      if (school.x > W + U * 3) { school.dir = -1; school.y = swimTop + swimH * (0.2 + Math.random() * 0.45); }
      else if (school.x < -U * 3) { school.dir = 1; school.y = swimTop + swimH * (0.2 + Math.random() * 0.45); }
    }
    for (const j of jellies) {
      j.y -= j.sp * dt * (0.6 + 0.6 * Math.max(0, Math.sin(time * 1.5 + j.ph))) * slow; j.x += Math.sin(time * 0.2 + j.ph) * 6 * dt;
      if (j.y < swimTop - U) { j.y = sandY - U * 0.5; j.x = Math.random() * W; }
    }
  }

  const newBubble = (x, y, r) => ({ x, y, r, vy: 22 + r * 14 + Math.random() * 10, ph: Math.random() * TAU });
  function burst(x, y, col, n, power = 1) {
    if (reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (30 + Math.random() * 90) * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, dur: 0.6 + Math.random() * 0.9, r: 1.2 + Math.random() * 2.6, col });
    }
  }
  function ripple(x, y, amp) { if (reduce) return; ripples.push({ x, y, age: 0, amp }); if (ripples.length > 6) ripples.shift(); }
  function flashAt(x, y, k, col, tight = 7) { if (!reduce) flash = { x, y, k, col, tight }; }

  /* ------------------------------ Vẽ ------------------------------ */

  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function drawLayer() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    if (!water) paintFallback();
    const night = sky.night;

    if (manta) drawManta(ctx, manta.x + par[0] * 4, manta.y, manta.s, manta.dir, manta.ph, alpha(mix(sky.deep, sky.mid, 0.3), 0.34));

    // đàn cá nhỏ phía xa (chỉ là bóng mờ)
    if (school) {
      const c = alpha(mix(sky.deep, sky.mid, 0.25), 0.4);
      for (const f of school.fish) {
        const x = school.x + f.ox + Math.sin(time * 0.5 + f.ph) * 8 + par[0] * 6, y = school.y + f.oy + Math.cos(time * 0.4 + f.ph) * 5;
        drawTinyFish(ctx, x, y, U * 0.2 * f.s, school.dir, time * 7 + f.ph, c);
      }
    }

    // rong phía sau
    for (const p of kelpBack) {
      drawKelp(ctx, { x: p.x + par[0] * 5, y: sandY + 4, h: p.h, w: p.w, time: reduce ? 0 : time, ph: p.ph, blades: p.blades, leafy: p.leafy, a: 0.9,
        c0: mix(p.tone > 0.5 ? "#0c5a4c" : "#0e6a44", sky.deep, 0.34 + night * 0.2), c1: mix(p.tone > 0.5 ? "#49d6a0" : "#8be37e", sky.deep, 0.18 + night * 0.32) });
    }

    paintSceneryOnce();
    ctx.drawImage(scenery, 0, 0, W, H);
    for (const a of anemones) {
      const cs = [["#ff4f9a", "#ffd1e6"], ["#ff8a3c", "#ffe2b8"], ["#8f6bff", "#e0d4ff"]][a.hue];
      drawAnemone(ctx, { x: a.x, y: sandY + 6, r: a.r, time: reduce ? 0 : time, ph: a.ph, c0: mix(cs[0], sky.deep, 0.15 + night * 0.25), c1: mix(cs[1], sky.deep, 0.05 + night * 0.15), glow: cs[1], night });
    }

    // sứa phát sáng: chỉ hiện khi trời tối
    const ja = clamp((night - 0.45) / 0.4, 0, 1);
    if (ja > 0.01) for (const j of jellies) drawJelly(ctx, { x: j.x, y: j.y, r: j.r, time, ph: j.ph, a: ja * 0.85, tilt: Math.sin(time * 0.3 + j.ph) * 0.15, col: ["#7df9ff", "#c79bff", "#8dffc4"][j.hue] });

    const focusing = !!(selected && ents.has(selected));
    const dimmed = (e) => focusing && e.id !== selected && !linkedSel.has(e.id);
    const slim = lite();
    // vẽ từ xa tới gần: trứng nằm cát, cá ngủ, cá nhỏ, cá lớn, rồng; con đang chọn vẽ sau cùng
    const sorted = order.slice().sort((a, b) => (a.id === selected) - (b.id === selected) || rankOf(a.kind) - rankOf(b.kind) || a.y - b.y);

    // dây nối giữa ý tưởng đang chọn và các ý tưởng liên quan: những sợi sáng có hạt chạy dọc
    if (focusing) {
      const s = ents.get(selected);
      ctx.save(); ctx.lineCap = "round"; ctx.globalCompositeOperation = "lighter";
      for (const id of linkedSel) {
        const o = ents.get(id);
        const mx = (s.x + o.x) / 2, my = (s.y + o.y) / 2 - Math.min(40, Math.abs(s.x - o.x) * 0.18);
        ctx.strokeStyle = alpha(sky.glow, 0.16); ctx.lineWidth = 7; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(mx, my, o.x, o.y); ctx.stroke();
        ctx.strokeStyle = "rgba(210,255,248,.85)"; ctx.lineWidth = 1.6; ctx.setLineDash([2, 8]); ctx.lineDashOffset = -time * 16;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(mx, my, o.x, o.y); ctx.stroke();
      }
      ctx.restore();
    }

    for (const e of sorted) {
      const size = sizeOf(e), pop = 1 + e.pop * 0.28 * Math.sin(e.pop * Math.PI), sc = (0.3 + 0.7 * easeOut(e.grow)) * pop;
      ctx.globalAlpha = dimmed(e) ? 0.38 : 1;
      if (e.id === selected || e.id === hovered) {
        const rr = (e.kind === "dragon" ? size * 0.5 : e.kind === "egg" ? size * 2 : size * 0.86);
        const cx = e.kind === "dragon" ? e.x - e.face * size * 0.32 : e.x;
        const g = ctx.createRadialGradient(cx, e.y, rr * 0.2, cx, e.y, rr);
        const gc = species(e.cat).glow;
        g.addColorStop(0, alpha(gc, e.id === selected ? 0.42 : 0.2)); g.addColorStop(1, alpha(gc, 0));
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, e.y, rr * (e.kind === "dragon" ? 2 : 1), rr, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      if (e.kind === "egg") drawEgg(ctx, { x: e.x, y: e.y, r: size * sc, cat: e.cat, phase: e.phase, pending: e.pending, error: e.error });
      else if (e.kind === "dragon") drawDragon(ctx, { x: e.x + e.face * size * 0.3, y: e.y, len: size * sc, face: e.face, pitch: clamp(Math.atan2(e.vy, Math.abs(e.vx) + 12), -0.4, 0.4), phase: e.phase, cat: e.cat, lite: slim });
      else {
        drawFish(ctx, {
          x: e.x, y: e.y, len: size * sc, face: e.face, pitch: clamp(Math.atan2(e.vy, Math.abs(e.vx) + 10), -0.45, 0.45) * (e.sleep === 2 ? 0.3 : 1),
          phase: e.phase, cat: e.cat, seed: e.seed, stage: e.kind, sleepy: e.sleep === 2 ? 1 : e.sleep === 1 ? 0.45 : 0, glow: e.ready ? 0.75 + 0.25 * Math.sin(time * 2.4) : 0, night, lite: slim,
        });
        if (e.sleep === 2) drawZ(e, size);
      }
    }
    ctx.globalAlpha = 1;

    for (const b of bubbles) drawBubble(ctx, b.x, b.y, b.r);
    for (const r of rings) {
      ctx.strokeStyle = `rgba(${r.col},${clamp(r.life, 0, 1) * 0.75})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
    }
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life * 1.4, 0, 1); ctx.fillStyle = s.col;
      const r = s.r * (0.5 + s.life * 0.7);
      ctx.beginPath(); ctx.moveTo(s.x, s.y - r * 1.9); ctx.quadraticCurveTo(s.x, s.y, s.x + r * 1.9, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r * 1.9); ctx.quadraticCurveTo(s.x, s.y, s.x - r * 1.9, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r * 1.9); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // rong tiền cảnh: sẫm, sát mép, vẽ đè lên tất cả
    for (const p of kelpFront) {
      drawKelp(ctx, { x: p.x - par[0] * 12, y: sandY + 26, h: p.h, w: p.w, time: reduce ? 0 : time * 0.8, ph: p.ph, blades: p.blades, leafy: p.leafy, a: 0.96,
        c0: mix("#041c26", sky.deep, 0.5), c1: mix("#0b4a4a", sky.deep, 0.4 + night * 0.2) });
    }
    return { sorted, dimmed };
  }

  function drawZ(e, size) {
    ctx.save();
    const base = ctx.globalAlpha;
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.35 + k / 3) % 1;
      ctx.globalAlpha = base * Math.sin(t * Math.PI) * 0.8;
      ctx.font = `800 ${Math.round(8 + t * 7)}px Quicksand, Nunito, system-ui, sans-serif`;
      ctx.fillText("z", e.x + e.face * size * 0.3 + t * 12, e.y - size * 0.28 - t * 26);
    }
    ctx.restore();
  }

  function drawLabels(sorted, dimmed) {
    const c = lctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // Mất ngữ cảnh WebGL giữa chừng: tạm vẽ lớp sinh vật ở đây để bể không trống trơn.
    if (water && water.isLost()) c.drawImage(layer, 0, 0, W, H);
    const showAll = labels === "on" || (labels === "auto" && order.length <= 14);
    const placed = [];
    c.font = "700 12px Nunito, system-ui, sans-serif"; c.textBaseline = "middle"; c.textAlign = "left";
    // ưu tiên: đang chọn → liên quan → đang rê chuột → còn lại
    const pri = (e) => (e.id === selected ? 0 : linkedSel.has(e.id) ? 1 : e.id === hovered ? 2 : 3);
    for (const e of sorted.slice().sort((a, b) => pri(a) - pri(b))) {
      const p = pri(e);
      if (p === 3 && (!showAll || selected)) continue;
      const text = e.title.length > 26 ? e.title.slice(0, 25).trimEnd() + "…" : e.title;
      let m = labelW.get(e.id); // mỗi ý tưởng nhớ bề rộng của đúng một cái tên (đổi tên thì đo lại)
      if (!m || m.text !== text) { m = { text, w: c.measureText(text).width }; labelW.set(e.id, m); }
      const size = sizeOf(e), bw = m.w + 28, bh = 23;
      const cx = clamp(e.kind === "dragon" ? e.x - e.face * size * 0.2 : e.x, bw / 2 + 6, W - bw / 2 - 6);
      // Trứng nằm sát đáy nên tên đặt phía trên (phía dưới là thanh nhập); các con khác đặt tên phía dưới.
      const cy = e.y + (e.kind === "egg" ? -(size * 1.7 + 16) : e.kind === "dragon" ? size * 0.16 + 18 : size * species(e.cat).tall + 18);
      const box = [cx - bw / 2, cy - bh / 2, bw, bh];
      if (p >= 2 && placed.some((q) => box[0] < q[0] + q[2] + 4 && box[0] + box[2] + 4 > q[0] && box[1] < q[1] + q[3] + 2 && box[1] + box[3] + 2 > q[1])) continue;
      placed.push(box);
      c.globalAlpha = p === 3 ? 0.92 : 1;
      c.fillStyle = p === 0 ? "rgba(255,255,255,.96)" : "rgba(5,18,42,.58)";
      roundRect(c, box[0], box[1], bw, bh, 11.5); c.fill();
      if (p !== 0) { c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1; c.stroke(); }
      c.fillStyle = species(e.cat).main; c.beginPath(); c.arc(box[0] + 11, cy, 3.5, 0, TAU); c.fill();
      c.fillStyle = p === 0 ? "#08213f" : "#fff";
      c.fillText(text, box[0] + 20, cy + 0.5);
    }
    c.globalAlpha = 1;
  }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function draw() {
    const { sorted, dimmed } = drawLayer();
    if (water) {
      water.draw({
        time, sky, floor: (sandY + 4) / H, layer, par, dim,
        ripples: ripples.map((r) => ({ x: r.x / W, y: r.y / H, age: r.age, amp: r.amp })),
        flash: flash ? { x: flash.x / W, y: flash.y / H, k: Math.min(1.2, flash.k), col: flash.col, tight: flash.tight } : null,
      });
    }
    drawLabels(sorted, dimmed);
  }

  /* ------------------------------ Vòng lặp ------------------------------ */

  function frame(now) {
    raf = 0;
    if (!running) return;
    const real = Math.max(0, (now - last) / 1000) || 0.016;
    const dt = Math.min(0.05, real);
    last = now; time += dt;
    if (W && H) { step(dt); draw(); }
    // Máy đuối: cứ mỗi 2,5 giây xem lại một lần; nếu quá nửa số khung hình chậm hơn 25 hình/giây thì hạ một nấc
    // (chi tiết của nước trước, rồi tới độ nét). Ngưỡng đặt dưới 30 để máy ở chế độ tiết kiệm pin (bị giới hạn 30 hình/giây)
    // không bị hạ oan; trang không được chú ý (trình duyệt tự bóp khung hình) thì không tính.
    if (real < 1.5) {
      qTime += real; frames++; if (real > 0.04) slowFrames++;
      if (qTime > 2.5) {
        if (warm && frames >= 3 && slowFrames / frames > 0.6 && document.hasFocus()) lowerQuality();
        warm = true; qTime = 0; frames = 0; slowFrames = 0;
      }
    } else { qTime = 0; frames = 0; slowFrames = 0; }
    raf = requestAnimationFrame(frame);
  }
  /** Hạ một nấc: nước 2 → 1 → 0, rồi độ nét 2 → 1,5 → 1. Trả về false khi đã ở mức thấp nhất. */
  function lowerQuality() {
    if (water && !water.isLost() && water.quality() > 0) { water.quality(water.quality() - 1); saveGfx(); return true; }
    const next = dprCap > 1.5 ? 1.5 : dprCap > 1 ? 1 : 0;
    if (next && next < Math.min(dprCap, window.devicePixelRatio || 1)) { dprCap = next; resize(); saveGfx(); return true; }
    return false;
  }
  function start() { if (running) return; running = true; last = performance.now(); if (!W) resize(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  const skyTimer = setInterval(() => { sky = skyAt(); }, 60_000);

  /* ------------------------------ Chạm ------------------------------ */

  function hit(x, y) {
    let best = null, bestD = Infinity;
    for (const e of order) {
      const size = sizeOf(e);
      const cx = e.kind === "dragon" ? e.x - e.face * size * 0.2 : e.x;
      const rx = e.kind === "dragon" ? size * 0.6 : e.kind === "egg" ? Math.max(24, size * 1.5) : Math.max(24, size * 0.62), ry = e.kind === "dragon" ? Math.max(24, size * 0.2) : e.kind === "egg" ? rx : Math.max(22, size * 0.42);
      const d = Math.hypot((x - cx) / rx, (y - e.y) / ry);
      if (d < 1 && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }
  const local = (ev) => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  let down = null;
  canvas.addEventListener("pointerdown", (ev) => { down = { p: local(ev), t: performance.now() }; });
  canvas.addEventListener("pointerup", (ev) => {
    if (!down) return;
    const [x, y] = local(ev), moved = Math.hypot(x - down.p[0], y - down.p[1]);
    down = null;
    if (moved > 10) return;
    const e = hit(x, y);
    if (e) { ripple(e.x, e.y, 0.45); onSelect(e.id); return; }
    // chạm vào nước: gợn sóng lan ra, cá gần đó giật mình bơi đi
    ripple(x, y, 1);
    for (let i = 0; i < 4; i++) bubbles.push(newBubble(x + (Math.random() - 0.5) * 18, y, 1.2 + Math.random() * 2.2));
    for (const o of order) {
      if (o.kind === "egg") continue;
      const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy);
      if (d < 140 && d > 1) { const f = (1 - d / 140) * 95; o.fx += (dx / d) * f; o.fy += (dy / d) * f * 0.6; o.tNext = 0; }
    }
    if (selected) onSelect(null);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    const [x, y] = local(ev), e = hit(x, y);
    hovered = e ? e.id : null;
    canvas.style.cursor = e ? "pointer" : "default";
    if (!reduce && W) { parTo[0] = (x / W - 0.5) * 2; parTo[1] = (y / H - 0.5) * 2; }
  });
  canvas.addEventListener("pointerleave", () => { hovered = null; parTo[0] = parTo[1] = 0; });
  // Điện thoại: nghiêng máy thì cảnh xê dịch nhẹ theo (chỉ ở máy không đòi xin quyền riêng cho cảm biến).
  const onTilt = (ev) => { if (ev.gamma == null) return; parTo[0] = clamp(ev.gamma / 28, -1, 1); parTo[1] = clamp(((ev.beta || 0) - 45) / 40, -1, 1); };
  const tiltOk = !reduce && typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function" && matchMedia("(hover: none)").matches;
  if (tiltOk) addEventListener("deviceorientation", onTilt);

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => labelW.clear());

  return {
    sync, start, stop, resize,
    /** Cho bể chạy nhanh tới trước một quãng thời gian rồi vẽ lại (dùng khi kiểm thử, lúc trình duyệt không chạy khung hình). */
    advance(seconds = 1) { if (!W) resize(); for (let t = 0; t < seconds; t += 1 / 30) { time += 1 / 30; step(1 / 30); } draw(); },
    setInsets(i) { if (i.top === insets.top && i.bottom === insets.bottom) return; insets = { ...i }; if (W) metrics(); },
    setLabels(mode) { labels = mode; },
    /** Xem bể ở một giờ khác trong ngày (dùng khi kiểm thử màu nước sáng, chiều, đêm). */
    setClock(date) { sky = skyAt(date); },
    setCalm(v) { calm = !!v; },
    /** Chọn một ý tưởng (hoặc bỏ chọn bằng null). rect = khoảng bể còn nhìn thấy khi tấm thông tin đang mở. */
    select(id, rect = null) { selected = id && ents.has(id) ? id : null; focusRect = selected ? rect : null; refreshLinked(); for (const e of order) e.tNext = 0; },
    /** Vị trí hiện tại của một sinh vật trên màn hình (để các hiệu ứng ngoài canvas bám theo). */
    where(id) { const e = ents.get(id); return e ? { x: e.x, y: e.y } : null; },
    /** Bể đang được vẽ bằng gì: "webgl" hay "2d" (để hiện trong Cài đặt và để kiểm thử). */
    renderer: () => (water ? (water.isLost() ? "webgl-lost" : "webgl:" + water.quality()) : "2d") + (dprCap < 2 ? "@" + dprCap : ""),
    destroy() { stop(); ro.disconnect(); clearInterval(skyTimer); if (tiltOk) removeEventListener("deviceorientation", onTilt); if (water) water.destroy(); labelCanvas.remove(); },
  };
}
