// Kiểm thử kho dữ liệu (js/store.js) và hàng đợi ấp trứng (js/hatch.js) với một bộ nhớ máy giả và một Claude giả.
import test from "node:test";
import assert from "node:assert/strict";

// Bộ nhớ máy giả: phải có trước khi nạp store.js.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
const store = await import("../js/store.js");
const hatch = await import("../js/hatch.js");
const M = await import("../js/model.js");

const saved = () => JSON.parse(mem.get("byt:v1"));
const savedIdea = (id) => saved().ideas.find((i) => i.id === id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fresh() { store.wipe(); mem.delete("byt:key"); mem.delete("byt:hatching"); delete globalThis.__bytMockAi; }
function withSteps(n = 2) { const i = store.addIdea("Ý tưởng thử"); for (let k = 0; k < n; k++) store.addStep(i.id, `Bước ${k + 1}`); return store.get(i.id); }

test("thả ý tưởng là được ghi ngay vào bộ nhớ máy", () => {
  fresh();
  const i = store.addIdea("Làm sổ tay công thức nấu ăn của mẹ");
  assert.equal(savedIdea(i.id).raw, "Làm sổ tay công thức nấu ăn của mẹ");
});

test("đánh dấu rồi BỎ đánh dấu một bước: cả hai đều có hiệu lực, được ghi lại và báo cho giao diện", () => {
  fresh();
  const i = withSteps(2), s = i.steps[0].id;
  const events = [];
  const off = store.subscribe((ev) => events.push(ev));
  assert.equal(store.toggleStep(i.id, s), true);
  assert.equal(savedIdea(i.id).steps[0].done, true);
  assert.equal(M.stageOf(store.get(i.id)), "adult");
  assert.equal(store.toggleStep(i.id, s), false, "bỏ đánh dấu trả về false (trạng thái mới), không phải 'không làm gì'");
  assert.equal(store.get(i.id).steps[0].done, false);
  assert.equal(savedIdea(i.id).steps[0].done, false, "thao tác bỏ đánh dấu phải được ghi lại");
  assert.equal(M.stageOf(store.get(i.id)), "fry");
  assert.deepEqual(events.map((e) => e.type), ["steps", "steps"]);
  assert.equal(store.toggleStep(i.id, "khong-co"), null);
  assert.equal(events.length, 2, "bước không tồn tại thì không phát sự kiện");
  off();
});

test("rồng trở lại làm cá khi bỏ đánh dấu hoặc thêm bước", () => {
  fresh();
  const i = withSteps(2);
  for (const s of i.steps) store.toggleStep(i.id, s.id);
  assert.equal(store.makeDragon(i.id), true);
  assert.equal(M.stageOf(store.get(i.id)), "dragon");
  store.toggleStep(i.id, i.steps[1].id);
  assert.equal(store.get(i.id).dragonAt, 0);
  assert.equal(M.stageOf(store.get(i.id)), "adult");
  store.toggleStep(i.id, i.steps[1].id); store.makeDragon(i.id);
  store.addStep(i.id, "Còn việc nữa");
  assert.equal(M.stageOf(store.get(i.id)), "adult");
  assert.equal(store.makeDragon(i.id), false, "chưa xong hết thì không hoá rồng được");
});

test("sửa tay tên, tóm tắt, lĩnh vực thì được đánh dấu là của người dùng; xoá trắng tên thì trả quyền đặt tên cho Claude", () => {
  fresh();
  const i = store.addIdea("mở lớp dạy bơi cho người lớn");
  store.edit(i.id, { title: "Lớp bơi người lớn" });
  store.edit(i.id, { cat: "suckhoe" });
  assert.deepEqual(store.get(i.id).mine.sort(), ["cat", "title"]);
  store.applyOrganize(i.id, { title: "Tên Claude", summary: "Tóm tắt Claude", category: "kinhdoanh", tags: [], links: [], steps: ["A"], question: "" });
  assert.equal(store.get(i.id).title, "Lớp bơi người lớn");
  assert.equal(store.get(i.id).cat, "suckhoe");
  assert.equal(store.get(i.id).summary, "Tóm tắt Claude");
  store.edit(i.id, { title: "Lớp bơi người lớn" });
  assert.equal(store.get(i.id).mine.includes("title"), true, "ghi lại y nguyên thì không đổi gì");
  store.edit(i.id, { title: "   " });
  assert.equal(store.get(i.id).mine.includes("title"), false);
  assert.equal(savedIdea(i.id).mine.includes("cat"), true, "dấu 'của người dùng' được lưu lại");
});

test("vạch lại rồi hoàn tác: trả lại cả lộ trình, tóm tắt và câu hỏi", () => {
  fresh();
  const i = withSteps(3);
  store.toggleStep(i.id, i.steps[0].id);
  store.applyOrganize(i.id, { title: "T", summary: "Tóm tắt cũ", category: "khac", tags: [], links: [], steps: [], question: "Câu hỏi cũ" });
  const snap = store.applyReplan(i.id, { summary: "Tóm tắt mới", steps: ["Mới 1", "Mới 2"], question: "Câu hỏi mới" });
  assert.deepEqual(store.get(i.id).steps.map((s) => s.text), ["Bước 1", "Mới 1", "Mới 2"]);
  assert.equal(store.get(i.id).summary, "Tóm tắt mới");
  store.undoReplan(i.id, snap);
  assert.deepEqual(store.get(i.id).steps.map((s) => [s.text, s.done]), [["Bước 1", true], ["Bước 2", false], ["Bước 3", false]]);
  assert.equal(store.get(i.id).summary, "Tóm tắt cũ");
  assert.equal(store.get(i.id).question, "Câu hỏi cũ");
});

test("file sao lưu không chứa cá mẫu hay khoá; nhập lại thì khớp, nhập lần hai thì bỏ qua", () => {
  fresh();
  mem.set("byt:key", "khoa-bi-mat");
  const a = withSteps(2), b = store.addIdea("Ý tưởng thứ hai");
  store.link(a.id, b.id, "liên quan");
  store.addMany([{ id: "smp-x", raw: "cá mẫu", title: "Cá mẫu", sample: true }]);
  const text = store.exportText();
  assert.ok(!text.includes("khoa-bi-mat"));
  assert.ok(!text.includes("smp-x"));
  const before = JSON.stringify(store.all().filter((i) => !i.sample));
  store.wipe();
  assert.deepEqual(store.importText(text), { added: 2, skipped: 0 });
  assert.equal(JSON.stringify(store.all()), before);
  assert.deepEqual(store.importText(text), { added: 0, skipped: 2 });
  assert.equal(store.importText("không phải json"), null);
  assert.equal(store.importText('{"ideas": 5}'), null);
});

test("thả về biển lúc đang chờ ấp: không còn kẹt 'đang ấp' khi đón về", () => {
  fresh();
  const i = store.addIdea("Ý tưởng sẽ bị cất");
  store.setAi(i.id, "pending");
  store.release(i.id);
  assert.equal(store.get(i.id).ai, "none");
  store.restore(i.id);
  assert.equal(store.get(i.id).ai, "none");
  assert.equal(hatch.needsHatch(store.get(i.id)), true, "đón về thì lại nằm trong danh sách trứng chờ ấp");
});

test("ấp trứng: gọi Claude từng quả một, nối ý tưởng liên quan, không gọi khi chưa có khoá", async () => {
  fresh();
  const calls = [];
  globalThis.__bytMockAi = async (kind, p) => {
    calls.push(p.raw);
    await sleep(15);
    const first = (p.lines[0] || "").split(" | ")[0];
    return { title: "Tên " + calls.length, summary: "S", category: "hoctap", tags: ["thử"], links: first ? [{ id: first, why: "liên quan" }] : [], steps: ["A", "B"], question: "?" };
  };
  const a = store.addIdea("Ý tưởng A"), b = store.addIdea("Ý tưởng B");
  assert.equal(hatch.hatchAll(), 0, "chưa có khoá thì không ấp");
  mem.set("byt:key", "khoa-thu");
  assert.equal(hatch.hatchAll(), 2);
  assert.equal(store.get(a.id).ai, "pending");
  await sleep(120);
  assert.equal(calls.length, 2);
  assert.deepEqual([store.get(a.id).ai, store.get(b.id).ai], ["done", "done"]);
  assert.equal(M.stageOf(store.get(a.id)), "fry");
  assert.equal(store.get(b.id).links[0].to, a.id);
  assert.equal(store.get(a.id).links[0].to, b.id);
  assert.equal(mem.has("byt:hatching"), false, "ấp xong thì tắt nhịp tim");
});

test("ấp trứng: khoá sai thì dừng cả hàng đợi; kết quả hỏng chỉ tự thử lại có giới hạn", async () => {
  fresh();
  mem.set("byt:key", "khoa-thu");
  let n = 0;
  globalThis.__bytMockAi = async (kind, p) => { n++; throw new p.AiError("bad_key"); };
  const a = store.addIdea("A"), b = store.addIdea("B"), c = store.addIdea("C");
  for (const i of [a, b, c]) hatch.enqueue(i.id);
  await sleep(40);
  assert.equal(n, 1, "khoá sai: chỉ một lần gọi, các quả còn lại không gọi nữa");
  assert.deepEqual([a, b, c].map((i) => [store.get(i.id).ai, store.get(i.id).aiErr]), [["error", "bad_key"], ["error", "bad_key"], ["error", "bad_key"]]);

  // Thả về biển lúc đang xếp hàng: bị bỏ qua, không kẹt "đang ấp".
  fresh(); mem.set("byt:key", "khoa-thu");
  const seen = [];
  globalThis.__bytMockAi = async (kind, p) => { seen.push(p.raw); await sleep(20); return { title: "T", summary: "", category: "khac", tags: [], links: [], steps: ["A"], question: "" }; };
  const x = store.addIdea("X"), y = store.addIdea("Y");
  hatch.enqueue(x.id); hatch.enqueue(y.id);
  store.release(y.id);
  await sleep(80);
  assert.deepEqual(seen, ["X"], "ý tưởng đã cất không được gửi cho Claude");
  assert.equal(store.get(y.id).ai, "none");
});

test("ấp trứng: ý tưởng do người dùng đã tự viết lộ trình hoặc cá mẫu thì không cần ấp", () => {
  fresh();
  const i = withSteps(1);
  assert.equal(hatch.needsHatch(store.get(i.id)), false);
  store.addMany([{ id: "smp-y", raw: "cá mẫu chưa có lộ trình", sample: true }]);
  assert.equal(hatch.needsHatch(store.get("smp-y")), false);
});
