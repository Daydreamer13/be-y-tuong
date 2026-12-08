// Kiểm tra bộ tự xếp bản đồ (js/layout.js): với kho lớn nhỏ, thưa hay dày liên kết, bản đồ không được có ray, tên tuyến hay ga đè lên nhau,
// và mọi mối nối đều phải hiện ra bằng một trong bốn cách (tách nhánh, cắt nhau, lối đi bộ, biển số).
import test from "node:test";
import assert from "node:assert/strict";
import { layout, check } from "../js/layout.js";
import { normalizeIdea, repairLinks } from "../js/model.js";
import { sampleIdeas } from "../js/samples.js";
import { testIdeas } from "../tools/ban-do-du-lieu.js";

const NOW = Date.UTC(2026, 11, 1);
const toItems = (ideas) => ideas.filter((i) => i.status === "active").map((i) => ({ id: i.id, steps: i.steps.length, cat: i.cat, created: i.created, links: i.links, nameW: i.title.length * 6.2, statW: 150 }));
function store(n, seed, p) {
  const list = testIdeas(n, seed, NOW, p).map((o) => normalizeIdea(o)).filter(Boolean);
  repairLinks(list);
  return list;
}

test("bản đồ của các tuyến mẫu không có chỗ đè nhau", () => {
  const list = sampleIdeas(NOW).map((o) => normalizeIdea(o)).filter(Boolean);
  repairLinks(list);
  const res = layout(toItems(list));
  assert.equal(res.lines.length, list.length);
  assert.deepEqual(check(res), []);
});

test("kho từ 1 tới 45 ý tưởng, thưa hay dày liên kết: không ray, tên hay ga nào đè nhau", () => {
  for (const n of [1, 2, 3, 5, 8, 12, 20, 30, 45]) for (const p of [0.35, 0.6, 0.9]) for (let seed = 1; seed <= 12; seed++) {
    const res = layout(toItems(store(n, seed, p)));
    assert.equal(res.lines.length, n);
    assert.deepEqual(check(res), [], `kho ${n} ý tưởng, hạt giống ${seed}, độ dày ${p}`);
  }
});

test("mối nối nào cũng hiện ra: thành đường nối, hoặc thành biển số ở cả hai tuyến", () => {
  for (const n of [5, 12, 30]) for (let seed = 1; seed <= 10; seed++) {
    const list = store(n, seed, 0.6), res = layout(toItems(list));
    const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const want = new Set();
    for (const i of list) for (const l of i.links) want.add(key(i.id, l.to));
    const drawn = new Set([...res.joints, ...res.walks].map((k) => key(k.a, k.b)));
    const far = new Set(res.hidden.map((k) => key(k.a, k.b)));
    for (const k of want) assert.ok(drawn.has(k) || far.has(k), `mối nối ${k} không có trên bản đồ`);
    // mối nối ghi bằng biển số: tuyến nào cũng phải có biển chỉ sang tuyến kia (hoặc biển "+n" gom các tuyến còn lại)
    for (const k of far) {
      const [a, b] = k.split("|");
      for (const [on, to] of [[a, b], [b, a]]) assert.ok(res.chips.some((c) => c.on === on && (c.to === to || c.to === null)), `tuyến ${on} thiếu biển số sang ${to}`);
    }
  }
});

test("thêm một ý tưởng không liên quan thì hình dạng các cụm cũ giữ nguyên (chỉ có thể dịch lên xuống)", () => {
  const list = store(12, 3, 0.6), before = layout(toItems(list));
  const more = [...list, normalizeIdea({ id: "moi-ghi-001", raw: "Một ý tưởng vừa nghĩ ra", title: "Ý tưởng vừa nghĩ ra", cat: "khac", created: NOW + 1000, touched: NOW + 1000, steps: [], links: [] })];
  const after = layout(toItems(more));
  for (const l of before.lines) {
    const m = after.lines.find((x) => x.id === l.id);
    assert.ok(m, `mất tuyến ${l.id}`);
    const dy = m.pts[0][1] - l.pts[0][1];
    assert.deepEqual(m.pts.map(([x, y]) => [x, Math.round((y - dy) * 10) / 10]), l.pts.map(([x, y]) => [x, Math.round(y * 10) / 10]), `tuyến ${l.id} đổi hình`);
  }
});
