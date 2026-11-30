// store.js — kho dữ liệu của app: giữ mọi ý tưởng trong bộ nhớ máy (localStorage) và báo cho giao diện mỗi khi có thay đổi.
// Khoá Claude nằm ở một ô riêng, không bao giờ đi theo file sao lưu.

import * as M from "./model.js";

// Mọi tên ô nhớ đều có tiền tố riêng: các app cùng tên miền (GitHub Pages) dùng chung kho localStorage.
const K_STATE = "byt:v1";
const K_KEY = "byt:key";
const K_DRAFT = "byt:draft";

const DEFAULT_SETTINGS = { model: "claude-opus-5-5", labels: "auto", calm: false };

let state = { v: 1, ideas: [], settings: { ...DEFAULT_SETTINGS }, meta: { lastBackup: 0, insight: null, created: Date.now() } };
const listeners = new Set();
let saveTimer = 0;
let saveFailed = false;

/* ------------------------------ Đọc / ghi ------------------------------ */

function parseState(text) {
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== "object" || !Array.isArray(o.ideas)) return null;
  const seen = new Set();
  const ideas = [];
  for (const raw of o.ideas) {
    const i = M.normalizeIdea(raw);
    if (i && !seen.has(i.id)) { seen.add(i.id); ideas.push(i); }
  }
  M.repairLinks(ideas);
  const s = o.settings && typeof o.settings === "object" ? o.settings : {};
  const m = o.meta && typeof o.meta === "object" ? o.meta : {};
  return {
    v: 1, ideas,
    settings: {
      model: typeof s.model === "string" ? s.model.slice(0, 60) : DEFAULT_SETTINGS.model,
      labels: ["auto", "on", "off"].includes(s.labels) ? s.labels : "auto",
      calm: !!s.calm,
    },
    meta: { lastBackup: Number(m.lastBackup) || 0, insight: cleanInsight(m.insight), created: Number(m.created) || Date.now() },
  };
}

function cleanInsight(x) {
  if (!x || typeof x !== "object") return null;
  const s = (v, n) => String(v ?? "").trim().slice(0, n);
  return {
    at: Number(x.at) || 0,
    pattern: s(x.pattern, 600),
    focus: x.focus && typeof x.focus === "object" ? { id: s(x.focus.id, 40), why: s(x.focus.why, 300) } : null,
    combos: (Array.isArray(x.combos) ? x.combos : []).slice(0, 3).map((c) => ({
      a: s(c && c.a, 40), b: s(c && c.b, 40), idea: s(c && c.idea, 400), why: s(c && c.why, 300), used: !!(c && c.used),
    })).filter((c) => c.idea),
  };
}

export function load() {
  let text = null;
  try { text = localStorage.getItem(K_STATE); } catch {}
  const parsed = text ? parseState(text) : null;
  if (parsed) state = parsed;
  askPersist();
  return state;
}

function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0;
  try { localStorage.setItem(K_STATE, JSON.stringify(state)); saveFailed = false; }
  catch { if (!saveFailed) { saveFailed = true; emit({ type: "save-failed" }); } }
}
function saveSoon() { if (!saveTimer) saveTimer = setTimeout(saveNow, 250); }
export const flush = () => { if (saveTimer) saveNow(); };

if (typeof window !== "undefined") {
  // Ghi ngay khi app bị đưa xuống nền hoặc đóng: điện thoại có thể tắt app bất cứ lúc nào.
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  // Một cửa sổ khác của app vừa ghi: đọc lại để hai bên không đè nhau.
  window.addEventListener("storage", (e) => {
    if (e.key !== K_STATE || !e.newValue) return;
    const parsed = parseState(e.newValue);
    // Bản của cửa sổ kia mới hơn: bỏ lượt ghi đang hẹn của cửa sổ này để khỏi đè lên nó.
    if (parsed) { clearTimeout(saveTimer); saveTimer = 0; state = parsed; emit({ type: "reload" }); }
  });
}

/** Xin trình duyệt đừng tự dọn dữ liệu của app khi máy đầy. Mỗi lần mở app xin tối đa một lần, và chỉ khi chưa được cho. */
let persistAsked = false;
function askPersist() {
  if (persistAsked || !state.ideas.some((i) => !i.sample)) return;
  persistAsked = true;
  try {
    const st = typeof navigator !== "undefined" && navigator.storage;
    if (!st || !st.persist) return;
    (st.persisted ? st.persisted() : Promise.resolve(false)).then((ok) => (ok ? ok : st.persist())).catch(() => {});
  } catch {}
}

/* ------------------------------ Lắng nghe ------------------------------ */

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(ev) { for (const fn of [...listeners]) { try { fn(ev); } catch (e) { console.error(e); } } }
/**
 * Ghi rồi báo cho giao diện. Thao tác của người dùng thì ghi ngay (không để lỡ khi app bị tắt, và không để một cửa sổ khác
 * của app ghi đè lên trong lúc chờ); việc vặt như đổi trạng thái ấp thì gom lại ghi sau.
 */
function changed(ev, urgent = true) { if (urgent) saveNow(); else saveSoon(); emit(ev); }

/* ------------------------------ Xem ------------------------------ */

export const all = () => state.ideas;
export const active = () => state.ideas.filter((i) => i.status === "active");
export const released = () => state.ideas.filter((i) => i.status === "released");
export const get = (id) => state.ideas.find((i) => i.id === id) || null;
export const settings = () => state.settings;
export const meta = () => state.meta;

/* ------------------------------ Khoá Claude và bản nháp ------------------------------ */

export function apiKey() { try { return localStorage.getItem(K_KEY) || ""; } catch { return ""; } }
export function setApiKey(key) {
  try { if (key) localStorage.setItem(K_KEY, key); else localStorage.removeItem(K_KEY); } catch {}
  emit({ type: "key" });
}
export function draft() { try { return localStorage.getItem(K_DRAFT) || ""; } catch { return ""; } }
export function setDraft(text) { try { if (text) localStorage.setItem(K_DRAFT, text); else localStorage.removeItem(K_DRAFT); } catch {} }

/* ------------------------------ Thay đổi ------------------------------ */

export function addIdea(raw, extra = {}) {
  const idea = { ...M.makeIdea(raw), ...extra };
  state.ideas.push(idea);
  changed({ type: "add", id: idea.id });
  askPersist();
  return idea;
}

/** Sửa các ô chữ của một ý tưởng (tiêu đề, tóm tắt, lĩnh vực, nhãn). Ô nào người dùng tự sửa thì đánh dấu là "của mình": Claude không đè lên nữa. */
export function edit(id, patch) {
  const i = get(id); if (!i) return;
  const L = M.LIMITS;
  const own = (field, yes) => { i.mine = (i.mine || []).filter((f) => f !== field); if (yes) i.mine.push(field); };
  if (typeof patch.title === "string") {
    const t = patch.title.trim().slice(0, L.title);
    if (t !== i.title) { i.title = t || M.draftTitle(i.raw); own("title", !!t); }
  }
  if (typeof patch.summary === "string") {
    const s = patch.summary.trim().slice(0, L.summary);
    if (s !== i.summary) { i.summary = s; own("summary", !!s); }
  }
  if (typeof patch.raw === "string" && patch.raw.trim()) i.raw = patch.raw.trim().slice(0, L.raw);
  if (typeof patch.cat === "string" && M.CATS.some((c) => c.id === patch.cat) && patch.cat !== i.cat) { i.cat = patch.cat; own("cat", true); }
  if (Array.isArray(patch.tags)) i.tags = M.cleanTags(patch.tags);
  changed({ type: "edit", id });
}

/** Dấu hiệu "không có gì thay đổi" mà hàm con trả về cho withStage. (Không dùng false: false còn là kết quả thật của việc bỏ đánh dấu một bước.) */
const NOOP = Symbol("noop");

/** Chạy một thay đổi lên lộ trình rồi báo cho bể biết con cá vừa lớn lên (hay nhỏ lại). */
function withStage(id, fn) {
  const i = get(id); if (!i) return null;
  const before = M.stageOf(i), wasReady = M.isReady(i);
  const out = fn(i);
  if (out === NOOP) return null;
  i.touched = Date.now();
  // Thêm bước mới hoặc bỏ đánh dấu thì con rồng trở lại làm cá: ý tưởng còn việc phải làm.
  if (i.dragonAt && M.progress(i).done < M.progress(i).total) i.dragonAt = 0;
  const after = M.stageOf(i);
  changed({ type: "steps", id, before, after, grew: rank(after) > rank(before), ready: !wasReady && M.isReady(i) });
  return out;
}
const rank = (st) => M.STAGES.findIndex((s) => s.id === st);

/** Đánh dấu / bỏ đánh dấu một bước. Trả về trạng thái mới của bước (true = đã xong), hoặc null nếu không có bước đó. */
export function toggleStep(id, stepId) {
  return withStage(id, (i) => {
    const s = i.steps.find((x) => x.id === stepId); if (!s) return NOOP;
    s.done = !s.done; s.doneAt = s.done ? Date.now() : 0;
    return s.done;
  });
}
export function addStep(id, text) {
  text = String(text || "").trim().slice(0, M.LIMITS.step);
  if (!text) return null;
  return withStage(id, (i) => { if (i.steps.length >= M.LIMITS.steps) return NOOP; const s = { id: M.newId("s"), text, done: false, doneAt: 0 }; i.steps.push(s); return s; });
}
export function editStep(id, stepId, text) {
  text = String(text || "").trim().slice(0, M.LIMITS.step);
  const i = get(id); const s = i && i.steps.find((x) => x.id === stepId);
  if (!s || !text || s.text === text) return;
  s.text = text; i.touched = Date.now();
  changed({ type: "edit", id });
}
export function removeStep(id, stepId) {
  return withStage(id, (i) => { const n = i.steps.length; i.steps = i.steps.filter((x) => x.id !== stepId); return i.steps.length !== n ? true : NOOP; });
}
/** Hoàn tác một lần nhờ Claude vạch lại: trả lộ trình, tóm tắt và câu hỏi về như trước (snap là bản chụp do applyReplan trả về). */
export function undoReplan(id, snap) {
  return withStage(id, (i) => {
    i.steps = snap.steps.map((s) => ({ ...s })); i.summary = snap.summary; i.question = snap.question; i.dragonAt = snap.dragonAt || 0;
    return true;
  });
}

export function addNote(id, text) {
  const i = get(id); text = String(text || "").trim().slice(0, M.LIMITS.note);
  if (!i || !text) return;
  i.notes.unshift({ id: M.newId("n"), text, at: Date.now() });
  i.notes = i.notes.slice(0, M.LIMITS.notes);
  i.touched = Date.now();
  changed({ type: "fed", id });
}
export function removeNote(id, noteId) {
  const i = get(id); if (!i) return;
  i.notes = i.notes.filter((n) => n.id !== noteId);
  changed({ type: "edit", id });
}

export function link(a, b, why = "") {
  if (M.linkIdeas(state.ideas, a, b, why)) { changed({ type: "link", id: a, other: b }); return true; }
  return false;
}
export function unlink(a, b) { M.unlinkIdeas(state.ideas, a, b); changed({ type: "link", id: a, other: b }); }

export function makeDragon(id) {
  const i = get(id);
  if (!i || !M.isReady(i)) return false;
  i.dragonAt = Date.now(); i.touched = i.dragonAt;
  changed({ type: "dragon", id });
  return true;
}

export function release(id) {
  const i = get(id); if (!i) return;
  i.status = "released";
  // Đang xếp hàng chờ ấp mà bị cất đi thì thôi không chờ nữa (kẻo lúc đón về vẫn hiện "đang ấp" mãi).
  if (i.ai === "pending") i.ai = "none";
  changed({ type: "remove", id, released: true });
}
export function restore(id) {
  const i = get(id); if (!i) return;
  i.status = "active"; i.touched = Date.now();
  if (i.ai === "pending") i.ai = "none";
  changed({ type: "add", id, restored: true });
}
export function remove(id) {
  const n = state.ideas.length;
  state.ideas = state.ideas.filter((i) => i.id !== id);
  if (state.ideas.length === n) return;
  M.repairLinks(state.ideas);
  changed({ type: "remove", id });
}
export function removeSamples() {
  const ids = state.ideas.filter((i) => i.sample).map((i) => i.id);
  if (!ids.length) return 0;
  state.ideas = state.ideas.filter((i) => !i.sample);
  M.repairLinks(state.ideas);
  changed({ type: "reload" });
  return ids.length;
}
/** Thả sẵn một nhóm ý tưởng (cá mẫu). `list` là các ý tưởng đã dựng đủ, mối nối ghi bằng id trong chính nhóm. */
export function addMany(list) {
  for (const raw of list) { const i = M.normalizeIdea(raw); if (i && !get(i.id)) state.ideas.push(i); }
  M.repairLinks(state.ideas);
  changed({ type: "reload" });
}

/* ------------------------------ Trạng thái nhờ Claude ------------------------------ */

export function setAi(id, ai, err = "") {
  const i = get(id); if (!i) return;
  i.ai = ai; i.aiErr = err;
  // Đếm số lần ấp hỏng (không tính lần hỏng vì máy mất mạng: lần đó chưa gọi gì cả) để app không tự gọi lại mãi.
  if (ai === "error" && err !== "offline") i.aiTries = (i.aiTries || 0) + 1;
  changed({ type: "ai", id, ai }, false);
}
/** Người dùng tự bấm ấp lại: xoá bộ đếm số lần hỏng. */
export function resetTries(id) { const i = get(id); if (i) i.aiTries = 0; }

export function applyOrganize(id, res) {
  const i = get(id); if (!i) return;
  const before = M.stageOf(i);
  const linked = M.applyOrganize(state.ideas, id, res);
  i.aiTries = 0;
  changed({ type: "hatch", id, before, after: M.stageOf(i), linked });
}
/** Ghi lộ trình Claude vạch lại. Trả về bản chụp trước khi sửa (đưa cho undoReplan để hoàn tác), hoặc null nếu không có gì thay. */
export function applyReplan(id, res) {
  const i = get(id); if (!i) return null;
  const before = M.stageOf(i);
  const snap = M.applyReplan(i, res);
  if (snap) changed({ type: "steps", id, before, after: M.stageOf(i), grew: false, ready: false, replanned: true });
  return snap;
}

export function setSetting(name, value) {
  if (!(name in DEFAULT_SETTINGS)) return;
  state.settings[name] = value;
  changed({ type: "settings", name });
}
export function setInsight(insight) { state.meta.insight = cleanInsight(insight); changed({ type: "insight" }); }
export function markComboUsed(index) {
  const c = state.meta.insight && state.meta.insight.combos[index];
  if (c) { c.used = true; changed({ type: "insight" }); }
}

/* ------------------------------ Sao lưu ------------------------------ */

export function exportText() {
  state.meta.lastBackup = Date.now();
  saveNow();
  emit({ type: "settings", name: "backup" });
  return JSON.stringify({ app: "be-y-tuong", v: 1, exported: new Date().toISOString(), ideas: state.ideas.filter((i) => !i.sample), settings: state.settings }, null, 1);
}

/**
 * Nhập file sao lưu. mode "merge": thêm những ý tưởng chưa có, giữ nguyên cái đang có; "replace": thay toàn bộ.
 * @returns {{added:number, skipped:number}|null} null nếu file không đọc được
 */
export function importText(text, mode = "merge") {
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== "object" || !Array.isArray(o.ideas)) return null;
  const incoming = [];
  const seen = new Set();
  for (const raw of o.ideas) {
    const i = M.normalizeIdea(raw);
    if (i && !seen.has(i.id)) { seen.add(i.id); i.sample = false; if (i.ai === "pending") i.ai = "none"; incoming.push(i); }
  }
  if (!incoming.length && o.ideas.length) return null;
  let added = 0, skipped = 0;
  if (mode === "replace") { state.ideas = incoming; added = incoming.length; }
  else for (const i of incoming) { if (get(i.id)) skipped++; else { state.ideas.push(i); added++; } }
  M.repairLinks(state.ideas);
  saveNow();
  emit({ type: "reload" });
  return { added, skipped };
}

export function wipe() {
  state.ideas = []; state.meta.insight = null;
  saveNow();
  emit({ type: "reload" });
}
