// layout.js — BỘ TỰ XẾP BẢN ĐỒ Ý TƯỞNG (màn hình chính của app vẽ theo kết quả của file này; xem map.js).
// Nhận danh sách ý tưởng (số bước, mối nối, lĩnh vực), trả về hình học của cả bản đồ: đường ray, vị trí ga, chỗ đặt tên, nút nối.
// Logic thuần, không đụng tới trang hay bộ nhớ máy: chạy được trong Node để kiểm thử hàng loạt (xem tests/layout.test.mjs và tools/ban-do-kiem.mjs).
//
// Cách xếp:
//   1. Các ý tưởng có nối với nhau gom thành một CỤM. Mỗi cụm dựng thành một cây: tuyến gốc chạy ngang,
//      tuyến con TÁCH NHÁNH từ tuyến mẹ rồi chạy ở làn riêng bên dưới. Cụm đúng hai tuyến thì cho CẮT NHAU hình chữ X.
//   2. Mối nối không nằm trên cây: hai tuyến ở hai làn sát nhau thì nối bằng LỐI ĐI BỘ (chấm chấm); xa hơn thì không vẽ
//      (vẫn trả về trong `hidden` để giao diện liệt kê).
//   3. Các cụm xếp chồng từ trên xuống, gom theo KHU (lĩnh vực). Khu nào có ý tưởng sớm hơn thì nằm trên; thêm ý tưởng mới
//      không làm các cụm khác đổi hình (hình mỗi cụm chỉ phụ thuộc chính nó).

export const G = { W: 390, X0: 13, CW: 26, RH: 23, COLS: 14, TOP: 46, LP: 3 };
const X = (c) => G.X0 + c * G.CW, Y = (r) => G.TOP + r * G.RH;
const LP = G.LP;          // hai làn cách nhau mấy hàng
const GAP = 1.05;         // khoảng hở giữa hai cụm (hàng)
const DIST_GAP = 0.8;     // hở thêm khi sang khu khác
const CAP_UNIT = 9;       // một cây tối đa mấy tuyến (nhiều hơn thì nhánh buông quá dài)
export const DISTRICT = { kinhdoanh: "KINH DOANH", congviec: "CÔNG VIỆC", sangtao: "SÁNG TẠO", congnghe: "CÔNG NGHỆ", hoctap: "HỌC TẬP", suckhoe: "SỨC KHOẺ", giadinh: "GIA ĐÌNH", taichinh: "TÀI CHÍNH" };

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const pick = (R, list) => list[Math.floor(R() * list.length)];
const runCols = (n) => Math.max(5, Math.round(n * 2.2 + 1));   // tuyến n ga thì đoạn chạy ngang dài chừng này cột
const pair = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

/**
 * @param items [{ id, steps (số bước), cat, created, links: [{to, why}], nameW?, statW? (bề rộng chữ, px) }]
 * @param opt { seed }
 */
export function layout(items, opt = {}) {
  const salt = Math.imul((opt.seed | 0) + 1, 0x9e3779b1) >>> 0;
  const order = [...items].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rank = new Map(order.map((it, i) => [it.id, i])), byId = new Map(order.map((it) => [it.id, it]));
  const adj = new Map(order.map((it) => [it.id, new Map()]));
  for (const a of order) for (const l of a.links || []) {
    if (!l || !byId.has(l.to) || l.to === a.id) continue;
    if (!adj.get(a.id).has(l.to)) adj.get(a.id).set(l.to, l.why || "");
    if (!adj.get(l.to).has(a.id)) adj.get(l.to).set(a.id, l.why || "");
  }
  const byAge = (a, b) => rank.get(a.id) - rank.get(b.id);
  const why = (a, b) => adj.get(a).get(b) || adj.get(b).get(a) || "";

  /* ---------- 1. chia cụm, dựng cây ---------- */
  function groups(list) {   // các nhóm liên thông trong `list`
    const inSet = new Set(list.map((n) => n.id)), seen = new Set(), out = [];
    for (const s of [...list].sort(byAge)) {
      if (seen.has(s.id)) continue;
      const g = [], q = [s]; seen.add(s.id);
      while (q.length) { const u = q.shift(); g.push(u); for (const id of adj.get(u.id).keys()) if (inSet.has(id) && !seen.has(id)) { seen.add(id); q.push(byId.get(id)); } }
      out.push(g.sort(byAge));
    }
    return out;
  }
  function grow(root, inSet) {   // cây loang từ gốc: gốc tối đa 5 nhánh (3 buông xuống, 2 hất lên), nhánh cấp một tối đa 2 nhánh con, không sâu hơn
    const kids = new Map(), depth = new Map([[root.id, 0]]), members = [root], queue = [root];
    while (queue.length) {
      const u = queue.shift(), d = depth.get(u.id), cap = d === 0 ? 5 : d === 1 ? 2 : 0;
      if (!cap) continue;
      const take = [...adj.get(u.id).keys()].filter((id) => inSet.has(id) && !depth.has(id)).map((id) => byId.get(id)).sort(byAge).slice(0, Math.max(0, Math.min(cap, CAP_UNIT - members.length)));
      for (const k of take) { depth.set(k.id, d + 1); members.push(k); queue.push(k); }
      if (take.length) kids.set(u.id, take);
    }
    const size = (k) => 1 + (kids.get(k.id) || []).length, rk = kids.get(root.id) || [];
    // chỉ 3 nhánh buông xuống mới còn chỗ cho nhánh con; nhánh thứ tư trở đi có con thì con của nó phải ra cây khác
    for (const k of rk.filter((x) => kids.has(x.id)).sort((a, b) => size(b) - size(a) || byAge(a, b)).slice(3)) {
      for (const g of kids.get(k.id)) { depth.delete(g.id); members.splice(members.indexOf(g), 1); }
      kids.delete(k.id);
    }
    rk.sort((a, b) => size(a) - size(b) || byAge(a, b));   // nhánh nhỏ nằm trên, nhánh lớn buông xuống dưới cùng
    return { root, kids, members, left: [...inSet].filter((id) => !depth.has(id)).map((id) => byId.get(id)) };
  }
  function plant(nodes) {   // chọn gốc sao cho ít tuyến bị tách khỏi cây nhất; phần thừa trồng thành cây khác
    if (nodes.length === 1) return [{ root: nodes[0], kids: new Map(), members: nodes }];
    const inSet = new Set(nodes.map((x) => x.id));
    let best = null;
    for (const r of nodes) {
      const t = grow(r, inSet), deg = [...adj.get(r.id).keys()].filter((id) => inSet.has(id)).length;
      const score = t.left.length * 1000 + (r.steps ? 0 : 300) - deg * 10 + rank.get(r.id) / 1e4;
      if (!best || score < best.score) best = { ...t, score };
    }
    const units = [{ root: best.root, kids: best.kids, members: best.members }];
    for (const g of groups(best.left)) units.push(...plant(g));
    return units;
  }
  const comps = groups(order).map((g) => {
    const count = new Map(); for (const it of g) count.set(it.cat, (count.get(it.cat) || 0) + 1);
    let cat = g[0].cat, top = 0; for (const it of g) if (count.get(it.cat) > top) { top = count.get(it.cat); cat = it.cat; }
    return { cat, first: rank.get(g[0].id), units: plant(g) };
  });
  const distFirst = new Map(); for (const c of comps) if (!distFirst.has(c.cat) || c.first < distFirst.get(c.cat)) distFirst.set(c.cat, c.first);
  comps.sort((a, b) => distFirst.get(a.cat) - distFirst.get(b.cat) || a.first - b.first);

  /* ---------- 2. dựng một cây (theo hướng chuẩn: xuất phát bên trái, chạy sang phải) ---------- */
  function buildUnit(u, R) {
    const L = [], J = [], W = [];
    const add = (it, pts, lab, lane, shape, run = null) => { const o = { it, pts, lab, lane, shape, run }; L.push(o); return o; };
    const root = u.root, kids = u.kids.get(root.id) || [], n = root.steps;
    let top = -1.95, bottom = 0.65;
    if (u.members.length === 2 && n >= 2 && kids[0].steps >= 2) {
      // hai tuyến cắt nhau hình chữ X
      const a = pick(R, [1.5, 2, 2.5]), [p, q] = R() < 0.5 ? [root, kids[0]] : [kids[0], root];
      add(q, [[0, 4], [a, 4], [a + 4, 0], [14, 0]], { anchor: "end", col: 14, row: 0, lim: 3 }, 0, "x");
      add(p, [[0, 0], [a, 0], [a + 4, 4], [14, 4]], { anchor: "end", col: 14, row: 4, lim: a + 4.15 }, 1, "x");
      J.push({ kind: "cross", a: root.id, b: kids[0].id, at: [a + 2, 2] });
      bottom = 4.65;
    } else if (!kids.length) {
      // tuyến đứng một mình
      if (!n) add(root, [[0, 0], [5, 0]], { anchor: "start", col: 0, row: 0, lim: 14 }, 0, "stub");
      else if (n < 3) add(root, [[0, 0], [Math.max(6, Math.round(n * 2.6 + 2)), 0]], { anchor: "start", col: 0, row: 0, lim: 14 }, 0, "flat");
      else {
        const s = pick(R, ["flat", "flatEnd", "earlyDown", "earlyUp", "lateUp", "lateDown"].concat(n >= 4 ? ["bigDown", "bigUp"] : []));
        const a = pick(R, [2, 2.5, 3]), b = pick(R, [8, 8.5, 9]), z = pick(R, [1.5, 2, 2.5]);
        if (s === "flat") add(root, [[0, 0], [14, 0]], { anchor: "start", col: 0, row: 0, lim: 14 }, 0, s);
        else if (s === "flatEnd") add(root, [[0, 0], [14, 0]], { anchor: "end", col: 14, row: 0, lim: 1 }, 0, s);
        else if (s === "earlyDown") { add(root, [[0, 0], [a, 0], [a + 2, 2], [14, 2]], { anchor: "end", col: 14, row: 2, lim: a + 2.25 }, 0, s); top = -0.75; bottom = 2.65; }
        else if (s === "earlyUp") { add(root, [[0, 2], [a, 2], [a + 2, 0], [14, 0]], { anchor: "end", col: 14, row: 0, lim: 1 }, 0, s); bottom = 2.65; }
        else if (s === "lateUp") { add(root, [[0, 2], [b, 2], [b + 2, 0], [14, 0]], { anchor: "start", col: 0, row: 2, lim: b - 0.1 }, 0, s); top = -0.75; bottom = 2.65; }
        else if (s === "lateDown") { add(root, [[0, 0], [b, 0], [b + 2, 2], [14, 2]], { anchor: "start", col: 0, row: 0, lim: 14 }, 0, s); bottom = 2.65; }
        else if (s === "bigDown") { add(root, [[0, 0], [z, 0], [z + 4, 4], [14, 4]], { anchor: "end", col: 14, row: 4, lim: z + 4.15 }, 0, s); top = -0.75; bottom = 4.65; }
        else { add(root, [[0, 4], [z, 4], [z + 4, 0], [14, 0]], { anchor: "end", col: 14, row: 0, lim: 1 }, 0, s); bottom = 4.65; }
      }
    } else {
      // tuyến gốc chạy ngang; các nhánh tách ra rồi buông xuống làn riêng (nhánh cấp một chạy sang phải, nhánh cấp hai chạy ngược về trái).
      // Gốc có nhiều nhánh không con thì cho bớt một, hai nhánh HẤT LÊN ở phía cuối tuyến gốc, chạy ngược về trái.
      const heavy = kids.filter((k) => u.kids.has(k.id)), leaves = kids.filter((k) => !u.kids.has(k.id));
      const must = Math.max(0, heavy.length + leaves.length - 3);
      const tied = leaves.some((p) => leaves.some((q) => p !== q && adj.get(p.id).has(q.id)));   // hai nhánh có nối với nhau thì để nằm sát nhau cho nối được bằng lối đi bộ
      let nUp = tied ? must : Math.max(Math.min(2, Math.floor(leaves.length / 2)), must);
      if (leaves.length === 2 && !heavy.length && R() < 0.35) nUp = 0;
      const ups = leaves.slice(leaves.length - nUp), downs = [...leaves.slice(0, leaves.length - nUp), ...heavy], upCols = [10.6, 12.6];
      const cols = downs.length === 1 ? [pick(R, [2.6, 3.4, 4.2])] : downs.length === 2 ? [4.9, 2.5] : [5.4, 3.6, 1.9];
      const jog = n >= 3 && !ups.length && R() < 0.5, b = pick(R, [9, 9.5, 10]);   // đuôi tuyến gốc hất lên cho đỡ đơn điệu
      const labLim = ups.length ? upCols[0] - 1.2 : 14;
      if (!n) add(root, [[0, 0], [(ups.length ? upCols[ups.length - 1] : cols[0]) + 1.6, 0]], { anchor: "start", col: 0, row: 0, lim: labLim }, 0, "stub");
      else if (jog) { add(root, [[0, 0], [b, 0], [b + 2, -2], [14, -2]], { anchor: "start", col: 0, row: 0, lim: b - 0.1 }, 0, "trunkJog"); top = -2.75; }
      else add(root, [[0, 0], [14, 0]], { anchor: "start", col: 0, row: 0, lim: labLim }, 0, "trunk");
      ups.forEach((k, i) => {
        const c = upCols[i], r = -LP * (i + 1), E = !k.steps ? c - 6 : Math.max(0.4, c - 2 - runCols(k.steps));
        add(k, [[c, 0], [c, r + 2], [c - 2, r], [E, r]], { anchor: "end", col: c - 2, row: r, lim: 0.4 }, -(i + 1), "branchUp");
        J.push({ kind: "branch", a: root.id, b: k.id, at: [c, 0] });
        top = r - 1.95;
      });
      let row = 0, lane = 0;
      downs.forEach((k, i) => {
        row += LP; lane++;
        const c = cols[i], leftLim = i + 1 < downs.length ? cols[i + 1] + 1.3 : 0.4, gk = u.kids.get(k.id) || [], kRow = row;
        const E = gk.length ? 14 : !k.steps ? c + 6 : Math.min(14, c + 2 + runCols(k.steps));
        const gcols = gk.length === 1 ? [pick(R, [11.6, 12.2, 12.8])] : [11, 13];
        add(k, [[c, 0], [c, row - 2], [c + 2, row], [E, row]], { anchor: "start", col: c + 2, row, lim: 14 }, lane, "branch", { row, a: c + 2, b: E, ea: c + 2, eb: gk.length ? gcols[0] - 1.1 : 14, tip: "b" });
        J.push({ kind: "branch", a: root.id, b: k.id, at: [c, 0] });
        gk.forEach((g, j) => {
          row += LP; lane++;
          const c2 = gcols[j], e2 = Math.max(leftLim, !g.steps ? c2 - 6 : c2 - 2 - runCols(g.steps));
          add(g, [[c2, kRow], [c2, row - 2], [c2 - 2, row], [e2, row]], { anchor: "end", col: c2 - 2, row, lim: leftLim }, lane, "branch", { row, a: e2, b: c2 - 2, ea: leftLim, eb: c2 - 2, tip: "a" });
          J.push({ kind: "branch", a: k.id, b: g.id, at: [c2, kRow] });
        });
      });
      bottom = row + 0.65;
      // mối nối ngoài cây giữa hai làn sát nhau: lối đi bộ
      const tree = new Set(J.map((j) => pair(j.a, j.b)));
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const U = L[i], D = L[j];
        if (D.lane - U.lane !== 1 || !U.run || !D.run || !adj.get(U.it.id).has(D.it.id) || tree.has(pair(U.it.id, D.it.id))) continue;
        const lo = Math.max(U.run.ea, D.run.ea), hi = Math.min(U.run.eb, D.run.eb);
        if (hi - lo < 1.2) continue;
        let w, lim;
        if (D.lab.anchor === "start") { w = Math.min(hi - 0.9, 13.1); lim = w - 0.8; if (lim - D.lab.col < 4.4) continue; D.lab.lim = Math.min(D.lab.lim, lim); }
        else { w = lo + 0.9; lim = w + 0.8; if (D.lab.col - lim < 4.4) continue; D.lab.lim = Math.max(D.lab.lim, lim); }
        for (const o of [U, D]) {   // kéo dài đoạn chạy ngang cho tới chỗ nối
          const r = o.run, tipPt = o.pts[o.pts.length - 1];
          if (r.tip === "b" && w > r.b - 0.5) { r.b = Math.min(14, w + 0.9); tipPt[0] = r.b; }
          if (r.tip === "a" && w < r.a + 0.5) { r.a = Math.max(r.ea, w - 0.9); tipPt[0] = r.a; }
        }
        W.push({ a: U.it.id, b: D.it.id, col: w, r1: U.run.row, r2: D.run.row });
      }
    }
    return { L, J, W, top, bottom };
  }

  /* ---------- 3. xếp chồng các cụm, đổi ra điểm ảnh ---------- */
  const lines = [], joints = [], walks = [], spans = [], where = new Map();
  let cur = 0, prevCat = null, ui = 0;
  for (const comp of comps) {
    if (comp.cat !== prevCat) { if (prevCat !== null) cur += DIST_GAP; spans.push({ cat: comp.cat, r0: cur, r1: cur }); prevCat = comp.cat; }
    for (const u of comp.units) {
      const R = rng(hash(u.root.id) ^ salt), left = R() < 0.5;   // mỗi cụm tự quyết quay trái hay phải
      const b = buildUnit(u, R), mx = (c) => (left ? G.COLS - c : c), off = cur - b.top;
      for (const o of b.L) {
        const pts = o.pts.map(([c, r]) => [X(mx(c)), Y(r + off)]);
        const anchor = left ? (o.lab.anchor === "start" ? "end" : "start") : o.lab.anchor;
        const ax = X(mx(o.lab.col)), lx = X(mx(o.lab.lim));
        const x = anchor === "start" ? ax + (ax > 14 ? 4 : 0) : ax - (ax < 376 ? 4 : 0);
        const maxW = Math.max(40, Math.abs(lx - x) - 2), yl = Y(o.lab.row + off);
        const w = Math.min(maxW, Math.max(o.it.nameW || 150, o.it.statW || 0, 30));
        const rec = { id: o.it.id, n: o.it.steps, cat: o.it.cat, pts, shape: o.shape, unit: ui, lane: o.lane, ring: false, zones: [],
          label: { x, anchor, maxW, w, y1: yl - 27, y2: yl - 14 } };
        lines.push(rec); where.set(rec.id, rec);
      }
      for (const j of b.J) joints.push({ kind: j.kind, a: j.a, b: j.b, why: why(j.a, j.b), x: X(mx(j.at[0])), y: Y(j.at[1] + off) });
      for (const w of b.W) walks.push({ a: w.a, b: w.b, why: why(w.a, w.b), x: X(mx(w.col)), y1: Y(w.r1 + off), y2: Y(w.r2 + off) });
      cur = off + b.bottom + GAP; ui++;
    }
    spans[spans.length - 1].r1 = cur - GAP;
  }
  const drawn = new Set([...joints, ...walks].map((j) => pair(j.a, j.b))), hidden = [];
  for (const a of order) for (const [bid, w] of adj.get(a.id)) if (rank.get(a.id) < rank.get(bid) && !drawn.has(pair(a.id, bid))) hidden.push({ a: a.id, b: bid, why: w });

  /* ---------- 4. vật cản (ray, tên), rồi treo biển "sang tuyến khác" cho những mối nối ở xa không vẽ được ---------- */
  const H = Y(cur) + 4, rects = [];
  for (const l of lines) {
    const lb = l.label, x0 = lb.anchor === "start" ? lb.x : lb.x - lb.w;
    l.box = { x0: x0 - 2, y0: lb.y1 - 11, x1: x0 + lb.w + 2, y1: lb.y2 + 4 };
    rects.push({ ...l.box, kind: "label", id: l.id });
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, ay] = l.pts[i - 1], [bx, by] = l.pts[i], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 8));
      for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, y = ay + (by - ay) * k / m; rects.push({ x0: x - 7, y0: y - 7, x1: x + 7, y1: y + 7, kind: "track", id: l.id, seg: i }); }
    }
  }
  for (const w of walks) rects.push({ x0: w.x - 6, y0: w.y1, x1: w.x + 6, y1: w.y2, kind: "track", id: w.a + "~" + w.b });
  const far = new Map(), chips = [];
  for (const h of hidden) for (const [p, q] of [[h.a, h.b], [h.b, h.a]]) { if (!far.has(p)) far.set(p, []); far.get(p).push({ to: q, why: h.why }); }
  for (const l of lines) {
    const list = far.get(l.id); if (!list) continue;
    const show = list.length > 4 ? list.slice(0, 3) : list, count = show.length + (list.length > show.length ? 1 : 0), half = count * 6.5;
    const segsH = [];
    for (let i = 1; i < l.pts.length; i++) if (Math.abs(l.pts[i][1] - l.pts[i - 1][1]) < 0.5) segsH.push({ i, a: l.pts[i - 1], b: l.pts[i], len: Math.abs(l.pts[i][0] - l.pts[i - 1][0]) });
    segsH.sort((p, q) => q.len - p.len);
    let slot = null;
    for (const sg of segsH) {
      const dir = Math.sign(sg.b[0] - sg.a[0]) || 1, y = sg.a[1];
      for (let d = half + 13; d <= sg.len - half - 13 && !slot; d += 6) {   // dò từ phía cuối tuyến đi ngược vào
        const x = sg.b[0] - dir * d, box = { x0: x - half - 4, y0: y + 8, x1: x + half + 4, y1: y + 24 };
        if (!rects.some((r) => !(r.kind === "track" && r.id === l.id && r.seg === sg.i) && r.x0 < box.x1 && r.x1 > box.x0 && r.y0 < box.y1 && r.y1 > box.y0)) slot = { x, y };
      }
      if (slot) break;
    }
    if (!slot) continue;
    show.forEach((o, k) => chips.push({ on: l.id, to: o.to, why: o.why, x: slot.x - half + 6.5 + k * 13, y: slot.y + 15.5, ty: slot.y }));
    if (count > show.length) chips.push({ on: l.id, to: null, more: list.length - show.length, x: slot.x - half + 6.5 + show.length * 13, y: slot.y + 15.5, ty: slot.y });
    rects.push({ x0: slot.x - half - 2, y0: slot.y + 8, x1: slot.x + half + 2, y1: slot.y + 23, kind: "label", id: "bien:" + l.id });
  }

  /* ---------- 5. rải ga dọc từng tuyến, né chỗ rẽ và chỗ nối ---------- */
  for (const j of joints) {
    if (j.kind === "branch") { where.get(j.a).zones.push([j.x, j.y, 24]); where.get(j.b).ring = true; }
    else { where.get(j.a).zones.push([j.x, j.y, 30]); where.get(j.b).zones.push([j.x, j.y, 30]); }
  }
  for (const w of walks) { where.get(w.a).zones.push([w.x, w.y1, 12]); where.get(w.b).zones.push([w.x, w.y2, 12]); }
  for (const l of lines) l.st = spread(l.pts, l.n, l.zones, l.ring ? 43 : 38);

  /* ---------- 6. tên khu và con sông ---------- */
  const districts = [];
  spans.forEach((sp, k) => {
    const text = DISTRICT[sp.cat]; if (!text) return;
    const w = text.length * 20 - 7, h = 17, y0 = Y(sp.r0) - 8, y1 = Y(sp.r1) + 12;
    let best = null;
    for (let y = y0 + h; y <= y1; y += 5.75) for (let x = 16; x + w <= 376; x += 13) {
      const box = { x0: x - 8, y0: y - h - 7, x1: x + w + 8, y1: y + 9 }, crossed = new Set(); let lab = false;
      for (const r of rects) if (r.x0 < box.x1 && r.x1 > box.x0 && r.y0 < box.y1 && r.y1 > box.y0) { if (r.kind === "label") { lab = true; break; } crossed.add(r.id); }
      if (lab || crossed.size > 1) continue;
      const pen = crossed.size * 100 + (k % 2 ? 376 - (x + w) : x - 16) / 13 + Math.abs(y - (y0 + y1) / 2) / 40;
      if (!best || pen < best.pen) best = { pen, x, y };
    }
    if (best) { districts.push({ text, cat: sp.cat, x: best.x, y: best.y }); rects.push({ x0: best.x - 4, y0: best.y - h - 4, x1: best.x + w + 4, y1: best.y + 6, kind: "label", id: "khu:" + sp.cat }); }
  });
  const RR = rng(salt ^ 0x51ed270b), bends = [[G.W + 30, -40]];
  for (let y = 130, k = 0; y < H + 260; y += 150 + RR() * 90, k++) bends.push([195 + (k % 2 ? 1 : -1) * (35 + RR() * 95), y]);
  let river = `M${bends[0][0]} ${bends[0][1]}`;
  for (let i = 0; i < bends.length - 1; i++) {   // nối mềm qua các điểm uốn
    const p0 = bends[Math.max(0, i - 1)], p1 = bends[i], p2 = bends[i + 1], p3 = bends[Math.min(bends.length - 1, i + 2)];
    river += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  for (const l of lines) delete l.zones;
  return { W: G.W, height: H, lines, joints, walks, hidden, chips, districts, river, units: ui };
}

/** Rải n ga dọc đường gấp khúc P (ga cuối nằm đúng cuối tuyến), né các khúc rẽ và các chỗ nối. Trả về [ga xuất phát, ga 1, …, ga n]. */
function spread(P, n, zones, lead) {
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum[cum.length - 1], out = [[P[0][0], P[0][1]]];
  if (!n) return out;
  const at = (t) => { let i = 1; while (i < cum.length - 1 && cum[i] < t) i++; const k = (t - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]; };
  const raw = [[-1e9, lead]];
  for (let i = 1; i < P.length - 1; i++) raw.push([cum[i] - 11, cum[i] + 11]);
  for (const [x, y, r] of zones) {
    let bt = 0, bd = 1e9;
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], dx = P[i][0] - ax, dy = P[i][1] - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * k - x, ay + dy * k - y);
      if (d < bd) { bd = d; bt = cum[i - 1] + (cum[i] - cum[i - 1]) * k; }
    }
    raw.push([bt - r, bt + r]);
  }
  raw.sort((p, q) => p[0] - q[0]);
  const ban = [];
  for (const z of raw) { const last = ban[ban.length - 1]; if (last && z[0] - last[1] < 30) last[1] = Math.max(last[1], z[1]); else ban.push([z[0], z[1]]); }
  // các khoảng trống còn lại; ga rải đều theo chiều dài KHOẢNG TRỐNG nên không bao giờ rơi vào chỗ cấm hay dính nhau
  const free = []; let from = Math.min(ban[0][1], L);
  for (const [z0, z1] of ban.slice(1)) { if (z0 > from) free.push([from, Math.min(z0, L)]); from = Math.max(from, z1); if (from >= L) break; }
  if (from < L) free.push([from, L]);
  const F = free.reduce((sum, f) => sum + f[1] - f[0], 0), ts = [];
  const inv = (u) => { for (const [f0, f1] of free) { if (u <= f1 - f0) return f0 + u; u -= f1 - f0; } return L; };
  for (let i = 1; i < n; i++) ts.push(F > 0 ? inv(F * i / n) : L * i / n);
  ts.push(L);
  for (const t of ts) out.push(at(Math.max(0, Math.min(L, t))));
  return out;
}

/* ---------- tự kiểm: bản đồ vừa xếp có chỗ nào đè nhau không ---------- */
function closest(a, b, c, d) {   // hai điểm gần nhau nhất của hai đoạn thẳng ab và cd
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1], wx = a[0] - c[0], wy = a[1] - c[1];
  const A = ux * ux + uy * uy, B = ux * vx + uy * vy, C = vx * vx + vy * vy, D = ux * wx + uy * wy, E = vx * wx + vy * wy, den = A * C - B * B;
  let s = den > 1e-9 ? Math.max(0, Math.min(1, (B * E - C * D) / den)) : 0;
  let t = C > 1e-9 ? (B * s + E) / C : 0;
  if (t < 0) { t = 0; s = A > 1e-9 ? Math.max(0, Math.min(1, -D / A)) : 0; } else if (t > 1) { t = 1; s = A > 1e-9 ? Math.max(0, Math.min(1, (B - D) / A)) : 0; }
  const px = a[0] + ux * s, py = a[1] + uy * s, qx = c[0] + vx * t, qy = c[1] + vy * t;
  return { d: Math.hypot(px - qx, py - qy), x: (px + qx) / 2, y: (py + qy) / 2 };
}
export function check(res) {
  const bad = [], segs = [];
  for (const l of res.lines) for (let i = 1; i < l.pts.length; i++) segs.push({ id: l.id, a: l.pts[i - 1], b: l.pts[i] });
  const jointNear = (x, y, p, q) => res.joints.some((j) => pair(j.a, j.b) === pair(p, q) && Math.hypot(j.x - x, j.y - y) < 5);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const s = segs[i], t = segs[j]; if (s.id === t.id) continue;
    const c = closest(s.a, s.b, t.a, t.b);
    if (c.d < 9 && !jointNear(c.x, c.y, s.id, t.id)) bad.push(`ray đè nhau: ${s.id} × ${t.id} tại ${c.x.toFixed(0)},${c.y.toFixed(0)}`);
  }
  const inBox = (x, y, b, m = 0) => x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;
  for (const l of res.lines) {
    if (l.box.x0 < 2 || l.box.x1 > res.W - 2) bad.push(`tên tràn mép: ${l.id}`);
    for (const p of l.pts) if (p[0] < 4 || p[0] > res.W - 4 || p[1] < 4) bad.push(`ray tràn mép: ${l.id}`);
    for (const m of res.lines) if (m !== l && l.id < m.id && l.box.x0 < m.box.x1 && l.box.x1 > m.box.x0 && l.box.y0 < m.box.y1 && l.box.y1 > m.box.y0) bad.push(`tên đè tên: ${l.id} × ${m.id}`);
    for (const s of segs) { const k = Math.ceil(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) / 3); for (let i = 0; i <= k; i++) if (inBox(s.a[0] + (s.b[0] - s.a[0]) * i / k, s.a[1] + (s.b[1] - s.a[1]) * i / k, l.box, 3)) { bad.push(`ray đè tên: ray ${s.id} qua tên ${l.id}`); break; } }
    for (const w of res.walks) for (let y = w.y1; y <= w.y2; y += 3) if (inBox(w.x, y, l.box, 3)) { bad.push(`lối đi bộ đè tên ${l.id}`); break; }
    for (let i = 1; i < l.st.length; i++) {
      if (Math.hypot(l.st[i][0] - l.st[i - 1][0], l.st[i][1] - l.st[i - 1][1]) < 9) bad.push(`ga dính nhau: ${l.id} ga ${i}`);
      for (const s of segs) if (s.id !== l.id && closest(l.st[i], l.st[i], s.a, s.b).d < 9) bad.push(`ga đè ray khác: ${l.id} ga ${i} × ${s.id}`);
    }
  }
  for (const w of res.walks) for (const s of segs) if (s.id !== w.a && s.id !== w.b && closest([w.x, w.y1], [w.x, w.y2], s.a, s.b).d < 8) bad.push(`lối đi bộ cắt ray ${s.id}`);
  return bad;
}
