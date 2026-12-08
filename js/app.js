// app.js — khởi động app và nối các phần với nhau: bản đồ tuyến tàu, ô ghi ý tưởng, ba màn hình, trang ý tưởng, cài đặt.

import * as store from "./store.js";
import * as M from "./model.js";
import { h, icon, toast, autoGrow, topSheet } from "./ui.js";
import { createMap } from "./map.js";
import { openIdeaSheet } from "./views/idea.js";
import { openLinkSheet } from "./views/link.js";
import { createListView } from "./views/list.js";
import { createRoadView } from "./views/road.js";
import { openSettings, backupOverdue } from "./views/settings.js";
import * as hatch from "./hatch.js";
import { createVoice, voiceSupported } from "./voice.js";
import { sampleIdeas } from "./samples.js";

const $ = (id) => document.getElementById(id);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

store.load();

const calmMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Không cho tàu chạy lướt: máy đặt "giảm chuyển động", hoặc người dùng bật "Bản đồ đứng yên" trong Cài đặt. */
const isStill = () => calmMotion || !!store.settings().calm;

/* ------------------------------ Bản đồ ------------------------------ */

let view = "map";
/** Tấm đang mở cạnh bản đồ (trang một ý tưởng, hoặc tấm của một mối nối): { kind, key, target, close, el } */
let side = null, switching = false;

/** Khoảng màn hình còn nhìn thấy bản đồ: giữa thanh trên và thanh dưới, hoặc phía trên tấm đang mở (điện thoại). */
function freeBand(el) {
  const top = $("top").getBoundingClientRect().bottom + 4, dockTop = innerHeight - $("dock").offsetHeight;
  if (!el || innerWidth >= 900) return { top, bottom: Math.max(top + 80, dockTop - 8), pad: 0 };
  return { top, bottom: Math.max(top + 70, innerHeight - el.offsetHeight - 6), pad: el.offsetHeight };
}

const query = new URLSearchParams(location.search);
const map = createMap({
  scroller: $("view-map"), svg: $("map"), meas: $("meas"), statEl: $("statline"), newsEl: $("news"), spaceEl: $("map-space"),
  source: { active: () => store.active(), all: () => store.all() },
  onLine: (id) => openIdea(id), onLink: (k) => openLink(k), onBlank: () => closeSide(),
  band: () => freeBand(null), still: isStill(),
  // (chỉ khi phát triển trên máy tính) ?tu=3: coi như lượt mở trước là 3 ngày trước, để xem thẻ "Từ lần trước"
  since: LOCAL && query.has("tu") ? Date.now() - Number(query.get("tu")) * M.DAY : null,
});
// Đăng ký trước mọi màn hình khác: kho vừa đổi thì ai hỏi số tuyến, màu tuyến cũng nhận được số mới.
store.subscribe(() => map.invalidate());

/* ------------------------------ Trang ý tưởng, tấm mối nối ------------------------------ */

const app = {
  openIdea, openLink, openSettings: () => openSettings(app),
  /** Biển số và màu tuyến của một ý tưởng: { n, color, draft, complete, … } */
  line: (id) => map.line(id),
  /** Sơ đồ tuyến duỗi thẳng (chuỗi SVG, chữ người dùng đã được làm sạch). */
  strip: (id) => map.strip(id),
  /** Ghi một ý tưởng mới lên bản đồ; `linkTo` là các ý tưởng gốc cần nối sẵn (khi ghép ý tưởng). */
  addIdea(text, linkTo = []) {
    const idea = store.addIdea(text);
    for (const id of linkTo) store.link(idea.id, id, "ghép từ gợi ý khi soi cả bản đồ");
    if (store.apiKey()) hatch.enqueue(idea.id);
    return idea;
  },
  onClose() { if (switching) return; side = null; map.focus(null); renderHints(); },
  onLayout(el) { if (side && side.el === el) map.focus(side.target, freeBand(el)); },
};

function openSide(kind, key, target, make) {
  if (side) { const old = side; switching = true; old.close(); switching = false; side = null; }
  // Tấm chi tiết mở trên nền bản đồ: đang ở Kho hay Ga tới thì quay về bản đồ để thấy tuyến.
  for (let s = topSheet(); s && !s.clear; s = topSheet()) s.close();
  setView("map");
  const sh = make();
  if (!sh) { map.focus(null); return; }
  side = { kind, key, target, close: sh.close, el: sh.el };
  map.focus(target, freeBand(sh.el));
}
function openIdea(id) {
  const i = store.get(id);
  if (!i || i.status !== "active") return;
  if (side && side.kind === "idea" && side.key === id) return;
  openSide("idea", id, { line: id }, () => openIdeaSheet(id, app));
}
function openLink(k) {
  if (!store.get(k.a) || !store.get(k.b)) return;
  const key = k.a < k.b ? `${k.a}|${k.b}` : `${k.b}|${k.a}`;
  if (side && side.kind === "link" && side.key === key) return;
  openSide("link", key, { link: [k.a, k.b], at: k.at }, () => openLinkSheet(k, app));
}
function closeSide() { if (side) side.close(); }

/* ------------------------------ Ba màn hình ------------------------------ */

const views = { map: $("view-map"), list: $("view-list"), road: $("view-road") };
const listView = createListView(views.list, app);
const roadView = createRoadView(views.road, app);

function setView(name) {
  if (name === view) return;
  view = name;
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  $("tabs").dataset.view = name; document.body.dataset.view = name;
  for (const b of $("tabs").querySelectorAll(".tab")) { if (b.dataset.view === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  if (name === "list") listView.show(); else listView.hide();
  if (name === "road") roadView.show(); else roadView.hide();
  if (name === "map") map.show(); else { closeSide(); map.hide(); }
}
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
const TAB_ICONS = { map: "map", list: "list", road: "route" };
for (const b of $("tabs").querySelectorAll(".tab")) b.querySelector(".tab__ico").innerHTML = icon(TAB_ICONS[b.dataset.view]);

/* ------------------------------ Thanh trên ------------------------------ */

$("btn-settings").innerHTML = icon("gear");
$("btn-settings").addEventListener("click", () => openSettings(app));

function renderGear() {
  const gear = $("btn-settings"), badge = gear.querySelector(".badge");
  if (backupOverdue()) { if (!badge) gear.append(h("span", { class: "badge", title: "Lâu rồi chưa sao lưu" })); }
  else if (badge) badge.remove();
}

/* ------------------------------ Lời nhắc trên bản đồ ------------------------------ */

const EMPTY_ART = '<svg viewBox="0 0 250 70" aria-hidden="true"><path d="M20 22h70c12 0 16 6 24 16s12 16 24 16h92" fill="none" stroke="#efd9d7" stroke-width="5" stroke-linecap="round"/><path d="M20 22h46" fill="none" stroke="#d8433f" stroke-width="5" stroke-linecap="round"/><path d="M20 54h72c12 0 16-6 24-16s12-16 24-16h90" fill="none" stroke="#d5e5f2" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 9"/><circle cx="116" cy="38" r="7" fill="#fff" stroke="#23232b" stroke-width="2"/><circle cx="20" cy="22" r="8" fill="#d8433f"/><circle cx="20" cy="54" r="7.200" fill="#f3eee3" stroke="#2f8fd8" stroke-width="1.800"/><circle cx="170" cy="54" r="3.700" fill="#fff" stroke="#e9b9b7" stroke-width="2"/><circle cx="212" cy="54" r="3.700" fill="#fff" stroke="#e9b9b7" stroke-width="2"/><rect x="55" y="15.500" width="22" height="13" rx="6.500" fill="#972f2c" stroke="#fff" stroke-width="1.600"/></svg>';

function renderHints() {
  const all = store.active();
  const empty = $("map-empty");
  if (!all.length) {
    empty.hidden = false;
    if (!empty.firstChild) {
      empty.innerHTML = EMPTY_ART;
      empty.append(
        h("h2", null, "Bản đồ còn trống"),
        h("p", null, "Nghĩ ra điều gì, cứ gõ hoặc nói vào ô bên dưới. Mỗi ý tưởng mở một tuyến tàu: mỗi bước là một ga, làm xong bước nào thì tàu chạy tới ga đó. Ý tưởng liên quan sẽ nối ray với nhau."),
        h("div", { class: "btnrow" },
          h("button", { class: "btn btn--sm", type: "button", onclick: () => $("capture-text").focus() }, "Ghi ý tưởng đầu tiên"),
          h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => store.addMany(sampleIdeas()) }, "Xem bản đồ mẫu")));
    }
  } else empty.hidden = true;

  const chips = [];
  const hasKey = !!store.apiKey();
  const drafts = all.filter(hatch.needsHatch);
  const hardErr = drafts.filter((i) => i.ai === "error");
  const pending = all.filter((i) => i.ai === "pending");
  const ico = (name) => h("span", { html: icon(name), style: "display:grid" });
  if (pending.length) chips.push(h("div", { class: "nudge nudge--busy" }, ico("loop"), pending.length > 1 ? `Đang vạch tuyến cho ${pending.length} ý tưởng…` : "Đang vạch tuyến…"));
  else if (drafts.length && !hasKey) chips.push(h("button", { class: "nudge", type: "button", onclick: () => openSettings(app) }, ico("draft"), h("span", null, `${drafts.length} ý tưởng chưa vạch tuyến · `, h("em", null, "Nối với Claude"))));
  else if (hardErr.length) chips.push(h("button", { class: "nudge", type: "button", onclick: () => openIdea(hardErr[0].id) }, ico("alert"), h("span", null, `${hardErr.length} ý tưởng chưa vạch được tuyến · `, h("em", null, "Xem vì sao"))));
  else if (drafts.length) chips.push(h("button", { class: "nudge", type: "button", onclick: () => hatch.hatchAll() }, ico("draft"), h("span", null, h("em", null, `Vạch tuyến cho ${drafts.length} ý tưởng đang chờ`))));
  const ready = all.filter(M.isReady);
  if (ready.length) chips.push(h("button", { class: "stat stat--act", type: "button", onclick: () => openIdea(ready[0].id) }, ico("spark"), ready.length > 1 ? `${ready.length} tuyến chờ cắt băng` : "1 tuyến chờ cắt băng"));
  if (all.some((i) => i.sample)) chips.push(h("button", { class: "stat stat--btn", type: "button", onclick: () => store.removeSamples() }, "Dọn tuyến mẫu", ico("x")));
  $("nudges").replaceChildren(...chips);
}

/* ------------------------------ Ô ghi ý tưởng ------------------------------ */

const form = $("capture"), text = $("capture-text"), send = $("capture-send"), mic = $("capture-mic");
send.innerHTML = icon("send"); mic.innerHTML = icon("mic");
const fitText = autoGrow(text, 132);
text.value = store.draft();
const syncSend = () => { send.disabled = !text.value.trim(); };
syncSend();
text.addEventListener("input", () => { syncSend(); store.setDraft(text.value); });
text.addEventListener("keydown", (e) => {
  // Bàn phím máy tính: Enter để ghi, Shift+Enter xuống dòng. Trên điện thoại phím Enter xuống dòng, ghi bằng nút.
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover) and (pointer: fine)").matches) { e.preventDefault(); if (form.requestSubmit) form.requestSubmit(); else send.click(); }
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = text.value.trim();
  if (!v) return;
  // Đang nghe dở mà bấm ghi: bỏ luôn lượt nghe đó, kẻo chữ nhận về sau lại hiện vào ô vừa xoá.
  if (voice) voice.cancel();
  text.value = ""; store.setDraft(""); syncSend(); fitText();
  const idea = app.addIdea(v);
  // Cho thấy ngay tuyến mới nằm ở đâu trên bản đồ.
  if (view === "map") { closeSide(); map.flash(idea.id); }
  else toast("Đã mở tuyến mới trên bản đồ.", { action: "Xem", onAction: () => { setView("map"); map.flash(idea.id); } });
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

let drawnAt = Date.now();
store.subscribe((ev) => {
  if (ev.type === "save-failed") { toast("Máy không lưu được nữa (bộ nhớ của trình duyệt đã đầy hoặc bị chặn). Hãy tải file sao lưu trong Cài đặt."); return; }
  if (ev.type === "settings") { map.setStill(isStill()); renderGear(); return; }
  if (ev.type !== "key" && ev.type !== "insight") { map.refresh(); drawnAt = Date.now(); }
  if (ev.type === "dragon") {
    const i = store.get(ev.id);
    if (i) {
      // Lễ cắt băng: dòng chữ vàng hiện giữa màn hình. Trên điện thoại, trang ý tưởng lùi xuống để lát nữa thấy tuyến vừa hoá vàng.
      if (innerWidth < 900) closeSide();
      const rite = h("div", { class: "rite", role: "status" }, h("div", { class: "rite__k" }, "Cắt băng"), h("div", { class: "rite__t" }, "Thông tuyến"), h("div", { class: "rite__line" }), h("div", { class: "rite__s" }, i.title));
      document.body.append(rite); document.body.classList.add("is-rite");
      setTimeout(() => { rite.remove(); document.body.classList.remove("is-rite"); if (!side && view === "map") map.flash(ev.id); }, 3500);
    }
    buzz([18, 60, 18, 60, 40]);
  }
  if (ev.type === "hatch") buzz([12, 40, 12]);
  if (ev.type === "steps" && ev.id) buzz(8);
  if (ev.type === "hatch" && ev.linked && ev.linked.length && !side) {
    const i = store.get(ev.id), o = store.get(ev.linked[0]);
    if (i && o) toast(ev.linked.length > 1 ? `"${i.title}" vừa nối ray với ${ev.linked.length} tuyến khác.` : `"${i.title}" vừa nối ray với "${o.title}".`, { action: "Xem", onAction: () => openIdea(i.id) });
  }
  if (ev.type === "steps" && ev.ready && !side) toast("Tàu đã tới ga cuối. Cắt băng thông tuyến thôi!", { action: "Mở", onAction: () => openIdea(ev.id) });
  renderGear(); renderHints();
});

/* ------------------------------ Khởi động ------------------------------ */

measure();
map.show();
renderGear(); renderHints();
hatch.boot();
// Mở app là thấy ngay các tàu đã nhích từ lần trước chạy tới chỗ mới.
map.replay();
// Bố cục cần bề rộng chữ thật: phông vừa tải xong thì xếp lại một lần.
if (document.fonts && document.fonts.load) {
  Promise.all([document.fonts.load("700 12px Quicksand"), document.fonts.load("600 12px Nunito")]).then(() => map.refresh(), () => {});
}

// Mở từ lối tắt hoặc từ nút "Chia sẻ" của app khác (Android): chữ được điền sẵn vào ô, chưa tự ghi.
{
  const u = new URL(location.href);
  const shared = [u.searchParams.get("title"), u.searchParams.get("text"), u.searchParams.get("url")].filter(Boolean).join("\n").trim();
  if (shared) { text.value = (text.value ? text.value + "\n" : "") + shared.slice(0, 4000); store.setDraft(text.value); syncSend(); fitText(); }
  if (shared || u.searchParams.has("new")) { setTimeout(() => text.focus(), 300); history.replaceState(null, "", u.pathname); }
}

// Để app mở lâu: tàu đứng yên đủ lâu thì tuyến ngả xám ("nằm ga"), nên thỉnh thoảng vẽ lại, và vẽ lại khi quay về app.
const redraw = () => { if (document.visibilityState === "visible" && Date.now() - drawnAt > 5 * 60_000) { map.refresh(); drawnAt = Date.now(); } };
setInterval(redraw, 10 * 60_000);
document.addEventListener("visibilitychange", redraw);

// Khi phát triển trên máy tính: để lộ vài tay nắm cho bài kiểm thử tự động điều khiển app.
if (LOCAL) globalThis.__byt = { store, map, app, hatch, M, view: () => view, side: () => side };

// Lưu sẵn app để mở được khi mất mạng. Khi đang phát triển trên máy tính (localhost) thì không bật, trừ khi thêm ?sw=1.
if ("serviceWorker" in navigator && (!LOCAL || new URL(location.href).searchParams.has("sw"))) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
