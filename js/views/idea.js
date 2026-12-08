// views/idea.js — trang của một ý tưởng (một tuyến): tên, sơ đồ tuyến duỗi thẳng với ga tới, tóm tắt, các ga (đánh dấu từng ga),
// các tuyến nối với nó, ghi chú thêm.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, fill, lineBadge, openSheet, toast, confirmBox, pickBox, autoGrow } from "../ui.js";
import { replan, aiErrorText, AiError } from "../ai.js";
import * as hatch from "../hatch.js";

/**
 * @param {string} id
 * @param {{openIdea:(id:string)=>void, openSettings:()=>void, onClose:()=>void, onLayout:(sheet:HTMLElement)=>void,
 *          line:(id:string)=>object|null, strip:(id:string)=>string}} app
 */
export function openIdeaSheet(id, app) {
  let idea = store.get(id);
  if (!idea) return null;
  let stepsSig = "", replanning = false, stepsStale = false;

  /* ---------- đầu trang ---------- */
  const badge = lineBadge(app.line(id), "lg");
  badge.classList.add("idea__badge");
  const title = h("textarea", { class: "idea__title", rows: 1, maxlength: M.LIMITS.title, "aria-label": "Tên ý tưởng", spellcheck: "false" });
  const fitTitle = autoGrow(title);
  title.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); title.blur(); } });
  title.addEventListener("change", () => store.edit(id, { title: title.value }));
  const meta = h("div", { class: "idea__meta" });
  const head = h("div", { class: "sheet__head", style: "align-items:flex-start" },
    badge, h("div", { style: "flex:1;min-width:0" }, title, meta),
    h("button", { class: "sheet__close", type: "button", "aria-label": "Đóng", html: icon("x"), onclick: () => sheet.close() }));

  /* ---------- thân trang ---------- */
  const trip = h("div", { class: "trip" });
  const banner = h("div");
  const summary = h("textarea", { class: "idea__summary", rows: 1, maxlength: M.LIMITS.summary, placeholder: "Chưa có tóm tắt. Viết một hai câu, hoặc để Claude tóm tắt giúp.", "aria-label": "Tóm tắt" });
  const fitSummary = autoGrow(summary);
  summary.addEventListener("change", () => store.edit(id, { summary: summary.value }));
  const tags = h("div", { class: "tags" });
  const raw = h("details", { class: "raw" });
  const ask = h("div");
  const stepsList = h("ul", { class: "steps" });
  const replanBtn = h("button", { class: "sec__act", type: "button", onclick: doReplan });
  const stepInput = h("input", { type: "text", maxlength: M.LIMITS.step, placeholder: "Thêm một ga…", "aria-label": "Thêm một ga", enterkeyhint: "done" });
  const stepAdd = h("button", { type: "button", "aria-label": "Thêm ga", html: icon("plus"), onclick: addStep });
  stepInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addStep(); } });
  const links = h("div");
  const noteInput = h("textarea", { rows: 1, maxlength: M.LIMITS.note, placeholder: "Nghĩ thêm được gì? Ghi vào đây…", "aria-label": "Ghi thêm" });
  autoGrow(noteInput, 140);
  const noteAdd = h("button", { type: "button", "aria-label": "Lưu ghi chú", html: icon("send"), onclick: addNote });
  noteInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addNote(); } });
  const notes = h("div");

  const body = h("div", null,
    trip, banner,
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Ý tưởng")), summary, tags, raw),
    ask,
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Các ga trên tuyến"), replanBtn), stepsList,
      h("div", { class: "addrow" }, stepInput, stepAdd)),
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Nối với tuyến khác"),
      h("button", { class: "sec__act", type: "button", html: icon("link") + "<span>Nối thêm</span>", onclick: pickLink })), links),
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Ghi thêm")),
      h("div", { class: "addrow" }, noteInput, noteAdd), notes),
    h("div", { class: "idea__foot" },
      h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("pause") + "<span>Tạm đóng tuyến</span>", onclick: doRelease }),
      h("button", { class: "btn btn--danger btn--sm", type: "button", html: icon("trash") + "<span>Xoá hẳn</span>", onclick: doRemove })));

  const sheet = openSheet({ body, clear: true, head, onClose: () => { unsub(); ro.disconnect(); app.onClose(); } });
  sheet.el.setAttribute("aria-label", "Ý tưởng");
  const ro = new ResizeObserver(() => app.onLayout(sheet.el));
  ro.observe(sheet.el);

  /* ---------- vẽ từng phần ---------- */
  function renderHead() {
    const ln = app.line(id);
    if (ln) {
      badge.textContent = String(ln.n);
      badge.classList.toggle("bd--draft", !!ln.draft);
      badge.style.setProperty("--bc", ln.color);
      // màu của tuyến nhuộm các ô đánh dấu, nút "Tàu tới ga này" trong cả trang
      sheet.el.style.setProperty("--c", ln.complete ? ln.color : ln.base);
    }
    if (document.activeElement !== title) { title.value = idea.title; fitTitle(); }
    fill(meta,
      h("button", { class: "catbtn", type: "button", title: "Đổi lĩnh vực", onclick: pickCat }, M.catName(idea.cat), h("span", { html: icon("chevron"), style: "display:grid" })),
      h("span", null, `ghi ${M.agoText(idea.created)}`),
      idea.sample ? h("span", { class: "pill" }, "tuyến mẫu") : null);
  }

  function renderTrip() {
    const p = M.progress(idea), nx = M.nextStep(idea), sleep = M.sleepLevel(idea), days = M.restDays(idea);
    const box = (label, text, btn) => h("div", { class: "trip__next" }, h("div", null, h("small", null, label), h("b", null, text)), btn || null);
    let next = null, note = null;
    if (idea.dragonAt) next = box(`Đã thông tuyến ${M.agoText(idea.dragonAt)}`, `✦ Cả ${p.total} ga đều đã qua`);
    else if (M.isReady(idea)) next = box("Tàu đã tới ga cuối", "Xong hết rồi, chốt lại thôi", h("button", { class: "go go--gold", type: "button", onclick: () => store.makeDragon(id) }, "Cắt băng thông tuyến ✦"));
    else if (nx) {
      next = box("Ga tới", nx.text, h("button", { class: "go", type: "button", onclick: () => store.toggleStep(id, nx.id) }, "Tàu tới ga này ✓"));
      if (sleep === 2) note = `Tàu nằm ga ${days} ngày nên tuyến ngả xám. Qua thêm một ga là tuyến có màu lại.`;
      else if (sleep === 1) note = `Tàu đứng yên ${days} ngày rồi.`;
    }
    // (sơ đồ là chuỗi SVG do map.js dựng; chữ người dùng nhập đã được làm sạch ở đó)
    fill(trip, h("div", { html: app.strip(id) }), next, note ? h("p", { class: "trip__note" }, note) : null);
  }

  function renderBanner() {
    let el = "";
    const hasKey = !!store.apiKey();
    if (idea.ai === "pending") {
      el = h("div", { class: "banner banner--busy" }, h("span", { html: icon("loop"), style: "display:grid" }), h("div", { class: "banner__body" }, "Claude đang đặt tên, tìm ý tưởng liên quan và vạch các ga…"));
    } else if (idea.ai === "error" && !idea.steps.length) {
      const fixKey = ["bad_key", "no_key", "model", "billing", "spend_cap", "forbidden"].includes(idea.aiErr);
      el = h("div", { class: "banner banner--warn" }, h("span", { html: icon("alert"), style: "display:grid" }),
        h("div", { class: "banner__body" }, `Chưa vạch được tuyến. ${aiErrorText(idea.aiErr)}`, h("br"),
          h("div", { class: "btnrow" },
            h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => hatch.enqueue(id, { front: true, manual: true }) }, "Thử lại"),
            fixKey ? h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: app.openSettings }, "Mở Cài đặt") : null)));
    } else if (!idea.steps.length && idea.ai !== "done" && !idea.sample) {
      el = hasKey
        ? h("div", { class: "banner" }, h("span", { html: icon("draft"), style: "display:grid" }), h("div", { class: "banner__body" }, "Ý tưởng mới ghi, chưa có ga nào.", h("br"),
            h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => hatch.enqueue(id, { front: true, manual: true }) }, "Nhờ Claude vạch tuyến")))
        : h("div", { class: "banner" }, h("span", { html: icon("draft"), style: "display:grid" }), h("div", { class: "banner__body" },
            "Ý tưởng đã được lưu. Nối app với Claude để nó tự đặt tên, tìm liên kết và vạch các ga — hoặc tự viết các ga bên dưới.", h("br"),
            h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: app.openSettings }, "Nối với Claude")));
    }
    fill(banner, el);
  }

  function renderText() {
    if (document.activeElement !== summary) { summary.value = idea.summary; fitSummary(); }
    tags.replaceChildren(...idea.tags.map((t) => h("span", { class: "tag" }, "#" + t)));
    const showRaw = idea.raw && M.fold(idea.raw) !== M.fold(idea.summary) && M.fold(idea.raw) !== M.fold(idea.title);
    raw.hidden = !showRaw;
    if (showRaw && !raw.firstChild) raw.append(h("summary", null, "Lời gốc lúc ghi"), h("p"));
    if (showRaw) raw.lastChild.textContent = idea.raw;
    fill(ask, idea.question ? h("div", { class: "ask" }, h("div", { class: "ask__label" }, "Thử trả lời"), h("p", null, idea.question)) : "");
  }

  function renderSteps(force = false) {
    const sig = idea.steps.map((s) => s.id + (s.done ? "1" : "0")).join(",");
    replanBtn.innerHTML = icon(replanning ? "loop" : "spark") + `<span>${replanning ? "Đang vạch…" : idea.steps.length ? "Vạch lại" : "Nhờ Claude vạch"}</span>`;
    replanBtn.disabled = replanning || idea.ai === "pending";
    // Tuyến mẫu chỉ để xem: không gửi nội dung mẫu cho Claude (và không tốn tiền vì nó).
    replanBtn.hidden = !!idea.dragonAt || idea.sample;
    stepAdd.disabled = idea.steps.length >= M.LIMITS.steps;
    if (!force && sig === stepsSig) return;
    // Đang gõ dở trong một ga mà danh sách cần vẽ lại (ví dụ Claude vừa trả kết quả): chờ gõ xong rồi mới vẽ, kẻo mất chữ đang gõ.
    const typing = document.activeElement;
    if (typing && typing.classList && typing.classList.contains("step__text") && stepsList.contains(typing)) { stepsStale = true; return; }
    stepsStale = false;
    stepsSig = sig;
    stepsList.replaceChildren(...idea.steps.map((s) => {
      const text = h("textarea", { class: "step__text", rows: 1, maxlength: M.LIMITS.step, "aria-label": "Ga" });
      text.value = s.text;
      autoGrow(text);
      text.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); text.blur(); } });
      text.addEventListener("change", () => { if (text.value.trim()) store.editStep(id, s.id, text.value); else text.value = s.text; });
      return h("li", { class: "step" + (s.done ? " is-done" : "") },
        h("button", { class: "check", type: "button", role: "checkbox", "aria-checked": String(s.done), "aria-label": (s.done ? "Bỏ đánh dấu: " : "Đánh dấu đã qua: ") + s.text, onclick: () => store.toggleStep(id, s.id) }, h("i", { html: icon("check") })),
        text,
        h("button", { class: "step__del", type: "button", "aria-label": "Bỏ ga này", html: icon("x"), onclick: () => store.removeStep(id, s.id) }));
    }));
    if (!idea.steps.length) stepsList.append(h("li", { class: "muted small", style: "padding:4px 2px 6px" }, "Chưa có ga nào."));
  }

  // Gõ xong (rời khỏi ô) thì vẽ lại danh sách nếu lúc nãy đã hoãn.
  stepsList.addEventListener("focusout", () => setTimeout(() => { if (stepsStale && store.get(id)) renderSteps(true); }, 0));

  function renderLinks() {
    const cards = idea.links.map((l) => {
      const o = store.get(l.to);
      if (!o || o.status !== "active") return null;
      return h("div", { class: "linkcard" },
        h("button", { class: "linkcard__main", type: "button", onclick: () => app.openIdea(o.id) }, lineBadge(app.line(o.id), "md"),
          h("div", { class: "linkcard__body" }, h("div", { class: "linkcard__title" }, o.title), l.why ? h("div", { class: "linkcard__why" }, l.why) : null)),
        h("button", { class: "linkcard__x", type: "button", "aria-label": `Gỡ mối nối với ${o.title}`, html: icon("x"), onclick: () => store.unlink(id, o.id) }));
    }).filter(Boolean);
    links.replaceChildren(...(cards.length ? cards : [h("p", { class: "muted small", style: "margin:0" }, "Chưa nối với ý tưởng nào. Claude sẽ tự nối khi thấy liên quan; cũng có thể tự nối.")]));
  }

  function renderNotes() {
    notes.replaceChildren(...idea.notes.map((n) => h("div", { class: "note" },
      h("div", { class: "note__body" }, n.text, h("span", { class: "note__at" }, M.agoText(n.at))),
      h("button", { class: "note__x", type: "button", "aria-label": "Xoá ghi chú", html: icon("x"), onclick: () => store.removeNote(id, n.id) }))));
  }

  function renderAll(force) { renderHead(); renderTrip(); renderBanner(); renderText(); renderSteps(force); renderLinks(); renderNotes(); }

  /* ---------- hành động ---------- */
  function addStep() {
    const v = stepInput.value.trim();
    if (!v) return;
    if (store.addStep(id, v)) { stepInput.value = ""; stepInput.focus(); }
  }
  function addNote() {
    const v = noteInput.value.trim();
    if (!v) return;
    store.addNote(id, v);
    noteInput.value = ""; noteInput.style.height = "auto";
  }

  async function doReplan() {
    if (idea.sample || replanning) return;
    if (!store.apiKey()) { toast("Cần nối app với Claude trước.", { action: "Cài đặt", onAction: app.openSettings }); return; }
    // Ý tưởng chưa từng được vạch tuyến: làm trọn gói (đặt tên, liên kết, các ga) thay vì chỉ vạch các ga.
    if (!idea.steps.length && idea.ai !== "done") { hatch.enqueue(id, { front: true, manual: true }); return; }
    if (idea.steps.filter((s) => s.done).length >= M.LIMITS.steps) { toast(`Tuyến đã đủ ${M.LIMITS.steps} ga và đều đã qua.`); return; }
    replanning = true; renderSteps();
    try {
      const res = await replan({ apiKey: store.apiKey(), model: store.settings().model, brief: M.ideaBrief(idea) });
      if (!store.get(id)) return;
      const snap = store.applyReplan(id, res);
      if (snap) toast("Đã vạch lại các ga.", { action: "Hoàn tác", onAction: () => { if (store.get(id)) store.undoReplan(id, snap); } });
      else toast("Claude chưa đưa ra được ga nào mới.");
    } catch (e) {
      toast(aiErrorText(e instanceof AiError ? e.code : "unknown"));
    } finally {
      replanning = false;
      if (store.get(id)) renderSteps(true);
    }
  }

  async function pickCat() {
    const v = await pickBox({
      title: "Lĩnh vực",
      render: (host, pick) => host.append(h("div", { class: "picklist" }, ...M.CATS.map((c) =>
        h("button", { class: "opt", type: "button", role: "radio", "aria-checked": String(c.id === idea.cat), onclick: () => pick(c.id) },
          h("span", { class: "opt__radio" }),
          h("span", { class: "opt__body" }, h("span", { class: "opt__name" }, c.name), h("span", { class: "opt__sub", style: "display:block" }, c.hint)))))),
    });
    if (v) store.edit(id, { cat: v });
  }

  async function pickLink() {
    const others = store.active().filter((o) => o.id !== id && !idea.links.some((l) => l.to === o.id)).sort((a, b) => b.touched - a.touched);
    if (!others.length) { toast("Chưa có ý tưởng nào khác để nối."); return; }
    const v = await pickBox({
      title: "Nối với ý tưởng nào?",
      render: (host, pick) => {
        const list = h("div", { class: "picklist" });
        const q = h("input", { class: "input", type: "search", placeholder: "Tìm…", "aria-label": "Tìm ý tưởng" });
        const draw = () => list.replaceChildren(...others.filter((o) => M.matches(o, q.value)).slice(0, 40).map((o) =>
          h("button", { class: "row", type: "button", onclick: () => pick(o.id) }, lineBadge(app.line(o.id), "md"),
            h("span", { class: "row__body" }, h("span", { class: "row__title" }, o.title)))));
        q.addEventListener("input", draw);
        host.append(q, list); draw();
      },
    });
    if (v) store.link(id, v, "");
  }

  async function doRelease() {
    store.release(id);
    toast("Đã tạm đóng tuyến. Mở lại được trong Cài đặt.", { action: "Hoàn tác", onAction: () => store.restore(id) });
  }
  async function doRemove() {
    if (!(await confirmBox({ title: "Xoá hẳn ý tưởng này?", text: `"${idea.title}" sẽ mất luôn, không lấy lại được. Nếu chỉ muốn cất đi, hãy dùng "Tạm đóng tuyến".`, ok: "Xoá hẳn", danger: true }))) return;
    store.remove(id);
  }

  /* ---------- theo dõi thay đổi ---------- */
  const unsub = store.subscribe((ev) => {
    const cur = store.get(id);
    if (!cur || cur.status !== "active") { sheet.close(); return; }
    idea = cur;
    if (ev.type === "save-failed" || ev.type === "settings" || ev.type === "insight") return;
    if (ev.type === "key") { renderBanner(); return; }
    const mine = ev.id === id || ev.other === id || ev.type === "reload" || (ev.linked && ev.linked.includes(id));
    // Ý tưởng khác vừa đổi: số tuyến, màu tuyến và các tuyến nối với tuyến này có thể đổi theo.
    if (!mine) { if (ev.type !== "ai") { renderHead(); renderTrip(); renderLinks(); } return; }
    renderAll(ev.type === "reload" || ev.type === "hatch");
  });

  renderAll(true);
  return { id, close: sheet.close, el: sheet.el };
}
