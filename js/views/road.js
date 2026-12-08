// views/road.js — "Ga tới": bảng các ga kế tiếp của mọi tuyến. Nhìn một lượt là biết mỗi ý tưởng cần làm gì tiếp theo,
// đánh dấu đã qua ngay tại đây; có thể nhờ Claude nhìn cả bản đồ để gợi ý nên dồn sức vào đâu và ghép được những ý tưởng nào.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, toast, lineBadge } from "../ui.js";
import { ideaRow } from "./list.js";
import { insight, aiErrorText, AiError } from "../ai.js";

export function createRoadView(host, app) {
  let dirty = true, visible = false, thinking = false;
  const wrap = h("div", { class: "wrap" });
  host.append(wrap);

  /** Bốn con số: bao nhiêu tuyến chưa vạch, đang chạy, nằm ga, đã thông. */
  function board(s) {
    const cells = [["Chưa vạch tuyến", s.by.egg], ["Đang chạy", s.by.fry + s.by.young + s.by.adult - s.sleeping], ["Nằm ga", s.sleeping], ["Đã thông", s.by.dragon, true]];
    return h("div", { class: "board", role: "img", "aria-label": cells.map(([name, n]) => `${name}: ${n}`).join(", ") },
      ...cells.map(([name, n, gold]) => h("div", { class: "board__cell" + (n ? "" : " is-zero") + (gold ? " board__cell--gold" : "") }, h("div", { class: "board__n" }, String(n)), h("div", { class: "board__name" }, name))));
  }

  function nextRow(i) {
    const s = M.nextStep(i), ln = app.line(i.id), p = M.progress(i);
    return h("div", { class: "next", style: `--c:${ln ? ln.base : "#9aa2b2"}` },
      h("button", { class: "check", type: "button", role: "checkbox", "aria-checked": "false", "aria-label": `Đánh dấu đã qua: ${s.text}`, onclick: () => store.toggleStep(i.id, s.id) }, h("i", { html: icon("check") })),
      h("button", { class: "next__body", type: "button", onclick: () => app.openIdea(i.id) },
        h("div", { class: "next__step" }, s.text),
        h("div", { class: "next__idea" }, lineBadge(ln), h("span", { class: "t" }, i.title), h("span", null, `· ${p.done}/${p.total}`))));
  }

  function insightCard(all) {
    const ins = store.meta().insight;
    const real = all.filter((i) => !i.sample);
    const kids = [h("h3", { class: "card__title" }, h("span", { html: icon("spark"), style: "display:grid" }), "Nhìn cả bản đồ")];
    if (ins && ins.pattern) {
      kids.push(h("p", null, ins.pattern));
      const f = ins.focus && store.get(ins.focus.id);
      if (f && f.status === "active" && !f.dragonAt) {
        kids.push(h("p", { style: "margin-top:10px;color:var(--ink)" }, h("b", null, "Nên dồn sức: "),
          h("button", { class: "focuslink", type: "button", onclick: () => app.openIdea(f.id) }, f.title), ins.focus.why ? ` — ${ins.focus.why}` : ""));
      }
      ins.combos.forEach((c, idx) => {
        const a = store.get(c.a), b = store.get(c.b);
        kids.push(h("div", { class: "combo" },
          h("div", { class: "combo__from" }, a && b ? `Ghép: ${a.title} + ${b.title}` : "Gợi ý ghép"),
          h("p", { class: "combo__idea" }, c.idea),
          c.why ? h("div", { class: "combo__from", style: "margin-bottom:8px" }, c.why) : null,
          c.used ? h("span", { class: "pill pill--gold" }, "đã mở tuyến")
            : h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("plus") + "<span>Mở tuyến mới</span>", onclick: () => { app.addIdea(c.idea, [c.a, c.b].filter((x) => store.get(x))); store.markComboUsed(idx); } })));
      });
      kids.push(h("p", { class: "small muted", style: "margin-top:10px" }, `Soi ${M.agoText(ins.at)}.`));
    } else {
      kids.push(h("p", null, "Nhờ Claude nhìn toàn bộ kho: ý tưởng nào thật ra thuộc về nhau, nên dồn sức vào đâu, ghép được cái gì thành ý tưởng mới."));
    }
    kids.push(h("div", { class: "btnrow", style: "margin-top:12px" },
      h("button", { class: "btn btn--sm", type: "button", disabled: thinking || real.length < 3, html: icon(thinking ? "loop" : "spark") + `<span>${thinking ? "Đang soi…" : ins && ins.pattern ? "Soi lại" : "Soi cả bản đồ"}</span>`, onclick: runInsight }),
      real.length < 3 ? h("span", { class: "small muted", style: "align-self:center" }, "Cần ít nhất 3 ý tưởng của bạn (không tính tuyến mẫu).") : null));
    return h("div", { class: "card card--gold" }, ...kids);
  }

  async function runInsight() {
    if (!store.apiKey()) { toast("Cần nối app với Claude trước.", { action: "Cài đặt", onAction: app.openSettings }); return; }
    thinking = true; render();
    try {
      const res = await insight({ apiKey: store.apiKey(), model: store.settings().model, lines: M.contextLines(store.all(), { limit: 200 }) });
      store.setInsight({ ...res, at: Date.now() });
    } catch (e) {
      toast(aiErrorText(e instanceof AiError ? e.code : "unknown"));
    } finally { thinking = false; render(); }
  }

  function render() {
    dirty = false;
    const now = Date.now();
    const all = store.active();
    const s = M.stats(all, now);
    const kids = [h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "Ga tới"), h("span", { class: "panel__sub" }, s.stepsTotal ? `${s.stepsDone}/${s.stepsTotal} ga đã qua` : ""))];
    if (!all.length) {
      kids.push(h("div", { class: "empty" }, h("b", null, "Chưa có tuyến nào"), "Ghi một ý tưởng, các ga của nó sẽ hiện ở đây."));
      wrap.replaceChildren(...kids); return;
    }
    kids.push(board(s));

    const ready = all.filter(M.isReady);
    if (ready.length) {
      kids.push(h("h3", { class: "group__title" }, "Tới ga cuối, chờ cắt băng", h("span", { class: "n" }, String(ready.length))));
      for (const i of ready) kids.push(ideaRow(i, app, now));
    }
    const todo = all.filter((i) => M.nextStep(i) && !i.dragonAt).sort((a, b) => b.touched - a.touched);
    const awake = todo.filter((i) => M.sleepLevel(i, now) < 2), asleep = todo.filter((i) => M.sleepLevel(i, now) === 2);
    if (awake.length) {
      kids.push(h("h3", { class: "group__title" }, "Ga tới của từng tuyến", h("span", { class: "n" }, String(awake.length))));
      for (const i of awake) kids.push(nextRow(i));
    }
    if (asleep.length) {
      kids.push(h("h3", { class: "group__title" }, "Tàu đang nằm ga — qua một ga là chạy lại", h("span", { class: "n" }, String(asleep.length))));
      for (const i of asleep) kids.push(nextRow(i));
    }
    const drafts = all.filter((i) => M.stageOf(i) === "egg").sort((a, b) => b.created - a.created);
    if (drafts.length) {
      kids.push(h("h3", { class: "group__title" }, "Mới ghi, chưa vạch tuyến", h("span", { class: "n" }, String(drafts.length))));
      for (const i of drafts) kids.push(ideaRow(i, app, now));
    }
    kids.push(insightCard(all));
    const done = all.filter((i) => i.dragonAt).sort((a, b) => b.dragonAt - a.dragonAt);
    if (done.length) {
      kids.push(h("h3", { class: "group__title" }, "Đã thông tuyến", h("span", { class: "n" }, String(done.length))));
      for (const i of done) kids.push(ideaRow(i, app, now));
    }
    wrap.replaceChildren(...kids);
  }

  store.subscribe((ev) => { if (ev.type === "save-failed") return; if (visible) render(); else dirty = true; });
  return {
    show() { visible = true; if (dirty) render(); },
    hide() { visible = false; },
  };
}
