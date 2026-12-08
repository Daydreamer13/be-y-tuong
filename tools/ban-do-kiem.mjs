// ban-do-kiem.mjs — kiểm thử hàng loạt bộ tự xếp bản đồ: sinh nhiều kho ý tưởng ngẫu nhiên, xếp, rồi soi xem có ray/tên/ga nào đè nhau.
// Chạy: node tools/ban-do-kiem.mjs            (thêm số lượt mỗi cỡ kho, mặc định 150)
import { layout, check } from "../js/layout.js";
import { testIdeas } from "./ban-do-du-lieu.js";

const ROUNDS = Number(process.argv[2]) || 150, NOW = Date.UTC(2026, 11, 8);
const est = (t, k) => [...t].length * k;   // ước lượng bề rộng chữ (trang thật thì đo bằng canvas)
const toItems = (ideas) => ideas.map((i) => ({ id: i.id, steps: i.steps.length, cat: i.cat, created: i.created, links: i.links, nameW: est(i.title, 6.4), statW: 150 }));

let total = 0, failed = 0, edges = 0, hiddenEdges = 0, noChip = 0;
const seenBad = new Map();
for (const n of [1, 2, 3, 5, 8, 12, 20, 30, 45]) {
  let hsum = 0, bad = 0, e = 0, h = 0;
  for (let seed = 1; seed <= ROUNDS; seed++) {
    for (const p of [0.35, 0.6, 0.9]) {
      const ideas = testIdeas(n, seed, NOW, p), res = layout(toItems(ideas), { seed: 0 });
      if (res.lines.length !== n) throw new Error(`thiếu tuyến: ${res.lines.length}/${n}`);
      for (const l of res.lines) if (l.st.length !== l.n + 1 || l.st.some((s) => !Number.isFinite(s[0]) || !Number.isFinite(s[1]))) throw new Error(`ga hỏng ở ${l.id}`);
      const problems = check(res);
      for (const hd of res.hidden) for (const [a, b] of [[hd.a, hd.b], [hd.b, hd.a]]) if (!res.chips.some((c) => c.on === a && (c.to === b || c.more))) noChip++;
      total++; hsum += res.height; e += res.joints.length + res.walks.length + res.hidden.length; h += res.hidden.length;
      if (problems.length) {
        bad++; failed++;
        const kind = problems[0].split(":")[0];
        if (!seenBad.has(kind)) seenBad.set(kind, `n=${n} seed=${seed} p=${p}: ${problems.slice(0, 3).join(" | ")}`);
      }
    }
  }
  edges += e; hiddenEdges += h;
  console.log(`${String(n).padStart(2)} ý tưởng: cao TB ${(hsum / (ROUNDS * 3)).toFixed(0)}px · mối nối không vẽ được ${e ? (100 * h / e).toFixed(1) : "0"}% · bản đồ lỗi ${bad}/${ROUNDS * 3}`);
}
console.log(`\nTổng: ${total} bản đồ, ${failed} bản có chỗ đè nhau. Mối nối phải dùng biển "sang tuyến": ${hiddenEdges}/${edges} (${(100 * hiddenEdges / Math.max(1, edges)).toFixed(1)}%); đầu mối không còn chỗ treo biển: ${noChip}.`);
for (const [k, v] of seenBad) console.log(`  ví dụ lỗi «${k}» → ${v}`);
process.exitCode = failed ? 1 : 0;
