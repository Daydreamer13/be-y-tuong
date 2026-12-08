// art.js — vẽ mọi sinh vật và cảnh vật trong bể bằng nét vẽ trên canvas (không dùng ảnh nào): trứng, chín loài cá, rồng,
// rong, san hô, đá, hải quỳ, sứa, bong bóng. Cùng một ý tưởng thì hoa văn lúc nào cũng giống nhau (theo hạt giống).
// Các hình ở đây được vẽ vào một lớp trong suốt; js/water.js ghép lớp đó vào nước, rọi sáng và thêm quầng sáng.

import { rng } from "../../js/model.js";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Loài cá của từng lĩnh vực. tall = nửa chiều cao thân so với chiều dài; notch < 1 là đuôi chẻ, ≥ 1 là đuôi quạt. */
export const SPECIES = {
  kinhdoanh: { label: "cá chép koi", main: "#ff7d33", back: "#e04a12", belly: "#fff3e4", accent: "#fffaf3", fin: "#ffb98a", tip: "#ffe9d6", glow: "#ffb066", iris: "#3a1c06", tall: 0.27, belly_k: 1.05, ped: 0.22, tailLen: 0.34, spread: 0.66, notch: 0.52, dorsal: 0.58, pattern: "koi" },
  congviec: { label: "cá đuôi gai xanh", main: "#3f7dff", back: "#1b3ecf", belly: "#b9d3ff", accent: "#ffd23f", fin: "#ffd23f", tip: "#fff3b8", glow: "#7fb0ff", iris: "#0b1d6b", tall: 0.32, belly_k: 1, ped: 0.2, tailLen: 0.27, spread: 0.74, notch: 0.72, dorsal: 0.52, pattern: "swoosh" },
  sangtao: { label: "cá xiêm đuôi voan", main: "#f06be0", back: "#8a37d6", belly: "#ffd6f7", accent: "#6a3dff", fin: "#f59af2", tip: "#c9a2ff", glow: "#f59af2", iris: "#3b0f6b", tall: 0.26, belly_k: 1, ped: 0.24, tailLen: 0.62, spread: 1.05, notch: 0.96, dorsal: 1.05, pattern: "veil" },
  congnghe: { label: "cá neon", main: "#1fc9c1", back: "#0a6c8f", belly: "#e2fffb", accent: "#7dfff0", fin: "#9cf3ea", tip: "#e2fffb", glow: "#5cfff0", iris: "#063b4d", tall: 0.2, belly_k: 1.05, ped: 0.24, tailLen: 0.28, spread: 0.64, notch: 0.42, dorsal: 0.44, pattern: "neon" },
  hoctap: { label: "cá bướm vàng", main: "#ffd640", back: "#f0a514", belly: "#fff8d6", accent: "#1f2430", fin: "#ffe680", tip: "#fff7c9", glow: "#ffe680", iris: "#2b1c00", tall: 0.39, belly_k: 1, ped: 0.17, tailLen: 0.23, spread: 0.8, notch: 1.02, dorsal: 0.72, pattern: "bands" },
  suckhoe: { label: "cá ngọc lục bảo", main: "#55d970", back: "#1c9650", belly: "#e9ffe2", accent: "#f6fff2", fin: "#a5ee9f", tip: "#e9ffe2", glow: "#8dffa8", iris: "#0b3d1e", tall: 0.27, belly_k: 1.05, ped: 0.22, tailLen: 0.3, spread: 0.66, notch: 0.55, dorsal: 0.52, pattern: "spots" },
  giadinh: { label: "cá hề", main: "#ff6a3d", back: "#e2382b", belly: "#ffd4c2", accent: "#ffffff", fin: "#ff8f70", tip: "#ffd4c2", glow: "#ff9c7d", iris: "#3a0d06", tall: 0.3, belly_k: 1.05, ped: 0.24, tailLen: 0.24, spread: 0.82, notch: 1.05, dorsal: 0.52, pattern: "clown" },
  taichinh: { label: "cá rồng vảy vàng", main: "#f5c33d", back: "#b97f18", belly: "#fff2c4", accent: "#fff6d0", fin: "#ffd76e", tip: "#fff2c4", glow: "#ffd76e", iris: "#3d2600", tall: 0.23, belly_k: 1.1, ped: 0.26, tailLen: 0.22, spread: 0.78, notch: 1.02, dorsal: 0.46, pattern: "scales" },
  khac: { label: "cá bạc", main: "#cfdde9", back: "#7f97ae", belly: "#f7fbfe", accent: "#6f8598", fin: "#e3ecf3", tip: "#ffffff", glow: "#cfe8ff", iris: "#1c2b3a", tall: 0.26, belly_k: 1.05, ped: 0.22, tailLen: 0.3, spread: 0.66, notch: 0.55, dorsal: 0.52, pattern: "plain" },
};
export const species = (cat) => SPECIES[cat] || SPECIES.khac;

/* ------------------------------ Màu ------------------------------ */

const rgbCache = new Map();
/** Đọc một màu viết dạng "#rrggbb" hoặc "rgb(r,g,b)" (kết quả của mix) thành ba số. */
function rgb(c) {
  let v = rgbCache.get(c);
  if (v) return v;
  if (c.charCodeAt(0) === 35) {
    const n = parseInt(c.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(c, v); // chỉ nhớ mã hex (có hạn); màu đã pha thì đổi liên tục, nhớ sẽ phình mãi
    return v;
  }
  const m = c.match(/\d+(?:\.\d+)?/g) || [];
  return [Number(m[0]) || 0, Number(m[1]) || 0, Number(m[2]) || 0];
}
/** Pha màu a với màu b theo tỉ lệ k (0 = a, 1 = b). */
export function mix(a, b, k) {
  if (!k) return a;
  const A = rgb(a), B = rgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`;
}
export function alpha(c, a) { const v = rgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; }
const SLEEP_TINT = "#6c88a4";

function curveThrough(ctx, pts) {
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l[0], l[1]);
}

/** Một đốm sáng mềm, cộng sáng vào hình bên dưới (water.js sẽ làm nó toả quầng). */
function glowDot(ctx, x, y, r, color, a) {
  if (a <= 0.01 || r <= 0.2) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(color, a)); g.addColorStop(0.4, alpha(color, a * 0.45)); g.addColorStop(1, alpha(color, 0));
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = prev;
}

/* ------------------------------ Cá ------------------------------ */

/**
 * Vẽ một con cá nhìn ngang, mũi hướng về bên phải khi face > 0.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o  x, y: tâm thân; len: chiều dài thân (chưa kể đuôi); face: −1..1 (đang quay mặt về đâu, đi qua 0 khi quay đầu);
 *                    pitch: chúi lên/xuống (rad); phase: nhịp quẫy; cat, seed; stage: "fry" | "young" | "adult";
 *                    sleepy: 0..1 (nhạt màu, quẫy yếu, 1 thì nhắm mắt); glow: 0..1 (hào quang vàng khi sẵn sàng hoá rồng);
 *                    night: 0..1 (đêm thì các đốm trên thân phát sáng)
 */
export function drawFish(ctx, o) {
  const S = species(o.cat);
  const L = o.len;
  const young = o.stage === "fry" ? 1 : o.stage === "young" ? 0.45 : 0;
  const sleepy = o.sleepy || 0, night = o.night || 0;
  const tint = sleepy * 0.52;
  const col = (c) => (tint ? mix(c, SLEEP_TINT, tint) : c);
  const H = L * S.tall * (1 - 0.1 * young);
  const amp = L * (0.07 + 0.05 * young) * (1 - 0.75 * sleepy);
  const phase = o.phase;
  const spine = (t) => amp * Math.pow(t, 1.5) * Math.sin(phase - t * 2.4);
  const lw = Math.max(0.5, L * 0.011);
  const detail = L > 30 && !o.lite;

  ctx.save();
  ctx.translate(o.x, o.y);
  const fx = o.face >= 0 ? 1 : -1;
  ctx.scale(fx * Math.max(0.2, Math.abs(o.face)), 1);
  ctx.rotate(o.pitch || 0);

  if (o.glow) {
    glowDot(ctx, 0, 0, L * 1.05, "#ffd166", 0.34 * o.glow);
    glowDot(ctx, 0, 0, L * 0.55, "#fff3c4", 0.16 * o.glow);
  }

  const N = 12, top = [], bot = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = L * (0.5 - t);
    const ys = spine(t);
    const hh = H * (0.93 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85) + S.ped * t);
    top.push([x, ys - hh]); bot.push([x, ys + hh * S.belly_k]); mid.push([x, ys]);
  }
  // Mũi tròn: thêm hai điểm sát đầu mũi để đường viền ôm tròn thay vì chụm nhọn.
  const noseTop = [], noseBot = [];
  for (const t of [0.012, 0.045]) {
    const hh = H * 0.93 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85);
    noseTop.push([L * (0.5 - t), -hh]); noseBot.push([L * (0.5 - t), hh * S.belly_k]);
  }
  const outTop = [top[0], ...noseTop, ...top.slice(1)];
  const outBot = [...bot.slice(1).reverse(), ...noseBot.reverse(), bot[0]];
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    curveThrough(ctx, outTop);
    ctx.lineTo(bot[N][0], bot[N][1]);
    curveThrough(ctx, outBot);
    ctx.closePath();
  };
  const finA = sleepy ? 0.7 : 1;
  const finBase = col(S.fin), finTip = col(S.tip);

  /* --- Đuôi: một chiếc quạt nhiều tia, ngọn tia vẫy trễ hơn gốc nên trông mềm như lụa --- */
  const B = mid[N];
  let dx = mid[N][0] - mid[N - 1][0], dy = mid[N][1] - mid[N - 1][1];
  const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const wag = (0.4 + 0.2 * young) * (1 - 0.7 * sleepy) * Math.sin(phase - 3.1);
  const cw = Math.cos(wag), sw = Math.sin(wag);
  const tx = dx * cw - dy * sw, ty = dx * sw + dy * cw; // hướng đuôi
  const nx = -ty, ny = tx;                               // vuông góc (phía lưng)
  const tl = L * S.tailLen * (1 - 0.2 * young);
  const spreadA = Math.atan(S.spread);
  const RAYS = S.pattern === "veil" ? 12 : 8;
  const tips = [];
  for (let i = 0; i <= RAYS; i++) {
    const k = 1 - (2 * i) / RAYS;
    const prof = S.notch < 1 ? S.notch + (1 - S.notch) * Math.pow(Math.abs(k), 1.3) : 1 - 0.1 * k * k;
    const lag = Math.sin(phase - 3.9 - Math.abs(k) * 0.9) * 0.2 * (1 - 0.7 * sleepy);
    const a = k * spreadA * (1 + 0.05 * Math.sin(phase * 0.9)) + lag * (0.35 + 0.65 * Math.abs(k));
    const veil = S.pattern === "veil" ? 1 + 0.1 * Math.sin(phase * 1.3 + i * 1.7) : 1;
    const len = tl * prof * veil;
    const c = Math.cos(a), s = Math.sin(a);
    tips.push([B[0] + (tx * c + nx * s) * len, B[1] + (ty * c + ny * s) * len]);
  }
  {
    const g = ctx.createLinearGradient(B[0], B[1], B[0] + tx * tl, B[1] + ty * tl);
    g.addColorStop(0, alpha(finBase, 0.96 * finA)); g.addColorStop(0.5, alpha(finBase, 0.74 * finA)); g.addColorStop(1, alpha(finTip, 0.3 * finA));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(top[N][0], top[N][1]);
    curveThrough(ctx, [top[N], ...tips, bot[N]]);
    ctx.closePath(); ctx.fill();
    if (detail) {
      ctx.strokeStyle = alpha(col(S.back), 0.22); ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 1; i < RAYS; i++) { ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] + (tips[i][0] - B[0]) * 0.9, B[1] + (tips[i][1] - B[1]) * 0.9); }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = lw * 0.9;
      ctx.beginPath(); ctx.moveTo(tips[0][0], tips[0][1]); curveThrough(ctx, tips); ctx.stroke();
    }
  }

  /* --- Vây lưng, vây hậu môn, vây bụng (nằm sau thân) --- */
  if (young < 1) {
    const fh = H * S.dorsal * (1 - 0.4 * young);
    const fin = (from, to, side, hScale, sweep) => {
      const base = side < 0 ? top : bot, edge = [];
      for (let j = from; j <= to; j++) {
        const u = (j - from) / (to - from);
        const h = fh * hScale * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.5)), 0.75) * (1 + 0.07 * Math.sin(phase * 0.9 + u * 4));
        const wave = Math.sin(phase * 1.2 - u * 3.2) * h * 0.1 * (1 - sleepy);
        edge.push([base[j][0] - L * sweep * u - h * 0.12 + wave, base[j][1] + side * h]);
      }
      const y0 = base[from][1] - side * H * 0.12, y1 = base[to][1] - side * H * 0.08;
      const g = ctx.createLinearGradient(0, base[from][1], 0, base[from][1] + side * fh * hScale);
      g.addColorStop(0, alpha(finBase, 0.95 * finA)); g.addColorStop(1, alpha(finTip, 0.36 * finA));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(base[from][0], y0);
      curveThrough(ctx, [[base[from][0], y0], ...edge, [base[to][0], y1]]);
      for (let j = to; j >= from; j--) ctx.lineTo(base[j][0], base[j][1] - side * H * 0.1);
      ctx.closePath(); ctx.fill();
      if (detail) {
        ctx.strokeStyle = alpha(col(S.back), 0.2); ctx.lineWidth = lw;
        ctx.beginPath();
        for (let j = from + 1; j < to; j++) { ctx.moveTo(base[j][0], base[j][1]); ctx.lineTo(edge[j - from][0], edge[j - from][1]); }
        ctx.stroke();
      }
    };
    fin(3, 9, -1, 1, 0.07);
    fin(7, 10, 1, 0.62, 0.05);
    // vây bụng: một dải mềm trễ ra phía sau
    const pv = bot[5], sway = Math.sin(phase * 1.1 - 1) * 0.25 * (1 - sleepy);
    const g = ctx.createLinearGradient(pv[0], pv[1], pv[0] - fh * 0.5, pv[1] + fh * 0.7);
    g.addColorStop(0, alpha(finBase, 0.9 * finA)); g.addColorStop(1, alpha(finTip, 0.25 * finA));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(pv[0] + L * 0.03, pv[1] - H * 0.1);
    ctx.quadraticCurveTo(pv[0] - L * 0.02, pv[1] + fh * 0.6, pv[0] - L * (0.13 + sway * 0.05), pv[1] + fh * (0.62 + sway * 0.2));
    ctx.quadraticCurveTo(pv[0] - L * 0.05, pv[1] + fh * 0.2, pv[0] - L * 0.07, pv[1] - H * 0.1);
    ctx.closePath(); ctx.fill();
  }

  /* --- Thân --- */
  const g = ctx.createLinearGradient(0, -H, 0, H * S.belly_k);
  g.addColorStop(0, col(S.back)); g.addColorStop(0.44, col(S.main)); g.addColorStop(1, col(S.belly));
  bodyPath(); ctx.fillStyle = g; ctx.fill();

  ctx.save(); bodyPath(); ctx.clip();
  if (young < 1 && S.pattern !== "plain") drawPattern(ctx, S, L, H, o.seed, spine, col, young);
  if (detail && young < 1 && S.pattern !== "scales") {
    // vảy: những vòng cung rất mờ, cho thân có chất
    ctx.strokeStyle = "rgba(255,255,255,.13)"; ctx.lineWidth = lw * 0.8;
    const r = L * 0.042;
    ctx.beginPath();
    for (let row = -3; row <= 3; row++) for (let k = 0; k < 9; k++) {
      const t = 0.3 + k * 0.07 + (row & 1 ? 0.035 : 0);
      const cx = L * (0.5 - t), cy = spine(t) + row * r * 1.02;
      ctx.moveTo(cx + r * Math.cos(-1.15), cy + r * Math.sin(-1.15)); ctx.arc(cx, cy, r, -1.15, 1.15);
    }
    ctx.stroke();
  }
  // bóng dưới bụng cho thân tròn
  const shd = ctx.createLinearGradient(0, H * 0.1, 0, H * S.belly_k * 1.05);
  shd.addColorStop(0, "rgba(10,24,70,0)"); shd.addColorStop(1, "rgba(10,24,70,.3)");
  ctx.fillStyle = shd; ctx.fillRect(-L * 0.6, -H * 0.2, L * 1.2, H * 1.6);
  // vệt bóng loáng trên lưng
  const sh = ctx.createLinearGradient(0, -H, 0, H * 0.15);
  sh.addColorStop(0, "rgba(255,255,255,.4)"); sh.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.ellipse(L * 0.06, -H * 0.7, L * 0.4, H * 0.42, 0, 0, TAU); ctx.fill();
  // ánh ngũ sắc chạy dọc thân theo nhịp bơi
  if (!sleepy) {
    const sx = L * (0.55 - ((phase * 0.09) % 1.6));
    const ir = ctx.createLinearGradient(sx - L * 0.22, -H, sx + L * 0.22, H);
    ir.addColorStop(0, "rgba(255,255,255,0)"); ir.addColorStop(0.5, alpha(S.glow, 0.42)); ir.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = ir; ctx.fillRect(-L * 0.6, -H * 1.2, L * 1.2, H * 2.6);
  }
  // viền sáng trên sống lưng: ánh sáng rọi từ mặt nước xuống
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, L * 0.022);
  ctx.beginPath(); ctx.moveTo(outTop[1][0], outTop[1][1]); curveThrough(ctx, outTop.slice(1)); ctx.stroke();
  ctx.restore();

  bodyPath();
  ctx.strokeStyle = "rgba(4,18,44,.2)"; ctx.lineWidth = Math.max(0.6, L * 0.012); ctx.stroke();

  // Đốm phát sáng dọc thân (đêm): như đèn lồng dưới nước
  const lum = S.pattern === "neon" ? 0.45 + 0.55 * night : night * 0.9;
  if (lum > 0.05 && young < 1 && !sleepy) {
    for (let t = 0.3; t < 0.9; t += 0.11) {
      const tw = 0.6 + 0.4 * Math.sin(phase * 0.6 + t * 9);
      glowDot(ctx, L * (0.5 - t), spine(t) + H * 0.02, L * 0.085, S.glow, lum * tw * 0.75);
    }
  }

  // Mang
  if (young < 1) {
    ctx.strokeStyle = alpha(col(S.back), 0.45); ctx.lineWidth = Math.max(0.8, L * 0.016);
    ctx.beginPath(); ctx.arc(L * 0.14, spine(0.3) + H * 0.02, H * 0.6, -0.75, 0.85); ctx.stroke();
  }

  // Vây ngực (phía trước thân), quạt nhẹ
  {
    const flap = 0.5 + 0.45 * Math.sin(phase * 1.15) * (1 - sleepy);
    ctx.save();
    ctx.translate(L * 0.12, spine(0.36) + H * 0.36);
    ctx.rotate(0.45 + flap * 0.55);
    const pg = ctx.createLinearGradient(0, 0, -L * 0.19, L * 0.1);
    pg.addColorStop(0, alpha(finBase, 0.95)); pg.addColorStop(1, alpha(finTip, 0.4));
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-L * 0.11, L * 0.015, -L * 0.2, L * 0.1); ctx.quadraticCurveTo(-L * 0.05, L * 0.11, 0, 0); ctx.fill();
    if (detail) {
      ctx.strokeStyle = alpha(col(S.back), 0.22); ctx.lineWidth = lw * 0.9;
      ctx.beginPath(); for (const k of [0.3, 0.55, 0.8]) { ctx.moveTo(0, 0); ctx.lineTo(-L * 0.17 * k - L * 0.02, L * 0.1 * k); } ctx.stroke();
    }
    ctx.restore();
  }

  // Mắt
  const er = L * (0.05 + 0.036 * young);
  const ex = L * 0.33 - er * 0.3, ey = spine(0.17) - H * (0.2 - 0.06 * young);
  if (sleepy >= 0.95) {
    ctx.strokeStyle = "rgba(15,30,50,.78)"; ctx.lineWidth = Math.max(1, er * 0.42); ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(ex, ey - er * 0.2, er * 0.8, 0.2, Math.PI - 0.2); ctx.stroke();
  } else {
    const eg = ctx.createRadialGradient(ex - er * 0.2, ey - er * 0.3, er * 0.1, ex, ey, er);
    eg.addColorStop(0, "#ffffff"); eg.addColorStop(1, "#dfe9f5");
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
    ctx.fillStyle = S.iris; ctx.beginPath(); ctx.arc(ex + er * 0.2, ey + er * 0.05, er * 0.68, 0, TAU); ctx.fill();
    ctx.fillStyle = "#070d18"; ctx.beginPath(); ctx.arc(ex + er * 0.24, ey + er * 0.06, er * 0.44, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex + er * 0.46, ey - er * 0.26, er * 0.24, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(ex - er * 0.04, ey + er * 0.34, er * 0.11, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(6,20,44,.3)"; ctx.lineWidth = Math.max(0.6, er * 0.14); ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.stroke();
    if (sleepy > 0.3) { // mí mắt sụp
      ctx.fillStyle = col(S.back);
      ctx.beginPath(); ctx.arc(ex, ey, er * 1.05, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
    }
  }
  // Má hồng và miệng cười nhỏ
  if (detail) { ctx.fillStyle = "rgba(255,120,140,.22)"; ctx.beginPath(); ctx.ellipse(L * 0.3, ey + er * 1.7, er * 0.9, er * 0.5, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = "rgba(15,30,50,.5)"; ctx.lineWidth = Math.max(0.8, L * 0.014); ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(L * 0.44, H * 0.1, L * 0.04, 0.5, 2.2); ctx.stroke();

  ctx.restore();
}

function drawPattern(ctx, S, L, H, seed, spine, col, young) {
  const R = rng(seed);
  const a = 1 - 0.5 * young;
  switch (S.pattern) {
    case "koi": { // mảng trắng loang như cá chép Nhật, thêm một đốm đen nhỏ
      ctx.fillStyle = col(S.accent); ctx.globalAlpha = 0.94 * a;
      const n = 2 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) {
        const t = 0.22 + (i + R() * 0.6) * (0.62 / n);
        const x = L * (0.5 - t), y = spine(t) + H * (R() * 0.9 - 0.75);
        ctx.beginPath(); ctx.ellipse(x, y, L * (0.07 + R() * 0.07), H * (0.4 + R() * 0.35), R() * 1.2 - 0.6, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = "rgba(30,34,48,.78)";
      const t = 0.35 + R() * 0.4;
      ctx.beginPath(); ctx.ellipse(L * (0.5 - t), spine(t) - H * (0.3 + R() * 0.4), L * 0.035, H * 0.16, R(), 0, TAU); ctx.fill();
      break;
    }
    case "swoosh": { // một dải vàng cong dọc lưng
      ctx.strokeStyle = col(S.accent); ctx.globalAlpha = 0.95 * a; ctx.lineWidth = H * 0.34; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(L * 0.2, spine(0.3) - H * 0.55);
      ctx.quadraticCurveTo(-L * 0.1, spine(0.6) - H * 0.9, -L * 0.42, spine(0.92) - H * 0.02); ctx.stroke();
      ctx.fillStyle = "rgba(14,24,90,.5)";
      ctx.beginPath(); ctx.ellipse(L * 0.02, spine(0.48) + H * 0.1, L * 0.2, H * 0.2, -0.1, 0, TAU); ctx.fill();
      break;
    }
    case "veil": { // thân chuyển màu hồng sang tím về phía đuôi
      const g = ctx.createLinearGradient(L * 0.3, 0, -L * 0.5, 0);
      g.addColorStop(0, alpha(S.accent, 0)); g.addColorStop(1, alpha(S.accent, 0.75 * a));
      ctx.fillStyle = g; ctx.fillRect(-L * 0.6, -H * 1.4, L * 1.2, H * 2.8);
      break;
    }
    case "neon": { // sọc dạ quang dọc thân, nửa sau bụng đỏ
      ctx.fillStyle = "rgba(255,84,104,.9)"; ctx.globalAlpha = a;
      ctx.beginPath(); ctx.ellipse(-L * 0.2, spine(0.7) + H * 0.55, L * 0.24, H * 0.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = col(S.accent); ctx.lineWidth = H * 0.3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(L * 0.3, spine(0.2) - H * 0.12);
      for (let t = 0.3; t <= 0.92; t += 0.1) ctx.lineTo(L * (0.5 - t), spine(t) - H * 0.1);
      ctx.stroke();
      break;
    }
    case "bands": { // sọc đen dọc, một sọc chạy qua mắt
      ctx.fillStyle = col(S.accent); ctx.globalAlpha = 0.86 * a;
      for (const t of [0.17, 0.45, 0.7, 0.93]) {
        const w = L * (t === 0.17 ? 0.045 : 0.06);
        ctx.fillRect(L * (0.5 - t) - w / 2, spine(t) - H * 1.6, w, H * 3.4);
      }
      break;
    }
    case "clown": { // khoang trắng viền sẫm
      for (const t of [0.26, 0.55, 0.86]) {
        const x = L * (0.5 - t), w = L * (t === 0.55 ? 0.1 : 0.075);
        ctx.fillStyle = "rgba(40,20,30,.55)"; ctx.fillRect(x - w / 2 - L * 0.012, spine(t) - H * 1.6, w + L * 0.024, H * 3.4);
        ctx.fillStyle = col(S.accent); ctx.globalAlpha = a; ctx.fillRect(x - w / 2, spine(t) - H * 1.6, w, H * 3.4);
        ctx.globalAlpha = 1;
      }
      break;
    }
    case "spots": {
      ctx.fillStyle = col(S.accent); ctx.globalAlpha = 0.9 * a;
      for (let i = 0; i < 9; i++) {
        const t = 0.26 + R() * 0.62;
        ctx.beginPath(); ctx.arc(L * (0.5 - t), spine(t) + H * (R() * 1.3 - 0.7), L * (0.014 + R() * 0.02), 0, TAU); ctx.fill();
      }
      break;
    }
    case "scales": { // vảy lớn ánh kim (mỗi màu gộp thành một nét cho nhẹ)
      ctx.globalAlpha = a;
      const r = L * 0.055, cells = [];
      for (let row = -2; row <= 2; row++) for (let k = 0; k < 8; k++) { const t = 0.28 + k * 0.085 + (row & 1 ? 0.042 : 0); cells.push([L * (0.5 - t), spine(t) + row * r * 0.95]); }
      ctx.strokeStyle = "rgba(120,78,10,.42)"; ctx.lineWidth = Math.max(0.7, L * 0.012);
      ctx.beginPath();
      for (const [cx, cy] of cells) { ctx.moveTo(cx + r * Math.cos(-1.2), cy + r * Math.sin(-1.2)); ctx.arc(cx, cy, r, -1.2, 1.2); }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,250,220,.4)"; ctx.lineWidth = Math.max(0.6, L * 0.008);
      ctx.beginPath();
      for (const [cx, cy] of cells) { const x = cx - r * 0.18, rr = r * 0.82; ctx.moveTo(x + rr * Math.cos(-0.9), cy + rr * Math.sin(-0.9)); ctx.arc(x, cy, rr, -0.9, 0.2); }
      ctx.stroke();
      break;
    }
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------ Trứng ------------------------------ */

/**
 * @param {object} o x, y, r, cat, phase; pending: đang nhờ Claude ấp (vệt sáng xoay quanh); error: ấp chưa được
 */
export function drawEgg(ctx, o) {
  const S = species(o.cat);
  const r = o.r, pulse = 1 + 0.045 * Math.sin(o.phase * 1.6), rr = r * pulse;
  ctx.save();
  ctx.translate(o.x, o.y);
  glowDot(ctx, 0, 0, r * (o.pending ? 3.4 : 2.6), S.glow, o.pending ? 0.5 + 0.2 * Math.sin(o.phase * 2) : 0.3);

  // lòng trứng: nhuốm màu của loài
  const fluid = ctx.createRadialGradient(0, r * 0.2, r * 0.1, 0, 0, rr);
  fluid.addColorStop(0, alpha(S.main, 0.5)); fluid.addColorStop(0.7, alpha(S.main, 0.22)); fluid.addColorStop(1, alpha(S.back, 0.4));
  ctx.fillStyle = fluid; ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill();

  // phôi: một chú cá con cuộn tròn, thỉnh thoảng cựa mình
  const a0 = o.phase * 0.5 + Math.sin(o.phase * 0.23) * 0.6;
  const yk = ctx.createRadialGradient(-r * 0.12, -r * 0.06, 0, 0, r * 0.06, r * 0.56);
  yk.addColorStop(0, mix(S.main, "#ffffff", 0.7)); yk.addColorStop(1, alpha(S.main, 0.95));
  ctx.fillStyle = yk; ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.52, 0, TAU); ctx.fill();
  ctx.strokeStyle = alpha(S.back, 0.85); ctx.lineWidth = r * 0.17; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.3, a0, a0 + 3.7); ctx.stroke();
  const hx = Math.cos(a0) * r * 0.3, hy = r * 0.06 + Math.sin(a0) * r * 0.3;
  ctx.fillStyle = mix(S.back, "#ffffff", 0.2); ctx.beginPath(); ctx.arc(hx, hy, r * 0.14, 0, TAU); ctx.fill();
  ctx.fillStyle = "#0a1424"; ctx.beginPath(); ctx.arc(hx, hy, r * 0.075, 0, TAU); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hx + r * 0.03, hy - r * 0.03, r * 0.025, 0, TAU); ctx.fill();

  // vỏ thuỷ tinh: mép sáng, giữa trong
  const shell = ctx.createRadialGradient(0, 0, rr * 0.55, 0, 0, rr);
  shell.addColorStop(0, "rgba(255,255,255,0)"); shell.addColorStop(0.82, "rgba(255,255,255,.1)"); shell.addColorStop(1, "rgba(255,255,255,.5)");
  ctx.fillStyle = shell; ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(0.8, r * 0.07); ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
  // ánh phản chiếu
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = Math.max(1, r * 0.13); ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 0, rr * 0.72, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(-rr * 0.22, -rr * 0.7, r * 0.06, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = Math.max(0.8, r * 0.07);
  ctx.beginPath(); ctx.arc(0, 0, rr * 0.78, 0.5, 1.2); ctx.stroke();

  if (o.pending) { // ba vệt sáng xoay quanh như sao chổi: đang ấp
    ctx.lineCap = "round";
    for (let k = 0; k < 3; k++) {
      const a = o.phase * 1.5 + (k * TAU) / 3, R2 = r * (1.6 + 0.12 * Math.sin(o.phase * 2 + k));
      for (let s = 0; s < 6; s++) {
        ctx.strokeStyle = `rgba(255,244,200,${0.85 * (1 - s / 6)})`; ctx.lineWidth = Math.max(1, r * 0.16 * (1 - s / 7));
        ctx.beginPath(); ctx.arc(0, 0, R2, a - s * 0.17 - 0.17, a - s * 0.17); ctx.stroke();
      }
      glowDot(ctx, Math.cos(a) * R2, Math.sin(a) * R2, r * 0.7, "#fff3c4", 0.9);
    }
  }
  if (o.error) {
    ctx.fillStyle = "#ffb14a"; ctx.beginPath(); ctx.arc(r * 0.95, -r * 0.95, r * 0.44, 0, TAU); ctx.fill();
    ctx.fillStyle = "#3a2500"; ctx.font = `800 ${Math.round(r * 0.64)}px Nunito, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("!", r * 0.95, -r * 0.92);
  }
  ctx.restore();
}

/* ------------------------------ Rồng ------------------------------ */

const GOLD = "#ffd76a", GOLD_DEEP = "#e8a92c", GOLD_LIGHT = "#fff1c2";

/** Một dải lụa thuôn dần về ngọn (bờm, râu cằm, lông đuôi): đi qua các điểm pts, rộng w ở gốc. */
function ribbon(ctx, pts, w, c0, c1) {
  const n = pts.length, A = [], Bq = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const hw = w * 0.5 * Math.pow(1 - i / (n - 1), 0.8);
    A.push([pts[i][0] - dy * hw, pts[i][1] + dx * hw]); Bq.push([pts[i][0] + dy * hw, pts[i][1] - dx * hw]);
  }
  const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[n - 1][0], pts[n - 1][1]);
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(A[0][0], A[0][1]); curveThrough(ctx, A);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(Bq[i][0], Bq[i][1]);
  ctx.closePath(); ctx.fill();
}

/**
 * Rồng thân dài uốn lượn, giữ màu của loài cá ban đầu; vây lưng lửa, bờm, gạc và râu vàng phát sáng; ngậm theo một viên ngọc.
 * @param {object} o x, y: đầu rồng; len: chiều dài thân; face: −1..1; phase; cat; lite: vẽ gọn (bỏ viền vảy và đốm sáng)
 */
export function drawDragon(ctx, o) {
  const S = species(o.cat);
  const len = o.len, R = len * 0.078, ph = o.phase;
  const M = 30;
  ctx.save();
  ctx.translate(o.x, o.y);
  const fx = o.face >= 0 ? 1 : -1;
  ctx.scale(fx * Math.max(0.25, Math.abs(o.face)), 1);
  ctx.rotate((o.pitch || 0) * 0.6);
  ctx.lineCap = "round"; ctx.lineJoin = "round";

  const pts = [];
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const env = 0.22 + 0.78 * Math.min(1, u * 2.2);
    const y = len * 0.085 * env * Math.sin(ph - u * 6.0) + len * 0.026 * env * Math.sin(ph * 0.6 - u * 2.3 + 1);
    const r = R * (1 - 0.82 * Math.pow(u, 1.5)) * (0.84 + 0.22 * Math.sin(Math.min(1, u * 4) * Math.PI));
    pts.push([-u * len * 0.94, y, r]);
  }
  // hướng dọc thân tại đốt i (chỉ về phía đầu)
  const tangent = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(M, i + 1)]; const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

  // hào quang
  glowDot(ctx, -len * 0.4, 0, len * 0.8, GOLD, 0.12);
  glowDot(ctx, R * 1.5, 0, R * 5.5, GOLD, 0.14);

  // chùm lông đuôi
  {
    const p = pts[M], [tx, ty] = tangent(M), bx = -tx, by = -ty, nx = -by, ny = bx;
    for (const k of [-0.75, -0.38, 0, 0.38, 0.75]) {
      const L = R * (4.2 - Math.abs(k) * 2), q = [];
      for (let s = 0; s <= 5; s++) { const u = s / 5, wv = Math.sin(ph * 1.5 - u * 3 + k * 4) * R * 0.5 * u; q.push([p[0] + bx * L * u + nx * (L * k * 0.6 * u + wv), p[1] + by * L * u + ny * (L * k * 0.6 * u + wv)]); }
      ribbon(ctx, q, R * 0.7, GOLD, alpha(GOLD_LIGHT, 0.25));
    }
  }

  // vây lưng: những ngọn lửa vàng ngả về sau (dùng chung một dải màu)
  const flame = ctx.createLinearGradient(0, R * 0.8, 0, -R * 3.2);
  flame.addColorStop(0, GOLD_DEEP); flame.addColorStop(0.45, GOLD); flame.addColorStop(1, alpha(GOLD_LIGHT, 0.85));
  ctx.fillStyle = flame;
  for (let i = 2; i < M - 1; i += 2) {
    const p = pts[i], [tx, ty] = tangent(i), nx = ty, ny = -tx, u = i / M;
    const hgt = p[2] * (1.7 - 0.8 * u) * (1 + 0.2 * Math.sin(ph * 1.6 - i * 0.7)) * Math.min(1, i / 4 + 0.3);
    const bx = p[0] + nx * p[2] * 0.8, by = p[1] + ny * p[2] * 0.8, w = p[2] * 1.25 + len * 0.012;
    const tipx = bx + nx * hgt - tx * hgt * 0.8, tipy = by + ny * hgt - ty * hgt * 0.8;
    ctx.beginPath(); ctx.moveTo(bx + tx * w * 0.5, by + ty * w * 0.5);
    ctx.quadraticCurveTo(bx + nx * hgt * 0.85 + tx * w * 0.15, by + ny * hgt * 0.85 + ty * w * 0.15, tipx, tipy);
    ctx.quadraticCurveTo(bx + nx * hgt * 0.2 - tx * w * 0.75, by + ny * hgt * 0.2 - ty * w * 0.75, bx - tx * w * 0.5, by - ty * w * 0.5);
    ctx.closePath(); ctx.fill();
  }

  // chân: hai chân phía gần, có móng vàng và túm lửa ở khuỷu
  for (const i of [8, 19]) {
    const p = pts[i], [tx, ty] = tangent(i), nx = -ty, ny = tx, r = p[2];
    const sw = Math.sin(ph * 1.2 + i) * 0.4;
    const hip = [p[0] + nx * r * 0.4, p[1] + ny * r * 0.4];
    const knee = [hip[0] + nx * r * 1.25 - tx * r * (0.7 - sw * 0.5), hip[1] + ny * r * 1.25 - ty * r * (0.7 - sw * 0.5)];
    const foot = [knee[0] + nx * r * 0.7 + tx * r * (0.95 + sw * 0.4), knee[1] + ny * r * 0.7 + ty * r * (0.95 + sw * 0.4)];
    ribbon(ctx, [knee, [knee[0] - tx * r * 0.9, knee[1] - ty * r * 0.9 - r * 0.2], [knee[0] - tx * r * 1.7, knee[1] - ty * r * 1.7 - r * 0.7 * (1 + sw)]], r * 0.6, GOLD, alpha(GOLD_LIGHT, 0.4));
    ctx.strokeStyle = mix(S.main, S.back, 0.55); ctx.lineWidth = r * 0.62;
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke();
    ctx.strokeStyle = GOLD_LIGHT; ctx.lineWidth = r * 0.24;
    ctx.beginPath();
    for (const a of [-0.55, 0.05, 0.65]) { ctx.moveTo(foot[0], foot[1]); ctx.lineTo(foot[0] + (tx * Math.cos(a) + nx * Math.sin(a)) * r * 0.7, foot[1] + (ty * Math.cos(a) + ny * Math.sin(a)) * r * 0.7); }
    ctx.stroke();
  }

  // thân: một dải liền tô một lần, màu sẫm dần về đuôi
  const edge = (k) => pts.map((p, i) => { const [tx, ty] = tangent(i); return [p[0] + ty * p[2] * k, p[1] - tx * p[2] * k]; }); // k > 0: phía lưng
  const strip = (A, B, from, to) => {
    ctx.beginPath(); ctx.moveTo(A[from][0], A[from][1]);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(A[i][0], A[i][1]);
    for (let i = to; i >= from; i--) ctx.lineTo(B[i][0], B[i][1]);
    ctx.closePath(); ctx.fill();
  };
  const bodyG = ctx.createLinearGradient(0, 0, -len * 0.94, 0);
  bodyG.addColorStop(0, mix(S.main, S.back, 0.15)); bodyG.addColorStop(1, mix(S.main, S.back, 0.6));
  ctx.fillStyle = bodyG; strip(edge(1), edge(-1), 0, M);
  ctx.beginPath(); ctx.arc(pts[M][0], pts[M][1], pts[M][2], 0, TAU); ctx.fill();
  // yếm bụng: một dải sáng có vạch ngang từng đốt
  ctx.fillStyle = mix(S.belly, GOLD_LIGHT, 0.35); strip(edge(-0.3), edge(-0.92), 1, M - 1);
  ctx.strokeStyle = "rgba(120,80,20,.22)"; ctx.lineWidth = Math.max(0.6, R * 0.07);
  ctx.beginPath();
  for (let i = 2; i < M - 2; i++) {
    const p = pts[i], [tx, ty] = tangent(i), nx = -ty, ny = tx;
    ctx.moveTo(p[0] + nx * p[2] * 0.3, p[1] + ny * p[2] * 0.3); ctx.lineTo(p[0] + nx * p[2] * 0.92, p[1] + ny * p[2] * 0.92);
  }
  ctx.stroke();
  // vệt bóng trên lưng
  ctx.fillStyle = "rgba(255,255,255,.36)"; strip(edge(0.38), edge(0.62), 1, M - 1);
  // vảy: mỗi đốt một vòng cung sẫm, mép viền vàng
  const scaleArcs = (dx, a1, a2) => {
    ctx.beginPath();
    for (let i = 2; i < M - 2; i++) {
      const p = pts[i], [tx, ty] = tangent(i), a0 = Math.atan2(ty, tx), rr = p[2] * 0.66;
      const cx = p[0] + ty * p[2] * 0.12 + tx * dx, cy = p[1] - tx * p[2] * 0.12 + ty * dx;
      ctx.moveTo(cx + Math.cos(a0 + a1) * rr, cy + Math.sin(a0 + a1) * rr); ctx.arc(cx, cy, rr, a0 + a1, a0 + a2);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = alpha(S.back, 0.5); ctx.lineWidth = Math.max(0.7, R * 0.12); scaleArcs(0, -1.15, 1.0);
  if (!o.lite) {
    ctx.strokeStyle = alpha(GOLD_LIGHT, 0.35); ctx.lineWidth = Math.max(0.5, R * 0.06); scaleArcs(R * 0.12, -0.9, 0.2);
    // đốm sáng dọc thân
    for (let i = 4; i < M - 2; i += 3) glowDot(ctx, pts[i][0], pts[i][1], pts[i][2] * 1.1, GOLD_LIGHT, 0.2 + 0.16 * Math.sin(ph * 0.9 - i * 0.5));
  }

  /* --- đầu --- */
  const hd = pts[0], r = R * 1.08;
  ctx.save();
  ctx.translate(hd[0] - r * 0.2, hd[1]);
  const [hx, hy] = tangent(1);
  ctx.rotate(Math.atan2(hy, hx) * 0.7);
  // bờm: các dải lụa bay ngược về sau
  for (let k = 0; k < 7; k++) {
    const t = k / 6, by = (-1.15 + 2.1 * t) * r, bx = -(0.5 + 0.35 * Math.sin(t * Math.PI)) * r;
    const L = r * (3.9 - 2.2 * Math.abs(t - 0.38)), q = [];
    for (let s = 0; s <= 5; s++) { const u = s / 5; q.push([bx - L * u, by + (t - 0.38) * L * 0.55 * u + Math.sin(ph * 1.3 - u * 3 + k * 1.3) * r * 0.36 * u]); }
    ribbon(ctx, q, r * 0.85, k % 2 ? GOLD : GOLD_DEEP, alpha(GOLD_LIGHT, 0.5));
  }
  const antler = (ox, oy, s, c) => {
    ctx.strokeStyle = c; ctx.lineWidth = r * 0.3 * s;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.bezierCurveTo(ox - r * 0.1 * s, oy - r * 1.2 * s, ox - r * 1.1 * s, oy - r * 1.7 * s, ox - r * 2.2 * s, oy - r * 1.95 * s); ctx.stroke();
    ctx.lineWidth = r * 0.22 * s;
    ctx.beginPath(); ctx.moveTo(ox - r * 0.36 * s, oy - r * 1.1 * s); ctx.quadraticCurveTo(ox - r * 0.2 * s, oy - r * 1.9 * s, ox - r * 0.7 * s, oy - r * 2.5 * s);
    ctx.moveTo(ox - r * 1.2 * s, oy - r * 1.68 * s); ctx.quadraticCurveTo(ox - r * 1.25 * s, oy - r * 2.3 * s, ox - r * 1.75 * s, oy - r * 2.75 * s); ctx.stroke();
  };
  antler(r * 0.35, -r * 0.95, 0.88, mix(GOLD_LIGHT, S.back, 0.4));
  // sọ liền mõm
  const skull = () => {
    ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.2);
    ctx.bezierCurveTo(-r * 0.9, -r * 1.5, r * 1.2, -r * 1.55, r * 1.9, -r * 0.85);
    ctx.bezierCurveTo(r * 2.4, -r * 0.75, r * 3.0, -r * 0.8, r * 3.45, -r * 0.45);
    ctx.bezierCurveTo(r * 3.85, -r * 0.15, r * 3.8, r * 0.42, r * 3.3, r * 0.5);
    ctx.bezierCurveTo(r * 2.6, r * 0.6, r * 2.0, r * 0.75, r * 1.5, r * 1.0);
    ctx.bezierCurveTo(r * 0.8, r * 1.35, -r * 0.9, r * 1.3, -r * 0.9, -r * 0.2);
    ctx.closePath();
  };
  // hàm dưới
  ctx.fillStyle = mix(S.belly, S.main, 0.25);
  ctx.beginPath(); ctx.moveTo(r * 1.2, r * 0.9); ctx.quadraticCurveTo(r * 2.3, r * 0.92, r * 3.12, r * 0.66);
  ctx.quadraticCurveTo(r * 3.25, r * 0.96, r * 2.9, r * 1.06); ctx.quadraticCurveTo(r * 2.0, r * 1.38, r * 1.0, r * 1.2); ctx.closePath(); ctx.fill();
  // râu cằm
  for (let k = 0; k < 3; k++) {
    const bx = r * (1.2 + k * 0.45), q = [];
    for (let s = 0; s <= 4; s++) { const u = s / 4; q.push([bx - r * 0.9 * u + Math.sin(ph * 1.2 + k - u * 2) * r * 0.2 * u, r * 1.15 + r * (1.5 - k * 0.25) * u]); }
    ribbon(ctx, q, r * 0.4, GOLD, alpha(GOLD_LIGHT, 0.35));
  }
  const hg = ctx.createLinearGradient(0, -r * 1.5, 0, r * 1.3);
  hg.addColorStop(0, S.back); hg.addColorStop(0.5, S.main); hg.addColorStop(1, S.belly);
  skull(); ctx.fillStyle = hg; ctx.fill();
  ctx.save(); skull(); ctx.clip();
  const hs = ctx.createLinearGradient(0, -r * 1.5, 0, -r * 0.1);
  hs.addColorStop(0, "rgba(255,255,255,.55)"); hs.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = hs; ctx.beginPath(); ctx.ellipse(r * 1.0, -r * 0.95, r * 2.2, r * 0.75, 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = mix(S.belly, "#ffffff", 0.3); ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.ellipse(r * 3.2, -r * 0.05, r * 0.55, r * 0.42, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.restore();
  skull(); ctx.strokeStyle = "rgba(8,28,48,.22)"; ctx.lineWidth = Math.max(0.7, r * 0.08); ctx.stroke();
  // tai vây
  ribbon(ctx, [[-r * 0.1, -r * 0.5], [-r * 0.9, -r * 0.9], [-r * 1.7, -r * 0.7 + Math.sin(ph * 1.4) * r * 0.2]], r * 0.7, alpha(GOLD, 0.95), alpha(GOLD_LIGHT, 0.5));
  antler(r * 0.9, -r * 1.12, 1, GOLD_LIGHT);
  // lỗ mũi, khoé miệng cười, má hồng
  ctx.fillStyle = "rgba(20,35,58,.7)"; ctx.beginPath(); ctx.ellipse(r * 3.3, -r * 0.2, r * 0.13, r * 0.09, -0.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(20,35,58,.6)"; ctx.lineWidth = Math.max(0.9, r * 0.13);
  ctx.beginPath(); ctx.moveTo(r * 3.25, r * 0.56); ctx.quadraticCurveTo(r * 2.3, r * 0.72, r * 1.45, r * 0.98); ctx.quadraticCurveTo(r * 1.2, r * 1.0, r * 1.12, r * 0.82); ctx.stroke();
  ctx.fillStyle = "rgba(255,120,130,.38)"; ctx.beginPath(); ctx.ellipse(r * 1.0, r * 0.42, r * 0.42, r * 0.26, 0, 0, TAU); ctx.fill();
  // mắt và chân mày
  const ex = r * 1.45, ey = -r * 0.42;
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, r * 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = GOLD_DEEP; ctx.beginPath(); ctx.arc(ex + r * 0.1, ey + r * 0.02, r * 0.38, 0, TAU); ctx.fill();
  ctx.fillStyle = "#0a1424"; ctx.beginPath(); ctx.ellipse(ex + r * 0.14, ey + r * 0.03, r * 0.2, r * 0.27, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex + r * 0.26, ey - r * 0.14, r * 0.12, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(8,28,48,.3)"; ctx.lineWidth = Math.max(0.6, r * 0.07); ctx.beginPath(); ctx.arc(ex, ey, r * 0.5, 0, TAU); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = r * 0.26;
  ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 1.02); ctx.quadraticCurveTo(r * 1.5, -r * 1.22, r * 2.1, -r * 0.82); ctx.stroke();
  // râu dài uốn theo nhịp bơi
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(0.9, r * 0.17);
  for (const s of [1, -1]) {
    const wv = Math.sin(ph * 1.1 + s) * r * 0.9;
    ctx.beginPath(); ctx.moveTo(r * 3.2, r * (0.2 + 0.2 * s));
    ctx.bezierCurveTo(r * 5.0, r * (0.9 + s * 0.8) + wv, r * 3.4, r * (3.0 + s * 0.6) - wv, r * 1.2, r * (3.0 + s * 0.9) + wv * 0.6);
    ctx.stroke();
  }
  // viên ngọc
  const px = r * 5.1, py = r * 0.1 + Math.sin(ph * 0.9) * r * 0.35;
  glowDot(ctx, px, py, r * 2.8, GOLD_LIGHT, 0.9);
  const pg = ctx.createRadialGradient(px - r * 0.18, py - r * 0.18, 0, px, py, r * 0.6);
  pg.addColorStop(0, "#ffffff"); pg.addColorStop(1, "#ffe9a8");
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, r * 0.6, 0, TAU); ctx.fill();
  ctx.restore();

  ctx.restore();
}

/* ------------------------------ Cảnh vật ------------------------------ */

/**
 * Một bụi rong: các dải lá mềm đung đưa, sóng chạy từ gốc lên ngọn.
 * @param {object} o x, y (gốc), h, w, time, ph, blades, c0 (màu gốc), c1 (màu ngọn), a (độ đậm), leafy (có lá mọc so le)
 */
export function drawKelp(ctx, o) {
  const n = o.blades || 3, SEG = 8;
  for (let b = 0; b < n; b++) {
    const bh = o.h * (1 - b * 0.15), bx = o.x + (b - (n - 1) / 2) * o.w * 1.6;
    const L = [], Rr = [], C = [];
    for (let s = 0; s <= SEG; s++) {
      const u = s / SEG;
      const sway = Math.sin(o.time * 0.7 + o.ph + b * 0.9 - u * 2.3) * bh * 0.1 * u + Math.sin(o.time * 0.31 + o.ph * 1.7 - u * 1.1) * bh * 0.06 * u;
      const cx = bx + sway, cy = o.y - bh * u;
      const hw = o.w * 0.5 * (1 - Math.pow(u, 2.2)) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.3 + 0.1)));
      L.push([cx - hw, cy]); Rr.push([cx + hw, cy]); C.push([cx, cy]);
    }
    const g = ctx.createLinearGradient(0, o.y, 0, o.y - bh);
    g.addColorStop(0, alpha(o.c0, o.a)); g.addColorStop(0.65, alpha(o.c1, o.a * 0.92)); g.addColorStop(1, alpha(o.c1, o.a * 0.45));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1] + 6); curveThrough(ctx, L);
    for (let s = SEG; s >= 0; s--) ctx.lineTo(Rr[s][0], Rr[s][1] + (s === 0 ? 6 : 0));
    ctx.closePath(); ctx.fill();
    if (o.leafy) {
      // lá mọc so le hai bên thân
      for (let s = 2; s < SEG; s++) {
        const side = (s + b) % 2 ? 1 : -1, c = C[s], ll = o.w * (2.6 - s * 0.16);
        const tilt = Math.sin(o.time * 0.9 + o.ph + s) * 0.25;
        const ex = c[0] + side * ll * Math.cos(0.5 + tilt), ey = c[1] - ll * Math.sin(0.5 + tilt);
        ctx.fillStyle = alpha(o.c1, o.a * 0.8);
        ctx.beginPath(); ctx.moveTo(c[0], c[1]);
        ctx.quadraticCurveTo(c[0] + side * ll * 0.5, c[1] - ll * 0.75, ex, ey);
        ctx.quadraticCurveTo(c[0] + side * ll * 0.6, c[1] + ll * 0.05, c[0], c[1]);
        ctx.fill();
      }
    }
    if (o.a > 0.5) {
      ctx.strokeStyle = `rgba(255,255,255,${0.14 * o.a})`; ctx.lineWidth = Math.max(0.6, o.w * 0.12);
      ctx.beginPath(); ctx.moveTo(C[1][0], C[1][1]); curveThrough(ctx, C.slice(1)); ctx.stroke();
    }
  }
}

/** Hải quỳ: một chùm xúc tu đầu phát sáng, ngả nghiêng theo dòng nước. */
export function drawAnemone(ctx, o) {
  const n = 11;
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1) - 0.5;
    const sway = Math.sin(o.time * 0.9 + i * 0.8 + o.ph) * 0.22 + Math.sin(o.time * 0.37 + o.ph) * 0.12;
    const a = -Math.PI / 2 + k * 1.5 + sway;
    const len = o.r * (0.75 + 0.3 * Math.cos(k * 3));
    const mx = o.x + Math.cos(a - sway * 0.6) * len * 0.55 + k * o.r * 0.3, my = o.y + Math.sin(a - sway * 0.6) * len * 0.55;
    const ex = o.x + Math.cos(a) * len + k * o.r * 0.5, ey = o.y + Math.sin(a) * len;
    const g = ctx.createLinearGradient(o.x, o.y, ex, ey);
    g.addColorStop(0, alpha(o.c0, 0.95)); g.addColorStop(1, alpha(o.c1, 0.95));
    ctx.strokeStyle = g; ctx.lineWidth = o.r * 0.14;
    ctx.beginPath(); ctx.moveTo(o.x + k * o.r * 0.5, o.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    glowDot(ctx, ex, ey, o.r * 0.2, o.glow, 0.35 + 0.5 * o.night);
  }
  const bg = ctx.createLinearGradient(0, o.y - o.r * 0.2, 0, o.y + o.r * 0.25);
  bg.addColorStop(0, o.c0); bg.addColorStop(1, mix(o.c0, "#04101f", 0.5));
  ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(o.x, o.y + o.r * 0.04, o.r * 0.46, o.r * 0.24, 0, 0, TAU); ctx.fill();
}

/** Sứa phát sáng (chỉ có về đêm): chuông trong suốt co bóp, tua mềm thả xuống. */
export function drawJelly(ctx, o) {
  const beat = Math.sin(o.time * 1.5 + o.ph), r = o.r, rx = r * (1 + 0.1 * beat), ry = r * (0.78 - 0.1 * beat);
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(o.tilt || 0);
  ctx.globalAlpha = o.a;
  glowDot(ctx, 0, 0, r * 2.6, o.col, 0.3);
  ctx.lineCap = "round";
  // tua
  for (let i = 0; i < 7; i++) {
    const k = i / 6 - 0.5, bx = k * rx * 1.5, len = r * (2.2 + 1.2 * Math.abs(Math.sin(i * 2.3)));
    ctx.strokeStyle = alpha(o.col, 0.4); ctx.lineWidth = Math.max(0.6, r * 0.05);
    ctx.beginPath(); ctx.moveTo(bx, ry * 0.1);
    for (let s = 1; s <= 6; s++) { const u = s / 6; ctx.lineTo(bx + Math.sin(o.time * 1.4 + o.ph + i + u * 4) * r * 0.22 * u, ry * 0.1 + len * u); }
    ctx.stroke();
  }
  // tay miệng: hai dải dày, xoăn
  for (const s of [-1, 1]) {
    ctx.strokeStyle = alpha(o.col, 0.5); ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.moveTo(s * r * 0.15, 0);
    for (let k = 1; k <= 6; k++) { const u = k / 6; ctx.lineTo(s * r * 0.15 + Math.sin(o.time * 1.1 + o.ph + u * 6 + s) * r * 0.2, r * 1.5 * u); }
    ctx.stroke();
  }
  // chuông
  const g = ctx.createRadialGradient(0, -ry * 0.3, r * 0.1, 0, 0, rx);
  g.addColorStop(0, alpha("#ffffff", 0.75)); g.addColorStop(0.45, alpha(o.col, 0.45)); g.addColorStop(1, alpha(o.col, 0.14));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-rx, 0); ctx.bezierCurveTo(-rx, -ry * 1.35, rx, -ry * 1.35, rx, 0);
  for (let i = 0; i < 6; i++) { const x1 = rx - (i + 0.5) * (rx / 3), x2 = rx - (i + 1) * (rx / 3); ctx.quadraticCurveTo(x1, ry * 0.28, x2, 0); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = alpha("#ffffff", 0.6); ctx.lineWidth = Math.max(0.7, r * 0.05);
  ctx.beginPath(); ctx.moveTo(-rx, 0); ctx.bezierCurveTo(-rx, -ry * 1.35, rx, -ry * 1.35, rx, 0); ctx.stroke();
  glowDot(ctx, 0, -ry * 0.35, r * 0.7, "#ffffff", 0.6);
  ctx.restore();
}

/** Bong bóng thuỷ tinh. */
export function drawBubble(ctx, x, y, r) {
  ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = Math.max(0.7, r * 0.2);
  ctx.fillStyle = "rgba(255,255,255,.08)";
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
  if (r > 1.6) { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(x - r * 0.36, y - r * 0.38, r * 0.2, 0, TAU); ctx.fill(); }
}

/** Một con cá bé xíu phía xa (chỉ là bóng). */
export function drawTinyFish(ctx, x, y, len, face, phase, color) {
  const w = Math.sin(phase) * len * 0.12;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, len * 0.5, len * 0.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - face * len * 0.4, y); ctx.lineTo(x - face * len * 0.82, y - len * 0.2 + w); ctx.lineTo(x - face * len * 0.82, y + len * 0.2 + w); ctx.closePath(); ctx.fill();
}

/** Bóng một con cá đuối lướt qua phía xa, hai cánh vỗ chậm. */
export function drawManta(ctx, x, y, s, dir, phase, color) {
  const flap = Math.sin(phase) * 0.32;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(s * 0.55, 0);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.12, -s * 0.05, -s * (0.52 + flap * 0.5));
  ctx.quadraticCurveTo(-s * 0.12, -s * 0.12, -s * 0.45, -s * 0.04);
  ctx.lineTo(-s * 1.2, s * 0.02 + Math.sin(phase * 0.7) * s * 0.05);
  ctx.lineTo(-s * 0.45, s * 0.05);
  ctx.quadraticCurveTo(-s * 0.12, s * 0.14, -s * 0.05, s * (0.48 - flap * 0.5));
  ctx.quadraticCurveTo(s * 0.2, s * 0.12, s * 0.55, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(s * 0.5, -s * 0.03); ctx.quadraticCurveTo(s * 0.66, -s * 0.1, s * 0.7, -s * 0.02); ctx.quadraticCurveTo(s * 0.62, -s * 0.02, s * 0.5, 0); ctx.fill();
  ctx.restore();
}

/**
 * Vẽ cảnh vật đứng yên trên đáy (đá, san hô, sao biển) vào một canvas riêng; bể chỉ việc dán lại mỗi khung hình.
 * @param {object} o W, H, sandY, U (cỡ một con cá lớn), deep (màu nước sâu), glow (màu phát quang), night 0..1
 */
export function paintScenery(ctx, o) {
  const { W, sandY, U } = o;
  const R = rng(37);
  const fog = (c, k = 0.3) => mix(c, o.deep, clamp(k + o.night * 0.28, 0, 0.9));
  const side = (i) => (i % 2 ? 0.66 + R() * 0.32 : 0.02 + R() * 0.32) * W;

  // đá
  const rocks = Math.max(3, Math.round(W / 190));
  for (let i = 0; i < rocks; i++) {
    const x = side(i), w = U * (0.5 + R() * 0.9), h = w * (0.45 + R() * 0.3), y = sandY + 6;
    const g = ctx.createLinearGradient(0, y - h, 0, y + 4);
    g.addColorStop(0, fog(R() > 0.5 ? "#8fa3b8" : "#a89a8c", 0.35)); g.addColorStop(1, fog("#39465a", 0.5));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - w * 0.55, y);
    ctx.bezierCurveTo(x - w * 0.6, y - h * 0.9, x - w * 0.15, y - h * 1.15, x + w * 0.12, y - h * 0.95);
    ctx.bezierCurveTo(x + w * 0.45, y - h * 0.9, x + w * 0.62, y - h * 0.4, x + w * 0.55, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.beginPath(); ctx.ellipse(x - w * 0.14, y - h * 0.82, w * 0.24, h * 0.12, -0.3, 0, TAU); ctx.fill();
    // rêu phát sáng
    for (let k = 0; k < 4; k++) glowDot(ctx, x + (R() - 0.5) * w * 0.8, y - R() * h * 0.7, U * 0.05, o.glow, 0.25 + 0.55 * o.night);
  }

  // san hô cành: nhánh chẻ đôi, đầu nhánh phát sáng
  const branch = (bx, by, ang, len, w, depth, c0, c1) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    const g = ctx.createLinearGradient(bx, by, ex, ey);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.strokeStyle = g; ctx.lineWidth = w; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + ex) / 2 + Math.sin(ang) * len * 0.12, (by + ey) / 2, ex, ey); ctx.stroke();
    if (depth > 0) {
      branch(ex, ey, ang - 0.3 - R() * 0.35, len * 0.74, w * 0.74, depth - 1, c1, mix(c1, "#ffffff", 0.18));
      branch(ex, ey, ang + 0.28 + R() * 0.35, len * 0.7, w * 0.74, depth - 1, c1, mix(c1, "#ffffff", 0.18));
    } else glowDot(ctx, ex, ey, w * 2.2, mix(c1, "#ffffff", 0.5), 0.4 + 0.5 * o.night);
  };
  const corals = [["#ff6f91", "#ffb3c1"], ["#ff9a4d", "#ffd39a"], ["#b38cff", "#e2d1ff"], ["#3fe0c5", "#b4fff0"]];
  const nCoral = Math.max(3, Math.round(W / 210));
  for (let i = 0; i < nCoral; i++) {
    const [c0, c1] = corals[i % corals.length];
    branch(side(i + 1), sandY + 8, -Math.PI / 2 + (R() - 0.5) * 0.3, U * (0.26 + R() * 0.2), U * 0.1, 3, fog(c0, 0.18), fog(c1, 0.1));
  }

  // san hô quạt: một tán mỏng nhiều gân
  for (let i = 0; i < Math.max(1, Math.round(W / 520)); i++) {
    const x = side(i), y = sandY + 6, r = U * (0.7 + R() * 0.4), c = fog(["#ff8fb3", "#ffb066", "#c79bff"][i % 3], 0.2);
    ctx.fillStyle = alpha(c, 0.22);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI * 0.86, -Math.PI * 0.14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = alpha(c, 0.75); ctx.lineWidth = Math.max(0.8, U * 0.018);
    for (let a = -0.86; a <= -0.14; a += 0.06) {
      const aa = a * Math.PI, rr = r * (0.82 + R() * 0.18);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(aa) * rr * 0.5 + (R() - 0.5) * 6, y + Math.sin(aa) * rr * 0.5, x + Math.cos(aa) * rr, y + Math.sin(aa) * rr); ctx.stroke();
    }
    for (let k = 0.4; k < 1; k += 0.2) { ctx.beginPath(); ctx.arc(x, y, r * k, -Math.PI * 0.86, -Math.PI * 0.14); ctx.stroke(); }
  }

  // bọt biển ống: một cụm ống tròn, miệng tối
  for (let i = 0; i < Math.max(1, Math.round(W / 480)); i++) {
    const x = side(i + 1), c = fog(["#ffcf5c", "#7fd6ff"][i % 2], 0.22);
    for (let k = 0; k < 3; k++) {
      const tx = x + (k - 1) * U * 0.2, th = U * (0.3 + R() * 0.35), tw = U * 0.085;
      const g = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0);
      g.addColorStop(0, mix(c, "#04101f", 0.35)); g.addColorStop(0.45, c); g.addColorStop(1, mix(c, "#04101f", 0.45));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(tx - tw * 0.8, sandY + 8); ctx.lineTo(tx - tw, sandY - th); ctx.quadraticCurveTo(tx, sandY - th - tw * 0.7, tx + tw, sandY - th); ctx.lineTo(tx + tw * 0.8, sandY + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(4,14,30,.6)"; ctx.beginPath(); ctx.ellipse(tx, sandY - th, tw * 0.7, tw * 0.32, 0, 0, TAU); ctx.fill();
    }
  }

  // sao biển và vỏ ốc nhỏ
  for (let i = 0; i < Math.max(2, Math.round(W / 300)); i++) {
    const x = (0.08 + R() * 0.84) * W, y = sandY + 12 + R() * 8, r = U * (0.07 + R() * 0.04), rot = R() * TAU;
    ctx.fillStyle = fog(i % 2 ? "#ff8a6b" : "#ffd27a", 0.2);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = rot + (k * TAU) / 10, rr = k % 2 ? r * 0.42 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6); }
    ctx.closePath(); ctx.fill();
  }
}

/* ------------------------------ Chân dung (dùng trong danh sách và trang chi tiết) ------------------------------ */

/**
 * Vẽ chân dung đứng yên của một ý tưởng vào một canvas nhỏ.
 * @param {HTMLCanvasElement} canvas
 * @param {{cat:string, seed:number, stage:string, sleep:number, ready:boolean, pending?:boolean, error?:boolean}} v
 */
export function drawPortrait(canvas, v, phase = 0.6) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const w = canvas.clientWidth || Number(canvas.getAttribute("width")) || 48, h = canvas.clientHeight || Number(canvas.getAttribute("height")) || 48;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (v.stage === "egg") drawEgg(ctx, { x: w / 2, y: h / 2, r: Math.min(w, h) * 0.26, cat: v.cat, phase, pending: !!v.pending, error: !!v.error });
  else if (v.stage === "dragon") drawDragon(ctx, { x: w * 0.62, y: h * 0.56, len: w * 0.6, face: 1, phase, cat: v.cat });
  else {
    const S = species(v.cat);
    const k = (v.stage === "fry" ? 0.42 : v.stage === "young" ? 0.56 : 0.66) * Math.min(1, 0.74 / (0.5 + S.tailLen));
    drawFish(ctx, { x: w * (0.5 + S.tailLen * 0.22), y: h * 0.5, len: w * k, face: 1, pitch: 0, phase, cat: v.cat, seed: v.seed, stage: v.stage, sleepy: v.sleep === 2 ? 1 : v.sleep === 1 ? 0.45 : 0, glow: v.ready ? 1 : 0 });
  }
}
