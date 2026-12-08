// views/link.js — tấm của một mối nối trên bản đồ (chạm vào nút tách nhánh, chỗ cắt nhau, lối đi bộ hay một biển số):
// hai tuyến nào, vì sao chúng liên quan, và lối vào từng tuyến.

import * as store from "../store.js";
import { h, icon, fill, lineBadge, openSheet, toast } from "../ui.js";

/**
 * @param {{a:string, b:string, kind:"branch"|"cross"|"walk"|"far", why:string}} k  a là tuyến mẹ (kiểu tách nhánh)
 * @param {object} app
 */
export function openLinkSheet(k, app) {
  if (!store.get(k.a) || !store.get(k.b)) return null;
  const linked = () => { const a = store.get(k.a), b = store.get(k.b); return !!a && !!b && a.status === "active" && b.status === "active" && (a.links.some((l) => l.to === k.b) || b.links.some((l) => l.to === k.a)); };

  const mark = h("span", { class: "linkmark" + (k.kind === "walk" || k.kind === "far" ? " linkmark--dots" : ""), "aria-hidden": "true" }, k.kind === "walk" || k.kind === "far" ? "···" : "");
  const titleEl = h("b"), subEl = h("small");
  const head = h("div", { class: "sheet__head", style: "align-items:flex-start" }, mark, h("div", { class: "linkhead" }, titleEl, subEl),
    h("button", { class: "sheet__close", type: "button", "aria-label": "Đóng", html: icon("x"), onclick: () => sheet.close() }));
  const why = h("p", { class: "linkwhy" }, k.why ? k.why[0].toUpperCase() + k.why.slice(1) + (/[.!?…]$/.test(k.why) ? "" : ".") : "Chưa ghi lý do cho mối nối này.");
  const rows = h("div", { class: "linkrows" });
  const body = h("div", null, why, rows,
    h("div", { class: "idea__foot" }, h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("x") + "<span>Gỡ mối nối này</span>", onclick: cutLink })));

  const sheet = openSheet({ body, clear: true, head, onClose: () => { unsub(); ro.disconnect(); app.onClose(); } });
  sheet.el.setAttribute("aria-label", "Mối nối giữa hai ý tưởng");
  const ro = new ResizeObserver(() => app.onLayout(sheet.el));
  ro.observe(sheet.el);

  function render() {
    const la = app.line(k.a), lb = app.line(k.b);
    if (!la || !lb) return;
    titleEl.textContent = k.kind === "branch" ? `Tuyến ${lb.n} tách nhánh từ tuyến ${la.n}` : k.kind === "cross" ? `Tuyến ${la.n} và tuyến ${lb.n} cắt nhau`
      : k.kind === "walk" ? `Lối đi bộ giữa tuyến ${la.n} và tuyến ${lb.n}` : `Tuyến ${la.n} nối với tuyến ${lb.n}`;
    subEl.textContent = k.kind === "far" ? "Hai ý tưởng có liên quan · hai tuyến không nằm sát nhau nên ghi bằng biển số" : "Hai ý tưởng có liên quan với nhau";
    fill(rows, [[k.a, la], [k.b, lb]].map(([id, ln]) =>
      h("button", { type: "button", onclick: () => app.openIdea(id) }, lineBadge(ln, "md"), h("div", { style: "min-width:0" }, h("b", null, store.get(id).title), h("small", null, ln.status || "")))));
  }

  function cutLink() {
    const why0 = k.why || "";
    store.unlink(k.a, k.b);
    toast("Đã gỡ mối nối.", { action: "Hoàn tác", onAction: () => { if (store.get(k.a) && store.get(k.b)) store.link(k.a, k.b, why0); } });
  }

  const unsub = store.subscribe((ev) => {
    if (ev.type === "save-failed" || ev.type === "settings" || ev.type === "insight" || ev.type === "key") return;
    if (!linked()) { sheet.close(); return; }
    render();
  });

  render();
  return { close: sheet.close, el: sheet.el };
}
