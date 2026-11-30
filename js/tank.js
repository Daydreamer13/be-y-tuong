// tank.js — bể cá: nền nước, rong, bong bóng và đàn cá bơi. Mỗi ý tưởng là một sinh vật trong bể.
//
// Vị trí trong bể có nghĩa:
//   - trứng nằm trên cát; trứng đang được ấp thì lơ lửng giữa bể, có vòng sáng quay;
//   - cá càng lớn bơi càng cao; rồng lượn sát mặt nước;
//   - cá lâu không được chăm thì bơi chậm dần rồi nằm ngủ gần đáy;
//   - những ý tưởng có liên quan thì hay bơi gần nhau thành đàn.

import { drawFish, drawEgg, drawDragon, species, mix, alpha } from "./art.js";
import { rng } from "./model.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

/** Màu nước theo giờ trong ngày (h = giờ, 0–24). */
const SKY = [
  { h: 0, top: "#0f2c57", mid: "#0a2044", deep: "#050f26", ray: 0.05, night: 1 },
  { h: 4.8, top: "#16335f", mid: "#0d2749", deep: "#06132b", ray: 0.05, night: 1 },
  { h: 6.3, top: "#f3c49b", mid: "#5ea4bb", deep: "#12466a", ray: 0.12, night: 0.2 },
  { h: 8.5, top: "#93e2ee", mid: "#2f9fc6", deep: "#0d4d77", ray: 0.16, night: 0 },
  { h: 16, top: "#8fdcea", mid: "#2b95be", deep: "#0d4871", ray: 0.15, night: 0 },
  { h: 17.8, top: "#f2a676", mid: "#8a6298", deep: "#20305e", ray: 0.1, night: 0.3 },
  { h: 19.3, top: "#1a3a67", mid: "#0f2c55", deep: "#07152f", ray: 0.06, night: 1 },
  { h: 24, top: "#0f2c57", mid: "#0a2044", deep: "#050f26", ray: 0.05, night: 1 },
];
function skyAt(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  let i = 0;
  while (i < SKY.length - 2 && h >= SKY[i + 1].h) i++;
  const a = SKY[i], b = SKY[i + 1], k = clamp((h - a.h) / (b.h - a.h), 0, 1);
  return { top: mix(a.top, b.top, k), mid: mix(a.mid, b.mid, k), deep: mix(a.deep, b.deep, k), ray: lerp(a.ray, b.ray, k), night: lerp(a.night, b.night, k), key: Math.floor(h * 6) };
}

const SPEED = { fry: 44, young: 36, adult: 29, dragon: 26 };
const SIZE = { egg: 0.17, fry: 0.44, young: 0.7, adult: 1, dragon: 2.5 };
/** Mỗi loại sinh vật bơi trong một tầng nước (0 = sát mặt nước, 1 = sát cát). */
const BAND = { fry: [0.34, 0.86], young: [0.24, 0.8], adult: [0.16, 0.72], dragon: [0.04, 0.24], sleep: [0.84, 0.95] };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{onSelect:(id:string|null)=>void}} opt
 */
export function createTank(canvas, { onSelect }) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  let insets = { top: 64, bottom: 150 };
  let sandY = 0, swimTop = 0, swimH = 0, U = 60, crowd = 1;
  let bg = null, bgKey = "";
  let sky = skyAt();
  let ents = new Map();
  let order = [];
  let selected = null, linkedSel = new Set(), hovered = null;
  let focusRect = null;
  let labels = "auto", calm = false;
  let running = false, raf = 0, last = 0, time = 0;
  let plants = [], bubbles = [], sparks = [], rings = [], motes = [];
  const labelW = new Map();
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------ Kích thước và nền ------------------------------ */

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    layout();
  }

  function layout() {
    sandY = H - insets.bottom - 22;
    swimTop = insets.top + 14;
    swimH = Math.max(120, sandY - 10 - swimTop);
    U = clamp(Math.min(W, swimH * 1.25) * 0.135, 42, 82);
    const R = rng(7);
    plants = [];
    const n = clamp(Math.round(W / 90), 4, 14);
    for (let i = 0; i < n; i++) {
      const edge = i % 2 ? 1 - Math.pow(R(), 1.8) * 0.5 : Math.pow(R(), 1.8) * 0.5; // mọc dày ở hai bên, thưa ở giữa
      plants.push({ x: edge * W, h: swimH * (0.16 + R() * 0.3), w: 5 + R() * 6, ph: R() * TAU, hue: R(), blades: 2 + Math.floor(R() * 3) });
    }
    plants.sort((a, b) => a.h - b.h);
    motes = [];
    for (let i = 0; i < 26; i++) motes.push({ x: R() * W, y: swimTop + R() * swimH, r: 0.6 + R() * 1.4, ph: R() * TAU, sp: 2 + R() * 5 });
    bgKey = "";
    for (const e of ents.values()) { e.x = clamp(e.x, 20, W - 20); e.y = clamp(e.y, swimTop, sandY); e.tNext = 0; if (e.homeX != null) e.homeX = eggHome(e); }
  }

  function paintBackground() {
    const key = `${W}x${H}:${dpr}:${sky.key}:${insets.bottom}`;
    if (bg && bgKey === key) return;
    bgKey = key;
    if (!bg) bg = document.createElement("canvas");
    bg.width = canvas.width; bg.height = canvas.height;
    const c = bg.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top); g.addColorStop(0.38, sky.mid); g.addColorStop(1, sky.deep);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    // núi đá mờ phía xa
    const R = rng(21);
    c.fillStyle = alpha("#062038", 0.26);
    c.beginPath(); c.moveTo(0, sandY + 4);
    let x = 0;
    while (x < W + 60) { const w = 60 + R() * 120, h = swimH * (0.05 + R() * 0.2); c.quadraticCurveTo(x + w * 0.5, sandY - h * 2, x + w, sandY - h * 0.2); x += w; }
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();

    // cát
    const sg = c.createLinearGradient(0, sandY - 8, 0, H);
    sg.addColorStop(0, mix("#f0d9a8", sky.deep, 0.32 + sky.night * 0.3)); sg.addColorStop(1, mix("#b9925a", sky.deep, 0.5 + sky.night * 0.25));
    c.fillStyle = sg;
    c.beginPath(); c.moveTo(0, sandY + 6);
    for (let i = 0; i <= 12; i++) c.lineTo((i / 12) * W, sandY + Math.sin(i * 1.7) * 5 + Math.sin(i * 0.6 + 1) * 4);
    c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    // sỏi và hạt cát
    for (let i = 0; i < Math.round(W / 7); i++) {
      c.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.1})`;
      c.beginPath(); c.arc(R() * W, sandY + 10 + R() * (H - sandY - 8), 0.6 + R() * 1.3, 0, TAU); c.fill();
    }
    for (let i = 0; i < Math.round(W / 70); i++) {
      const px = R() * W, pr = 5 + R() * 11;
      c.fillStyle = mix(R() > 0.5 ? "#7d8a96" : "#a4927c", sky.deep, 0.4 + sky.night * 0.25);
      c.beginPath(); c.ellipse(px, sandY + 8 + R() * 6, pr, pr * 0.62, 0, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,255,255,.12)"; c.beginPath(); c.ellipse(px - pr * 0.25, sandY + 5 + R() * 4, pr * 0.4, pr * 0.2, 0, 0, TAU); c.fill();
    }
    // san hô
    for (let i = 0; i < Math.max(2, Math.round(W / 260)); i++) {
      const cx = (i % 2 ? 0.78 + R() * 0.18 : 0.04 + R() * 0.18) * W, col = mix(["#ff7f8f", "#ff9f5a", "#c78bff"][i % 3], sky.deep, 0.3 + sky.night * 0.3);
      c.strokeStyle = col; c.lineCap = "round";
      const branch = (bx, by, ang, len, w, depth) => {
        const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
        c.lineWidth = w; c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke();
        if (depth > 0) { branch(ex, ey, ang - 0.35 - R() * 0.3, len * 0.72, w * 0.72, depth - 1); branch(ex, ey, ang + 0.3 + R() * 0.3, len * 0.68, w * 0.72, depth - 1); }
        else { c.fillStyle = col; c.beginPath(); c.arc(ex, ey, w * 0.9, 0, TAU); c.fill(); }
      };
      branch(cx, sandY + 8, -Math.PI / 2, 14 + R() * 12, 6, 3);
    }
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
          // Ý tưởng vừa thả: trồi lên từ ô nhập ở đáy màn hình, kéo theo chuỗi bong bóng.
          e.x = W / 2 + (Math.random() - 0.5) * 30; e.y = sandY + 6; e.vy = -150; e.grow = 0.2;
          for (let i = 0; i < 9; i++) bubbles.push(newBubble(e.x + (Math.random() - 0.5) * 34, sandY - Math.random() * 20, 1.5 + Math.random() * 3));
          rings.push({ x: e.x, y: sandY - 4, r: 4, max: 46, life: 1, col: "255,255,255" });
        }
        ents.set(v.id, e);
      } else {
        const was = e.kind;
        Object.assign(e, v, { kind: v.stage });
        if (was !== e.kind) {
          e.tNext = 0;
          const up = rankOf(e.kind) > rankOf(was);
          if (was === "egg") { burst(e.x, e.y, species(e.cat).main, 18); e.grow = 0.25; e.vy = -40; }
          else if (e.kind === "dragon") { burst(e.x, e.y, "#ffd76a", 46, 1.7); rings.push({ x: e.x, y: e.y, r: 8, max: U * 2.4, life: 1, col: "255,215,106" }); e.grow = 0.2; }
          else if (up) { burst(e.x, e.y, "#ffffff", 12); e.pop = 1; }
          else e.pop = 0.5;
        }
      }
    }
    for (const id of [...ents.keys()]) {
      if (!seen.has(id)) { const e = ents.get(id); burst(e.x, e.y, "#ffffff", 8); ents.delete(id); labelW.delete(id); }
    }
    order = [...ents.values()];
    if (selected && !ents.has(selected)) selected = null;
    refreshLinked();
    if (ev && ev.type === "fed" && ents.has(ev.id)) { const e = ents.get(ev.id); e.pop = 0.6; burst(e.x, e.y - 6, "#ffe9a8", 6, 0.6); }
    if (ev && ev.type === "steps" && ev.ready && ents.has(ev.id)) { const e = ents.get(ev.id); burst(e.x, e.y, "#ffd76a", 20, 1.2); }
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

      let dx = e.tx - e.x, dy = e.ty - e.y;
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
    if (!reduce && Math.random() < dt * 1.3 && bubbles.length < 46 && plants.length) {
      const p = plants[Math.floor(Math.random() * plants.length)];
      bubbles.push(newBubble(p.x + (Math.random() - 0.5) * 14, sandY - 4, 1 + Math.random() * 2.6));
    }
    for (const b of bubbles) { b.y -= b.vy * dt; b.ph += dt * 3; b.x += Math.sin(b.ph) * 12 * dt; }
    bubbles = bubbles.filter((b) => b.y > -10);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 14 * dt; s.vx *= Math.pow(0.25, dt); s.life -= dt / s.dur; }
    sparks = sparks.filter((s) => s.life > 0);
    for (const r of rings) { r.life -= dt * 1.5; r.r = lerp(r.max, r.r, Math.pow(0.02, dt)); }
    rings = rings.filter((r) => r.life > 0);
  }

  const newBubble = (x, y, r) => ({ x, y, r, vy: 22 + r * 14 + Math.random() * 10, ph: Math.random() * TAU });
  function burst(x, y, col, n, power = 1) {
    if (reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (30 + Math.random() * 90) * power;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, dur: 0.6 + Math.random() * 0.8, r: 1.2 + Math.random() * 2.4, col });
    }
  }

  /* ------------------------------ Vẽ ------------------------------ */

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackground();
    ctx.drawImage(bg, 0, 0, W, H);

    // tia nắng xiên từ mặt nước
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const x = W * (0.08 + i * 0.22) + Math.sin(time * 0.13 + i * 1.9) * W * 0.05, w = W * (0.07 + 0.04 * Math.sin(i * 2.3 + time * 0.07));
      const g = ctx.createLinearGradient(0, 0, 0, sandY);
      g.addColorStop(0, `rgba(255,255,240,${sky.ray})`); g.addColorStop(1, "rgba(255,255,240,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w * 1.9 - W * 0.16, sandY); ctx.lineTo(x - W * 0.16 - w * 0.4, sandY); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // bụi nước lơ lửng (ban đêm phát sáng như sinh vật phù du)
    for (const m of motes) {
      const a = 0.12 + 0.14 * Math.sin(time * 0.8 + m.ph) + sky.night * 0.22;
      ctx.fillStyle = sky.night > 0.5 ? `rgba(140,255,235,${Math.max(0, a)})` : `rgba(255,255,255,${Math.max(0, a)})`;
      const x = (m.x + time * m.sp) % (W + 10) - 5, y = m.y + Math.sin(time * 0.3 + m.ph) * 8;
      ctx.beginPath(); ctx.arc(x, y, m.r, 0, TAU); ctx.fill();
    }

    // rong
    for (const p of plants) {
      for (let b = 0; b < p.blades; b++) {
        const bx = p.x + (b - (p.blades - 1) / 2) * p.w * 1.3, bh = p.h * (1 - b * 0.16), sway = Math.sin(time * 0.8 + p.ph + b * 0.9) * bh * 0.14;
        const base = mix(p.hue > 0.5 ? "#2fae6b" : "#3fbf8f", sky.deep, 0.25 + sky.night * 0.35), tip = mix("#a8f0a0", sky.deep, 0.15 + sky.night * 0.4);
        const g = ctx.createLinearGradient(0, sandY, 0, sandY - bh); g.addColorStop(0, base); g.addColorStop(1, tip);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(bx - p.w / 2, sandY + 8);
        ctx.bezierCurveTo(bx - p.w / 2 - sway * 0.2, sandY - bh * 0.4, bx + sway * 0.6, sandY - bh * 0.7, bx + sway, sandY - bh);
        ctx.bezierCurveTo(bx + sway * 0.6 + p.w * 0.5, sandY - bh * 0.7, bx + p.w / 2 - sway * 0.2, sandY - bh * 0.4, bx + p.w / 2, sandY + 8);
        ctx.closePath(); ctx.fill();
      }
    }

    const focusing = !!(selected && ents.has(selected));
    const dimmed = (e) => focusing && e.id !== selected && !linkedSel.has(e.id);
    // vẽ từ xa tới gần: trứng nằm cát, cá ngủ, cá nhỏ, cá lớn, rồng; con đang chọn vẽ sau cùng
    const sorted = order.slice().sort((a, b) => (a.id === selected) - (b.id === selected) || rankOf(a.kind) - rankOf(b.kind) || a.y - b.y);

    // dây nối giữa ý tưởng đang chọn và các ý tưởng liên quan
    if (focusing) {
      const s = ents.get(selected);
      ctx.save(); ctx.lineCap = "round";
      for (const id of linkedSel) {
        const o = ents.get(id);
        const mx = (s.x + o.x) / 2, my = (s.y + o.y) / 2 - Math.min(40, Math.abs(s.x - o.x) * 0.18);
        ctx.strokeStyle = "rgba(160,255,240,.2)"; ctx.lineWidth = 5; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(mx, my, o.x, o.y); ctx.stroke();
        ctx.strokeStyle = "rgba(190,255,245,.9)"; ctx.lineWidth = 1.6; ctx.setLineDash([2, 7]); ctx.lineDashOffset = -time * 14;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(mx, my, o.x, o.y); ctx.stroke();
      }
      ctx.restore();
    }

    for (const e of sorted) {
      const size = sizeOf(e), pop = 1 + e.pop * 0.28 * Math.sin(e.pop * Math.PI), sc = (0.3 + 0.7 * easeOut(e.grow)) * pop;
      ctx.globalAlpha = dimmed(e) ? 0.4 : 1;
      if (e.id === selected || e.id === hovered) {
        const rr = (e.kind === "dragon" ? size * 0.5 : e.kind === "egg" ? size * 2 : size * 0.78);
        const cx = e.kind === "dragon" ? e.x - e.face * size * 0.32 : e.x;
        const g = ctx.createRadialGradient(cx, e.y, rr * 0.3, cx, e.y, rr);
        g.addColorStop(0, `rgba(255,255,255,${e.id === selected ? 0.3 : 0.16})`); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, e.y, rr * (e.kind === "dragon" ? 2 : 1), rr, 0, 0, TAU); ctx.fill();
      }
      if (e.kind === "egg") drawEgg(ctx, { x: e.x, y: e.y, r: size * sc, cat: e.cat, phase: e.phase, pending: e.pending, error: e.error });
      else if (e.kind === "dragon") drawDragon(ctx, { x: e.x + e.face * size * 0.3, y: e.y, len: size * sc, face: e.face, pitch: clamp(Math.atan2(e.vy, Math.abs(e.vx) + 12), -0.4, 0.4), phase: e.phase, cat: e.cat });
      else {
        drawFish(ctx, {
          x: e.x, y: e.y, len: size * sc, face: e.face, pitch: clamp(Math.atan2(e.vy, Math.abs(e.vx) + 10), -0.45, 0.45) * (e.sleep === 2 ? 0.3 : 1),
          phase: e.phase, cat: e.cat, seed: e.seed, stage: e.kind, sleepy: e.sleep === 2 ? 1 : e.sleep === 1 ? 0.45 : 0, glow: e.ready ? 0.75 + 0.25 * Math.sin(time * 2.4) : 0,
        });
        if (e.sleep === 2) drawZ(e, size);
        if (e.ready && !reduce && Math.random() < 0.05) sparks.push({ x: e.x + (Math.random() - 0.5) * size, y: e.y + (Math.random() - 0.5) * size * 0.5, vx: 0, vy: -12, life: 1, dur: 0.9, r: 1.6, col: "#ffe08a" });
      }
    }
    ctx.globalAlpha = 1;

    for (const b of bubbles) {
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1; ctx.fillStyle = "rgba(255,255,255,.1)";
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke();
    }
    for (const r of rings) {
      ctx.strokeStyle = `rgba(${r.col},${Math.max(0, r.life) * 0.7})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life * 1.4, 0, 1); ctx.fillStyle = s.col;
      const r = s.r * (0.5 + s.life * 0.7);
      ctx.beginPath(); ctx.moveTo(s.x, s.y - r * 1.8); ctx.quadraticCurveTo(s.x, s.y, s.x + r * 1.8, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r * 1.8); ctx.quadraticCurveTo(s.x, s.y, s.x - r * 1.8, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r * 1.8); ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawLabels(sorted, dimmed);
  }

  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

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
    const showAll = labels === "on" || (labels === "auto" && order.length <= 14);
    const placed = [];
    ctx.font = "700 12px Nunito, system-ui, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "center";
    // ưu tiên: đang chọn → liên quan → đang rê chuột → còn lại
    const pri = (e) => (e.id === selected ? 0 : linkedSel.has(e.id) ? 1 : e.id === hovered ? 2 : 3);
    for (const e of sorted.slice().sort((a, b) => pri(a) - pri(b))) {
      const p = pri(e);
      if (p === 3 && (!showAll || selected)) continue;
      const text = e.title.length > 26 ? e.title.slice(0, 25).trimEnd() + "…" : e.title;
      let m = labelW.get(e.id); // mỗi ý tưởng nhớ bề rộng của đúng một cái tên (đổi tên thì đo lại)
      if (!m || m.text !== text) { m = { text, w: ctx.measureText(text).width }; labelW.set(e.id, m); }
      const w = m.w;
      const size = sizeOf(e), bw = w + 16, bh = 21;
      const cx = clamp(e.kind === "dragon" ? e.x - e.face * size * 0.2 : e.x, bw / 2 + 6, W - bw / 2 - 6);
      // Trứng nằm sát đáy nên tên đặt phía trên (phía dưới là thanh nhập); các con khác đặt tên phía dưới.
      const cy = e.y + (e.kind === "egg" ? -(size * 1.6 + 14) : e.kind === "dragon" ? size * 0.16 + 16 : size * species(e.cat).tall + 16);
      const box = [cx - bw / 2, cy - bh / 2, bw, bh];
      if (p >= 2 && placed.some((q) => box[0] < q[0] + q[2] + 4 && box[0] + box[2] + 4 > q[0] && box[1] < q[1] + q[3] + 2 && box[1] + box[3] + 2 > q[1])) continue;
      placed.push(box);
      ctx.globalAlpha = p === 3 ? 0.9 : 1;
      ctx.fillStyle = p === 0 ? "rgba(255,255,255,.96)" : "rgba(6,24,44,.62)";
      roundRect(box[0], box[1], bw, bh, 10.5); ctx.fill();
      ctx.fillStyle = p === 0 ? "#0b2540" : "#fff";
      ctx.fillText(text, cx, cy + 0.5);
    }
    ctx.globalAlpha = 1;
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ------------------------------ Vòng lặp ------------------------------ */

  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0.016);
    last = now; time += dt;
    if (W && H) { step(dt); draw(); }
    raf = requestAnimationFrame(frame);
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
    if (e) { onSelect(e.id); return; }
    // chạm vào nước: gợn sóng, cá gần đó giật mình bơi ra
    rings.push({ x, y, r: 4, max: 42, life: 1, col: "255,255,255" });
    for (let i = 0; i < 3; i++) bubbles.push(newBubble(x + (Math.random() - 0.5) * 16, y, 1.2 + Math.random() * 2));
    for (const o of order) {
      if (o.kind === "egg") continue;
      const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy);
      if (d < 130 && d > 1) { const f = (1 - d / 130) * 90; o.fx += (dx / d) * f; o.fy += (dy / d) * f * 0.6; o.tNext = 0; }
    }
    if (selected) onSelect(null);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    const [x, y] = local(ev), e = hit(x, y);
    hovered = e ? e.id : null;
    canvas.style.cursor = e ? "pointer" : "default";
  });
  canvas.addEventListener("pointerleave", () => { hovered = null; });

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => labelW.clear());

  return {
    sync, start, stop, resize,
    /** Cho bể chạy nhanh tới trước một quãng thời gian rồi vẽ lại (dùng khi kiểm thử, lúc trình duyệt không chạy khung hình). */
    advance(seconds = 1) { if (!W) resize(); for (let t = 0; t < seconds; t += 1 / 30) { time += 1 / 30; step(1 / 30); } draw(); },
    setInsets(i) { if (i.top === insets.top && i.bottom === insets.bottom) return; insets = { ...i }; if (W) layout(); },
    setLabels(mode) { labels = mode; },
    /** Xem bể ở một giờ khác trong ngày (dùng khi kiểm thử màu nước sáng, chiều, đêm). */
    setClock(date) { sky = skyAt(date); },
    setCalm(v) { calm = !!v; },
    /** Chọn một ý tưởng (hoặc bỏ chọn bằng null). rect = khoảng bể còn nhìn thấy khi tấm thông tin đang mở. */
    select(id, rect = null) { selected = id && ents.has(id) ? id : null; focusRect = selected ? rect : null; refreshLinked(); for (const e of order) e.tNext = 0; },
    /** Vị trí hiện tại của một sinh vật trên màn hình (để các hiệu ứng ngoài canvas bám theo). */
    where(id) { const e = ents.get(id); return e ? { x: e.x, y: e.y } : null; },
    destroy() { stop(); ro.disconnect(); clearInterval(skyTimer); },
  };
}
