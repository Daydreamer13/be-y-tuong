// art.js — vẽ trứng, cá và rồng bằng nét vẽ trên canvas (không dùng ảnh nào).
// Mỗi lĩnh vực là một loài: màu, dáng, đuôi và hoa văn riêng. Cùng một ý tưởng thì hoa văn lúc nào cũng giống nhau (theo hạt giống).

import { rng } from "./model.js";

const TAU = Math.PI * 2;

/** Loài cá của từng lĩnh vực. tall = nửa chiều cao thân so với chiều dài; notch < 1 là đuôi chẻ, ≥ 1 là đuôi quạt. */
export const SPECIES = {
  kinhdoanh: { label: "cá chép cam", main: "#ff8a3c", back: "#e2551a", belly: "#fff0dd", accent: "#fffaf3", fin: "#ffb676", tall: 0.27, belly_k: 1.05, ped: 0.22, tailLen: 0.3, spread: 0.62, notch: 0.5, dorsal: 0.55, pattern: "koi" },
  congviec: { label: "cá đuôi gai xanh", main: "#4f7dff", back: "#2b49c4", belly: "#cfe0ff", accent: "#ffd45c", fin: "#ffd45c", tall: 0.32, belly_k: 1, ped: 0.2, tailLen: 0.25, spread: 0.72, notch: 0.72, dorsal: 0.5, pattern: "swoosh" },
  sangtao: { label: "cá xiêm đuôi voan", main: "#e772e2", back: "#9443d4", belly: "#ffdcf9", accent: "#7a4dff", fin: "#f4a6f6", tall: 0.27, belly_k: 1, ped: 0.24, tailLen: 0.5, spread: 0.95, notch: 0.95, dorsal: 0.95, pattern: "plain" },
  congnghe: { label: "cá neon", main: "#27c9c2", back: "#0d7d93", belly: "#dafff9", accent: "#8dfff2", fin: "#9cf3ea", tall: 0.2, belly_k: 1.05, ped: 0.24, tailLen: 0.26, spread: 0.62, notch: 0.42, dorsal: 0.42, pattern: "neon" },
  hoctap: { label: "cá bướm vàng", main: "#ffd84a", back: "#eeae18", belly: "#fff7cf", accent: "#2b2f3a", fin: "#ffe680", tall: 0.39, belly_k: 1, ped: 0.17, tailLen: 0.21, spread: 0.78, notch: 1.02, dorsal: 0.7, pattern: "bands" },
  suckhoe: { label: "cá xanh lá chấm trắng", main: "#63d472", back: "#2a9a4f", belly: "#e6ffdf", accent: "#f6fff2", fin: "#a5ee9f", tall: 0.27, belly_k: 1.05, ped: 0.22, tailLen: 0.28, spread: 0.62, notch: 0.55, dorsal: 0.5, pattern: "spots" },
  giadinh: { label: "cá hề", main: "#ff6f55", back: "#de3f3c", belly: "#ffd9cf", accent: "#ffffff", fin: "#ff927c", tall: 0.3, belly_k: 1.05, ped: 0.24, tailLen: 0.22, spread: 0.8, notch: 1.05, dorsal: 0.5, pattern: "clown" },
  taichinh: { label: "cá rồng vảy vàng", main: "#f0bf45", back: "#b57f1f", belly: "#fff0bf", accent: "#fff6d0", fin: "#ffd76e", tall: 0.23, belly_k: 1.1, ped: 0.26, tailLen: 0.2, spread: 0.75, notch: 1.02, dorsal: 0.45, pattern: "scales" },
  khac: { label: "cá bạc", main: "#cfdbe6", back: "#8a9fb3", belly: "#f6fafc", accent: "#6f8598", fin: "#e3ecf3", tall: 0.26, belly_k: 1.05, ped: 0.22, tailLen: 0.28, spread: 0.62, notch: 0.55, dorsal: 0.5, pattern: "plain" },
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
export function alpha(hex, a) { const c = rgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
const SLEEP_TINT = "#6c88a4";

/* ------------------------------ Cá ------------------------------ */

function curveThrough(ctx, pts) {
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l[0], l[1]);
}

/**
 * Vẽ một con cá nhìn ngang, mũi hướng về bên phải khi face > 0.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o  x, y: tâm thân; len: chiều dài thân (chưa kể đuôi); face: −1..1 (đang quay mặt về đâu, đi qua 0 khi quay đầu);
 *                    pitch: chúi lên/xuống (rad); phase: nhịp quẫy; cat, seed; stage: "fry" | "young" | "adult";
 *                    sleepy: 0..1 (nhạt màu, quẫy yếu, 1 thì nhắm mắt); glow: 0..1 (hào quang vàng khi sẵn sàng hoá rồng)
 */
export function drawFish(ctx, o) {
  const S = species(o.cat);
  const L = o.len;
  const young = o.stage === "fry" ? 1 : o.stage === "young" ? 0.45 : 0;
  const sleepy = o.sleepy || 0;
  const tint = sleepy * 0.5;
  const col = (c) => mix(c, SLEEP_TINT, tint);
  const H = L * S.tall * (1 - 0.1 * young);
  const amp = L * (0.075 + 0.05 * young) * (1 - 0.75 * sleepy);
  const phase = o.phase;
  const spine = (t) => amp * Math.pow(t, 1.5) * Math.sin(phase - t * 2.4);

  ctx.save();
  ctx.translate(o.x, o.y);
  const fx = o.face >= 0 ? 1 : -1;
  ctx.scale(fx * Math.max(0.2, Math.abs(o.face)), 1);
  ctx.rotate(o.pitch || 0);

  if (o.glow) {
    const g = ctx.createRadialGradient(0, 0, L * 0.1, 0, 0, L * 0.82);
    g.addColorStop(0, `rgba(255,214,102,${0.4 * o.glow})`);
    g.addColorStop(1, "rgba(255,214,102,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, L * 0.82, 0, TAU); ctx.fill();
  }

  const N = 10, top = [], bot = [], mid = [];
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

  // Đuôi: gắn ở cuối thân, vẫy trễ hơn thân một nhịp.
  const B = mid[N];
  let dx = mid[N][0] - mid[N - 1][0], dy = mid[N][1] - mid[N - 1][1];
  const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const wag = (0.42 + 0.2 * young) * (1 - 0.7 * sleepy) * Math.sin(phase - 3.1);
  const cw = Math.cos(wag), sw = Math.sin(wag);
  const tx = dx * cw - dy * sw, ty = dx * sw + dy * cw; // hướng đuôi
  const nx = -ty, ny = tx;                               // vuông góc
  const tl = L * S.tailLen * (1 - 0.2 * young), sp = tl * S.spread;
  const tip1 = [B[0] + tx * tl - nx * sp, B[1] + ty * tl - ny * sp];
  const tip2 = [B[0] + tx * tl + nx * sp, B[1] + ty * tl + ny * sp];
  const notch = [B[0] + tx * tl * S.notch, B[1] + ty * tl * S.notch];
  const finFill = alpha(S.fin, 0.86);
  ctx.fillStyle = sleepy ? col(S.fin) : finFill;
  ctx.beginPath();
  ctx.moveTo(top[N][0], top[N][1]);
  ctx.quadraticCurveTo(B[0] + tx * tl * 0.3 - nx * sp * 0.95, B[1] + ty * tl * 0.3 - ny * sp * 0.95, tip1[0], tip1[1]);
  ctx.quadraticCurveTo((tip1[0] + notch[0]) / 2 + tx * tl * 0.14, (tip1[1] + notch[1]) / 2 + ty * tl * 0.14, notch[0], notch[1]);
  ctx.quadraticCurveTo((tip2[0] + notch[0]) / 2 + tx * tl * 0.14, (tip2[1] + notch[1]) / 2 + ty * tl * 0.14, tip2[0], tip2[1]);
  ctx.quadraticCurveTo(B[0] + tx * tl * 0.3 + nx * sp * 0.95, B[1] + ty * tl * 0.3 + ny * sp * 0.95, bot[N][0], bot[N][1]);
  ctx.closePath(); ctx.fill();
  // vài tia vây cho đuôi có nếp
  ctx.strokeStyle = alpha(S.back, 0.28); ctx.lineWidth = Math.max(0.6, L * 0.012);
  ctx.beginPath();
  for (const k of [-0.55, 0, 0.55]) { ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] + tx * tl * 0.82 + nx * sp * k, B[1] + ty * tl * 0.82 + ny * sp * k); }
  ctx.stroke();

  // Vây lưng và vây bụng (nằm sau thân)
  if (young < 1) {
    const a = 3, b = 7;
    const fh = H * S.dorsal * (1 - 0.4 * young) * (1 + 0.06 * Math.sin(phase * 0.7));
    ctx.fillStyle = sleepy ? col(S.fin) : finFill;
    ctx.beginPath();
    ctx.moveTo(top[a][0], top[a][1] + H * 0.1);
    ctx.quadraticCurveTo(top[a + 1][0] - L * 0.03, top[a + 1][1] - fh * 1.25, top[b - 1][0] - L * 0.05, top[b - 1][1] - fh * 0.55);
    ctx.quadraticCurveTo(top[b][0] - L * 0.02, top[b][1] - fh * 0.25, top[b][0], top[b][1] + H * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bot[6][0] + L * 0.05, bot[6][1] - H * 0.1);
    ctx.quadraticCurveTo(bot[6][0] - L * 0.02, bot[6][1] + fh * 0.7, bot[7][0] - L * 0.07, bot[7][1] + fh * 0.5);
    ctx.quadraticCurveTo(bot[7][0], bot[7][1] + fh * 0.1, bot[7][0] - L * 0.02, bot[7][1] - H * 0.1);
    ctx.closePath(); ctx.fill();
  }

  // Thân
  const g = ctx.createLinearGradient(0, -H, 0, H * S.belly_k);
  g.addColorStop(0, col(S.back)); g.addColorStop(0.42, col(S.main)); g.addColorStop(1, col(S.belly));
  bodyPath(); ctx.fillStyle = g; ctx.fill();

  // Hoa văn (cắt gọn trong thân)
  if (young < 1 && S.pattern !== "plain") {
    ctx.save(); bodyPath(); ctx.clip();
    drawPattern(ctx, S, L, H, o.seed, spine, col, young);
    ctx.restore();
  }

  // Ánh sáng trên lưng
  ctx.save(); bodyPath(); ctx.clip();
  const sh = ctx.createLinearGradient(0, -H, 0, H * 0.2);
  sh.addColorStop(0, "rgba(255,255,255,.34)"); sh.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.ellipse(L * 0.08, -H * 0.55, L * 0.36, H * 0.42, 0, 0, TAU); ctx.fill();
  ctx.restore();

  bodyPath();
  ctx.strokeStyle = "rgba(8,28,48,.3)"; ctx.lineWidth = Math.max(0.8, L * 0.016); ctx.stroke();

  // Mang
  if (young < 1) {
    ctx.strokeStyle = alpha(S.back, 0.5); ctx.lineWidth = Math.max(0.8, L * 0.018);
    ctx.beginPath(); ctx.arc(L * 0.14, spine(0.3) + H * 0.02, H * 0.62, -0.75, 0.85); ctx.stroke();
  }

  // Vây ngực (phía trước thân), quạt nhẹ
  const flap = 0.5 + 0.45 * Math.sin(phase * 1.15) * (1 - sleepy);
  ctx.save();
  ctx.translate(L * 0.12, spine(0.36) + H * 0.38);
  ctx.rotate(0.5 + flap * 0.5);
  ctx.fillStyle = sleepy ? col(S.fin) : alpha(S.fin, 0.92);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-L * 0.1, L * 0.02, -L * 0.17, L * 0.1); ctx.quadraticCurveTo(-L * 0.04, L * 0.1, 0, 0); ctx.fill();
  ctx.restore();

  // Mắt
  const er = L * (0.046 + 0.034 * young);
  const ex = L * 0.33 - er * 0.3, ey = spine(0.17) - H * (0.2 - 0.06 * young);
  if (sleepy >= 0.95) {
    ctx.strokeStyle = "rgba(15,30,50,.75)"; ctx.lineWidth = Math.max(1, er * 0.42); ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(ex, ey - er * 0.2, er * 0.8, 0.2, Math.PI - 0.2); ctx.stroke();
  } else {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
    ctx.fillStyle = "#14233a"; ctx.beginPath(); ctx.arc(ex + er * 0.22, ey + er * 0.05, er * 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex + er * 0.42, ey - er * 0.22, er * 0.22, 0, TAU); ctx.fill();
    if (sleepy > 0.3) { // mí mắt sụp
      ctx.fillStyle = col(S.back);
      ctx.beginPath(); ctx.arc(ex, ey, er * 1.05, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
    }
  }
  // Miệng cười nhỏ
  ctx.strokeStyle = "rgba(15,30,50,.5)"; ctx.lineWidth = Math.max(0.8, L * 0.014); ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(L * 0.44, H * 0.1, L * 0.04, 0.5, 2.2); ctx.stroke();

  ctx.restore();
}

function drawPattern(ctx, S, L, H, seed, spine, col, young) {
  const R = rng(seed);
  const a = 1 - 0.5 * young;
  switch (S.pattern) {
    case "koi": { // mảng trắng loang như cá chép Nhật, thêm một đốm đen nhỏ
      ctx.fillStyle = col(S.accent); ctx.globalAlpha = 0.92 * a;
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
    case "swoosh": { // một dải vàng cong dọc lưng và đuôi vàng
      ctx.strokeStyle = col(S.accent); ctx.globalAlpha = 0.95 * a; ctx.lineWidth = H * 0.34; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(L * 0.2, spine(0.3) - H * 0.55);
      ctx.quadraticCurveTo(-L * 0.1, spine(0.6) - H * 0.9, -L * 0.42, spine(0.92) - H * 0.02); ctx.stroke();
      ctx.fillStyle = "rgba(18,30,80,.5)";
      ctx.beginPath(); ctx.ellipse(L * 0.02, spine(0.48) + H * 0.1, L * 0.2, H * 0.2, -0.1, 0, TAU); ctx.fill();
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
    case "scales": { // vảy lớn ánh kim
      ctx.strokeStyle = "rgba(120,78,10,.4)"; ctx.lineWidth = Math.max(0.7, L * 0.012); ctx.globalAlpha = a;
      const r = L * 0.055;
      for (let row = -2; row <= 2; row++) {
        for (let k = 0; k < 8; k++) {
          const t = 0.28 + k * 0.085 + (row & 1 ? 0.042 : 0);
          ctx.beginPath(); ctx.arc(L * (0.5 - t), spine(t) + row * r * 0.95, r, -1.2, 1.2); ctx.stroke();
        }
      }
      break;
    }
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------ Trứng ------------------------------ */

/**
 * @param {object} o x, y, r, cat, phase; pending: đang nhờ Claude ấp (vòng sáng quay); error: ấp chưa được
 */
export function drawEgg(ctx, o) {
  const S = species(o.cat);
  const r = o.r, pulse = 1 + 0.05 * Math.sin(o.phase * 1.6);
  ctx.save();
  ctx.translate(o.x, o.y);
  const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.4);
  glow.addColorStop(0, alpha(S.main, o.pending ? 0.5 : 0.3)); glow.addColorStop(1, alpha(S.main, 0));
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, TAU); ctx.fill();

  // màng trứng trong suốt
  const m = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * pulse);
  m.addColorStop(0, "rgba(255,255,255,.5)"); m.addColorStop(0.55, "rgba(255,255,255,.16)"); m.addColorStop(1, "rgba(255,255,255,.3)");
  ctx.fillStyle = m; ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = Math.max(1, r * 0.09); ctx.stroke();

  // phôi: một chú cá con cuộn tròn
  const y = ctx.createRadialGradient(-r * 0.12, -r * 0.1, 0, 0, r * 0.05, r * 0.58);
  y.addColorStop(0, mix(S.main, "#ffffff", 0.55)); y.addColorStop(1, S.main);
  ctx.fillStyle = y; ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.56, 0, TAU); ctx.fill();
  ctx.strokeStyle = alpha(S.back, 0.75); ctx.lineWidth = r * 0.16; ctx.lineCap = "round";
  const a0 = o.phase * 0.5;
  ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.3, a0, a0 + 3.6); ctx.stroke();
  ctx.fillStyle = "#14233a"; ctx.beginPath(); ctx.arc(Math.cos(a0) * r * 0.3, r * 0.06 + Math.sin(a0) * r * 0.3, r * 0.09, 0, TAU); ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.beginPath(); ctx.ellipse(-r * 0.42, -r * 0.48, r * 0.2, r * 0.11, -0.7, 0, TAU); ctx.fill();

  if (o.pending) { // vòng sáng quay: đang ấp
    ctx.strokeStyle = "rgba(255,244,200,.9)"; ctx.lineWidth = Math.max(1.2, r * 0.12); ctx.lineCap = "round";
    for (let k = 0; k < 3; k++) {
      const a = o.phase * 1.4 + (k * TAU) / 3;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.5, a, a + 0.9); ctx.stroke();
    }
  }
  if (o.error) {
    ctx.fillStyle = "#ffb14a"; ctx.beginPath(); ctx.arc(r * 0.9, -r * 0.9, r * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = "#3a2500"; ctx.font = `800 ${Math.round(r * 0.62)}px Nunito, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("!", r * 0.9, -r * 0.88);
  }
  ctx.restore();
}

/* ------------------------------ Rồng ------------------------------ */

const GOLD = "#ffd76a", GOLD_DEEP = "#e8a92c";

/**
 * Rồng con thân dài uốn lượn, giữ màu của loài cá ban đầu, ngậm theo một viên ngọc sáng.
 * @param {object} o x, y: đầu rồng; len: chiều dài thân; face: −1..1; phase; cat
 */
export function drawDragon(ctx, o) {
  const S = species(o.cat);
  const len = o.len, R = len * 0.062;
  const M = 22;
  ctx.save();
  ctx.translate(o.x, o.y);
  const fx = o.face >= 0 ? 1 : -1;
  ctx.scale(fx * Math.max(0.25, Math.abs(o.face)), 1);
  ctx.rotate((o.pitch || 0) * 0.6);

  const pts = [];
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const env = 0.3 + 0.7 * Math.min(1, u * 2.4);
    pts.push([-u * len * 0.92, len * 0.075 * env * Math.sin(o.phase - u * 5.4), R * (1 - 0.74 * Math.pow(u, 1.35)) * (1 + 0.16 * Math.sin(Math.min(1, u * 5) * Math.PI))]);
  }
  const tangent = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(M, i + 1)]; const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

  // hào quang
  const g = ctx.createRadialGradient(-len * 0.3, 0, R, -len * 0.3, 0, len * 0.75);
  g.addColorStop(0, "rgba(255,215,106,.26)"); g.addColorStop(1, "rgba(255,215,106,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(-len * 0.35, 0, len * 0.8, len * 0.34, 0, 0, TAU); ctx.fill();

  // gai lưng vàng
  ctx.fillStyle = GOLD;
  for (let i = 2; i < M - 1; i++) {
    const [tx, ty] = tangent(i); const nx = ty, ny = -tx; // phía lưng (trên)
    const p = pts[i], r = p[2], h = r * (1.15 - 0.5 * (i / M));
    ctx.beginPath();
    ctx.moveTo(p[0] + tx * r * 0.55 + nx * r * 0.7, p[1] + ty * r * 0.55 + ny * r * 0.7);
    ctx.lineTo(p[0] - tx * r * 0.5 + nx * (r + h), p[1] - ty * r * 0.5 + ny * (r + h));
    ctx.lineTo(p[0] - tx * r * 0.7 + nx * r * 0.7, p[1] - ty * r * 0.7 + ny * r * 0.7);
    ctx.closePath(); ctx.fill();
  }

  // chùm đuôi lửa
  {
    const p = pts[M], [tx, ty] = tangent(M);
    const bx = -tx, by = -ty, nx = -by, ny = bx, f = R * 2.6;
    ctx.fillStyle = GOLD;
    for (const k of [-0.75, 0, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(p[0] + nx * R * 0.3, p[1] + ny * R * 0.3);
      ctx.quadraticCurveTo(p[0] + bx * f * 0.5 + nx * f * (k + 0.25), p[1] + by * f * 0.5 + ny * f * (k + 0.25), p[0] + bx * f * (1 - Math.abs(k) * 0.3) + nx * f * k * 0.9, p[1] + by * f * (1 - Math.abs(k) * 0.3) + ny * f * k * 0.9);
      ctx.quadraticCurveTo(p[0] + bx * f * 0.5 + nx * f * (k - 0.25), p[1] + by * f * 0.5 + ny * f * (k - 0.25), p[0] - nx * R * 0.3, p[1] - ny * R * 0.3);
      ctx.closePath(); ctx.fill();
    }
  }

  // chân nhỏ
  ctx.strokeStyle = S.back; ctx.lineCap = "round";
  for (const i of [5, 13]) {
    const p = pts[i], [tx, ty] = tangent(i); const nx = -ty, ny = tx; // phía bụng
    const sw = Math.sin(o.phase * 1.2 + i) * 0.35;
    const kx = p[0] + nx * p[2] * 1.5 + tx * p[2] * (0.4 + sw), ky = p[1] + ny * p[2] * 1.5 + ty * p[2] * (0.4 + sw);
    ctx.lineWidth = p[2] * 0.6;
    ctx.beginPath(); ctx.moveTo(p[0] + nx * p[2] * 0.5, p[1] + ny * p[2] * 0.5); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = p[2] * 0.26;
    ctx.beginPath();
    for (const a of [-0.5, 0.1, 0.7]) { ctx.moveTo(kx, ky); ctx.lineTo(kx + (tx * Math.cos(a) + nx * Math.sin(a)) * p[2] * 0.75, ky + (ty * Math.cos(a) + ny * Math.sin(a)) * p[2] * 0.75); }
    ctx.stroke();
    ctx.strokeStyle = S.back;
  }

  // thân: từ đuôi lên đầu, mỗi đốt một nét tròn
  for (let i = M - 1; i >= 0; i--) {
    const a = pts[i], b = pts[i + 1];
    ctx.strokeStyle = mix(S.main, S.back, 0.25 + 0.3 * (i / M)); ctx.lineWidth = a[2] * 2;
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.stroke();
  }
  // bụng sáng
  ctx.strokeStyle = S.belly; ctx.globalAlpha = 0.9;
  for (let i = M - 2; i >= 1; i--) {
    const a = pts[i], b = pts[i + 1], [tx, ty] = tangent(i); const nx = -ty, ny = tx;
    ctx.lineWidth = a[2] * 0.72;
    ctx.beginPath(); ctx.moveTo(b[0] + nx * b[2] * 0.55, b[1] + ny * b[2] * 0.55); ctx.lineTo(a[0] + nx * a[2] * 0.55, a[1] + ny * a[2] * 0.55); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // vảy: các khoanh mờ
  ctx.strokeStyle = alpha(S.back, 0.4); ctx.lineWidth = Math.max(0.7, R * 0.14);
  for (let i = 3; i < M - 2; i += 1) {
    const p = pts[i], [tx, ty] = tangent(i); const nx = ty, ny = -tx;
    ctx.beginPath(); ctx.arc(p[0] + nx * p[2] * 0.2, p[1] + ny * p[2] * 0.2, p[2] * 0.62, Math.atan2(ty, tx) - 1.1, Math.atan2(ty, tx) + 1.1); ctx.stroke();
  }

  // đầu
  const h = pts[0];
  ctx.save();
  ctx.translate(h[0], h[1]);
  const [hx, hy] = tangent(0);
  ctx.rotate(Math.atan2(hy, hx) * 0.6);
  // bờm
  ctx.fillStyle = GOLD;
  for (const [ang, l] of [[2.2, 2.6], [2.65, 3.1], [3.1, 2.8], [3.6, 2.2]]) {
    const wv = Math.sin(o.phase * 1.3 + ang * 2) * 0.12;
    ctx.beginPath(); ctx.moveTo(-R * 0.2, -R * 0.9);
    ctx.quadraticCurveTo(Math.cos(ang + wv - 0.3) * R * l * 0.6, Math.sin(ang + wv - 0.3) * R * l * 0.6 - R * 0.3, Math.cos(ang + wv) * R * l, Math.sin(ang + wv) * R * l - R * 0.2);
    ctx.quadraticCurveTo(Math.cos(ang + wv + 0.35) * R * l * 0.55, Math.sin(ang + wv + 0.35) * R * l * 0.55, -R * 0.4, R * 0.7);
    ctx.closePath(); ctx.fill();
  }
  // sừng
  ctx.strokeStyle = "#fff1c2"; ctx.lineWidth = R * 0.34; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(R * 0.2, -R * 1.0); ctx.quadraticCurveTo(-R * 0.3, -R * 2.3, -R * 1.5, -R * 2.6);
  ctx.moveTo(-R * 0.35, -R * 1.9); ctx.lineTo(-R * 0.2, -R * 2.6);
  ctx.moveTo(R * 0.9, -R * 0.9); ctx.quadraticCurveTo(R * 0.7, -R * 1.9, -R * 0.2, -R * 2.2);
  ctx.stroke();
  // sọ và mõm
  const hg = ctx.createLinearGradient(0, -R * 1.5, 0, R * 1.5);
  hg.addColorStop(0, S.back); hg.addColorStop(0.5, S.main); hg.addColorStop(1, S.belly);
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.ellipse(R * 0.7, 0, R * 1.75, R * 1.4, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(R * 2.3, R * 0.28, R * 1.15, R * 0.86, 0.08, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(8,28,48,.28)"; ctx.lineWidth = Math.max(0.8, R * 0.12);
  ctx.beginPath(); ctx.ellipse(R * 0.7, 0, R * 1.75, R * 1.4, 0, 3.6, 5.6); ctx.stroke();
  // lỗ mũi, miệng cười
  ctx.fillStyle = "rgba(20,35,58,.7)"; ctx.beginPath(); ctx.arc(R * 3.05, R * 0.05, R * 0.13, 0, TAU); ctx.fill();
  ctx.strokeStyle = "rgba(20,35,58,.65)"; ctx.lineWidth = Math.max(0.9, R * 0.16);
  ctx.beginPath(); ctx.arc(R * 2.35, R * 0.2, R * 0.85, 0.35, 1.9); ctx.stroke();
  // má hồng
  ctx.fillStyle = "rgba(255,120,130,.4)"; ctx.beginPath(); ctx.ellipse(R * 1.0, R * 0.62, R * 0.42, R * 0.26, 0, 0, TAU); ctx.fill();
  // mắt
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(R * 1.15, -R * 0.38, R * 0.52, 0, TAU); ctx.fill();
  ctx.fillStyle = "#14233a"; ctx.beginPath(); ctx.arc(R * 1.3, -R * 0.34, R * 0.32, 0, TAU); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(R * 1.42, -R * 0.46, R * 0.12, 0, TAU); ctx.fill();
  ctx.strokeStyle = GOLD_DEEP; ctx.lineWidth = R * 0.22;
  ctx.beginPath(); ctx.moveTo(R * 0.6, -R * 0.98); ctx.quadraticCurveTo(R * 1.2, -R * 1.2, R * 1.8, -R * 0.82); ctx.stroke();
  // râu dài uốn theo nhịp bơi
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(0.9, R * 0.2);
  for (const s of [1, -1]) {
    const wv = Math.sin(o.phase * 1.1 + s) * R * 0.9;
    ctx.beginPath(); ctx.moveTo(R * 2.9, R * (0.5 + 0.25 * s));
    ctx.bezierCurveTo(R * 4.2, R * (1.2 + s * 0.8) + wv, R * 2.6, R * (2.6 + s * 0.6) - wv, R * 1.0, R * (2.4 + s * 0.9) + wv * 0.6);
    ctx.stroke();
  }
  // viên ngọc
  const px = R * 4.6, py = R * 0.3 + Math.sin(o.phase * 0.9) * R * 0.35;
  const pg = ctx.createRadialGradient(px, py, 0, px, py, R * 1.6);
  pg.addColorStop(0, "rgba(255,255,255,.95)"); pg.addColorStop(0.3, "rgba(255,232,150,.8)"); pg.addColorStop(1, "rgba(255,215,106,0)");
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, R * 1.6, 0, TAU); ctx.fill();
  ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(px, py, R * 0.5, 0, TAU); ctx.fill();
  ctx.restore();

  ctx.restore();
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
  else if (v.stage === "dragon") drawDragon(ctx, { x: w * 0.72, y: h * 0.5, len: w * 0.74, face: 1, phase, cat: v.cat });
  else {
    const k = v.stage === "fry" ? 0.42 : v.stage === "young" ? 0.58 : 0.7;
    drawFish(ctx, { x: w * 0.54, y: h * 0.5, len: w * k, face: 1, pitch: 0, phase, cat: v.cat, seed: v.seed, stage: v.stage, sleepy: v.sleep === 2 ? 1 : v.sleep === 1 ? 0.45 : 0, glow: v.ready ? 1 : 0 });
  }
}
