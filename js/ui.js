// ui.js — các mảnh giao diện dùng chung: tạo phần tử, biểu tượng, tấm trượt, hộp hỏi lại, thông báo.

/** Tạo phần tử: h("button", {class:"btn", onclick: fn}, "Chữ", phầnTửCon…) */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else if (k === "html") el.innerHTML = v; // chỉ dùng cho biểu tượng viết sẵn trong mã, không bao giờ cho chữ người dùng nhập
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  map: '<path d="M3 7.500H6Q7.500 7.500 8.500 8.500L15.500 15.500Q16.500 16.500 18 16.500H21"/><path d="M3 16.500H6Q7.500 16.500 8.500 15.500L15.500 8.500Q16.500 7.500 18 7.500H21"/><circle cx="12" cy="12" r="2.600" fill="currentColor" stroke="none"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
  route: '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.8 7.8 0 0 0 0-3l2-1.5-2-3.5-2.400 1a7.6 7.6 0 0 0-2.600-1.500L14 2.500h-4l-.400 2.500A7.6 7.6 0 0 0 7 6.500l-2.400-1-2 3.500 2 1.500a7.8 7.8 0 0 0 0 3l-2 1.500 2 3.500 2.400-1a7.6 7.6 0 0 0 2.600 1.500l.400 2.500h4l.400-2.500a7.6 7.6 0 0 0 2.600-1.500l2.400 1 2-3.500z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  send: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.200 1.200"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.200-1.200"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2" fill="currentColor"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  pause: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  label: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  up: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
  draft: '<path d="M4 12h1M9 12h1M14 12h1M19 12h1"/><circle cx="4.500" cy="12" r="2.600"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5v.1"/>',
  loop: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4.5h-4.5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
};
const ICON_CACHE = {};
/** Biểu tượng nét mảnh 24×24. Trả về chuỗi SVG (đặt qua thuộc tính html của h()). */
export function icon(name) {
  if (!ICON_CACHE[name]) ICON_CACHE[name] = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  return ICON_CACHE[name];
}
export const ico = (name) => h("span", { html: icon(name), style: "display:inline-grid" }).firstChild;

/**
 * Biển số tuyến của một ý tưởng: đĩa tròn màu của tuyến, bên trong là số thứ tự.
 * @param {{n:number, color:string, draft?:boolean}|null} line  lấy từ app.line(id)
 * @param {string} [size] "md" | "lg"
 */
export function lineBadge(line, size = "") {
  const el = h("span", { class: "bd" + (size ? ` bd--${size}` : "") + (line && line.draft ? " bd--draft" : ""), "aria-hidden": "true" }, line ? String(line.n) : "·");
  if (line) el.style.setProperty("--bc", line.color);
  return el;
}

/** Thay toàn bộ nội dung của một phần tử; bỏ qua các mục rỗng (null, false, chuỗi rỗng). */
export function fill(el, ...kids) {
  el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
  return el;
}

/** Ô chữ nhiều dòng tự cao theo nội dung. */
export function autoGrow(ta, max = 0) {
  const fit = () => { ta.style.height = "auto"; const hgt = ta.scrollHeight; ta.style.height = (max ? Math.min(max, hgt) : hgt) + "px"; ta.style.overflowY = max && hgt > max ? "auto" : "hidden"; };
  ta.addEventListener("input", fit);
  requestAnimationFrame(fit);
  return fit;
}

/* ------------------------------ Thông báo ------------------------------ */

export function toast(text, { action = "", onAction = null, ms = 3200 } = {}) {
  const host = document.getElementById("toasts");
  const el = h("div", { class: "toast", role: "status" }, h("span", null, text));
  let timer = 0;
  const close = () => { clearTimeout(timer); el.classList.add("is-leaving"); setTimeout(() => el.remove(), 220); };
  if (action) el.append(h("button", { type: "button", onclick: () => { close(); if (onAction) onAction(); } }, action));
  while (host.children.length >= 2) host.firstChild.remove();
  host.append(el);
  timer = setTimeout(close, action ? Math.max(ms, 6000) : ms);
  return close;
}

/* ------------------------------ Tấm trượt ------------------------------ */

const openSheets = [];

/**
 * Mở một tấm trượt từ dưới lên (trên màn hình rộng: tấm "clear" nằm bên phải, các tấm khác nằm giữa).
 * @param {object} o  title; body: phần tử nội dung; clear: không che bản đồ (dùng cho trang ý tưởng và tờ mối nối); onClose
 * @returns {{el:HTMLElement, body:HTMLElement, close:()=>void, setTitle:(t:string)=>void}}
 */
export function openSheet({ title = "", body, clear = false, onClose = null, head = null }) {
  const host = document.getElementById("sheets");
  const titleEl = h("h2", { class: "sheet__title" }, title);
  const bodyEl = h("div", { class: "sheet__body" }, body);
  const grab = h("div", { class: "sheet__grab" });
  const sheet = h("section", { class: "sheet", role: "dialog", "aria-modal": clear ? null : "true", "aria-label": title || "Chi tiết" },
    grab,
    head || h("div", { class: "sheet__head" }, titleEl, h("button", { class: "sheet__close", type: "button", "aria-label": "Đóng", html: icon("x"), onclick: () => close() })),
    bodyEl);
  const wrap = h("div", { class: "sheet-wrap" + (clear ? " sheet-wrap--clear" : "") }, clear ? null : h("div", { class: "sheet-backdrop", onclick: () => close() }), sheet);
  let closed = false;
  const prevFocus = document.activeElement;
  function close() {
    if (closed) return; closed = true;
    const i = openSheets.indexOf(api); if (i >= 0) openSheets.splice(i, 1);
    sheet.classList.add("is-leaving");
    if (clear) document.body.classList.remove("has-side");
    setTimeout(() => wrap.remove(), 180);
    if (onClose) onClose();
    if (prevFocus && prevFocus.focus && document.contains(prevFocus) && !clear) prevFocus.focus({ preventScroll: true });
  }
  // Kéo tay nắm xuống để đóng.
  let startY = null;
  grab.addEventListener("pointerdown", (e) => { startY = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener("pointermove", (e) => { if (startY != null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - startY)}px)`; });
  const end = (e) => { if (startY == null) return; const d = e.clientY - startY; startY = null; sheet.style.transform = ""; if (d > 80) close(); };
  grab.addEventListener("pointerup", end); grab.addEventListener("pointercancel", end);

  const api = { el: sheet, wrap, body: bodyEl, close, setTitle: (t) => { titleEl.textContent = t; }, clear };
  host.append(wrap);
  openSheets.push(api);
  if (clear) document.body.classList.add("has-side");
  return api;
}

export const topSheet = () => openSheets[openSheets.length - 1] || null;
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (document.querySelector(".dialog-wrap")) return;
  const s = topSheet();
  if (s) { e.preventDefault(); s.close(); }
});

/* ------------------------------ Hộp hỏi lại ------------------------------ */

/** Mỗi lúc chỉ một hộp: đang có hộp mở thì không mở thêm (bấm Enter hai lần liền không được ra hai hộp chồng nhau). */
const dialogOpen = () => !!document.querySelector(".dialog-wrap");

/**
 * Hộp hỏi lại. Với việc không lấy lại được (danger), nút đang được chọn sẵn là "Thôi": lỡ tay bấm Enter thì không mất gì.
 * @returns {Promise<boolean>}
 */
export function confirmBox({ title, text = "", ok = "Đồng ý", cancel = "Thôi", danger = false }) {
  if (dialogOpen()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const done = (v) => { wrap.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.focus && document.contains(prev)) prev.focus({ preventScroll: true }); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); done(false); } };
    const okBtn = h("button", { class: "btn " + (danger ? "btn--danger" : ""), type: "button", onclick: () => done(true) }, ok);
    const cancelBtn = h("button", { class: "btn btn--soft", type: "button", onclick: () => done(false) }, cancel);
    const wrap = h("div", { class: "dialog-wrap", onclick: (e) => { if (e.target === wrap) done(false); } },
      h("div", { class: "dialog", role: "alertdialog", "aria-modal": "true", "aria-label": title },
        h("h2", null, title), text ? h("p", null, text) : null,
        h("div", { class: "btnrow" }, cancelBtn, okBtn)));
    document.addEventListener("keydown", onKey, true);
    document.body.append(wrap);
    (danger ? cancelBtn : okBtn).focus();
  });
}

/** Hộp chọn một mục trong danh sách. `render(host, pick)` tự dựng nội dung và gọi pick(giáTrị) khi người dùng chọn. */
export function pickBox({ title, render }) {
  if (dialogOpen()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const done = (v) => { wrap.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.focus && document.contains(prev)) prev.focus({ preventScroll: true }); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); done(null); } };
    const host = h("div");
    const closeBtn = h("button", { class: "btn btn--soft", type: "button", onclick: () => done(null) }, "Đóng");
    const wrap = h("div", { class: "dialog-wrap", onclick: (e) => { if (e.target === wrap) done(null); } },
      h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-label": title },
        h("h2", null, title), host,
        h("div", { class: "btnrow", style: "margin-top:14px" }, closeBtn)));
    render(host, done);
    document.addEventListener("keydown", onKey, true);
    document.body.append(wrap);
    // Đưa tiêu điểm vào trong hộp (nút Đóng: bấm Enter lần nữa chỉ đóng hộp, không chọn nhầm mục nào).
    closeBtn.focus({ preventScroll: true });
  });
}
