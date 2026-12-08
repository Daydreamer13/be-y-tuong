// model.js — logic thuần của Bể Ý Tưởng: không đụng tới trang, bộ nhớ máy hay mạng (nên chạy được trong Node để kiểm thử).
//
// Trên màn hình, một ý tưởng là một tuyến tàu, mỗi bước là một ga. Trong mã, các giai đoạn vẫn mang tên cũ từ thời app còn là bể cá:
//   egg (mới ghi, chưa có ga) → fry (đã có các ga, chưa khởi hành) → young (đã qua ga đầu) → adult (quá nửa tuyến) → dragon (đã thông tuyến).

/** Lĩnh vực = khu trên bản đồ. `hint` là lời tả ngắn gửi cho Claude để chọn cho đúng. */
export const CATS = [
  { id: "kinhdoanh", name: "Kinh doanh", hint: "sản phẩm, dịch vụ, khách hàng, bán hàng, mô hình kiếm tiền" },
  { id: "congviec", name: "Công việc", hint: "việc đang làm, dự án của công ty, quy trình, đội nhóm" },
  { id: "sangtao", name: "Sáng tạo", hint: "nội dung, video, bài viết, kịch bản, thiết kế, nghệ thuật" },
  { id: "congnghe", name: "Công nghệ", hint: "app, phần mềm, công cụ, tự động hoá, AI" },
  { id: "hoctap", name: "Học tập", hint: "điều muốn học, kỹ năng, sách, khoá học, nghiên cứu" },
  { id: "suckhoe", name: "Sức khoẻ", hint: "thể chất, tinh thần, thói quen, thể thao, ăn uống" },
  { id: "giadinh", name: "Gia đình & cuộc sống", hint: "gia đình, nhà cửa, bạn bè, du lịch, trải nghiệm" },
  { id: "taichinh", name: "Tài chính", hint: "đầu tư, tiết kiệm, thu chi, tài sản" },
  { id: "khac", name: "Khác", hint: "không thuộc nhóm nào ở trên" },
];
const CAT_IDS = new Set(CATS.map((c) => c.id));
export const catName = (id) => (CATS.find((c) => c.id === id) || CATS[CATS.length - 1]).name;

export const STAGES = [
  { id: "egg", name: "Chưa vạch tuyến", desc: "Mới ghi lại" },
  { id: "fry", name: "Chưa khởi hành", desc: "Đã có các ga" },
  { id: "young", name: "Đang chạy", desc: "Đã qua ga đầu" },
  { id: "adult", name: "Quá nửa tuyến", desc: "Đã qua nửa số ga" },
  { id: "dragon", name: "Đã thông tuyến", desc: "Mọi ga đều đã qua" },
];
export const stageInfo = (id) => STAGES.find((s) => s.id === id) || STAGES[0];

export const DAY = 86_400_000;
/** Bao nhiêu ngày không đụng tới thì tàu chậm lại, rồi nằm ga (tuyến ngả xám). */
export const DROWSY_DAYS = 7;
export const SLEEP_DAYS = 14;

export const LIMITS = { raw: 4000, title: 90, summary: 500, question: 300, step: 180, steps: 12, tag: 24, tags: 5, note: 2000, notes: 200, why: 160, links: 12 };

/** Những ô mà một khi người dùng đã tự sửa thì Claude không được ghi đè. */
export const OWNABLE = ["title", "summary", "cat"];

let idCounter = 0;
export function newId(prefix = "i") {
  idCounter = (idCounter + 1) % 1296;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36).padStart(2, "0")}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
}

const str = (v, max) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/\u0000/g, "").trim().slice(0, max);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Tên tạm cho ý tưởng chưa được Claude đặt tên: câu đầu của lời gốc, cắt gọn. */
export function draftTitle(raw) {
  // (Không dùng cú pháp "nhìn lùi" của biểu thức chính quy: iPhone Safari trước 16.4 không đọc được.)
  const line = str(raw, LIMITS.raw).split("\n")[0];
  const stop = line.search(/[.!?…]\s/);
  const first = (stop > 8 ? line.slice(0, stop) : line).trim().replace(/[.!…,;:]+$/, "");
  if (first.length <= 56) return first || "Ý tưởng chưa đặt tên";
  const cut = first.slice(0, 56);
  const sp = cut.lastIndexOf(" ");
  return (sp > 24 ? cut.slice(0, sp) : cut) + "…";
}

/** Tạo một ý tưởng mới từ lời người dùng vừa nói. Luôn là quả trứng. */
export function makeIdea(raw, now = Date.now()) {
  const text = str(raw, LIMITS.raw);
  return {
    id: newId("i"), raw: text, title: draftTitle(text), summary: "", cat: "khac", tags: [], steps: [], links: [], notes: [], question: "",
    ai: "none", aiErr: "", aiTries: 0, mine: [], status: "active", created: now, touched: now, dragonAt: 0, seed: Math.floor(Math.random() * 1e9), sample: false,
  };
}

/** Làm sạch một ý tưởng đọc từ bộ nhớ máy hoặc file sao lưu. Trả về null nếu không dùng được. */
export function normalizeIdea(o, now = Date.now()) {
  if (!o || typeof o !== "object") return null;
  const id = str(o.id, 40);
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) return null;
  const raw = str(o.raw, LIMITS.raw);
  if (!raw && !str(o.title, LIMITS.title)) return null;
  const title = str(o.title, LIMITS.title) || draftTitle(raw);
  const seen = new Set();
  const uid = (v, p) => { let s = str(v, 40); if (!/^[A-Za-z0-9_-]{3,40}$/.test(s) || seen.has(s)) s = newId(p); seen.add(s); return s; };
  const created = num(o.created, now);
  return {
    id, raw, title,
    summary: str(o.summary, LIMITS.summary),
    cat: CAT_IDS.has(o.cat) ? o.cat : "khac",
    tags: cleanTags(o.tags),
    steps: (Array.isArray(o.steps) ? o.steps : []).map((s) => ({ id: uid(s && s.id, "s"), text: str(s && s.text, LIMITS.step), done: !!(s && s.done), doneAt: num(s && s.doneAt, 0) }))
      .filter((s) => s.text).slice(0, LIMITS.steps),
    links: (Array.isArray(o.links) ? o.links : []).map((l) => ({ to: str(l && l.to, 40), why: str(l && l.why, LIMITS.why) })).filter((l) => l.to && l.to !== id).slice(0, LIMITS.links),
    notes: (Array.isArray(o.notes) ? o.notes : []).map((n) => ({ id: uid(n && n.id, "n"), text: str(n && n.text, LIMITS.note), at: num(n && n.at, created) }))
      .filter((n) => n.text).slice(0, LIMITS.notes),
    question: str(o.question, LIMITS.question),
    ai: ["none", "pending", "done", "error"].includes(o.ai) ? o.ai : "none",
    aiErr: str(o.aiErr, 40),
    aiTries: Math.max(0, Math.min(99, Math.floor(num(o.aiTries, 0)))),
    mine: [...new Set((Array.isArray(o.mine) ? o.mine : []).filter((f) => OWNABLE.includes(f)))],
    status: o.status === "released" ? "released" : "active",
    created, touched: num(o.touched, created), dragonAt: num(o.dragonAt, 0),
    seed: Math.abs(Math.floor(num(o.seed, Math.random() * 1e9))) % 1e9,
    sample: !!o.sample,
  };
}

export function cleanTags(list) {
  const out = [];
  for (const t of Array.isArray(list) ? list : []) {
    const s = str(t, LIMITS.tag).toLowerCase().replace(/^#+/, "").replace(/\s+/g, " ");
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= LIMITS.tags) break;
  }
  return out;
}

/** Sửa các mối nối: bỏ mối trỏ tới ý tưởng không còn, bỏ mối trùng, và bảo đảm đã nối thì nối cả hai chiều. Sửa thẳng vào mảng. */
export function repairLinks(ideas) {
  const byId = new Map(ideas.map((i) => [i.id, i]));
  for (const a of ideas) {
    const seen = new Set();
    a.links = a.links.filter((l) => byId.has(l.to) && l.to !== a.id && !seen.has(l.to) && seen.add(l.to));
  }
  for (const a of ideas) {
    for (const l of a.links) {
      const b = byId.get(l.to);
      if (!b.links.some((x) => x.to === a.id)) b.links.push({ to: a.id, why: l.why });
    }
  }
  return ideas;
}

/* ------------------------------ Lớn tới đâu ------------------------------ */

export function progress(idea) {
  const total = idea.steps.length;
  const done = idea.steps.reduce((n, s) => n + (s.done ? 1 : 0), 0);
  return { total, done, ratio: total ? done / total : 0 };
}

export function stageOf(idea) {
  if (idea.dragonAt) return "dragon";
  const { total, done, ratio } = progress(idea);
  if (!total) return "egg";
  if (!done) return "fry";
  return ratio < 0.5 ? "young" : "adult";
}

/** Mọi bước đã xong nhưng chưa cho hoá rồng. */
export function isReady(idea) {
  const p = progress(idea);
  return !idea.dragonAt && p.total > 0 && p.done === p.total;
}

export const restDays = (idea, now = Date.now()) => Math.max(0, Math.floor((now - idea.touched) / DAY));

/** 0 = tỉnh táo, 1 = lờ đờ (lâu chưa đụng tới), 2 = ngủ. Trứng và rồng không ngủ. */
export function sleepLevel(idea, now = Date.now()) {
  const st = stageOf(idea);
  if (st === "egg" || st === "dragon") return 0;
  const d = restDays(idea, now);
  return d >= SLEEP_DAYS ? 2 : d >= DROWSY_DAYS ? 1 : 0;
}

export const nextStep = (idea) => idea.steps.find((s) => !s.done) || null;

export function stats(ideas, now = Date.now()) {
  const by = { egg: 0, fry: 0, young: 0, adult: 0, dragon: 0 };
  let sleeping = 0, ready = 0, stepsDone = 0, stepsTotal = 0, active = 0;
  for (const i of ideas) {
    if (i.status !== "active") continue;
    active++;
    by[stageOf(i)]++;
    if (sleepLevel(i, now) === 2) sleeping++;
    if (isReady(i)) ready++;
    const p = progress(i);
    stepsDone += p.done; stepsTotal += p.total;
  }
  return { active, by, sleeping, ready, stepsDone, stepsTotal, released: ideas.length - active };
}

/* ------------------------------ Tìm kiếm ------------------------------ */

/** Bỏ dấu tiếng Việt, về chữ thường: "Ý tưởng" → "y tuong". */
export function fold(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function matches(idea, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([idea.title, idea.summary, idea.raw, idea.tags.join(" "), catName(idea.cat), idea.steps.map((s) => s.text).join(" "), idea.notes.map((n) => n.text).join(" ")].join(" \n "));
  return words.every((w) => hay.includes(w));
}

/* ------------------------------ Soạn dữ liệu gửi Claude ------------------------------ */

const STOP = new Set("la va cua cho co cac mot nhung duoc trong khi voi de thi ma nay do minh toi ban se da dang can lam nen neu nhu ve tu len ra vao hay hoac rat qua cung con them moi nguoi viec cai nao gi".split(" "));
const keywords = (s) => new Set(fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)));

function stageLabel(idea) {
  const p = progress(idea);
  const st = stageOf(idea);
  if (st === "dragon") return "đã hoàn thành";
  if (st === "egg") return "mới ghi";
  return `đã làm ${p.done}/${p.total} bước`;
}

/**
 * Danh sách các ý tưởng đang có, viết gọn từng dòng để Claude tìm mối liên quan.
 * Kho lớn quá `limit` thì chọn những ý tưởng gần nghĩa nhất với lời mới (trùng từ khoá) rồi tới những ý tưởng mới đụng tới gần đây.
 */
export function contextLines(ideas, { excludeId = "", about = "", limit = 120 } = {}) {
  let pool = ideas.filter((i) => i.id !== excludeId && i.status === "active" && !i.sample);
  if (pool.length > limit) {
    const kw = keywords(about);
    const score = (i) => { let n = 0; for (const w of keywords(`${i.title} ${i.summary} ${i.tags.join(" ")}`)) if (kw.has(w)) n++; return n; };
    pool = pool.map((i) => ({ i, s: score(i) })).sort((a, b) => b.s - a.s || b.i.touched - a.i.touched).slice(0, limit).map((x) => x.i);
  }
  return pool.map((i) => `${i.id} | ${catName(i.cat)} | ${oneLine(i.title, 90)} — ${oneLine(i.summary || i.raw, 200)} | ${stageLabel(i)}${i.tags.length ? ` | ${i.tags.join(", ")}` : ""}`);
}

const oneLine = (s, max) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

/** Các nhãn đang dùng nhiều nhất, để Claude dùng lại thay vì đặt nhãn mới na ná. */
export function tagVocabulary(ideas, max = 40) {
  const n = new Map();
  for (const i of ideas) if (i.status === "active" && !i.sample) for (const t of i.tags) n.set(t, (n.get(t) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map((e) => e[0]);
}

/**
 * Ghi kết quả Claude sắp xếp vào ý tưởng. Mọi thứ Claude trả về đều được kiểm lại: lĩnh vực phải có thật, mối nối phải trỏ tới
 * ý tưởng đang có, độ dài bị chặn. Lộ trình chỉ được điền khi ý tưởng chưa có bước nào (không đè lên bước người dùng tự viết).
 * Sửa thẳng vào `ideas`. Trả về danh sách id được nối thêm.
 */
export function applyOrganize(ideas, id, res, now = Date.now()) {
  const idea = ideas.find((i) => i.id === id);
  if (!idea || !res || typeof res !== "object") return [];
  // Tên, tóm tắt, lĩnh vực mà người dùng đã tự sửa (ghi trong `mine`) thì giữ nguyên.
  const mine = idea.mine || [];
  const title = str(res.title, LIMITS.title).replace(/[.。]+$/, "");
  if (title && !mine.includes("title")) idea.title = title;
  const summary = str(res.summary, LIMITS.summary);
  if (summary && !mine.includes("summary")) idea.summary = summary;
  if (CAT_IDS.has(res.category) && !mine.includes("cat")) idea.cat = res.category;
  const tags = cleanTags(res.tags);
  if (tags.length) idea.tags = tags.slice(0, 4);
  idea.question = str(res.question, LIMITS.question);
  if (!idea.steps.length) {
    idea.steps = (Array.isArray(res.steps) ? res.steps : []).map((t) => str(typeof t === "string" ? t : t && t.text, LIMITS.step)).filter(Boolean).slice(0, 7)
      .map((text) => ({ id: newId("s"), text, done: false, doneAt: 0 }));
  }
  const added = [];
  for (const l of Array.isArray(res.links) ? res.links : []) {
    const to = str(l && l.id, 40);
    const other = ideas.find((i) => i.id === to);
    if (!other || other.id === id || other.status !== "active" || added.includes(to) || added.length >= 3) continue;
    if (linkIdeas(ideas, id, to, str(l.why, LIMITS.why))) added.push(to);
  }
  idea.ai = "done"; idea.aiErr = "";
  idea.touched = now;
  return added;
}

/** Nối hai ý tưởng (cả hai chiều). Trả về false nếu không nối được hoặc đã nối rồi. */
export function linkIdeas(ideas, a, b, why = "") {
  const A = ideas.find((i) => i.id === a), B = ideas.find((i) => i.id === b);
  if (!A || !B || a === b) return false;
  const had = A.links.some((l) => l.to === b);
  if (!had) { if (A.links.length >= LIMITS.links || B.links.length >= LIMITS.links) return false; A.links.push({ to: b, why }); }
  if (!B.links.some((l) => l.to === a)) B.links.push({ to: a, why });
  return !had;
}

export function unlinkIdeas(ideas, a, b) {
  for (const i of ideas) {
    if (i.id === a) i.links = i.links.filter((l) => l.to !== b);
    if (i.id === b) i.links = i.links.filter((l) => l.to !== a);
  }
}

/**
 * Ghi lộ trình Claude vạch lại: giữ nguyên các bước đã xong, thay các bước chưa làm bằng danh sách mới.
 * Trả về bản chụp trước khi sửa { steps, summary, question, dragonAt } (để hoàn tác), hoặc null nếu không có gì để thay.
 */
export function applyReplan(idea, res, now = Date.now()) {
  const before = { steps: idea.steps.map((s) => ({ ...s })), summary: idea.summary, question: idea.question, dragonAt: idea.dragonAt };
  const done = idea.steps.filter((s) => s.done);
  const room = LIMITS.steps - done.length; // lộ trình đã đầy các bước xong thì không nhét thêm được
  const fresh = room <= 0 ? [] : (Array.isArray(res && res.steps) ? res.steps : []).map((t) => str(typeof t === "string" ? t : t && t.text, LIMITS.step)).filter(Boolean)
    .filter((t) => !done.some((d) => fold(d.text) === fold(t))).slice(0, room);
  if (!fresh.length) return null;
  idea.steps = [...done, ...fresh.map((text) => ({ id: newId("s"), text, done: false, doneAt: 0 }))];
  const summary = str(res.summary, LIMITS.summary);
  if (summary && !(idea.mine || []).includes("summary")) idea.summary = summary;
  const question = str(res.question, LIMITS.question);
  if (question) idea.question = question;
  idea.dragonAt = 0;
  idea.touched = now;
  return before;
}

/** Bản mô tả đầy đủ một ý tưởng, gửi Claude khi nhờ vạch lại lộ trình. */
export function ideaBrief(idea) {
  const lines = [`Tiêu đề: ${idea.title}`, `Lĩnh vực: ${catName(idea.cat)}`, `Lời gốc của người dùng: «${idea.raw}»`];
  if (idea.summary) lines.push(`Tóm tắt hiện tại: ${idea.summary}`);
  const done = idea.steps.filter((s) => s.done), todo = idea.steps.filter((s) => !s.done);
  if (done.length) lines.push("Các bước ĐÃ XONG (giữ nguyên, không lặp lại):", ...done.map((s) => `- ${s.text}`));
  if (todo.length) lines.push("Các bước CHƯA LÀM trong lộ trình cũ (sẽ được thay):", ...todo.map((s) => `- ${s.text}`));
  if (idea.notes.length) lines.push("Ghi chú người dùng bổ sung sau này (mới nhất ở trên):", ...idea.notes.slice(0, 12).map((n) => `- ${oneLine(n.text, 400)}`));
  return lines.join("\n");
}

/* ------------------------------ Chữ hiển thị ------------------------------ */

export function agoText(at, now = Date.now()) {
  const d = Math.floor((startOfDay(now) - startOfDay(at)) / DAY);
  if (d <= 0) return "hôm nay";
  if (d === 1) return "hôm qua";
  if (d < 7) return `${d} ngày trước`;
  if (d < 35) return `${Math.floor(d / 7)} tuần trước`;
  if (d < 365) return `${Math.floor(d / 30)} tháng trước`;
  return `${Math.floor(d / 365)} năm trước`;
}
function startOfDay(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }

/** Bộ sinh số ngẫu nhiên có hạt giống: cùng một con cá thì hoa văn lúc nào cũng giống nhau. */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
