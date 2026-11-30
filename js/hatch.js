// hatch.js — "ấp trứng": hàng đợi nhờ Claude sắp xếp từng ý tưởng mới. Mỗi lúc chỉ ấp một quả.
// Ý tưởng luôn được lưu trước; Claude chỉ làm phần việc phía sau. Mất mạng hay chưa có khoá thì trứng vẫn nằm trong bể chờ.
//
// Mỗi lần gọi Claude là tốn tiền, nên app chỉ TỰ gọi trong ba trường hợp: ý tưởng vừa được thả vào (khi đã có khoá);
// một lần gọi đang dở thì app bị đóng; và thử lại sau lỗi nhất thời — tối đa vài lần cho mỗi ý tưởng, tính cả các lần mở app.
// Mọi trường hợp khác (trứng nhập từ file sao lưu, trứng ghi lúc chưa có khoá…) chờ người dùng bấm "Ấp".

import * as store from "./store.js";
import * as M from "./model.js";
import { organize, AiError, isTransient } from "./ai.js";

const queue = [];
const timers = new Map();
let busy = false;
let current = ""; // ý tưởng đang được ấp
/** Lỗi thuộc về tài khoản/khoá: gửi tiếp cũng hỏng, nên dừng cả hàng đợi. */
const ACCOUNT = ["bad_key", "billing", "spend_cap", "forbidden", "model", "no_key"];
const RETRY_AFTER = [8_000, 30_000, 90_000];
/** Số lần hỏng tối đa trước khi app thôi tự thử lại (bộ đếm nằm trong chính ý tưởng nên giữ qua các lần mở app). */
const AUTO_TRIES = 3;
/** Kết quả bị cắt hoặc không đọc được thường lặp lại y như cũ: chỉ tự thử lại một lần. */
const FLAKY = ["truncated", "bad_output"];

/** Quả trứng này còn cần Claude ấp không (chưa có lộ trình và chưa được sắp xếp)? */
export const needsHatch = (i) => i.status === "active" && !i.sample && !i.steps.length && (i.ai === "none" || i.ai === "error");
export const isBusy = () => busy;
export const waiting = () => queue.length + (busy ? 1 : 0);

const canAutoRetry = (i) => !!i && isTransient(i.aiErr) && i.aiErr !== "offline" && (i.aiTries || 0) < (FLAKY.includes(i.aiErr) ? 2 : AUTO_TRIES);

/* Nhiều cửa sổ của app cùng mở (ví dụ app đã cài và một tab trình duyệt): cửa sổ đang ấp ghi một "nhịp tim" vào bộ nhớ chung,
   để cửa sổ mở sau không tưởng các quả "đang ấp" là bị bỏ dở rồi gọi Claude lần nữa. */
const K_BEAT = "byt:hatching";
const BEAT_FRESH_MS = 45_000;
let beatTimer = 0;
const beat = () => { try { localStorage.setItem(K_BEAT, String(Date.now())); } catch {} };
const beatAge = () => { try { return Date.now() - (Number(localStorage.getItem(K_BEAT)) || 0); } catch { return Infinity; } };
function beatOn() { beat(); if (!beatTimer) beatTimer = setInterval(beat, 15_000); }
function beatOff() { clearInterval(beatTimer); beatTimer = 0; try { localStorage.removeItem(K_BEAT); } catch {} }

/**
 * Đưa một ý tưởng vào hàng đợi ấp.
 * @param {object} [o] front: chen lên đầu hàng; manual: do người dùng bấm (xoá bộ đếm số lần hỏng)
 */
export function enqueue(id, { front = false, manual = false } = {}) {
  if (queue.includes(id) || current === id) return;
  clearTimeout(timers.get(id)); timers.delete(id);
  if (manual) store.resetTries(id);
  if (front) queue.unshift(id); else queue.push(id);
  store.setAi(id, "pending");
  pump();
}

/** Ấp mọi quả trứng đang chờ (người dùng bấm). Trả về số quả được đưa vào hàng đợi. */
export function hatchAll() {
  if (!store.apiKey()) return 0;
  const ids = store.active().filter(needsHatch).map((i) => i.id);
  for (const id of ids) enqueue(id, { manual: true });
  return ids.length;
}

async function pump() {
  if (busy) return;
  const id = queue.shift();
  if (!id) { beatOff(); return; }
  const idea = store.get(id);
  if (!idea || idea.status !== "active") { if (idea && idea.ai === "pending") store.setAi(id, "none"); return pump(); }
  const apiKey = store.apiKey();
  if (!apiKey) { store.setAi(id, "none"); return pump(); }
  busy = true; current = id;
  beatOn();
  try {
    const all = store.all();
    const extra = idea.notes.length ? "\n\nNgười dùng ghi thêm:\n" + idea.notes.slice(0, 6).map((n) => `- ${n.text}`).join("\n") : "";
    const res = await organize({
      apiKey, model: store.settings().model, raw: (idea.raw + extra).slice(0, 6000),
      lines: M.contextLines(all, { excludeId: id, about: idea.raw }), tags: M.tagVocabulary(all),
    });
    // Trong lúc chờ, người dùng có thể đã xoá ý tưởng này.
    if (store.get(id)) store.applyOrganize(id, res);
  } catch (e) {
    const code = e instanceof AiError ? e.code : "unknown";
    if (!(e instanceof AiError)) console.error(e);
    if (store.get(id)) store.setAi(id, "error", code);
    if (ACCOUNT.includes(code)) {
      for (const q of queue.splice(0)) if (store.get(q)) store.setAi(q, "error", code);
    } else {
      const i = store.get(id);
      if (canAutoRetry(i)) {
        const wait = RETRY_AFTER[Math.min(RETRY_AFTER.length, i.aiTries) - 1] || RETRY_AFTER[0];
        timers.set(id, setTimeout(() => { timers.delete(id); const j = store.get(id); if (j && needsHatch(j)) enqueue(id); }, wait));
      }
    }
  } finally {
    busy = false; current = "";
    pump();
  }
}

/** Những quả còn ghi "đang ấp" mà cửa sổ này không hề ấp: lần gọi trước bị bỏ dở (app bị đóng giữa chừng). */
function resumeOrphans() {
  // Một cửa sổ khác của app đang ấp: để yên, lát nữa xem lại.
  if (beatAge() < BEAT_FRESH_MS) { setTimeout(resumeOrphans, BEAT_FRESH_MS + 5_000); return; }
  const hasKey = !!store.apiKey();
  for (const i of store.all()) {
    if (i.ai !== "pending" || queue.includes(i.id) || current === i.id) continue;
    if (i.status !== "active" || i.sample) store.setAi(i.id, "none");
    else if (i.steps.length) store.setAi(i.id, "done");
    else if (hasKey) enqueue(i.id);
    else store.setAi(i.id, "none");
  }
}

/** Lúc mở app: ấp tiếp những quả đang dở và thử lại (có giới hạn) những quả hỏng vì lỗi nhất thời. */
export function boot() {
  resumeOrphans();
  if (store.apiKey()) for (const i of store.active()) if (needsHatch(i) && i.ai === "error" && canAutoRetry(i)) enqueue(i.id);
  // Có mạng lại thì ấp tiếp những quả hỏng vì mất mạng.
  window.addEventListener("online", () => {
    if (!store.apiKey()) return;
    for (const i of store.active()) if (needsHatch(i) && i.ai === "error" && (i.aiErr === "offline" || (i.aiErr === "network" && canAutoRetry(i)))) enqueue(i.id);
  });
  // Tải lại trang giữa lúc đang ấp: xoá nhịp tim để lần mở kế tiếp ấp tiếp ngay, khỏi chờ.
  window.addEventListener("pagehide", () => { if (busy) { try { localStorage.removeItem(K_BEAT); } catch {} } });
}
