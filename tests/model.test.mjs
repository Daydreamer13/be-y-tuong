// Kiểm thử logic thuần của app (js/model.js). Chạy: npm test   (hoặc: node --test "tests/*.test.mjs")
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../js/model.js";

const NOW = Date.UTC(2026, 10, 30, 5);
const idea = (over = {}) => ({ ...M.makeIdea("Làm một app nhắc uống nước. Có tính theo cân nặng", NOW), ...over });
const steps = (...done) => done.map((d, i) => ({ id: `stp${i}`, text: `Bước ${i + 1}`, done: !!d, doneAt: 0 }));

test("ý tưởng mới là quả trứng, tên tạm lấy từ câu đầu", () => {
  const i = idea();
  assert.equal(M.stageOf(i), "egg");
  assert.equal(i.title, "Làm một app nhắc uống nước");
  assert.equal(i.status, "active");
  assert.equal(i.ai, "none");
});

test("tên tạm: cắt gọn lời dài, không cắt giữa chữ", () => {
  const t = M.draftTitle("mở một quán cà phê sách nho nhỏ ở gần trường đại học để sinh viên có chỗ ngồi học cả ngày mà không bị đuổi");
  assert.ok(t.length <= 57, t);
  assert.ok(t.endsWith("…"));
  assert.ok(!/\s…$/.test(t));
  assert.equal(M.draftTitle("   "), "Ý tưởng chưa đặt tên");
  assert.equal(M.draftTitle("Dòng một\nDòng hai"), "Dòng một");
});

test("lớn dần theo số bước đã xong", () => {
  assert.equal(M.stageOf(idea({ steps: steps(0, 0, 0, 0) })), "fry");
  assert.equal(M.stageOf(idea({ steps: steps(1, 0, 0, 0) })), "young");
  assert.equal(M.stageOf(idea({ steps: steps(1, 1, 0, 0) })), "adult");
  assert.equal(M.stageOf(idea({ steps: steps(1, 1, 1, 1) })), "adult");
  assert.equal(M.stageOf(idea({ steps: steps(1, 1, 1, 1), dragonAt: NOW })), "dragon");
});

test("sẵn sàng hoá rồng khi mọi bước đã xong và chưa hoá", () => {
  assert.equal(M.isReady(idea({ steps: steps(1, 1) })), true);
  assert.equal(M.isReady(idea({ steps: steps(1, 0) })), false);
  assert.equal(M.isReady(idea({ steps: [] })), false);
  assert.equal(M.isReady(idea({ steps: steps(1, 1), dragonAt: NOW })), false);
});

test("lâu không đụng tới thì lờ đờ rồi ngủ; trứng và rồng không ngủ", () => {
  const at = (days, over = {}) => idea({ steps: steps(1, 0), touched: NOW - days * M.DAY, ...over });
  assert.equal(M.sleepLevel(at(0), NOW), 0);
  assert.equal(M.sleepLevel(at(6), NOW), 0);
  assert.equal(M.sleepLevel(at(7), NOW), 1);
  assert.equal(M.sleepLevel(at(14), NOW), 2);
  assert.equal(M.sleepLevel(at(40, { steps: [] }), NOW), 0);
  assert.equal(M.sleepLevel(at(40, { steps: steps(1, 1), dragonAt: NOW - 40 * M.DAY }), NOW), 0);
});

test("thống kê cả bể", () => {
  const list = [idea(), idea({ steps: steps(0, 0) }), idea({ steps: steps(1, 0, 0) }), idea({ steps: steps(1, 1), dragonAt: NOW }), idea({ status: "released" }), idea({ steps: steps(1, 0), touched: NOW - 20 * M.DAY })];
  const s = M.stats(list, NOW);
  assert.equal(s.active, 5);
  assert.deepEqual(s.by, { egg: 1, fry: 1, young: 1, adult: 1, dragon: 1 });
  assert.equal(s.sleeping, 1);
  assert.equal(s.released, 1);
  assert.equal(s.stepsDone, 4);
  assert.equal(s.stepsTotal, 9);
});

test("tìm không phân biệt dấu và hoa thường", () => {
  const i = idea({ title: "Quỹ du lịch gia đình", tags: ["tiết kiệm"], steps: [{ id: "stp1", text: "Mở tài khoản", done: false, doneAt: 0 }] });
  assert.ok(M.matches(i, "du lich"));
  assert.ok(M.matches(i, "QUY gia DINH"));
  assert.ok(M.matches(i, "tiet kiem"));
  assert.ok(M.matches(i, "tai khoan"));
  assert.ok(M.matches(i, ""));
  assert.ok(!M.matches(i, "chạy bộ"));
  assert.equal(M.fold("Đường Ý Tưởng"), "duong y tuong");
});

test("ghi kết quả Claude: kiểm lại lĩnh vực, nhãn, mối nối", () => {
  const a = idea({ id: "aaa1" }), b = idea({ id: "bbb2" }), c = idea({ id: "ccc3", status: "released" });
  const all = [a, b, c];
  const added = M.applyOrganize(all, "aaa1", {
    title: "App nhắc uống nước.", summary: "Tính theo cân nặng.", category: "khong-co", tags: ["#App", "app", " Thói  quen ", "", "x".repeat(60)],
    links: [{ id: "bbb2", why: "cùng thói quen" }, { id: "aaa1", why: "tự nối mình" }, { id: "ccc3", why: "đã cất đi" }, { id: "zzz", why: "không tồn tại" }, { id: "bbb2", why: "trùng" }],
    steps: ["Viết công thức", { text: "Vẽ màn hình" }, "", "  Dựng bản thử  "], question: "Vì sao không tắt thông báo?",
  }, NOW);
  assert.deepEqual(added, ["bbb2"]);
  assert.equal(a.title, "App nhắc uống nước");
  assert.equal(a.cat, "khac", "lĩnh vực lạ thì giữ nguyên lĩnh vực cũ");
  assert.deepEqual(a.tags.slice(0, 2), ["app", "thói quen"]);
  assert.ok(a.tags.every((t) => t.length <= M.LIMITS.tag));
  assert.deepEqual(a.steps.map((s) => s.text), ["Viết công thức", "Vẽ màn hình", "Dựng bản thử"]);
  assert.deepEqual(a.links, [{ to: "bbb2", why: "cùng thói quen" }]);
  assert.deepEqual(b.links, [{ to: "aaa1", why: "cùng thói quen" }], "nối cả hai chiều");
  assert.equal(c.links.length, 0);
  assert.equal(a.ai, "done");
  assert.equal(M.stageOf(a), "fry");
});

test("ghi kết quả Claude không đè lên lộ trình người dùng tự viết", () => {
  const a = idea({ id: "aaa1", steps: steps(1, 0) });
  M.applyOrganize([a], "aaa1", { title: "Tên mới", summary: "", category: "congnghe", tags: [], links: [], steps: ["X", "Y", "Z"], question: "" }, NOW);
  assert.deepEqual(a.steps.map((s) => s.text), ["Bước 1", "Bước 2"]);
  assert.equal(a.cat, "congnghe");
});

test("nối và gỡ nối luôn đi cả hai chiều", () => {
  const a = idea({ id: "aaa1" }), b = idea({ id: "bbb2" });
  assert.equal(M.linkIdeas([a, b], "aaa1", "bbb2", "lý do"), true);
  assert.equal(M.linkIdeas([a, b], "aaa1", "bbb2", "lần hai"), false);
  assert.equal(M.linkIdeas([a, b], "aaa1", "aaa1"), false);
  assert.equal(a.links.length, 1); assert.equal(b.links.length, 1);
  M.unlinkIdeas([a, b], "bbb2", "aaa1");
  assert.equal(a.links.length, 0); assert.equal(b.links.length, 0);
});

test("sửa mối nối: bỏ mối trỏ tới ý tưởng đã mất, bù chiều còn thiếu", () => {
  const a = idea({ id: "aaa1", links: [{ to: "bbb2", why: "x" }, { to: "gone", why: "y" }, { to: "bbb2", why: "trùng" }, { to: "aaa1", why: "tự nối" }] });
  const b = idea({ id: "bbb2" });
  M.repairLinks([a, b]);
  assert.deepEqual(a.links, [{ to: "bbb2", why: "x" }]);
  assert.deepEqual(b.links, [{ to: "aaa1", why: "x" }]);
});

test("vạch lại lộ trình: giữ bước đã xong, thay bước chưa làm, rồng trở lại làm cá", () => {
  const a = idea({ steps: steps(1, 1, 0, 0), dragonAt: 0 });
  const snap = M.applyReplan(a, { summary: "Tóm tắt mới", steps: ["Bước 1", "Việc mới A", "Việc mới B"], question: "Hỏi gì?" }, NOW);
  assert.equal(snap.steps.length, 4, "bản chụp giữ lộ trình cũ để hoàn tác");
  assert.equal(snap.summary, "");
  assert.deepEqual(a.steps.map((s) => [s.text, s.done]), [["Bước 1", true], ["Bước 2", true], ["Việc mới A", false], ["Việc mới B", false]]);
  assert.equal(a.summary, "Tóm tắt mới");
  assert.equal(M.applyReplan(a, { steps: [] }, NOW), null, "không có bước mới thì giữ nguyên");
  assert.equal(a.steps.length, 4);
});

test("vạch lại lộ trình: không vượt giới hạn số bước", () => {
  const full = idea({ steps: Array.from({ length: M.LIMITS.steps }, (_, k) => ({ id: `stp${k}`, text: `Bước ${k + 1}`, done: true, doneAt: 0 })) });
  assert.equal(M.applyReplan(full, { steps: ["Thêm nữa"] }, NOW), null, "đã đủ bước và đều xong thì không thêm");
  assert.equal(full.steps.length, M.LIMITS.steps);
  const near = idea({ steps: Array.from({ length: M.LIMITS.steps - 2 }, (_, k) => ({ id: `stp${k}`, text: `Bước ${k + 1}`, done: true, doneAt: 0 })) });
  M.applyReplan(near, { steps: ["A", "B", "C", "D"] }, NOW);
  assert.equal(near.steps.length, M.LIMITS.steps, "chỉ thêm vừa đủ chỗ còn lại");
  assert.equal(M.normalizeIdea(near).steps.length, M.LIMITS.steps, "đọc lại từ bộ nhớ không mất bước nào");
});

test("Claude không đè lên tên, tóm tắt, lĩnh vực mà người dùng đã tự sửa", () => {
  const a = idea({ id: "aaa1", title: "Tên tôi đặt", summary: "Tóm tắt của tôi", cat: "suckhoe", mine: ["title", "summary", "cat"] });
  M.applyOrganize([a], "aaa1", { title: "Tên Claude đặt", summary: "Tóm tắt của Claude", category: "congnghe", tags: ["x"], links: [], steps: ["Một", "Hai"], question: "Hỏi?" }, NOW);
  assert.equal(a.title, "Tên tôi đặt");
  assert.equal(a.summary, "Tóm tắt của tôi");
  assert.equal(a.cat, "suckhoe");
  assert.deepEqual(a.tags, ["x"], "những thứ người dùng chưa đụng tới thì Claude vẫn điền");
  assert.equal(a.steps.length, 2);
  M.applyReplan(a, { summary: "Claude tóm tắt lại", steps: ["Ba"], question: "" }, NOW);
  assert.equal(a.summary, "Tóm tắt của tôi");
  const only = idea({ id: "bbb2", title: "Tên tôi đặt", mine: ["title"] });
  M.applyOrganize([only], "bbb2", { title: "Tên Claude", summary: "Claude tóm tắt", category: "hoctap", tags: [], links: [], steps: [], question: "" }, NOW);
  assert.equal(only.title, "Tên tôi đặt"); assert.equal(only.summary, "Claude tóm tắt"); assert.equal(only.cat, "hoctap");
  assert.deepEqual(M.normalizeIdea({ ...only, mine: ["title", "la", "title", 5] }).mine, ["title"], "đọc từ file: chỉ giữ tên ô hợp lệ");
});

test("làm sạch dữ liệu đọc từ file: bỏ thứ hỏng, chặn độ dài, giữ thứ dùng được", () => {
  assert.equal(M.normalizeIdea(null), null);
  assert.equal(M.normalizeIdea({ id: "!!", raw: "x" }), null);
  assert.equal(M.normalizeIdea({ id: "abc1", raw: "", title: "" }), null);
  const i = M.normalizeIdea({
    id: "abc1", raw: "x".repeat(9000), cat: "la", tags: "khong-phai-mang", steps: [{ text: "ok", done: 1 }, { text: "" }, null, { id: "dup1", text: "a" }, { id: "dup1", text: "b" }],
    links: [{ to: "abc1" }, { to: "khac1", why: 5 }], notes: [{ text: "ghi" }], ai: "la", status: "la", created: "sai", seed: -5.5, dragonAt: "x",
  }, NOW);
  assert.equal(i.raw.length, M.LIMITS.raw);
  assert.equal(i.cat, "khac");
  assert.deepEqual(i.tags, []);
  assert.equal(i.steps.length, 3);
  assert.equal(new Set(i.steps.map((s) => s.id)).size, 3, "id bước không trùng nhau");
  assert.equal(i.steps[0].done, true);
  assert.deepEqual(i.links, [{ to: "khac1", why: "5" }]);
  assert.equal(i.notes.length, 1);
  assert.equal(i.ai, "none"); assert.equal(i.status, "active");
  assert.equal(i.created, NOW); assert.equal(i.dragonAt, 0);
  assert.ok(Number.isInteger(i.seed) && i.seed >= 0);
});

test("danh sách gửi Claude: bỏ ý tưởng đang xét, cá mẫu và ý tưởng đã cất; kho lớn thì chọn cái gần nghĩa", () => {
  const list = [idea({ id: "aaa1", title: "Kênh nấu ăn" }), idea({ id: "bbb2", title: "Cá mẫu", sample: true }), idea({ id: "ccc3", title: "Đã cất", status: "released" }), idea({ id: "ddd4", title: "Chạy bộ buổi sáng", tags: ["thói quen"] })];
  const lines = M.contextLines(list, { excludeId: "aaa1" });
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith("ddd4 | "));
  assert.ok(lines[0].includes("thói quen"));
  const big = Array.from({ length: 50 }, (_, k) => idea({ id: `big${k}`, title: k === 37 ? "Trồng rau thuỷ canh trên sân thượng" : `Ý tưởng số ${k}`, raw: "", summary: "" }));
  const picked = M.contextLines(big, { about: "làm vườn rau thuỷ canh", limit: 5 });
  assert.equal(picked.length, 5);
  assert.ok(picked[0].startsWith("big37 | "), "ý tưởng trùng từ khoá phải đứng đầu");
  assert.deepEqual(M.tagVocabulary([idea({ tags: ["a", "b"] }), idea({ tags: ["b"] }), idea({ tags: ["c"], sample: true })]), ["b", "a"]);
});

test("chữ thời gian và bộ sinh số có hạt giống", () => {
  const noon = new Date(2026, 10, 30, 12).getTime();
  assert.equal(M.agoText(noon - 3600_000, noon), "hôm nay");
  assert.equal(M.agoText(noon - M.DAY, noon), "hôm qua");
  assert.equal(M.agoText(noon - 3 * M.DAY, noon), "3 ngày trước");
  assert.equal(M.agoText(noon - 15 * M.DAY, noon), "2 tuần trước");
  assert.equal(M.agoText(noon - 70 * M.DAY, noon), "2 tháng trước");
  const a = M.rng(42), b = M.rng(42);
  const xs = [a(), a(), a()], ys = [b(), b(), b()];
  assert.deepEqual(xs, ys);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});
