// views/road.js — "Lộ trình": nhìn một lượt xem cả đàn đã lớn tới đâu và bước tiếp theo của từng ý tưởng là gì.
// Đánh dấu xong ngay tại đây; có thể nhờ Claude nhìn cả bể để gợi ý nên dồn sức vào đâu và ghép được những ý tưởng nào.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, toast } from "../ui.js";
import { drawPortrait, species } from "../art.js";
import { ideaRow } from "./list.js";
import { insight, aiErrorText, AiError } from "../ai.js";

export function createRoadView(host, app) {
  let dirty = true, visible = false, thinking = false;
  const wrap = h("div", { class: "wrap" });
  host.append(wrap);

  function evoStrip(s) {
    return h("div", { class: "evo", role: "img", "aria-label": M.STAGES.map((st) => `${st.name}: ${s.by[st.id]}`).join(", ") },
      ...M.STAGES.map((st) => {
        const c = h("canvas", { width: 58, height: 43 });
        requestAnimationFrame(() => drawPortrait(c, { cat: "kinhdoanh", seed: 7, stage: st.id, sleep: 0, ready: false }));
        return h("div", { class: "evo__cell" + (s.by[st.id] ? "" : " is-zero"), title: st.desc }, c, h("div", { class: "evo__n" }, String(s.by[st.id])), h("div", { class: "evo__name" }, st.name));
      }));
  }

  function nextRow(i) {
    const s = M.nextStep(i);
    return h("div", { class: "next" },
      h("button", { class: "check", type: "button", role: "checkbox", "aria-checked": "false", "aria-label": `Đánh dấu đã xong: ${s.text}`, onclick: () => store.toggleStep(i.id, s.id) }, h("i", { html: icon("check") })),
      h("button", { class: "next__body", type: "button", onclick: () => app.openIdea(i.id) },
        h("div", { class: "next__step" }, s.text),
        h("div", { class: "next__idea" }, h("span", { class: "dot", style: `background:${species(i.cat).main}` }), h("span", { class: "t" }, i.title), h("span", null, `· ${M.progress(i).done}/${M.progress(i).total}`))));
  }

  function insightCard(all) {
    const ins = store.meta().insight;
    const real = all.filter((i) => !i.sample);
    const kids = [h("h3", { class: "card__title" }, h("span", { html: icon("spark"), style: "display:grid" }), "Nhìn cả bể")];
    if (ins && ins.pattern) {
      kids.push(h("p", null, ins.pattern));
      const f = ins.focus && store.get(ins.focus.id);
      if (f && f.status === "active" && !f.dragonAt) {
        kids.push(h("p", { style: "margin-top:10px;color:var(--ink)" }, h("b", null, "Nên dồn sức: "),
          h("button", { type: "button", style: "color:var(--gold);font-weight:800;text-align:left", onclick: () => app.openIdea(f.id) }, f.title), ins.focus.why ? ` — ${ins.focus.why}` : ""));
      }
      ins.combos.forEach((c, idx) => {
        const a = store.get(c.a), b = store.get(c.b);
        kids.push(h("div", { class: "combo" },
          h("div", { class: "combo__from" }, a && b ? `Ghép: ${a.title} + ${b.title}` : "Gợi ý ghép"),
          h("p", { class: "combo__idea" }, c.idea),
          c.why ? h("div", { class: "combo__from", style: "margin-bottom:8px" }, c.why) : null,
          c.used ? h("span", { class: "pill pill--gold" }, "đã thả vào bể")
            : h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("plus") + "<span>Thả vào bể</span>", onclick: () => { app.addIdea(c.idea, [c.a, c.b].filter((x) => store.get(x))); store.markComboUsed(idx); } })));
      });
      kids.push(h("p", { class: "small muted", style: "margin-top:10px" }, `Soi ${M.agoText(ins.at)}.`));
    } else {
      kids.push(h("p", null, "Nhờ Claude nhìn toàn bộ kho: ý tưởng nào thật ra thuộc về nhau, nên dồn sức vào đâu, ghép được cái gì thành ý tưởng mới."));
    }
    kids.push(h("div", { class: "btnrow", style: "margin-top:12px" },
      h("button", { class: "btn btn--sm", type: "button", disabled: thinking || real.length < 3, html: icon(thinking ? "loop" : "spark") + `<span>${thinking ? "Đang soi…" : ins && ins.pattern ? "Soi lại" : "Soi cả bể"}</span>`, onclick: runInsight }),
      real.length < 3 ? h("span", { class: "small muted", style: "align-self:center" }, "Cần ít nhất 3 ý tưởng.") : null));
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
    const kids = [h("div", { class: "panel__head" }, h("h2", { class: "panel__title" }, "Lộ trình"), h("span", { class: "panel__sub" }, s.stepsTotal ? `${s.stepsDone}/${s.stepsTotal} bước đã xong` : ""))];
    if (!all.length) {
      kids.push(h("div", { class: "empty" }, h("b", null, "Chưa có gì để theo dõi"), "Thả một ý tưởng vào bể, lộ trình của nó sẽ hiện ở đây."));
      wrap.replaceChildren(...kids); return;
    }
    kids.push(evoStrip(s));

    const ready = all.filter(M.isReady);
    if (ready.length) {
      kids.push(h("h3", { class: "group__title" }, "Sẵn sàng hoá rồng", h("span", { class: "n" }, String(ready.length))));
      for (const i of ready) kids.push(ideaRow(i, app, now));
    }
    const todo = all.filter((i) => M.nextStep(i) && !i.dragonAt).sort((a, b) => b.touched - a.touched);
    const awake = todo.filter((i) => M.sleepLevel(i, now) < 2), asleep = todo.filter((i) => M.sleepLevel(i, now) === 2);
    if (awake.length) {
      kids.push(h("h3", { class: "group__title" }, "Bước tiếp theo", h("span", { class: "n" }, String(awake.length))));
      for (const i of awake) kids.push(nextRow(i));
    }
    if (asleep.length) {
      kids.push(h("h3", { class: "group__title" }, "Đang ngủ — một bước nhỏ là thức", h("span", { class: "n" }, String(asleep.length))));
      for (const i of asleep) kids.push(nextRow(i));
    }
    const eggs = all.filter((i) => M.stageOf(i) === "egg").sort((a, b) => b.created - a.created);
    if (eggs.length) {
      kids.push(h("h3", { class: "group__title" }, "Trứng chưa có lộ trình", h("span", { class: "n" }, String(eggs.length))));
      for (const i of eggs) kids.push(ideaRow(i, app, now));
    }
    kids.push(insightCard(all));
    const dragons = all.filter((i) => i.dragonAt).sort((a, b) => b.dragonAt - a.dragonAt);
    if (dragons.length) {
      kids.push(h("h3", { class: "group__title" }, "Đã hoá rồng", h("span", { class: "n" }, String(dragons.length))));
      for (const i of dragons) kids.push(ideaRow(i, app, now));
    }
    wrap.replaceChildren(...kids);
  }

  store.subscribe((ev) => { if (ev.type === "save-failed") return; if (visible) render(); else dirty = true; });
  return {
    show() { visible = true; if (dirty) render(); },
    hide() { visible = false; },
  };
}
