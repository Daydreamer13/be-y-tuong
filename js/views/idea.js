// views/idea.js — trang của một ý tưởng: tên, tóm tắt, lớn tới đâu, lộ trình (đánh dấu từng bước), các ý tưởng liên quan, ghi chú thêm.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, fill, openSheet, toast, confirmBox, pickBox, autoGrow } from "../ui.js";
import { drawPortrait, species } from "../art.js";
import { replan, aiErrorText, AiError } from "../ai.js";
import * as hatch from "../hatch.js";

/** Những gì chân dung cần biết về một ý tưởng. */
export function lookOf(i, now = Date.now()) {
  return { cat: i.cat, seed: i.seed, stage: M.stageOf(i), sleep: M.sleepLevel(i, now), ready: M.isReady(i), pending: i.ai === "pending", error: i.ai === "error" && !i.steps.length };
}

/**
 * @param {string} id
 * @param {{openIdea:(id:string)=>void, openSettings:()=>void, onClose:()=>void, onLayout:(sheet:HTMLElement)=>void}} app
 */
export function openIdeaSheet(id, app) {
  let idea = store.get(id);
  if (!idea) return null;
  let stepsSig = "", replanning = false, stepsStale = false;

  /* ---------- đầu trang ---------- */
  const portrait = h("canvas", { class: "portrait", width: 84, height: 62, "aria-hidden": "true" });
  const title = h("textarea", { class: "idea__title", rows: 1, maxlength: M.LIMITS.title, "aria-label": "Tên ý tưởng", spellcheck: "false" });
  const fitTitle = autoGrow(title);
  title.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); title.blur(); } });
  title.addEventListener("change", () => store.edit(id, { title: title.value }));
  const meta = h("div", { class: "idea__meta" });
  const head = h("div", { class: "sheet__head", style: "align-items:flex-start" },
    portrait, h("div", { style: "flex:1;min-width:0" }, title, meta),
    h("button", { class: "sheet__close", type: "button", "aria-label": "Đóng", html: icon("x"), onclick: () => sheet.close() }));

  /* ---------- thân trang ---------- */
  const growth = h("div", { class: "growth" });
  const dragonSlot = h("div");
  const banner = h("div");
  const summary = h("textarea", { class: "idea__summary", rows: 1, maxlength: M.LIMITS.summary, placeholder: "Chưa có tóm tắt. Viết một hai câu, hoặc để Claude tóm tắt giúp.", "aria-label": "Tóm tắt" });
  const fitSummary = autoGrow(summary);
  summary.addEventListener("change", () => store.edit(id, { summary: summary.value }));
  const tags = h("div", { class: "tags" });
  const raw = h("details", { class: "raw" });
  const ask = h("div");
  const stepsList = h("ul", { class: "steps" });
  const replanBtn = h("button", { class: "sec__act", type: "button", onclick: doReplan });
  const stepInput = h("input", { type: "text", maxlength: M.LIMITS.step, placeholder: "Thêm một bước…", "aria-label": "Thêm một bước", enterkeyhint: "done" });
  const stepAdd = h("button", { type: "button", "aria-label": "Thêm bước", html: icon("plus"), onclick: addStep });
  stepInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addStep(); } });
  const links = h("div");
  const noteInput = h("textarea", { rows: 1, maxlength: M.LIMITS.note, placeholder: "Nghĩ thêm được gì? Ghi vào đây…", "aria-label": "Ghi thêm" });
  autoGrow(noteInput, 140);
  const noteAdd = h("button", { type: "button", "aria-label": "Lưu ghi chú", html: icon("send"), onclick: addNote });
  noteInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addNote(); } });
  const notes = h("div");

  const body = h("div", null,
    growth, dragonSlot, banner,
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Ý tưởng")), summary, tags, raw),
    ask,
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Lộ trình"), replanBtn), stepsList,
      h("div", { class: "addrow" }, stepInput, stepAdd)),
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Bơi cùng đàn"),
      h("button", { class: "sec__act", type: "button", html: icon("link") + "<span>Nối thêm</span>", onclick: pickLink })), links),
    h("section", { class: "sec" }, h("div", { class: "sec__head" }, h("h3", { class: "sec__title" }, "Ghi thêm")),
      h("div", { class: "addrow" }, noteInput, noteAdd), notes),
    h("div", { class: "idea__foot" },
      h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("wave") + "<span>Thả về biển</span>", onclick: doRelease }),
      h("button", { class: "btn btn--danger btn--sm", type: "button", html: icon("trash") + "<span>Xoá hẳn</span>", onclick: doRemove })));

  const sheet = openSheet({ body, clear: true, head, onClose: () => { unsub(); ro.disconnect(); app.onClose(); } });
  sheet.el.setAttribute("aria-label", "Ý tưởng");
  const ro = new ResizeObserver(() => app.onLayout(sheet.el));
  ro.observe(sheet.el);

  /* ---------- vẽ từng phần ---------- */
  function renderHead() {
    drawPortrait(portrait, lookOf(idea));
    if (document.activeElement !== title) { title.value = idea.title; fitTitle(); }
    const S = species(idea.cat);
    fill(meta,
      h("button", { class: "catbtn", type: "button", title: "Đổi lĩnh vực", onclick: pickCat }, h("span", { class: "dot", style: `background:${S.main}` }), M.catName(idea.cat), h("span", { html: icon("chevron"), style: "display:grid" })),
      h("span", null, `ghi ${M.agoText(idea.created)}`),
      idea.sample ? h("span", { class: "pill" }, "cá mẫu") : null);
  }

  function renderGrowth() {
    const st = M.stageInfo(M.stageOf(idea)), p = M.progress(idea), sleep = M.sleepLevel(idea), days = M.restDays(idea);
    let note = null;
    if (st.id === "dragon") note = h("p", { class: "growth__note" }, `Hoá rồng ${M.agoText(idea.dragonAt)}. Ý tưởng này đã thành hình.`);
    else if (M.isReady(idea)) note = h("p", { class: "growth__note" }, "Mọi bước đã xong. Nếu ý tưởng đã thành hình, cho nó vượt Vũ Môn.");
    else if (sleep === 2) note = h("p", { class: "growth__note growth__note--warn" }, `Đang ngủ dưới đáy bể: ${days} ngày chưa đụng tới. Làm một bước nhỏ để đánh thức.`);
    else if (sleep === 1) note = h("p", { class: "growth__note growth__note--warn" }, `Hơi lờ đờ: ${days} ngày chưa đụng tới.`);
    else if (st.id === "egg") note = h("p", { class: "growth__note" }, "Có lộ trình là trứng nở thành cá bột.");
    else if (st.id === "fry") note = h("p", { class: "growth__note" }, "Làm xong bước đầu tiên là thành cá con.");
    // Chặng đường: năm giai đoạn vẽ bằng chính loài cá của ý tưởng này, đang ở đâu thì ô đó sáng lên.
    const ids = M.STAGES.map((s) => s.id), cur = ids.indexOf(st.id);
    const part = st.id === "young" ? p.ratio / 0.5 : st.id === "adult" ? (p.ratio - 0.5) / 0.5 : 0;
    const journey = h("div", { class: "journey", role: "img", "aria-label": `Chặng đường: đang là ${st.name.toLowerCase()}` });
    ids.forEach((sid, k) => {
      if (k) journey.append(h("div", { class: "journey__line" }, h("i", { style: `width:${k <= cur ? 100 : k === cur + 1 ? Math.round(Math.max(0, Math.min(1, part)) * 100) : 0}%` })));
      const c = h("canvas", { width: 44, height: 33 });
      journey.append(h("div", { class: "journey__node" + (k <= cur ? " is-done" : "") + (k === cur ? " is-now" : "") + (k === cur && (sid === "dragon" || M.isReady(idea)) ? " is-gold" : ""), title: M.stageInfo(sid).name }, c));
      requestAnimationFrame(() => drawPortrait(c, { cat: idea.cat, seed: idea.seed, stage: sid, sleep: 0, ready: false }));
    });
    fill(growth,
      h("div", { class: "growth__row" },
        h("div", { class: "growth__stage" }, st.name, h("small", null, M.isReady(idea) ? "Sẵn sàng hoá rồng" : st.desc)),
        p.total ? h("div", { class: "growth__num" }, `${p.done}/${p.total} bước`) : null),
      journey,
      p.total ? h("div", { class: "bar", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": p.total, "aria-valuenow": p.done }, h("div", { class: "bar__fill", style: `width:${Math.round(p.ratio * 100)}%` })) : null,
      note);
    fill(dragonSlot, M.isReady(idea)
      ? h("button", { class: "btn btn--dragon", type: "button", style: "margin-top:10px", onclick: () => store.makeDragon(id) }, "Vượt Vũ Môn — hoá rồng")
      : "");
  }

  function renderBanner() {
    let el = "";
    const hasKey = !!store.apiKey();
    if (idea.ai === "pending") {
      el = h("div", { class: "banner banner--busy" }, h("span", { html: icon("loop"), style: "display:grid" }), h("div", { class: "banner__body" }, "Đang ấp: Claude đang đặt tên, tìm ý tưởng liên quan và vạch lộ trình…"));
    } else if (idea.ai === "error" && !idea.steps.length) {
      const fixKey = ["bad_key", "no_key", "model", "billing", "spend_cap", "forbidden"].includes(idea.aiErr);
      el = h("div", { class: "banner banner--warn" }, h("span", { html: icon("alert"), style: "display:grid" }),
        h("div", { class: "banner__body" }, `Trứng chưa nở. ${aiErrorText(idea.aiErr)}`, h("br"),
          h("div", { class: "btnrow" },
            h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => hatch.enqueue(id, { front: true, manual: true }) }, "Ấp lại"),
            fixKey ? h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: app.openSettings }, "Mở Cài đặt") : null)));
    } else if (!idea.steps.length && idea.ai !== "done" && !idea.sample) {
      el = hasKey
        ? h("div", { class: "banner" }, h("span", { html: icon("egg"), style: "display:grid" }), h("div", { class: "banner__body" }, "Trứng chưa được ấp.", h("br"),
            h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => hatch.enqueue(id, { front: true, manual: true }) }, "Nhờ Claude ấp")))
        : h("div", { class: "banner" }, h("span", { html: icon("egg"), style: "display:grid" }), h("div", { class: "banner__body" },
            "Ý tưởng đã được lưu. Nối app với Claude để nó tự đặt tên, tìm liên kết và vạch lộ trình — hoặc tự viết các bước bên dưới.", h("br"),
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
    // Cá mẫu chỉ để xem: không gửi nội dung mẫu cho Claude (và không tốn tiền vì nó).
    replanBtn.hidden = !!idea.dragonAt || idea.sample;
    stepAdd.disabled = idea.steps.length >= M.LIMITS.steps;
    if (!force && sig === stepsSig) return;
    // Đang gõ dở trong một bước mà danh sách cần vẽ lại (ví dụ Claude vừa trả kết quả): chờ gõ xong rồi mới vẽ, kẻo mất chữ đang gõ.
    const typing = document.activeElement;
    if (typing && typing.classList && typing.classList.contains("step__text") && stepsList.contains(typing)) { stepsStale = true; return; }
    stepsStale = false;
    stepsSig = sig;
    stepsList.replaceChildren(...idea.steps.map((s) => {
      const text = h("textarea", { class: "step__text", rows: 1, maxlength: M.LIMITS.step, "aria-label": "Bước" });
      text.value = s.text;
      autoGrow(text);
      text.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); text.blur(); } });
      text.addEventListener("change", () => { if (text.value.trim()) store.editStep(id, s.id, text.value); else text.value = s.text; });
      return h("li", { class: "step" + (s.done ? " is-done" : "") },
        h("button", { class: "check", type: "button", role: "checkbox", "aria-checked": String(s.done), "aria-label": (s.done ? "Bỏ đánh dấu: " : "Đánh dấu đã xong: ") + s.text, onclick: () => store.toggleStep(id, s.id) }, h("i", { html: icon("check") })),
        text,
        h("button", { class: "step__del", type: "button", "aria-label": "Bỏ bước này", html: icon("x"), onclick: () => store.removeStep(id, s.id) }));
    }));
    if (!idea.steps.length) stepsList.append(h("li", { class: "muted small", style: "padding:4px 2px 6px" }, "Chưa có bước nào."));
  }

  // Gõ xong (rời khỏi ô) thì vẽ lại danh sách nếu lúc nãy đã hoãn.
  stepsList.addEventListener("focusout", () => setTimeout(() => { if (stepsStale && store.get(id)) renderSteps(true); }, 0));

  function renderLinks() {
    const cards = idea.links.map((l) => {
      const o = store.get(l.to);
      if (!o || o.status !== "active") return null;
      const c = h("canvas", { class: "portrait portrait--sm", width: 56, height: 42, "aria-hidden": "true" });
      requestAnimationFrame(() => drawPortrait(c, lookOf(o)));
      return h("div", { class: "linkcard" },
        h("button", { class: "linkcard__main", type: "button", onclick: () => app.openIdea(o.id) }, c,
          h("div", { class: "linkcard__body" }, h("div", { class: "linkcard__title" }, o.title), l.why ? h("div", { class: "linkcard__why" }, l.why) : null)),
        h("button", { class: "linkcard__x", type: "button", "aria-label": `Gỡ mối nối với ${o.title}`, html: icon("x"), onclick: () => store.unlink(id, o.id) }));
    }).filter(Boolean);
    links.replaceChildren(...(cards.length ? cards : [h("p", { class: "muted small", style: "margin:0" }, "Chưa bơi cùng ý tưởng nào. Claude sẽ tự nối khi thấy liên quan; cũng có thể tự nối.")]));
  }

  function renderNotes() {
    notes.replaceChildren(...idea.notes.map((n) => h("div", { class: "note" },
      h("div", { class: "note__body" }, n.text, h("span", { class: "note__at" }, M.agoText(n.at))),
      h("button", { class: "note__x", type: "button", "aria-label": "Xoá ghi chú", html: icon("x"), onclick: () => store.removeNote(id, n.id) }))));
  }

  function renderAll(force) { renderHead(); renderGrowth(); renderBanner(); renderText(); renderSteps(force); renderLinks(); renderNotes(); }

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
    // Trứng chưa từng được ấp: ấp trọn gói (đặt tên, liên kết, lộ trình) thay vì chỉ vạch lộ trình.
    if (!idea.steps.length && idea.ai !== "done") { hatch.enqueue(id, { front: true, manual: true }); return; }
    if (idea.steps.filter((s) => s.done).length >= M.LIMITS.steps) { toast(`Lộ trình đã đủ ${M.LIMITS.steps} bước và đều đã xong.`); return; }
    replanning = true; renderSteps();
    try {
      const res = await replan({ apiKey: store.apiKey(), model: store.settings().model, brief: M.ideaBrief(idea) });
      if (!store.get(id)) return;
      const snap = store.applyReplan(id, res);
      if (snap) toast("Đã vạch lại lộ trình.", { action: "Hoàn tác", onAction: () => { if (store.get(id)) store.undoReplan(id, snap); } });
      else toast("Claude chưa đưa ra được bước nào mới.");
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
          h("span", { class: "dot", style: `background:${species(c.id).main};width:14px;height:14px` }),
          h("span", { class: "opt__body" }, h("span", { class: "opt__name" }, c.name), h("span", { class: "opt__sub", style: "display:block" }, species(c.id).label)))))),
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
          h("button", { class: "row", type: "button", onclick: () => pick(o.id) }, h("span", { class: "dot", style: `background:${species(o.cat).main}` }),
            h("span", { class: "row__body" }, h("span", { class: "row__title" }, o.title)))));
        q.addEventListener("input", draw);
        host.append(q, list); draw();
      },
    });
    if (v) store.link(id, v, "");
  }

  async function doRelease() {
    store.release(id);
    toast("Đã thả về biển. Vẫn tìm lại được trong Cài đặt.", { action: "Hoàn tác", onAction: () => store.restore(id) });
  }
  async function doRemove() {
    if (!(await confirmBox({ title: "Xoá hẳn ý tưởng này?", text: `"${idea.title}" sẽ mất luôn, không lấy lại được. Nếu chỉ muốn cất đi, hãy dùng "Thả về biển".`, ok: "Xoá hẳn", danger: true }))) return;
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
    if (!mine) { if (ev.type === "edit" || ev.type === "steps" || ev.type === "hatch" || ev.type === "remove" || ev.type === "dragon") renderLinks(); return; }
    renderAll(ev.type === "reload" || ev.type === "hatch");
  });

  renderAll(true);
  return { id, close: sheet.close, el: sheet.el };
}
