// views/list.js — "Kho": mọi ý tưởng xếp theo lĩnh vực, tìm và lọc được. Đây là bản có hệ thống của bản đồ.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, lineBadge } from "../ui.js";

const FILTERS = [
  { id: "all", name: "Tất cả", test: () => true },
  { id: "draft", name: "Chưa vạch tuyến", test: (i) => M.stageOf(i) === "egg" },
  { id: "running", name: "Đang chạy", test: (i) => ["fry", "young", "adult"].includes(M.stageOf(i)) },
  { id: "done", name: "Đã thông", test: (i) => M.stageOf(i) === "dragon" },
  { id: "stuck", name: "Nằm ga", test: (i) => M.sleepLevel(i) === 2 },
];

/** Một dòng ý tưởng (dùng ở Kho và ở Ga tới): biển số tuyến, tên, tiến độ. */
export function ideaRow(i, app, now = Date.now()) {
  const p = M.progress(i), ln = app.line(i.id), sleep = M.sleepLevel(i, now);
  const pills = [];
  if (i.ai === "pending") pills.push(h("span", { class: "pill" }, "đang vạch tuyến"));
  else if (i.ai === "error" && !i.steps.length) pills.push(h("span", { class: "pill pill--warn" }, "chưa vạch được"));
  if (i.dragonAt) pills.push(h("span", { class: "pill pill--gold" }, "✦ đã thông tuyến"));
  else if (M.isReady(i)) pills.push(h("span", { class: "pill pill--gold" }, "chờ cắt băng"));
  if (sleep === 2) pills.push(h("span", { class: "pill pill--sleep" }, `nằm ga ${M.restDays(i, now)} ngày`));
  if (i.links.length) pills.push(h("span", { class: "pill", title: "Số ý tưởng liên quan" }, h("span", { html: icon("link"), style: "display:grid;width:12px;height:12px" }), String(i.links.length)));
  return h("button", { class: "row", type: "button", style: `--c:${ln ? ln.color : "#9aa2b2"}`, onclick: () => app.openIdea(i.id) },
    lineBadge(ln, "lg"),
    h("span", { class: "row__body" },
      h("span", { class: "row__title" }, i.title),
      i.summary || i.raw !== i.title ? h("span", { class: "row__sub", style: "display:block" }, i.summary || i.raw) : null,
      h("span", { class: "row__meta" },
        p.total ? h("span", { class: "bar" }, h("span", { class: "bar__fill", style: `display:block;width:${Math.round(p.ratio * 100)}%` })) : null,
        h("span", null, p.total ? `${p.done}/${p.total} ga` : "chưa vạch tuyến"),
        ...pills)));
}

export function createListView(host, app) {
  let q = "", filter = "all", dirty = true, visible = false;
  const count = h("span", { class: "panel__sub" });
  const input = h("input", { type: "search", placeholder: "Tìm trong kho…", "aria-label": "Tìm ý tưởng", enterkeyhint: "search" });
  input.addEventListener("input", () => { q = input.value; render(); });
  const chips = h("div", { class: "filters", role: "tablist", "aria-label": "Lọc theo trạng thái" });
  const list = h("div");
  host.append(h("div", { class: "wrap" },
    h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "Kho ý tưởng"), count),
    h("label", { class: "search" }, h("span", { html: icon("search"), style: "display:grid" }), input),
    chips, list));

  function render() {
    dirty = false;
    const now = Date.now();
    const all = store.active();
    count.textContent = all.length ? `${all.length} ý tưởng` : "";
    chips.replaceChildren(...FILTERS.map((f) => {
      const n = f.id === "all" ? all.length : all.filter(f.test).length;
      return h("button", { class: "chip" + (f.id === filter ? " chip--on" : ""), type: "button", role: "tab", "aria-selected": String(f.id === filter), onclick: () => { filter = f.id; render(); } }, `${f.name} ${n}`);
    }));
    const f = FILTERS.find((x) => x.id === filter) || FILTERS[0];
    const shown = all.filter((i) => f.test(i) && M.matches(i, q));
    if (!all.length) { list.replaceChildren(h("div", { class: "empty" }, h("b", null, "Kho còn trống"), "Ghi ý tưởng đầu tiên vào ô bên dưới.")); return; }
    if (!shown.length) { list.replaceChildren(h("div", { class: "empty" }, h("b", null, "Không thấy ý tưởng nào"), q ? `Không có gì khớp với "${q}".` : "Không có ý tưởng nào ở mục này.")); return; }
    const out = [];
    for (const cat of M.CATS) {
      const group = shown.filter((i) => i.cat === cat.id).sort((a, b) => b.touched - a.touched);
      if (!group.length) continue;
      out.push(h("h3", { class: "group__title" }, cat.name, h("span", { class: "n" }, String(group.length))));
      for (const i of group) out.push(ideaRow(i, app, now));
    }
    list.replaceChildren(...out);
  }

  store.subscribe((ev) => { if (ev.type === "save-failed") return; if (visible) render(); else dirty = true; });
  return {
    show() { visible = true; if (dirty) render(); },
    hide() { visible = false; },
  };
}
