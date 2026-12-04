// app.js — khởi động app và nối các phần với nhau: bể cá, ô thả ý tưởng, ba màn hình, trang ý tưởng, cài đặt.

import * as store from "./store.js";
import * as M from "./model.js";
import { h, icon, toast, autoGrow, topSheet } from "./ui.js";
import { createTank } from "./tank.js";
import { openIdeaSheet } from "./views/idea.js";
import { createListView } from "./views/list.js";
import { createRoadView } from "./views/road.js";
import { openSettings, backupOverdue } from "./views/settings.js";
import * as hatch from "./hatch.js";
import { createVoice, voiceSupported } from "./voice.js";
import { sampleIdeas } from "./samples.js";

const $ = (id) => document.getElementById(id);

store.load();

/* ------------------------------ Bể cá ------------------------------ */

const canvas = $("tank");
const tank = createTank(canvas, { onSelect: (id) => (id ? openIdea(id) : closeIdea()) });

function tankList() {
  const now = Date.now();
  return store.active().map((i) => ({
    id: i.id, title: i.title, cat: i.cat, seed: i.seed, stage: M.stageOf(i), ready: M.isReady(i), sleep: M.sleepLevel(i, now),
    pending: i.ai === "pending", error: i.ai === "error" && !i.steps.length, links: i.links.map((l) => l.to),
  }));
}

/* ------------------------------ Trang ý tưởng ------------------------------ */

let ideaSheet = null;

const app = {
  openIdea, openSettings: () => openSettings(app),
  /** Thả một ý tưởng mới vào bể; `linkTo` là các ý tưởng gốc cần nối sẵn (khi ghép ý tưởng). */
  addIdea(text, linkTo = []) {
    const idea = store.addIdea(text);
    for (const id of linkTo) store.link(idea.id, id, "ghép từ gợi ý khi soi cả bể");
    if (store.apiKey()) hatch.enqueue(idea.id);
    return idea;
  },
  onClose() { ideaSheet = null; tank.select(null); renderHints(); },
  onLayout(el) { if (ideaSheet) tank.select(ideaSheet.id, focusRect(el)); },
};

/** Khoảng bể còn nhìn thấy khi trang ý tưởng đang mở: phía trên tấm trượt (điện thoại) hoặc bên trái nó (màn hình rộng). */
function focusRect(el) {
  // Tính theo kích thước của tấm trượt chứ không theo vị trí đang hiện: lúc nó còn đang trượt vào thì vị trí chưa đúng.
  const top = $("top").querySelector(".brand").getBoundingClientRect().bottom + 8;
  if (innerWidth >= 900) return { x: 0, y: top, w: Math.max(120, innerWidth - el.offsetWidth - 24), h: Math.max(100, innerHeight - $("dock").offsetHeight - top - 40) };
  return { x: 0, y: top, w: innerWidth, h: Math.max(70, innerHeight - el.offsetHeight - top - 8) };
}

function openIdea(id) {
  if (!store.get(id)) return;
  if (ideaSheet && ideaSheet.id === id) return;
  if (ideaSheet) { const old = ideaSheet; ideaSheet = null; old.close(); }
  // Trang ý tưởng mở trên nền bể: đang ở Kho hay Lộ trình thì quay về bể để thấy con cá.
  for (let s = topSheet(); s && !s.clear; s = topSheet()) s.close();
  setView("tank");
  ideaSheet = openIdeaSheet(id, app);
  if (ideaSheet) tank.select(id, focusRect(ideaSheet.el));
  renderHints();
}
function closeIdea() { if (ideaSheet) ideaSheet.close(); }

/* ------------------------------ Ba màn hình ------------------------------ */

const views = { tank: $("view-tank"), list: $("view-list"), road: $("view-road") };
const listView = createListView(views.list, app);
const roadView = createRoadView(views.road, app);
let view = "tank";

function setView(name) {
  if (name === view) return;
  view = name;
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  $("tabs").dataset.view = name; document.body.dataset.view = name;
  for (const b of $("tabs").querySelectorAll(".tab")) { if (b.dataset.view === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  if (name === "list") listView.show(); else listView.hide();
  if (name === "road") roadView.show(); else roadView.hide();
  if (name !== "tank") closeIdea();
  $("statline").hidden = name !== "tank"; $("nudges").hidden = name !== "tank";
  $("btn-labels").hidden = name !== "tank";
  updateRunning();
}
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
$("tabs").dataset.view = view;
$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest(".tab");
  if (!b || b.dataset.view === view) return;
  // Trình duyệt có View Transitions thì màn cũ tan dần sang màn mới; không có thì đổi ngay.
  if (document.startViewTransition && !calmMotion) document.startViewTransition(() => setView(b.dataset.view));
  else setView(b.dataset.view);
});
/** Rung rất nhẹ (máy Android): xác nhận một thao tác vừa có hiệu lực. */
const buzz = (p) => {
  // Trình duyệt chỉ cho rung sau khi người dùng đã chạm vào trang; chưa chạm mà gọi thì nó ghi lỗi vào nhật ký.
  const touched = !navigator.userActivation || navigator.userActivation.hasBeenActive;
  try { if (navigator.vibrate && !calmMotion && touched) navigator.vibrate(p); } catch (e) { /* máy không cho rung */ }
};
const TAB_ICONS = { tank: "fish", list: "list", road: "route" };
for (const b of $("tabs").querySelectorAll(".tab")) b.querySelector(".tab__ico").innerHTML = icon(TAB_ICONS[b.dataset.view]);

function updateRunning() {
  if (document.visibilityState === "visible" && view === "tank") tank.start(); else tank.stop();
}
document.addEventListener("visibilitychange", updateRunning);

/* ------------------------------ Thanh trên ------------------------------ */

$("btn-settings").innerHTML = icon("gear");
$("btn-settings").addEventListener("click", () => openSettings(app));
$("btn-labels").innerHTML = icon("label");
$("btn-labels").addEventListener("click", () => {
  const on = effectiveLabels();
  store.setSetting("labels", on ? "off" : "on");
});
const effectiveLabels = () => { const l = store.settings().labels; return l === "on" || (l === "auto" && store.active().length <= 14); };

function renderTop() {
  const all = store.active(), s = M.stats(all);
  const chips = [], items = [];
  if (s.active) items.push(h("span", { class: "stats__item" }, h("b", null, String(s.active)), "ý tưởng"));
  const growing = s.by.fry + s.by.young + s.by.adult;
  if (growing) items.push(h("span", { class: "stats__item" }, h("b", null, String(growing)), "đang lớn"));
  if (s.by.dragon) items.push(h("span", { class: "stats__item stats__item--gold" }, h("b", null, String(s.by.dragon)), "rồng"));
  if (s.sleeping) items.push(h("span", { class: "stats__item" }, h("b", null, String(s.sleeping)), "đang ngủ"));
  if (items.length) chips.push(h("div", { class: "stats" }, ...items));
  const ready = all.filter(M.isReady);
  if (ready.length) chips.push(h("button", { class: "stat stat--act", type: "button", onclick: () => openIdea(ready[0].id) }, h("span", { html: icon("spark"), style: "display:grid" }), ready.length > 1 ? `${ready.length} sẵn sàng hoá rồng` : "1 sẵn sàng hoá rồng"));
  if (all.some((i) => i.sample)) chips.push(h("button", { class: "stat stat--btn", type: "button", onclick: () => store.removeSamples() }, "Dọn cá mẫu", h("span", { html: icon("x"), style: "display:grid" })));
  $("statline").replaceChildren(...chips);
  $("btn-labels").setAttribute("aria-pressed", String(effectiveLabels()));
  const gear = $("btn-settings");
  const badge = gear.querySelector(".badge");
  if (backupOverdue()) { if (!badge) gear.append(h("span", { class: "badge", title: "Lâu rồi chưa sao lưu" })); }
  else if (badge) badge.remove();
}

/* ------------------------------ Gợi ý trong bể ------------------------------ */

function renderHints() {
  const all = store.active();
  const empty = $("tank-empty");
  if (!all.length) {
    empty.hidden = false;
    if (!empty.firstChild) {
      empty.append(
        h("h2", null, "Bể còn trống"),
        h("p", null, "Nghĩ ra điều gì, cứ gõ hoặc nói vào ô bên dưới. Mỗi ý tưởng là một quả trứng: có lộ trình thì nở thành cá, làm từng bước thì cá lớn dần, làm xong thì hoá rồng."),
        h("div", { class: "btnrow" },
          h("button", { class: "btn btn--sm", type: "button", onclick: () => $("capture-text").focus() }, "Thả ý tưởng đầu tiên"),
          h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => store.addMany(sampleIdeas()) }, "Xem bể mẫu")));
    }
  } else empty.hidden = true;

  const nudges = [];
  const hasKey = !!store.apiKey();
  const eggs = all.filter(hatch.needsHatch);
  const hardErr = eggs.filter((i) => i.ai === "error");
  const pending = all.filter((i) => i.ai === "pending");
  if (pending.length) nudges.push(h("div", { class: "nudge nudge--busy" }, h("span", { html: icon("loop"), style: "display:grid" }), pending.length > 1 ? `Đang ấp ${pending.length} quả trứng…` : "Đang ấp trứng…"));
  else if (eggs.length && !hasKey) nudges.push(h("button", { class: "nudge", type: "button", onclick: () => openSettings(app) }, h("span", { html: icon("egg"), style: "display:grid" }), h("span", null, `${eggs.length} trứng chờ ấp · `, h("em", null, "Nối với Claude"))));
  else if (hardErr.length) nudges.push(h("button", { class: "nudge", type: "button", onclick: () => openIdea(hardErr[0].id) }, h("span", { html: icon("alert"), style: "display:grid" }), h("span", null, `${hardErr.length} trứng chưa nở · `, h("em", null, "Xem vì sao"))));
  else if (eggs.length) nudges.push(h("button", { class: "nudge", type: "button", onclick: () => hatch.hatchAll() }, h("span", { html: icon("egg"), style: "display:grid" }), h("span", null, h("em", null, `Ấp ${eggs.length} quả trứng đang chờ`))));
  $("nudges").replaceChildren(...(ideaSheet ? [] : nudges.slice(0, 1)));
}

/* ------------------------------ Ô thả ý tưởng ------------------------------ */

const form = $("capture"), text = $("capture-text"), send = $("capture-send"), mic = $("capture-mic");
send.innerHTML = icon("send"); mic.innerHTML = icon("mic");
const fitText = autoGrow(text, 132);
text.value = store.draft();
const syncSend = () => { send.disabled = !text.value.trim(); };
syncSend();
text.addEventListener("input", () => { syncSend(); store.setDraft(text.value); });
text.addEventListener("keydown", (e) => {
  // Bàn phím máy tính: Enter để thả, Shift+Enter xuống dòng. Trên điện thoại phím Enter xuống dòng, thả bằng nút.
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover) and (pointer: fine)").matches) { e.preventDefault(); if (form.requestSubmit) form.requestSubmit(); else send.click(); }
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = text.value.trim();
  if (!v) return;
  // Đang nghe dở mà bấm thả: bỏ luôn lượt nghe đó, kẻo chữ nhận về sau lại hiện vào ô vừa xoá.
  if (voice) voice.cancel();
  text.value = ""; store.setDraft(""); syncSend(); fitText();
  app.addIdea(v);
  if (view !== "tank") toast("Đã thả vào bể.");
});

let voice = null, voiceBase = "";
if (voiceSupported) {
  mic.hidden = false;
  voice = createVoice({
    // fin và interim là toàn bộ chữ của lượt nói hiện tại (cộng dồn từ đầu lượt), nên luôn ghép với phần chữ có sẵn trước lượt đó.
    onText(fin, interim) {
      text.value = [voiceBase, fin, interim].filter(Boolean).join(" ");
      fitText(); syncSend(); store.setDraft(text.value);
    },
    onState(on) { mic.classList.toggle("is-on", on); form.classList.toggle("is-listening", on); mic.setAttribute("aria-pressed", String(on)); mic.title = on ? "Dừng nghe" : "Nói ý tưởng"; },
    onError(code) {
      toast(code === "denied" ? "Trình duyệt chưa cho app dùng micro. Bật quyền micro, hoặc dùng nút micro trên bàn phím."
        : code === "nomic" ? "Không tìm thấy micro trên máy này."
        : code === "network" ? "Nhận giọng nói cần có mạng." : "Máy chưa nghe được. Thử lại, hoặc dùng nút micro trên bàn phím.");
    },
  });
  // Chỉ ghi nhớ "chữ có sẵn" lúc BẮT ĐẦU một lượt nói; bấm lần nữa để dừng thì giữ nguyên mốc đó.
  mic.addEventListener("click", () => { if (!voice.isOn()) voiceBase = text.value.trim(); voice.toggle(); });
}

/* ------------------------------ Kích thước ------------------------------ */

function measure() {
  // (Đo bằng chiều cao của chính thanh dưới, không theo vị trí trên màn hình: lúc trang ý tưởng mở, thanh này trượt xuống khuất.)
  const top = $("top").getBoundingClientRect().bottom, dockH = $("dock").offsetHeight;
  document.documentElement.style.setProperty("--top-h", Math.round(top) + "px");
  document.documentElement.style.setProperty("--dock-h", dockH + "px");
  // Mặt cát của bể tính theo thanh dưới lúc ô nhập còn một dòng: gõ nhiều dòng thì cát không nhảy lên xuống.
  const extra = Math.max(0, text.offsetHeight - 40);
  tank.setInsets({ top: Math.round(top), bottom: Math.round(dockH - extra) });
}
new ResizeObserver(measure).observe($("dock"));
new ResizeObserver(measure).observe($("top"));
addEventListener("resize", measure);
// iPhone: bàn phím hiện lên không làm trang co lại, nên tự đẩy thanh dưới lên trên bàn phím. (Android tự co trang, khoảng này bằng 0.)
if (window.visualViewport) {
  const vv = window.visualViewport;
  const lift = () => { const kb = innerHeight - vv.height - vv.offsetTop; document.documentElement.style.setProperty("--kb", (kb > 80 ? Math.round(kb) : 0) + "px"); };
  vv.addEventListener("resize", lift); vv.addEventListener("scroll", lift);
}

/* ------------------------------ Theo dõi thay đổi ------------------------------ */

store.subscribe((ev) => {
  if (ev.type === "save-failed") { toast("Máy không lưu được nữa (bộ nhớ của trình duyệt đã đầy hoặc bị chặn). Hãy tải file sao lưu trong Cài đặt."); return; }
  if (ev.type === "settings") { tank.setLabels(store.settings().labels); tank.setCalm(store.settings().calm); renderTop(); return; }
  if (ev.type !== "key" && ev.type !== "insight") tank.sync(tankList(), ev);
  if (ev.type === "dragon") {
    const p = tank.where(ev.id), i = store.get(ev.id);
    if (tank.renderer().indexOf("2d") === 0) { // máy không có WebGL: loé sáng bằng một lớp phủ
      const f = h("div", { class: "flash" });
      if (p) { f.style.setProperty("--fx", `${Math.round((p.x / innerWidth) * 100)}%`); f.style.setProperty("--fy", `${Math.round((p.y / innerHeight) * 100)}%`); }
      document.body.append(f); setTimeout(() => f.remove(), 1200);
    }
    if (i) {
      // Lễ vượt Vũ Môn: dòng chữ vàng hiện giữa màn hình trong lúc con cá hoá rồng trong bể.
      // Trên điện thoại, trang ý tưởng lùi xuống để nhường cả màn hình cho con rồng.
      if (innerWidth < 900) closeIdea();
      const rite = h("div", { class: "rite", role: "status" }, h("div", { class: "rite__k" }, "Vượt Vũ Môn"), h("div", { class: "rite__t" }, "Hoá rồng"), h("div", { class: "rite__s" }, i.title));
      document.body.append(rite); document.body.classList.add("is-rite");
      setTimeout(() => { rite.remove(); document.body.classList.remove("is-rite"); }, 3500);
    }
    buzz([18, 60, 18, 60, 40]);
  }
  if (ev.type === "hatch") buzz([12, 40, 12]);
  if (ev.type === "steps" && ev.id) buzz(8);
  if (ev.type === "hatch" && ev.linked && ev.linked.length && !ideaSheet) {
    const i = store.get(ev.id), o = store.get(ev.linked[0]);
    if (i && o) toast(ev.linked.length > 1 ? `"${i.title}" vừa nhập đàn với ${ev.linked.length} ý tưởng khác.` : `"${i.title}" vừa nhập đàn với "${o.title}".`, { action: "Xem", onAction: () => openIdea(i.id) });
  }
  if (ev.type === "steps" && ev.grew && ev.after !== "dragon") { const st = M.stageInfo(ev.after); if (!ideaSheet) toast(`Lớn thêm rồi: giờ là ${st.name.toLowerCase()}.`); }
  renderTop(); renderHints();
});

/* ------------------------------ Khởi động ------------------------------ */

tank.setLabels(store.settings().labels);
tank.setCalm(store.settings().calm);
measure();
tank.sync(tankList(), null);
renderTop(); renderHints();
updateRunning();
hatch.boot();

// Mở từ lối tắt hoặc từ nút "Chia sẻ" của app khác (Android): chữ được điền sẵn vào ô, chưa tự thả.
{
  const u = new URL(location.href);
  const shared = [u.searchParams.get("title"), u.searchParams.get("text"), u.searchParams.get("url")].filter(Boolean).join("\n").trim();
  if (shared) { text.value = (text.value ? text.value + "\n" : "") + shared.slice(0, 4000); store.setDraft(text.value); syncSend(); fitText(); }
  if (shared || u.searchParams.has("new")) { setTimeout(() => text.focus(), 300); history.replaceState(null, "", u.pathname); }
}

// Mỗi phút xem lại một lần: cá để lâu thì lờ đờ rồi ngủ, kể cả khi app vẫn đang mở.
setInterval(() => { if (document.visibilityState === "visible") { tank.sync(tankList(), null); renderTop(); } }, 60_000);

// Khi phát triển trên máy tính: để lộ vài tay nắm cho bài kiểm thử tự động điều khiển app.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) globalThis.__byt = { store, tank, app, hatch, M };

// Lưu sẵn app để mở được khi mất mạng. Khi đang phát triển trên máy tính (localhost) thì không bật, trừ khi thêm ?sw=1.
if ("serviceWorker" in navigator && (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || new URL(location.href).searchParams.has("sw"))) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
