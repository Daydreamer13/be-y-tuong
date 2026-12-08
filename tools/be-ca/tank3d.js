// tank3d.js — bể cá 3D (bản thử nghiệm, mở bằng cách thêm ?3d vào địa chỉ). Cùng "mặt tiếp xúc" với js/tank.js nên app.js
// dùng thay nhau được: sync, start, stop, resize, advance, setInsets, setLabels, setClock, setCalm, select, where, renderer, destroy.
//
// Khác bản 2D: mỗi con vật có vị trí thật trong không gian (x ngang, y cao, z xa–gần), quay đầu thật khi đổi hướng; máy quay
// nhìn vào bể qua một ống kính có phối cảnh, đáy cát chạy hút về chân trời; mọi thứ được vẽ bằng hình khối 3D (js/geo3d.js,
// js/gl3d.js). Đơn vị đo: 1 = chiều dài một con cá lớn. Tên các ý tưởng vẫn nằm ở một lớp 2D phía trên cho sắc nét.

import { createRenderer3D } from "./gl3d.js";
import { M4 } from "./geo3d.js";
import { species, alpha } from "./art.js";
import { skyAt } from "./tank.js";
import { rng } from "../../js/model.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const FOV = (36 * Math.PI) / 180, NEAR = 0.5, FAR = 170;
const SPEED = { fry: 0.8, young: 0.65, adult: 0.52, dragon: 0.48 };
const SIZE = { egg: 0.22, fry: 0.44, young: 0.7, adult: 1, dragon: 2.5 };
/** Tầng nước của từng loại (0 = sát mặt nước, 1 = sát cát) và khoảng xa–gần (z) chúng hay bơi. */
const BAND = { fry: [0.34, 0.86], young: [0.24, 0.8], adult: [0.16, 0.72], dragon: [0.05, 0.26], sleep: [0.84, 0.95] };
const ZR = { fry: [-3.4, 1.0], young: [-3.2, 0.9], adult: [-2.8, 0.8], dragon: [-1.6, 0.6] };
const rankOf = (k) => ["egg", "fry", "young", "adult", "dragon"].indexOf(k);
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** Độ cao của cồn cát tại (x, z): phải khớp với hàm dune trong shader đáy cát. */
const floorY = (x, z) => { const k = clamp((Math.abs(z + 1) + Math.abs(x) * 0.15 - 3) / 6, 0, 1); return (0.16 * Math.sin(x * 0.33 + 1.3) * Math.sin(z * 0.29) + 0.09 * Math.sin(x * 0.85 + z * 0.7)) * k * k * (3 - 2 * k); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{onSelect:(id:string|null)=>void}} opt
 * @returns {object|null}  null nếu máy không dựng được 3D (app sẽ dùng bể thường)
 */
export function createTank3D(canvas, { onSelect }) {
  const gfx = createRenderer3D(canvas);
  if (!gfx) return null;
  const labelCanvas = document.createElement("canvas");
  labelCanvas.className = "tank-labels"; labelCanvas.setAttribute("aria-hidden", "true");
  canvas.after(labelCanvas);
  const lctx = labelCanvas.getContext("2d");

  let W = 0, H = 0, dpr = 1, dprCap = 2;
  let insets = { top: 64, bottom: 150 };
  let pxU = 60, camZ = 20, cy = 4, topPx = 80, crowd = 1, scatterKey = "";
  let sky = skyAt();
  let ents = new Map(), order = [];
  let selected = null, linkedSel = new Set(), hovered = null, focusRect = null;
  let labels = "auto", calm = false;
  let running = false, raf = 0, last = 0, time = 0;
  let bubbles = [], sparks = [], ripples = [], motes = [], school = [];
  let flash = null, dim = 0;
  const par = [0, 0], parTo = [0, 0];
  const labelW = new Map();
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let slowFrames = 0, frames = 0, qTime = 0, warm = false;
  // máy quay của khung hình hiện tại
  let vp = new Float32Array(16), view = new Float32Array(16), eye = [0, 4, 20];
  const proj = { m: null, key: "" };

  /* ------------------------------ Kích thước, máy quay ------------------------------ */

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Màn hình thường (1 điểm ảnh/điểm) được vẽ ở 1,5 lần rồi thu nhỏ cho mép hình khối đỡ răng cưa; tổng điểm ảnh có giới hạn.
    dpr = Math.min(dprCap, Math.max(window.devicePixelRatio || 1, 1.5), Math.max(1, Math.sqrt(2.6e6 / (r.width * r.height))));
    W = r.width; H = r.height;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    for (const c of [canvas, labelCanvas]) { if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; } }
    gfx.resize(pw, ph);
    metrics();
    const key = W + "x" + Math.round(H / 150);
    if (key !== scatterKey) { scatterKey = key; scatter(); }
  }

  /** Tính lại ống kính theo màn hình: một con cá lớn ở giữa bể dài pxU điểm; mép cát (ở z = 0) nằm ngay trên thanh dưới. */
  function metrics() {
    const sandPx = H - insets.bottom - 34;
    topPx = insets.top + 14;
    const swimPx = Math.max(120, sandPx - 14 - topPx);
    pxU = clamp(Math.min(W, swimPx * 1.25) * 0.172, 52, 96);
    camZ = H / pxU / 2 / Math.tan(FOV / 2);
    cy = (sandPx - H / 2) / pxU;
    for (const e of ents.values()) { e.tNext = 0; if (e.kind === "egg") { e.homeX = eggHome(e); } }
  }
  const scaleAt = (z) => camZ / (camZ - z);                                   // vật ở độ sâu z to/nhỏ bao nhiêu so với ở z = 0
  const xMax = (z) => W / 2 / (pxU * scaleAt(z));                             // nửa bề ngang nhìn thấy ở độ sâu z
  const yTop = (z) => cy + (H / 2 - topPx) / (pxU * scaleAt(z));              // mép trên vùng bơi ở độ sâu z
  /** Điểm trong bể → điểm trên màn hình (điểm ảnh CSS) và tỉ lệ phóng tại đó. */
  function toScreen(x, y, z) {
    const p = M4.project(vp, x, y, z), w = p[2] || 1e-6;
    return [(p[0] / w * 0.5 + 0.5) * W, (1 - (p[1] / w * 0.5 + 0.5)) * H, pxU * scaleAt(z)];
  }

  /** Rải cảnh vật trên đáy: rừng rong, đá, san hô, hạt phù du, đàn cá nhỏ phía xa. */
  function scatter() {
    const R = rng(7);
    const kelp = [], rocks = [[], [], []], corals = [[], [], []];
    const spot = (near) => { // một chỗ trên đáy; near = vùng trước mặt thì dạt ra hai bên cho thoáng giữa bể
      const z = near ? -5 + R() * 7.5 : -30 + R() * 25, half = xMax(z) + 2;
      let x = (R() * 2 - 1) * half;
      if (near && Math.abs(x) < half * 0.42) x = Math.sign(x || 1) * half * (0.5 + R() * 0.5);
      return [x, z];
    };
    // rong: mọc thành cụm
    for (let c = 0; c < 40; c++) {
      const [cx, cz] = spot(c < 9), n = 4 + Math.floor(R() * 6), tall = c < 9 ? 3.2 + R() * 3.6 : 2 + R() * 4.6;
      for (let i = 0; i < n; i++) {
        const x = cx + (R() - 0.5) * 1.6, z = cz + (R() - 0.5) * 1.6;
        kelp.push(x, floorY(x, z) - 0.05, z, tall * (0.6 + R() * 0.5), 0.05 + R() * 0.07, R() * TAU, R(), 0);
      }
    }
    // hai cụm rong sát ống kính ở hai mép: bị xoá phông, đóng khung cho bể
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
      const z = 2.2 + R() * 2.2, x = sx * (xMax(z) * (0.86 + R() * 0.3));
      kelp.push(x, -0.3, z, cy + 1 + R() * 3.5, 0.12 + R() * 0.1, R() * TAU, R() * 0.3, 0);
    }
    const tmp = new Float32Array(16);
    const place = (list, x, z, s, yaw, col, tip, glow) => { M4.trs(tmp, 0, x, floorY(x, z) - 0.04 * s, z, yaw, 0, s); list.push(...tmp, ...col, glow, ...tip, 0); };
    const ROCK = [[0.5, 0.56, 0.64], [0.6, 0.55, 0.5], [0.42, 0.47, 0.56]], MOSS = [0.2, 0.55, 0.42];
    const CORAL = [["#ff5f8f", "#ffc2d1"], ["#ff8a3c", "#ffd9a6"], ["#a57bff", "#e6d9ff"], ["#2fd6bd", "#bafff2"], ["#ff7a59", "#ffe0c2"]];
    for (let i = 0; i < 22; i++) {
      const [x, z] = spot(i < 8), s = i < 8 ? 0.5 + R() * 0.8 : 0.8 + R() * 1.7;
      place(rocks[i % 3], x, z, s, R() * TAU, ROCK[i % 3], MOSS, 0);
      // san hô mọc cạnh đá
      for (let k = 0; k < 2; k++) { const c = CORAL[Math.floor(R() * CORAL.length)]; place(corals[Math.floor(R() * 3)], x + (R() - 0.5) * s * 2.2, z + 0.3 + R() * s, 1.3 + R() * 1.5, R() * TAU, hex(c[0]), hex(c[1]), 1); }
    }
    for (let i = 0; i < 10; i++) { const [x, z] = spot(true), c = CORAL[i % CORAL.length]; place(corals[i % 3], x, z, 1.2 + R() * 1.4, R() * TAU, hex(c[0]), hex(c[1]), 1); }
    const pack = (a, stride) => ({ data: new Float32Array(a), n: a.length / stride });
    gfx.setScenery({ kelp: pack(kelp, 8), rocks: rocks.map((r) => pack(r, 24)), corals: corals.map((r) => pack(r, 24)) });
    // hạt phù du lơ lửng khắp bể (hạt sát ống kính sẽ thành đốm nhoè lớn)
    motes = [];
    for (let i = 0; i < 240; i++) { const z = -18 + R() * (18 + camZ * 0.8); motes.push({ x: (R() * 2 - 1) * (xMax(z) + 2), y: 0.3 + R() * (cy + 9), z, r: 0.03 + R() * 0.05, ph: R() * TAU, sp: 0.05 + R() * 0.12 }); }
    // đàn cá nhỏ phía xa
    school = [];
    for (let i = 0; i < 46; i++) school.push({ ox: (R() - 0.5) * 7, oy: (R() - 0.5) * 2.6, oz: (R() - 0.5) * 4, ph: R() * TAU, s: 0.22 + R() * 0.16 });
  }

  /* ------------------------------ Sinh vật ------------------------------ */

  function eggHome(e) { const R = rng(e.seed + 5); e.homeZ = -1.8 + R() * 2.6; return (R() * 2 - 1) * xMax(e.homeZ) * 0.8; }
  function bandOf(e) {
    const b = e.sleep === 2 ? BAND.sleep : BAND[e.kind] || BAND.adult, d = e.sleep === 1 ? 0.12 : 0, top = yTop(e.z), lo = 0.45;
    return [top - (top - lo) * Math.min(0.9, b[0] + d), top - (top - lo) * Math.min(0.97, b[1] + d)];
  }
  const sizeOf = (e) => crowd * SIZE[e.kind];

  /** Cập nhật đàn cá theo danh sách ý tưởng hiện có (cùng khuôn dữ liệu với bể 2D). */
  function sync(list, ev) {
    if (!W) resize();
    const seen = new Set();
    crowd = clamp(1.12 - list.length / 85, 0.6, 1.12);
    for (const v of list) {
      seen.add(v.id);
      let e = ents.get(v.id);
      if (!e) {
        const R = rng(v.seed);
        e = { id: v.id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: R() > 0.5 ? 0 : Math.PI, pitch: 0, phase: R() * TAU, tx: 0, ty: 0, tz: 0, tNext: 0, grow: 1, pop: 0, fx: 0, fy: 0, sx: 0, sy: 0, ss: pxU };
        Object.assign(e, v, { kind: v.stage });
        e.homeX = eggHome(e);
        if (e.kind === "egg") { e.x = e.homeX; e.z = e.homeZ; e.y = floorY(e.x, e.z) + sizeOf(e); }
        else { const zr = ZR[e.kind] || ZR.adult; e.z = lerp(zr[0], zr[1], R()); e.x = (R() * 2 - 1) * xMax(e.z) * 0.8; const [y1, y0] = bandOf(e); e.y = lerp(y0, y1, R()); }
        if (ev && ev.type === "add" && ev.id === v.id && !ev.restored) {
          // Ý tưởng vừa thả: trồi lên từ sát đáy trước ống kính, kéo theo chuỗi bong bóng và một vòng gợn sóng.
          e.x = (Math.random() - 0.5) * 0.6; e.y = 0.3; e.z = 0.9; e.vy = 3; e.grow = 0.2;
          for (let i = 0; i < 12; i++) bubbles.push(newBubble(e.x + (Math.random() - 0.5) * 0.8, 0.2 + Math.random() * 0.5, e.z + (Math.random() - 0.5) * 0.6));
          rippleAt(e, 1); burst(e, species(e.cat).glow, 10, 0.8);
        }
        ents.set(v.id, e);
      } else {
        const was = e.kind;
        Object.assign(e, v, { kind: v.stage });
        if (was !== e.kind) {
          e.tNext = 0;
          const up = rankOf(e.kind) > rankOf(was);
          if (was === "egg") { burst(e, species(e.cat).glow, 26, 1.1); burst(e, "#ffffff", 10, 0.7); rippleAt(e, 0.9); flashAt(e, 0.8, species(e.cat).glow, 34); e.grow = 0.25; e.vy = 0.7; }
          else if (e.kind === "dragon") { burst(e, "#ffd76a", 70, 2); burst(e, "#fff3c4", 30, 1.2); rippleAt(e, 1.7); flashAt(e, 1.5, "#ffd76a", 5); e.grow = 0.2; }
          else if (up) { burst(e, "#ffffff", 14); burst(e, species(e.cat).glow, 10, 0.8); rippleAt(e, 0.5); e.pop = 1; }
          else e.pop = 0.5;
        }
      }
    }
    for (const id of [...ents.keys()]) if (!seen.has(id)) { burst(ents.get(id), "#ffffff", 10); ents.delete(id); labelW.delete(id); }
    order = [...ents.values()];
    if (selected && !ents.has(selected)) selected = null;
    refreshLinked();
    if (ev && ev.type === "fed" && ents.has(ev.id)) { const e = ents.get(ev.id); e.pop = 0.6; burst(e, "#ffe9a8", 8, 0.6); }
    if (ev && ev.type === "steps" && ev.ready && ents.has(ev.id)) { const e = ents.get(ev.id); burst(e, "#ffd76a", 26, 1.2); rippleAt(e, 0.6); }
  }
  function refreshLinked() { linkedSel = new Set(); const s = selected && ents.get(selected); if (s) for (const id of s.links) if (ents.has(id)) linkedSel.add(id); }

  function pickTarget(e) {
    const zr = ZR[e.kind] || ZR.adult;
    e.tz = lerp(zr[0], zr[1], Math.random());
    const half = Math.max(0.5, xMax(e.tz) - 0.5 - sizeOf(e) * 0.4);
    e.tx = (Math.random() * 2 - 1) * half;
    const zKeep = e.z; e.z = e.tz; const [y1, y0] = bandOf(e); e.z = zKeep;
    e.ty = lerp(y0, y1, Math.random());
    if (e.links.length && Math.random() < 0.62) { // hay ghé chỗ các ý tưởng có liên quan → thành đàn
      const o = ents.get(e.links[Math.floor(Math.random() * e.links.length)]);
      if (o) { e.tx = clamp(o.x + (Math.random() - 0.5) * 2.6, -half, half); e.ty = clamp(o.y + (Math.random() - 0.5) * 1.2, y0, y1); e.tz = clamp(o.z + (Math.random() - 0.5) * 1.4, zr[0], zr[1]); }
    }
    e.tNext = time + (e.sleep === 2 ? 9 + Math.random() * 12 : 3 + Math.random() * 6);
  }

  /** Khi một ý tưởng đang mở, nó và các ý tưởng liên quan bơi ra khoảng nước còn nhìn thấy, lại gần ống kính. */
  function focusSpot(e) {
    if (!focusRect || !selected) return null;
    const z = 0.7, k = pxU * scaleAt(z);
    const at = (sx, sy) => [(sx - W / 2) / k, cy + (H / 2 - sy) / k, z];
    const cx = focusRect.x + focusRect.w / 2, cyp = focusRect.y + focusRect.h * 0.52;
    if (e.id === selected) return at(cx, cyp);
    if (!linkedSel.has(e.id)) return null;
    const ids = [...linkedSel], i = ids.indexOf(e.id), n = ids.length;
    const a = -Math.PI * 0.9 + (n === 1 ? 0.45 : i / (n - 1)) * Math.PI * 0.8 + (i % 2 ? Math.PI : 0);
    const p = at(clamp(cx + Math.cos(a) * Math.min(focusRect.w * 0.34, pxU * 2.4), 30, W - 30), clamp(cyp + Math.sin(a) * focusRect.h * 0.3, focusRect.y + 16, focusRect.y + focusRect.h - 10));
    p[2] = -0.4 - (i % 3) * 0.5;
    return p;
  }

  function step(dt) {
    const slow = (calm || reduce) ? 0.45 : 1;
    for (const e of order) {
      const sp0 = Math.hypot(e.vx, e.vy, e.vz);
      e.phase += dt * (e.kind === "egg" ? 1.6 : (3.2 + sp0 * 6) * (e.sleep === 2 ? 0.35 : 1)) * (reduce ? 0.6 : 1);
      if (e.grow < 1) e.grow = Math.min(1, e.grow + dt * 1.6);
      if (e.pop > 0) e.pop = Math.max(0, e.pop - dt * 1.8);
      const spot = focusSpot(e);
      if (e.kind === "egg") {
        let tx, ty, tz;
        if (spot) { [tx, ty, tz] = spot; }
        else if (e.pending) { tx = e.homeX * 0.4; tz = 0.2; ty = lerp(0.6, yTop(0), 0.42) + Math.sin(e.phase * 0.7) * 0.16; }
        else { tx = e.homeX; tz = e.homeZ; ty = floorY(tx, tz) + sizeOf(e) * 0.95 + Math.sin(e.phase * 0.9) * 0.02; }
        const k = Math.min(1, dt * (spot ? 2.2 : 1.3));
        e.vx += ((tx - e.x) * 1.4 - e.vx) * k; e.vy += ((ty - e.y) * 1.4 - e.vy) * k; e.vz += ((tz - e.z) * 1.4 - e.vz) * k;
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        continue;
      }
      let speed = SPEED[e.kind] * slow * (e.sleep === 2 ? 0.16 : e.sleep === 1 ? 0.55 : 1) * (0.85 + 0.3 * ((e.seed % 100) / 100));
      if (spot) {
        const d = Math.hypot(spot[0] - e.x, spot[1] - e.y, spot[2] - e.z);
        // Tới nơi thì lượn quanh chỗ đó chứ không đứng im.
        e.tx = spot[0] + Math.sin(time * 0.6 + e.seed) * (e.id === selected ? 0.35 : 0.5); e.ty = spot[1] + Math.cos(time * 0.8 + e.seed) * 0.1; e.tz = spot[2];
        speed = Math.max(speed, Math.min(3.8, d * 1.5));
        if (d < 0.9) speed = Math.min(speed, 0.45);
      } else if (time > e.tNext || Math.hypot(e.tx - e.x, e.ty - e.y, e.tz - e.z) < 0.25) pickTarget(e);

      const dx = e.tx - e.x, dy = e.ty - e.y, dz = e.tz - e.z, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * 1.7);
      e.vx += ((dx / d) * speed - e.vx) * k; e.vy += ((dy / d) * speed * 0.6 - e.vy) * k; e.vz += ((dz / d) * speed * 0.55 - e.vz) * k;
      // giật mình khi có người chạm vào nước
      if (e.fx || e.fy) { e.vx += e.fx * dt * 6; e.vy += e.fy * dt * 6; e.fx *= Math.pow(0.02, dt); e.fy *= Math.pow(0.02, dt); if (Math.abs(e.fx) + Math.abs(e.fy) < 0.02) e.fx = e.fy = 0; }
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const size = sizeOf(e), half = xMax(e.z) - size * 0.3;
      if (e.x < -half) { e.x = -half; e.vx = Math.abs(e.vx) * 0.5; e.tNext = 0; } else if (e.x > half) { e.x = half; e.vx = -Math.abs(e.vx) * 0.5; e.tNext = 0; }
      const hi = yTop(e.z) + 0.1, lo = floorY(e.x, e.z) + size * 0.3;
      if (e.y > hi) { e.y = hi; e.vy = -Math.abs(e.vy) * 0.4; } else if (e.y < lo) { e.y = lo; e.vy = Math.abs(e.vy) * 0.4; }
      e.z = clamp(e.z, -4.2, 1.6);
      // quay đầu thật theo hướng bơi (vẫn giữ thân gần song song với mặt kính để dễ nhìn)
      if (Math.hypot(e.vx, e.vz) > 0.06) e.yaw += angDiff(Math.atan2(-e.vz * 0.7, e.vx), e.yaw) * Math.min(1, dt * 3.2);
      e.pitch += (clamp(Math.atan2(e.vy, Math.hypot(e.vx, e.vz) + 0.25), -0.45, 0.45) * (e.sleep === 2 ? 0.3 : 1) - e.pitch) * Math.min(1, dt * 4);
      // rồng và cá sẵn sàng hoá rồng rắc bụi vàng phía sau
      if (!reduce && (e.kind === "dragon" || e.ready) && Math.random() < dt * (e.kind === "dragon" ? 9 : 3)) {
        const back = e.kind === "dragon" ? Math.random() * size * 0.8 : size * 0.3, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
        sparks.push({ x: e.x - c * back, y: e.y + (Math.random() - 0.5) * size * 0.16, z: e.z + s * back, vx: -e.vx * 0.2, vy: 0.15 + Math.random() * 0.2, vz: 0, life: 1, dur: 0.9 + Math.random() * 0.8, r: 0.05 + Math.random() * 0.05, col: Math.random() < 0.5 ? "#ffe08a" : "#fff3c4" });
      }
    }
    // giữ khoảng cách: không con nào bơi xuyên qua con nào
    for (let i = 0; i < order.length; i++) {
      const a = order[i]; if (a.kind === "egg" && !a.pending) continue;
      for (let j = i + 1; j < order.length; j++) {
        const b = order[j]; if (b.kind === "egg" && !b.pending) continue;
        const dx = b.x - a.x, dy = (b.y - a.y) * 1.6, dz = (b.z - a.z) * 1.3, min = (sizeOf(a) + sizeOf(b)) * 0.36, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < min * min && d2 > 1e-4) { const d = Math.sqrt(d2), push = ((min - d) / d) * 0.5 * Math.min(1, dt * 4); a.x -= dx * push; a.y -= (dy / 1.6) * push; a.z -= (dz / 1.3) * push; b.x += dx * push; b.y += (dy / 1.6) * push; b.z += (dz / 1.3) * push; }
      }
    }
    // bong bóng, bụi sáng, gợn sóng, hạt phù du
    if (!reduce && Math.random() < dt * 1.6 && bubbles.length < 60) { const z = -8 + Math.random() * 9; bubbles.push(newBubble((Math.random() * 2 - 1) * xMax(z), 0.1, z)); }
    for (const b of bubbles) { b.y += b.vy * dt; b.ph += dt * 3; b.x += Math.sin(b.ph) * 0.2 * dt; }
    bubbles = bubbles.filter((b) => b.y < cy + 12);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vy += 0.25 * dt; s.vx *= Math.pow(0.25, dt); s.vz *= Math.pow(0.25, dt); s.life -= dt / s.dur; }
    sparks = sparks.filter((s) => s.life > 0);
    for (const r of ripples) r.age += dt;
    ripples = ripples.filter((r) => r.age < 1.8);
    for (const m of motes) { m.y += m.sp * dt * 0.4; m.x += Math.sin(time * 0.3 + m.ph) * 0.05 * dt; if (m.y > cy + 10) m.y = 0.2; }
    if (flash) { flash.k -= dt * 1.25; if (flash.k <= 0) flash = null; }
    dim += ((selected ? 1 : 0) - dim) * Math.min(1, dt * 4);
    par[0] += (parTo[0] - par[0]) * Math.min(1, dt * 3); par[1] += (parTo[1] - par[1]) * Math.min(1, dt * 3);
  }

  const newBubble = (x, y, z) => ({ x, y, z, r: 0.03 + Math.random() * 0.06, vy: 0.5 + Math.random() * 0.5, ph: Math.random() * TAU });
  function burst(e, col, n, power = 1) {
    if (reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, b = (Math.random() - 0.5) * Math.PI, v = (0.5 + Math.random() * 1.6) * power;
      sparks.push({ x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.sin(b) * v, vz: Math.sin(a) * Math.cos(b) * v * 0.6, life: 1, dur: 0.6 + Math.random() * 0.9, r: 0.04 + Math.random() * 0.06, col });
    }
  }
  function rippleAt(e, amp) { if (reduce) return; const p = toScreen(e.x, e.y, e.z); ripples.push({ x: p[0] / W, y: p[1] / H, age: 0, amp }); if (ripples.length > 6) ripples.shift(); }
  function flashAt(e, k, col, tight) { if (reduce) return; const p = toScreen(e.x, e.y, e.z); flash = { x: p[0] / W, y: p[1] / H, k, col, tight }; }

  /* ------------------------------ Dựng khung hình ------------------------------ */

  const groups = {};                                     // dữ liệu của từng loài cá: { data: Float32Array, n }
  let eggBuf = new Float32Array(12 * 32), spriteBuf = new Float32Array(12 * 512), headBuf = new Float32Array(24 * 8);
  const grow = (buf, need) => { if (need <= buf.length) return buf; const b = new Float32Array(Math.max(need, buf.length * 2)); b.set(buf); return b; };
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const tmpM = new Float32Array(16);
  /** Đường cong của thân rồng (phải khớp với hàm spine trong shader thân rồng). */
  const spine = (u, ph) => { const e = 0.22 + 0.78 * Math.min(1, u * 2.2); return [-u * 0.94, 0.11 * e * Math.sin(ph - u * 6) + 0.035 * e * Math.sin(ph * 0.6 - u * 2.3 + 1), 0.1 * e * Math.sin(ph * 0.8 - u * 4.6 + 1.3)]; };

  function draw() {
    // máy quay: lắc lư rất chậm, nghiêng theo con trỏ hoặc theo độ nghiêng của điện thoại
    const sway = reduce ? 0 : 1;
    eye = [par[0] * 1.1 + Math.sin(time * 0.07) * 0.4 * sway, cy - par[1] * 0.4 + Math.sin(time * 0.05) * 0.12 * sway, camZ];
    view = M4.lookAt(eye, [par[0] * 0.15, cy, 0], [0, 1, 0]);
    const key = W + "x" + H;
    if (proj.key !== key) { proj.m = M4.perspective(FOV, W / H, NEAR, FAR); proj.key = key; }
    vp = M4.mul(proj.m, view);
    const night = sky.night;
    const focusing = !!(selected && ents.has(selected));
    const dimmed = (e) => focusing && e.id !== selected && !linkedSel.has(e.id);

    for (const k in groups) groups[k].n = 0;
    let nEgg = 0, nSpr = 0, nHead = 0;
    const dragons = [];
    const sprite = (x, y, z, size, col, a, kind) => {
      spriteBuf = grow(spriteBuf, (nSpr + 1) * 12);
      const o = nSpr++ * 12, c = typeof col === "string" ? hex(col) : col;
      spriteBuf[o] = x; spriteBuf[o + 1] = y; spriteBuf[o + 2] = z; spriteBuf[o + 3] = size;
      spriteBuf[o + 4] = c[0]; spriteBuf[o + 5] = c[1]; spriteBuf[o + 6] = c[2]; spriteBuf[o + 7] = a; spriteBuf[o + 8] = kind;
    };
    const fishInst = (cat, x, y, z, yaw, pitch, len, phase, amp, young, sleepy, seed, glow, dm) => {
      const g = groups[cat] || (groups[cat] = { data: new Float32Array(24 * 16), n: 0 });
      g.data = grow(g.data, (g.n + 1) * 24);
      const o = g.n++ * 24;
      M4.trs(g.data, o, x, y, z, yaw, pitch, len);
      g.data[o + 16] = phase; g.data[o + 17] = amp; g.data[o + 18] = young; g.data[o + 19] = sleepy;
      g.data[o + 20] = seed; g.data[o + 21] = glow; g.data[o + 22] = dm; g.data[o + 23] = 0;
    };

    // xa trước, gần sau (để vây trong suốt chồng lên nhau đúng thứ tự)
    const sorted = order.slice().sort((a, b) => a.z - b.z);
    for (const e of sorted) {
      const pop = 1 + e.pop * 0.28 * Math.sin(e.pop * Math.PI), sc = (0.3 + 0.7 * easeOut(e.grow)) * pop, size = sizeOf(e) * sc, S = species(e.cat), dm = dimmed(e) ? 1 : 0;
      const p = toScreen(e.x, e.y, e.z); e.sx = p[0]; e.sy = p[1]; e.ss = p[2];
      if (e.id === selected || e.id === hovered) sprite(e.x, e.y, e.z - 0.3, size * (e.kind === "egg" ? 4 : e.kind === "dragon" ? 1.1 : 1.5), S.glow, e.id === selected ? 0.42 : 0.2, 0);
      if (e.kind === "egg") {
        eggBuf = grow(eggBuf, (nEgg + 1) * 12);
        const o = nEgg++ * 12, a = hex(S.main), g = hex(S.glow);
        eggBuf[o] = e.x; eggBuf[o + 1] = e.y; eggBuf[o + 2] = e.z; eggBuf[o + 3] = size;
        eggBuf[o + 4] = a[0]; eggBuf[o + 5] = a[1]; eggBuf[o + 6] = a[2]; eggBuf[o + 7] = e.pending ? 1 : 0;
        eggBuf[o + 8] = g[0]; eggBuf[o + 9] = g[1]; eggBuf[o + 10] = g[2]; eggBuf[o + 11] = e.phase;
        sprite(e.x, e.y, e.z - 0.1, size * (e.pending ? 5.5 : 4), S.glow, (e.pending ? 0.4 + 0.15 * Math.sin(e.phase * 2) : 0.22) * (dm ? 0.4 : 1), 0);
        if (e.pending) for (let k = 0; k < 3; k++) { const a2 = e.phase * 1.5 + (k * TAU) / 3, rr = size * 1.7; sprite(e.x + Math.cos(a2) * rr, e.y + Math.sin(a2) * rr * 0.9, e.z + Math.sin(a2) * rr * 0.4, size * 0.9, "#fff3c4", 0.95, 0); }
      } else if (e.kind === "dragon") {
        const len = size, cyaw = Math.cos(e.yaw), syaw = Math.sin(e.yaw);
        const m = new Float32Array(16);
        M4.trs(m, 0, e.x + cyaw * len * 0.3, e.y, e.z - syaw * len * 0.3, e.yaw, e.pitch * 0.6, len);
        dragons.push({ m, ph: e.phase, cat: e.cat });
        // đầu: gắn vào đầu mút đường cong của thân, nhìn theo hướng thân
        const s0 = spine(0, e.phase), s1 = spine(0.03, e.phase), tx = s0[0] - s1[0], ty = s0[1] - s1[1], tz = s0[2] - s1[2], tl = Math.hypot(tx, ty, tz) || 1;
        const hs = len * 0.13 * 1.12;
        const wx = m[0] * s0[0] + m[4] * s0[1] + m[8] * s0[2] + m[12], wy = m[1] * s0[0] + m[5] * s0[1] + m[9] * s0[2] + m[13], wz = m[2] * s0[0] + m[6] * s0[1] + m[10] * s0[2] + m[14];
        headBuf = grow(headBuf, (nHead + 1) * 24);
        const o = nHead++ * 24, hyaw = e.yaw + Math.atan2(-tz / tl, tx / tl) * 0.8, hpitch = e.pitch * 0.6 + Math.asin(clamp(ty / tl, -1, 1)) * 0.8;
        M4.trs(headBuf, o, wx + Math.cos(hyaw) * hs * 0.75, wy, wz - Math.sin(hyaw) * hs * 0.75, hyaw, hpitch, hs);
        headBuf[o + 16] = e.phase; headBuf[o + 17] = 0; headBuf[o + 18] = 0; headBuf[o + 19] = 0; headBuf[o + 20] = e.seed % 97; headBuf[o + 21] = 0; headBuf[o + 22] = dm; headBuf[o + 23] = 0;
        // viên ngọc trước mũi và hào quang vàng dọc thân
        const fwd = hs * 5.4, bob = Math.sin(e.phase * 0.9) * hs * 0.35;
        sprite(wx + Math.cos(hyaw) * fwd, wy + bob, wz - Math.sin(hyaw) * fwd, hs * 2.1, "#ffe9a8", dm ? 0.2 : 0.5, 0);
        sprite(wx + Math.cos(hyaw) * fwd, wy + bob, wz - Math.sin(hyaw) * fwd, hs * 0.62, "#ffffff", dm ? 0.3 : 0.9, 0);
        sprite(e.x - cyaw * len * 0.15, e.y, e.z + syaw * len * 0.15 - 0.2, len * 0.9, "#ffd76a", dm ? 0.05 : 0.16, 0);
      } else {
        const young = e.kind === "fry" ? 1 : e.kind === "young" ? 0.45 : 0, sleepy = e.sleep === 2 ? 1 : e.sleep === 1 ? 0.45 : 0;
        const glow = e.ready ? 0.75 + 0.25 * Math.sin(time * 2.4) : 0;
        fishInst(e.cat, e.x, e.y, e.z, e.yaw, e.pitch, size, e.phase, (0.075 + 0.05 * young) * (1 - 0.75 * sleepy), young, sleepy, e.seed % 97, glow, dm);
        if (e.ready) sprite(e.x, e.y, e.z - 0.2, size * 2.1, "#ffd166", (dm ? 0.1 : 0.3) * glow, 0);
      }
    }
    // đàn cá nhỏ phía xa: bơi vòng theo một đường số tám rộng
    {
      const t = time * 0.06, cxs = Math.sin(t) * (xMax(-12) * 0.9), czs = -12 + Math.sin(t * 2) * 3, cys = cy + 1.5 + Math.sin(t * 1.7) * 1.2;
      const hx = Math.cos(t), hz = Math.cos(t * 2) * 0.4, yaw = Math.atan2(-hz, hx);
      for (const f of school) fishInst(f.ph > 3 ? "khac" : "congnghe", cxs + f.ox + Math.sin(time * 0.5 + f.ph) * 0.3, cys + f.oy + Math.cos(time * 0.4 + f.ph) * 0.2, czs + f.oz, yaw, 0, f.s, time * 7 + f.ph, 0.1, 0.45, 0, f.ph, 0, 0);
    }
    for (const m of motes) sprite(m.x, m.y + Math.sin(time * 0.4 + m.ph) * 0.1, m.z, m.r * (1 + 0.3 * Math.sin(time * 1.3 + m.ph)), night > 0.5 ? sky.glow : "#ffffff", (0.2 + 0.2 * Math.sin(time * 0.9 + m.ph)) * (0.5 + night * 1.3), 3);
    for (const b of bubbles) sprite(b.x, b.y, b.z, b.r, "#ffffff", 0.55, 1);
    for (const s of sparks) sprite(s.x, s.y, s.z, s.r * (0.6 + s.life) * 1.6, s.col, clamp(s.life * 1.4, 0, 1), 2);

    gfx.draw({
      time, sky, vp, view, cam: eye, right: [view[0], view[4], view[8]], up: [view[1], view[5], view[9]], near: NEAR, far: FAR, focus: camZ,
      horizon: 0.5, fog: [camZ * 0.9, 0.034], par, fish: groups, heads: { data: headBuf, n: nHead }, dragons, eggs: { data: eggBuf, n: nEgg }, sprites: { data: spriteBuf, n: nSpr },
      ripples, flash: flash ? { ...flash, k: Math.min(1.2, flash.k) } : null, dim,
    });
    drawLabels(sorted, dimmed, focusing);
  }

  function drawLabels(sorted, dimmed, focusing) {
    const c = lctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // dây nối giữa ý tưởng đang chọn và các ý tưởng liên quan
    if (focusing) {
      const s = ents.get(selected);
      c.save(); c.lineCap = "round";
      for (const id of linkedSel) {
        const o = ents.get(id), mx = (s.sx + o.sx) / 2, my = (s.sy + o.sy) / 2 - Math.min(40, Math.abs(s.sx - o.sx) * 0.18);
        c.strokeStyle = alpha(sky.glow, 0.2); c.lineWidth = 6; c.setLineDash([]);
        c.beginPath(); c.moveTo(s.sx, s.sy); c.quadraticCurveTo(mx, my, o.sx, o.sy); c.stroke();
        c.strokeStyle = "rgba(210,255,248,.9)"; c.lineWidth = 1.6; c.setLineDash([2, 8]); c.lineDashOffset = -time * 16;
        c.beginPath(); c.moveTo(s.sx, s.sy); c.quadraticCurveTo(mx, my, o.sx, o.sy); c.stroke();
      }
      c.restore();
    }
    // chữ "z" của cá đang ngủ, dấu "!" của trứng ấp chưa được
    c.textAlign = "center"; c.textBaseline = "middle";
    for (const e of sorted) {
      if (e.sleep === 2 && e.kind !== "egg" && e.kind !== "dragon") {
        c.fillStyle = "#fff";
        for (let k = 0; k < 3; k++) { const t = (time * 0.35 + k / 3) % 1; c.globalAlpha = Math.sin(t * Math.PI) * 0.8 * (dimmed(e) ? 0.4 : 1); c.font = `800 ${Math.round(8 + t * 7)}px Quicksand, Nunito, system-ui, sans-serif`; c.fillText("z", e.sx + Math.cos(e.yaw) * e.ss * 0.3 + t * 12, e.sy - e.ss * sizeOf(e) * 0.3 - t * 26); }
        c.globalAlpha = 1;
      }
      if (e.kind === "egg" && e.error) {
        const r = Math.max(7, e.ss * sizeOf(e) * 0.42), bx = e.sx + e.ss * sizeOf(e) * 0.9, by = e.sy - e.ss * sizeOf(e) * 0.9;
        c.fillStyle = "#ffb14a"; c.beginPath(); c.arc(bx, by, r, 0, TAU); c.fill();
        c.fillStyle = "#3a2500"; c.font = `800 ${Math.round(r * 1.5)}px Nunito, system-ui, sans-serif`; c.fillText("!", bx, by + 0.5);
      }
    }
    const showAll = labels === "on" || (labels === "auto" && order.length <= 14);
    const placed = [];
    c.font = "700 12px Nunito, system-ui, sans-serif"; c.textAlign = "left";
    const pri = (e) => (e.id === selected ? 0 : linkedSel.has(e.id) ? 1 : e.id === hovered ? 2 : 3);
    for (const e of sorted.slice().sort((a, b) => pri(a) - pri(b) || b.z - a.z)) {
      const p = pri(e);
      if (p === 3 && (!showAll || selected)) continue;
      const text = e.title.length > 26 ? e.title.slice(0, 25).trimEnd() + "…" : e.title;
      let m = labelW.get(e.id);
      if (!m || m.text !== text) { m = { text, w: c.measureText(text).width }; labelW.set(e.id, m); }
      const px = e.ss * sizeOf(e), bw = m.w + 28, bh = 23;
      const cx = clamp(e.sx, bw / 2 + 6, W - bw / 2 - 6);
      const cyl = e.sy + (e.kind === "egg" ? -(px * 1.4 + 16) : e.kind === "dragon" ? px * 0.14 + 18 : px * species(e.cat).tall + 18);
      const box = [cx - bw / 2, cyl - bh / 2, bw, bh];
      if (p >= 2 && placed.some((q) => box[0] < q[0] + q[2] + 4 && box[0] + box[2] + 4 > q[0] && box[1] < q[1] + q[3] + 2 && box[1] + box[3] + 2 > q[1])) continue;
      placed.push(box);
      c.globalAlpha = p === 3 ? 0.92 : 1;
      c.fillStyle = p === 0 ? "rgba(255,255,255,.96)" : "rgba(5,18,42,.58)";
      c.beginPath(); c.moveTo(box[0] + 11.5, box[1]); c.arcTo(box[0] + bw, box[1], box[0] + bw, box[1] + bh, 11.5); c.arcTo(box[0] + bw, box[1] + bh, box[0], box[1] + bh, 11.5); c.arcTo(box[0], box[1] + bh, box[0], box[1], 11.5); c.arcTo(box[0], box[1], box[0] + bw, box[1], 11.5); c.closePath(); c.fill();
      if (p !== 0) { c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1; c.stroke(); }
      c.fillStyle = species(e.cat).main; c.beginPath(); c.arc(box[0] + 11, cyl, 3.5, 0, TAU); c.fill();
      c.fillStyle = p === 0 ? "#08213f" : "#fff";
      c.fillText(text, box[0] + 20, cyl + 0.5);
    }
    c.globalAlpha = 1;
  }

  /* ------------------------------ Vòng lặp ------------------------------ */

  function lowerQuality() {
    if (gfx.quality() > 0) { gfx.quality(gfx.quality() - 1); return; }
    const next = dprCap > 1.5 ? 1.5 : dprCap > 1 ? 1 : 0;
    if (next) { dprCap = next; resize(); }
  }
  function frame(now) {
    raf = 0;
    if (!running) return;
    const real = Math.max(0, (now - last) / 1000) || 0.016, dt = Math.min(0.05, real);
    last = now; time += dt;
    if (W && H) { step(dt); draw(); }
    if (real < 1.5) {
      qTime += real; frames++; if (real > 0.04) slowFrames++;
      if (qTime > 2.5) { if (warm && frames >= 3 && slowFrames / frames > 0.6 && document.hasFocus()) lowerQuality(); warm = true; qTime = 0; frames = 0; slowFrames = 0; }
    } else { qTime = 0; frames = 0; slowFrames = 0; }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); if (!W) resize(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  const skyTimer = setInterval(() => { sky = skyAt(); }, 60_000);

  /* ------------------------------ Chạm ------------------------------ */

  function hit(x, y) {
    let best = null, bestD = Infinity;
    for (const e of order) {
      const px = e.ss * sizeOf(e);
      const rx = e.kind === "dragon" ? px * 0.6 : e.kind === "egg" ? Math.max(24, px * 1.5) : Math.max(24, px * 0.62), ry = e.kind === "dragon" ? Math.max(24, px * 0.2) : e.kind === "egg" ? rx : Math.max(22, px * 0.42);
      const d = Math.hypot((x - e.sx) / rx, (y - e.sy) / ry) - e.z * 0.02;   // trùng nhau thì ưu tiên con ở gần ống kính hơn
      if (Math.hypot((x - e.sx) / rx, (y - e.sy) / ry) < 1 && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }
  const local = (ev) => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  let down = null;
  canvas.addEventListener("pointerdown", (ev) => { down = { p: local(ev) }; });
  canvas.addEventListener("pointerup", (ev) => {
    if (!down) return;
    const [x, y] = local(ev), moved = Math.hypot(x - down.p[0], y - down.p[1]);
    down = null;
    if (moved > 10) return;
    const e = hit(x, y);
    if (e) { rippleAt(e, 0.45); onSelect(e.id); return; }
    // chạm vào nước: gợn sóng lan ra, cá gần đó giật mình bơi đi
    if (!reduce) { ripples.push({ x: x / W, y: y / H, age: 0, amp: 1 }); if (ripples.length > 6) ripples.shift(); }
    const wx = (x - W / 2) / pxU, wy = cy + (H / 2 - y) / pxU;
    for (let i = 0; i < 4; i++) bubbles.push(newBubble(wx + (Math.random() - 0.5) * 0.3, wy, 0.2));
    for (const o of order) {
      if (o.kind === "egg") continue;
      const dx = o.sx - x, dy = o.sy - y, d = Math.hypot(dx, dy);
      if (d < 150 && d > 1) { const f = (1 - d / 150) * 1.7; o.fx += (dx / d) * f; o.fy -= (dy / d) * f * 0.6; o.tNext = 0; }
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
  // Điện thoại: nghiêng máy thì máy quay xê dịch theo, thấy rõ lớp trước lớp sau.
  const onTilt = (ev) => { if (ev.gamma == null) return; parTo[0] = clamp(ev.gamma / 28, -1, 1); parTo[1] = clamp(((ev.beta || 0) - 45) / 40, -1, 1); };
  const tiltOk = !reduce && typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function" && matchMedia("(hover: none)").matches;
  if (tiltOk) addEventListener("deviceorientation", onTilt);

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => labelW.clear());

  return {
    sync, start, stop, resize,
    advance(seconds = 1) { if (!W) resize(); for (let t = 0; t < seconds; t += 1 / 30) { time += 1 / 30; step(1 / 30); } draw(); },
    setInsets(i) { if (i.top === insets.top && i.bottom === insets.bottom) return; insets = { ...i }; if (W) metrics(); },
    setLabels(mode) { labels = mode; },
    setClock(date) { sky = skyAt(date); },
    setCalm(v) { calm = !!v; },
    select(id, rect = null) { selected = id && ents.has(id) ? id : null; focusRect = selected ? rect : null; refreshLinked(); for (const e of order) e.tNext = 0; },
    where(id) { const e = ents.get(id); return e ? { x: e.sx, y: e.sy } : null; },
    renderer: () => (gfx.isLost() ? "webgl3d-lost" : "webgl3d:" + gfx.quality()) + (dprCap < 2 ? "@" + dprCap : ""),
    destroy() { stop(); ro.disconnect(); clearInterval(skyTimer); if (tiltOk) removeEventListener("deviceorientation", onTilt); gfx.destroy(); labelCanvas.remove(); },
  };
}
