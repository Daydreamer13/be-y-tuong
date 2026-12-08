// geo3d.js — hình khối 3D dựng bằng mã (không dùng file mô hình nào) và vài phép tính ma trận cho bể 3D (js/tank3d.js).
// Mỗi đỉnh mang: vị trí, pháp tuyến, bốn số phụ (aux) và một điểm mốc (ref) để shader biết đó là phần nào của con vật
// và uốn, vẫy cho đúng.

import { SPECIES } from "./art.js";
import { rng } from "../../js/model.js";

const TAU = Math.PI * 2;

/* ------------------------------ Ma trận 4×4 (xếp theo cột) ------------------------------ */

export const M4 = {
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  /** Ghi ma trận "dời tới (x,y,z) · quay quanh trục đứng (yaw) · ngóc đầu (pitch) · phóng to s" vào out[off..off+15]. Mũi con vật là +x. */
  trs(out, off, x, y, z, yaw, pitch, s) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    out[off] = cy * cp * s; out[off + 1] = sp * s; out[off + 2] = -sy * cp * s; out[off + 3] = 0;
    out[off + 4] = -cy * sp * s; out[off + 5] = cp * s; out[off + 6] = sy * sp * s; out[off + 7] = 0;
    out[off + 8] = sy * s; out[off + 9] = 0; out[off + 10] = cy * s; out[off + 11] = 0;
    out[off + 12] = x; out[off + 13] = y; out[off + 14] = z; out[off + 15] = 1;
  },
  /** Chiếu một điểm: trả về [x, y, w] trong không gian cắt (x/w, y/w ∈ −1..1). */
  project(m, x, y, z) {
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[3] * x + m[7] * y + m[11] * z + m[15]];
  },
};

/* ------------------------------ Bộ dựng lưới ------------------------------ */

class Mesh {
  constructor() { this.p = []; this.n = []; this.a = []; this.r = []; this.solid = []; this.sheer = []; this.count = 0; }
  /** Thêm một đỉnh, trả về số thứ tự của nó. */
  v(px, py, pz, nx, ny, nz, a0 = 0, a1 = 0, a2 = 0, a3 = 0, rx = 0, ry = 0, rz = 0) {
    this.p.push(px, py, pz); this.n.push(nx, ny, nz); this.a.push(a0, a1, a2, a3); this.r.push(rx, ry, rz);
    return this.count++;
  }
  /** Lưới (rows+1)×(cols+1) đỉnh do fn(i, j) tạo ra; sheer = phần trong suốt (vây), vẽ sau phần đặc. */
  grid(rows, cols, fn, sheer = false) {
    const base = this.count, idx = sheer ? this.sheer : this.solid;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) fn(i, j);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  done() {
    return { pos: new Float32Array(this.p), nrm: new Float32Array(this.n), aux: new Float32Array(this.a), ref: new Float32Array(this.r),
      idx: new Uint16Array([...this.solid, ...this.sheer]), solid: this.solid.length, sheer: this.sheer.length };
  }
}

const norm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Một ống thuôn đi qua các điểm pts (mỗi điểm [x,y,z,bán kính]): gạc rồng, nhánh san hô, xúc tu. part ghi vào aux.z. */
function tube(m, pts, sides, part, sheer = false) {
  const n = pts.length;
  m.grid(n - 1, sides, (i, j) => {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const t = norm3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    // hai trục vuông góc với hướng ống
    let s = Math.abs(t[1]) > 0.9 ? norm3(0, t[2], -t[1]) : norm3(-t[2], 0, t[0]);
    const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
    const ang = (j / sides) * TAU, c = Math.cos(ang), sn = Math.sin(ang);
    const nx = s[0] * c + u[0] * sn, ny = s[1] * c + u[1] * sn, nz = s[2] * c + u[2] * sn;
    m.v(p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3], nx, ny, nz, i / (n - 1), sn, part, i / (n - 1), pts[0][0], pts[0][1], pts[0][2]);
  }, sheer);
}

/** Một dải lụa đi qua các điểm pts ([x,y,z]), rộng w ở gốc, thuôn về ngọn; nằm trong mặt phẳng chứa hướng `across`. */
function ribbon(m, pts, w, across, part) {
  const n = pts.length;
  m.grid(n - 1, 2, (i, j) => {
    const p = pts[i], u = i / (n - 1), k = j - 1, hw = w * 0.5 * Math.pow(1 - u, 0.7);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const t = norm3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let nr = norm3(t[1] * across[2] - t[2] * across[1], t[2] * across[0] - t[0] * across[2], t[0] * across[1] - t[1] * across[0]);
    if (Math.hypot(nr[0], nr[1], nr[2]) < 0.5) nr = [0, 0, 1];
    m.v(p[0] + across[0] * hw * k, p[1] + across[1] * hw * k, p[2] + across[2] * hw * k, nr[0], nr[1], nr[2], 1 + u, k, part, u, pts[0][0], pts[0][1], pts[0][2]);
  }, true);
}

/* ------------------------------ Cá ------------------------------ */

/** Độ dày thân (so với chiều cao) của từng loài: cá bướm mỏng dẹt, cá chép tròn mình. */
const THICK = { kinhdoanh: 0.62, congviec: 0.42, sangtao: 0.46, congnghe: 0.6, hoctap: 0.3, suckhoe: 0.5, giadinh: 0.54, taichinh: 0.5, khac: 0.5 };

/**
 * Dựng một con cá dài 1 đơn vị, mũi ở x = +0,5, đuôi bắt đầu ở x = −0,5, nằm dọc trục x.
 * aux = [t dọc thân 0..1, v (−1 bụng … +1 lưng, hoặc toạ độ ngang của vây), phần, u (0 gốc vây … 1 ngọn vây)]
 * phần: 0 thân · 1 đuôi · 2 vây lưng/vây hậu môn · 3 vây ngực · 4 mắt
 */
export function buildFish(cat) {
  const S = SPECIES[cat] || SPECIES.khac, tall = S.tall, thick = THICK[cat] || 0.5;
  const hOf = (t) => tall * (0.93 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.85) + S.ped * t);
  const zOf = (t) => hOf(t) * thick * (1 - 0.5 * t);
  const m = new Mesh();

  // thân: các vòng elip nối nhau từ mũi tới cuống đuôi (dày vòng hơn ở phía mũi cho mũi tròn)
  const NR = 16, NS = 12;
  m.grid(NR, NS, (i, j) => {
    const t = Math.pow(i / NR, 1.45), x = 0.5 - t, h = hOf(t), rz = zOf(t);
    const dh = (hOf(Math.min(1, t + 0.012)) - hOf(Math.max(0, t - 0.012))) / 0.024;
    const a = (j / NS) * TAU, sa = Math.sin(a), ca = Math.cos(a);
    const ry = h * (sa >= 0 ? 1 : S.belly_k);
    let nn = h < 1e-5 ? [1, 0, 0] : norm3(dh * 0.8, sa * (rz / Math.max(ry, 1e-5)), ca);
    m.v(x, sa * ry, ca * rz, nn[0], nn[1], nn[2], t, sa, 0, a / TAU);
  });
  // nắp cuống đuôi
  { const c = m.v(-0.5, 0, 0, -1, 0, 0, 1, 0, 0, 0), last = c - (NS + 1); for (let j = 0; j < NS; j++) m.solid.push(c, last + j, last + j + 1); }

  // mắt: hai bán cầu lồi ra hai bên; aux.xy = toạ độ trên mặt mắt (để shader vẽ tròng, con ngươi)
  const te = 0.16, er = 0.074;
  for (const side of [1, -1]) {
    const cx = 0.5 - te - er * 0.3, cy = hOf(te) * 0.3, cz = side * zOf(te) * 0.86;
    m.grid(5, 8, (i, j) => {
      const lat = (i / 5) * Math.PI * 0.62, lon = (j / 8) * TAU;
      const dx = Math.sin(lat) * Math.cos(lon), dy = Math.sin(lat) * Math.sin(lon), dz = Math.cos(lat) * side;
      m.v(cx + dx * er, cy + dy * er, cz + dz * er * 0.75, dx, dy, dz, dx, dy, 4, side, cx, cy, cz);
    });
  }

  // đuôi: một chiếc quạt nhiều tia toả ra từ cuống đuôi
  const hp = hOf(1), tl = S.tailLen, spreadA = Math.atan(S.spread), veil = S.pattern === "veil";
  const NV = veil ? 12 : 8, NU = 6;
  m.grid(NU, NV, (i, j) => {
    const u = i / NU, k = 1 - (2 * j) / NV;
    const prof = S.notch < 1 ? S.notch + (1 - S.notch) * Math.pow(Math.abs(k), 1.3) : 1 - 0.1 * k * k;
    const a = k * spreadA, len = tl * prof;
    m.v(-0.5 - Math.cos(a) * len * u, k * hp * 0.9 * (1 - u) + Math.sin(a) * len * u, 0, 0, 0, 1, 1 + u * tl, k, 1, u, -0.5, 0, 0);
  }, true);

  // vây lưng và vây hậu môn
  const fh = tall * S.dorsal;
  const median = (t0, t1, sign, hk, sweep) => m.grid(3, 8, (i, j) => {
    const r = i / 3, uj = j / 8, t = t0 + (t1 - t0) * uj;
    const by = sign > 0 ? hOf(t) * 0.9 : -hOf(t) * S.belly_k * 0.9;
    const hgt = fh * hk * Math.pow(Math.sin(Math.PI * Math.pow(uj, 0.5)), 0.75);
    m.v(0.5 - t - (sweep * uj + hgt * 0.14) * r, by + sign * hgt * r, 0, 0, 0, 1, t, uj * 2 - 1, 2, r, 0.5 - t, by, 0);
  }, true);
  median(0.22, 0.74, 1, 1, 0.07);
  median(0.56, 0.84, -1, 0.62, 0.05);

  // vây ngực: hai chiếc quạt nhỏ chĩa ra sau, xuống dưới và ra ngoài
  for (const side of [1, -1]) {
    const ox = 0.5 - 0.34, oy = -hOf(0.34) * 0.3, oz = side * zOf(0.34) * 0.92;
    const d = norm3(-0.75, -0.5, side * 0.5), up = norm3(0.35, 0.9, 0), nr = norm3(d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]);
    m.grid(3, 4, (i, j) => {
      const u = i / 3, k = j / 4 - 0.5;
      m.v(ox + d[0] * 0.2 * u + up[0] * k * 0.13 * u, oy + d[1] * 0.2 * u + up[1] * k * 0.13 * u, oz + d[2] * 0.2 * u, nr[0], nr[1], nr[2], 0.34, k * 2, 3, u, ox, oy, oz);
    }, true);
  }
  return m.done();
}

/* ------------------------------ Rồng ------------------------------ */

/**
 * Đầu rồng (cùng kiểu đỉnh với cá để dùng chung shader): sọ liền mõm, mắt, gạc, bờm, râu, râu cằm. Đơn vị: bán kính đầu = 1.
 * phần 5 = gạc (vàng đặc); bờm, râu dùng phần 1 (dải lụa bay như vây).
 */
export function buildDragonHead() {
  const m = new Mesh();
  // đường viền theo chiều dọc, s = 0 ở chóp mũi → 1 ở gáy: mép trên (trán, gờ mày, sống mũi), mép dưới (hàm), bề ngang
  const key = (k) => (s) => { for (let i = 1; i < k.length; i++) if (s <= k[i][0]) { const a = k[i - 1], b = k[i], t = (s - a[0]) / (b[0] - a[0]), e = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * e; } return k[k.length - 1][1]; };
  const top = key([[0, 0.06], [0.05, 0.5], [0.12, 0.8], [0.3, 0.7], [0.5, 1.02], [0.62, 1.22], [0.78, 1.26], [0.92, 1.0], [1, 0.82]]);
  const bot = key([[0, 0.06], [0.07, 0.42], [0.3, 0.52], [0.55, 0.74], [0.8, 0.92], [1, 0.8]]);
  const wide = key([[0, 0.06], [0.05, 0.52], [0.13, 0.76], [0.32, 0.66], [0.55, 0.9], [0.75, 1.06], [1, 0.82]]);
  const NR = 20, NS = 12;
  m.grid(NR, NS, (i, j) => {
    const s = i / NR, x = 3.4 - 4.4 * s, a = (j / NS) * TAU, sa = Math.sin(a), ca = Math.cos(a);
    const ry = sa >= 0 ? top(s) : bot(s), rz = wide(s);
    const dr = ((sa >= 0 ? top(Math.min(1, s + 0.02)) : bot(Math.min(1, s + 0.02))) - (sa >= 0 ? top(Math.max(0, s - 0.02)) : bot(Math.max(0, s - 0.02)))) / 0.04 / 4.4;
    const nn = norm3(dr, sa * (rz / Math.max(ry, 0.05)), ca);
    m.v(x, sa * ry, ca * rz, nn[0], nn[1], nn[2], 0.2, sa, 0, a / TAU);
  });
  // mắt
  for (const side of [1, -1]) {
    const cx = 1.1, cy = 0.56, cz = side * 0.8, er = 0.42;
    m.grid(5, 8, (i, j) => {
      const lat = (i / 5) * Math.PI * 0.62, lon = (j / 8) * TAU;
      const dx = Math.sin(lat) * Math.cos(lon), dy = Math.sin(lat) * Math.sin(lon), dz = Math.cos(lat) * side;
      m.v(cx + dx * er, cy + dy * er, cz + dz * er * 0.7, dx, dy, dz, dx, dy, 4, side, cx, cy, cz);
    });
    // gờ mày vàng vắt trên mắt
    const brow = []; for (let i = 0; i <= 5; i++) { const u = i / 5; brow.push([0.35 + 1.6 * u, 0.98 + 0.26 * Math.sin(u * Math.PI) - 0.12 * u, side * (0.74 + 0.16 * Math.sin(u * Math.PI)), 0.15 * (0.6 + 0.4 * Math.sin(u * Math.PI))]); }
    tube(m, brow, 6, 5);
    // gạc: một nhánh chính cong ra sau và hai nhánh phụ
    const o = [0.1, 1.05, side * 0.5], main = [];
    for (let i = 0; i <= 7; i++) { const u = i / 7; main.push([o[0] - 2.7 * u, o[1] + 2.7 * Math.sin(u * 1.4), o[2] + side * 0.95 * u, 0.26 * (1 - u * 0.78)]); }
    tube(m, main, 6, 5);
    const tine = (at, dx, len) => { const b = main[at], t = []; for (let i = 0; i <= 3; i++) { const u = i / 3; t.push([b[0] + dx * len * u, b[1] + len * u, b[2] + side * 0.14 * u, 0.16 * (1 - u * 0.8)]); } tube(m, t, 5, 5); };
    tine(2, 0.25, 1.05); tine(4, -0.05, 0.95);
    // tai vây sau má
    const ear = []; for (let i = 0; i <= 5; i++) { const u = i / 5; ear.push([0.0 - 2.0 * u, 0.15 + 0.9 * u, side * (0.95 + 0.6 * u)]); }
    ribbon(m, ear, 1.3, norm3(0.3, 0.95, 0), 1);
    // râu dài hai bên mũi
    const wh = []; for (let i = 0; i <= 10; i++) { const u = i / 10; wh.push([2.9 + 1.3 * Math.sin(u * 2.6) - 4.4 * u * u, -0.15 - 2.3 * Math.pow(u, 1.5), side * (0.55 + 1.2 * Math.sin(u * 2.2))]); }
    ribbon(m, wh, 0.34, [0, 1, 0], 1);
  }
  // bờm: chín dải lụa toả quanh gáy, bay ngược ra sau (mỗi dải nằm trong mặt phẳng toả tròn nên nhìn ngang vẫn thấy)
  for (let k = 0; k < 9; k++) {
    const a = ((-50 + k * 35) * Math.PI) / 180, sa = Math.sin(a), ca = Math.cos(a), L = 3.0 + 1.6 * Math.abs(sa) + 0.5 * Math.sin(k * 2.1), pts = [];
    for (let i = 0; i <= 7; i++) { const u = i / 7, r = 0.8 + 1.0 * Math.pow(u, 1.2); pts.push([-0.55 - L * u, sa * r, ca * r]); }
    ribbon(m, pts, 1.05, [0, sa, ca], 1);
  }
  // chùm râu cằm
  for (let k = 0; k < 3; k++) {
    const pts = []; for (let i = 0; i <= 5; i++) { const u = i / 5; pts.push([1.1 + k * 0.55 - 1.1 * u, -0.7 - (1.7 - k * 0.3) * u, (k - 1) * 0.22]); }
    ribbon(m, pts, 0.5, norm3(0.86, -0.5, 0), 1);
  }
  return m.done();
}

/**
 * Thân rồng: shader tự uốn theo một đường cong chuyển động, nên ở đây chỉ ghi "địa chỉ" của từng đỉnh.
 * aux = [u dọc thân 0..1, góc quanh thân hoặc độ cao v, loại, lệch dọc thân]; loại: 0 thân ống · 1 vây lửa trên lưng · 2 chùm lông đuôi
 * ref = [chỉ số của dải, lệch ngang, 0]
 */
export function buildDragonBody() {
  const m = new Mesh();
  const NU = 60, NS = 10;
  m.grid(NU, NS, (i, j) => m.v(0, 0, 0, 0, 0, 0, i / NU, (j / NS) * TAU, 0, 0));
  // vây lửa: mỗi ngọn là một lá nhọn ngả về sau
  for (let f = 0; f < 15; f++) {
    const u = 0.05 + f * 0.058, w = 0.022;
    const a = m.v(0, 0, 0, 0, 0, 0, u, 0, 1, w, f), b = m.v(0, 0, 0, 0, 0, 0, u, 0, 1, -w, f), c = m.v(0, 0, 0, 0, 0, 0, u, 0.55, 1, -w * 0.5, f), d = m.v(0, 0, 0, 0, 0, 0, u, 1, 1, -w * 2.6, f);
    m.sheer.push(a, b, c, a, c, d, b, d, c);
  }
  // chùm lông đuôi: năm dải lụa
  for (let k = 0; k < 5; k++) m.grid(6, 2, (i, j) => m.v(0, 0, 0, 0, 0, 0, 1, i / 6, 2, j - 1, k), true);
  return m.done();
}

/* ------------------------------ Cảnh vật ------------------------------ */

/** Khối cầu (trứng, ngọc). aux = [vĩ độ 0..1, kinh độ 0..1, 0, 0]. */
export function buildSphere(rows = 12, cols = 16) {
  const m = new Mesh();
  m.grid(rows, cols, (i, j) => {
    const lat = (i / rows) * Math.PI, lon = (j / cols) * TAU;
    const x = Math.sin(lat) * Math.cos(lon), y = Math.cos(lat), z = Math.sin(lat) * Math.sin(lon);
    m.v(x, y, z, x, y, z, i / rows, j / cols, 0, 0);
  });
  return m.done();
}

/** Tảng đá: khối cầu bẹt, mặt lồi lõm theo hạt giống. aux.z = 10 (đá). */
export function buildRock(seed) {
  const R = rng(seed), m = new Mesh(), bumps = [];
  for (let i = 0; i < 7; i++) bumps.push([R() * 2 - 1, R() * 0.8, R() * 2 - 1, 0.25 + R() * 0.35]);
  const rows = 9, cols = 12, P = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const lat = (i / rows) * Math.PI * 0.62, lon = (j / cols) * TAU;
    let x = Math.sin(lat) * Math.cos(lon), y = Math.cos(lat), z = Math.sin(lat) * Math.sin(lon), k = 1;
    for (const b of bumps) { const d = Math.hypot(x - b[0], y - b[1], z - b[2]); k += b[3] * Math.exp(-d * d * 3); }
    P.push([x * k, (y - 0.2) * k * 0.72, z * k]);
  }
  m.grid(rows, cols, (i, j) => {
    const at = (a, b) => P[Math.max(0, Math.min(rows, a)) * (cols + 1) + ((b + cols) % cols)];
    const p = at(i, j), du = at(i + 1, j), dd = at(i - 1, j), dl = at(i, j - 1), dr = at(i, j + 1);
    const ax = du[0] - dd[0], ay = du[1] - dd[1], az = du[2] - dd[2], bx = dr[0] - dl[0], by = dr[1] - dl[1], bz = dr[2] - dl[2];
    let nn = norm3(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    if (nn[0] * p[0] + nn[1] * (p[1] + 0.3) + nn[2] * p[2] < 0) nn = [-nn[0], -nn[1], -nn[2]];
    if (i === 0 || Math.hypot(nn[0], nn[1], nn[2]) < 0.5) nn = [0, 1, 0];
    m.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], 0, 0, 10, 0);
  });
  return m.done();
}

/** San hô cành: thân chẻ đôi ba lần; aux.x chạy 0 (gốc) → 1 (đầu nhánh, phát sáng). aux.z = 11. */
export function buildCoral(seed) {
  const R = rng(seed), m = new Mesh();
  const grow = (o, dir, len, rad, depth, t0) => {
    const pts = [], e = [o[0] + dir[0] * len, o[1] + dir[1] * len, o[2] + dir[2] * len];
    for (let i = 0; i <= 3; i++) { const u = i / 3; pts.push([o[0] + (e[0] - o[0]) * u, o[1] + (e[1] - o[1]) * u, o[2] + (e[2] - o[2]) * u, rad * (1 - 0.3 * u)]); }
    const base = m.count; tube(m, pts, 6, 11);
    for (let i = base; i < m.count; i++) m.a[i * 4] = t0 + (1 - t0) * (depth === 0 ? m.a[i * 4 + 3] : m.a[i * 4 + 3] * 0.35);
    if (depth > 0) for (const s of [-1, 1]) {
      const a = 0.35 + R() * 0.4, tw = R() * TAU;
      const d = norm3(dir[0] + Math.cos(tw) * a * s, dir[1] + 0.25, dir[2] + Math.sin(tw) * a * s);
      grow(e, d, len * (0.68 + R() * 0.12), rad * 0.7, depth - 1, Math.min(0.9, t0 + 0.28));
    }
  };
  grow([0, -0.05, 0], [0, 1, 0], 0.34, 0.075, 3, 0);
  return m.done();
}

/** Một lá rong: dải dọc 10 đốt; aux = [độ cao 0..1, bên −1..1, 12, 0]. Shader tự đung đưa. */
export function buildBlade() {
  const m = new Mesh();
  m.grid(10, 2, (i, j) => m.v(0, 0, 0, 0, 0, 1, i / 10, j - 1, 12, 0), true);
  return m.done();
}

/** Mặt đáy: lưới phẳng rộng, shader tự dồn cát thành cồn. */
export function buildFloor(x0, x1, z0, z1, nx = 72, nz = 64) {
  const m = new Mesh();
  m.grid(nz, nx, (i, j) => m.v(x0 + (x1 - x0) * (j / nx), 0, z0 + (z1 - z0) * (i / nz), 0, 1, 0, 0, 0, 13, 0));
  return m.done();
}

/** Tấm vuông cho các đốm sáng luôn quay mặt về máy quay. */
export function buildQuad() {
  const m = new Mesh();
  m.grid(1, 1, (i, j) => m.v(j * 2 - 1, i * 2 - 1, 0, 0, 0, 1, j, i, 0, 0));
  return m.done();
}
