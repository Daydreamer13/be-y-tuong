// views/settings.js — Cài đặt: nối với Claude, hiển thị, sao lưu, các ý tưởng đã thả về biển.

import * as store from "../store.js";
import * as M from "../model.js";
import { h, icon, fill, openSheet, toast, confirmBox } from "../ui.js";
import { drawPortrait, species } from "../art.js";
import { MODELS, testKey, aiErrorText, AiError } from "../ai.js";
import * as hatch from "../hatch.js";

export const APP_VERSION = "2.0.0";
/** Bao lâu chưa sao lưu thì nhắc (khi kho đã có kha khá ý tưởng). */
const BACKUP_DAYS = 30;

export function backupOverdue() {
  const real = store.all().filter((i) => !i.sample).length;
  const last = store.meta().lastBackup || store.meta().created;
  return real >= 5 && Date.now() - last > BACKUP_DAYS * M.DAY;
}

export function openSettings(app) {
  const body = h("div");
  const sheet = openSheet({ title: "Cài đặt", body, onClose: () => unsub() });

  /* ---------- Nối với Claude ---------- */
  const keyInput = h("input", { class: "input", type: "password", placeholder: "sk-ant-…", autocomplete: "off", spellcheck: "false", autocapitalize: "off", "aria-label": "Khoá Claude" });
  keyInput.value = store.apiKey();
  const status = h("div", { class: "status", role: "status" });
  const saveBtn = h("button", { class: "btn btn--sm", type: "button", onclick: saveKey }, "Lưu và kiểm tra");
  const showBtn = h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => { keyInput.type = keyInput.type === "password" ? "text" : "password"; showBtn.textContent = keyInput.type === "password" ? "Hiện" : "Ẩn"; } }, "Hiện");
  const models = h("div", { role: "radiogroup", "aria-label": "Mức suy nghĩ" });

  async function saveKey() {
    const key = keyInput.value.trim();
    if (!key) {
      store.setApiKey("");
      status.className = "status"; status.textContent = "Đã gỡ khoá. Ý tưởng vẫn được lưu, chỉ là trứng sẽ không tự nở.";
      return;
    }
    saveBtn.disabled = true; status.className = "status"; status.textContent = "Đang kiểm tra…";
    try {
      await testKey({ apiKey: key, model: store.settings().model });
      store.setApiKey(key);
      const n = hatch.hatchAll();
      status.className = "status status--ok";
      status.textContent = n ? `Khoá dùng được. Đang ấp ${n} quả trứng đang chờ.` : "Khoá dùng được.";
    } catch (e) {
      const code = e instanceof AiError ? e.code : "unknown";
      status.className = "status status--bad"; status.textContent = aiErrorText(code);
      // Lỗi không phải do khoá (mạng, máy chủ bận): vẫn lưu khoá để lần sau dùng.
      if (!["bad_key", "forbidden", "no_key"].includes(code)) store.setApiKey(key);
    } finally { saveBtn.disabled = false; }
  }

  function renderModels() {
    const cur = store.settings().model;
    models.replaceChildren(...MODELS.map((m) => h("button", { class: "opt", type: "button", role: "radio", "aria-checked": String(m.id === cur), onclick: () => store.setSetting("model", m.id) },
      h("span", { class: "opt__radio" }),
      h("span", { class: "opt__body" }, h("span", { class: "opt__name" }, m.name), h("span", { class: "opt__sub", style: "display:block" }, `${m.model} · ${m.cost}`)))));
  }

  /* ---------- Hiển thị ---------- */
  const calm = h("button", { class: "switch", type: "button", role: "switch", "aria-label": "Bể tĩnh lặng", onclick: () => store.setSetting("calm", !store.settings().calm) });
  const labelsOpt = h("div", { class: "btnrow", role: "radiogroup", "aria-label": "Tên ý tưởng trong bể" });
  function renderDisplay() {
    calm.setAttribute("aria-checked", String(!!store.settings().calm));
    const cur = store.settings().labels;
    labelsOpt.replaceChildren(...[["auto", "Tự động"], ["on", "Luôn hiện"], ["off", "Ẩn"]].map(([v, name]) =>
      h("button", { class: "chip" + (v === cur ? " chip--on" : ""), type: "button", role: "radio", "aria-checked": String(v === cur), onclick: () => store.setSetting("labels", v) }, name)));
  }

  /* ---------- Sao lưu ---------- */
  const backupInfo = h("p", { class: "small" });
  const fileInput = h("input", { type: "file", accept: ".json,application/json", hidden: true });
  fileInput.addEventListener("change", async () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!f) return;
    let text = "";
    try { text = await f.text(); } catch { toast("Không đọc được file này."); return; }
    const res = store.importText(text, "merge");
    if (!res) { toast("File này không phải bản sao lưu của Bể Ý Tưởng."); return; }
    toast(res.added ? `Đã thả thêm ${res.added} ý tưởng từ bản sao lưu${res.skipped ? ` (${res.skipped} cái đã có sẵn)` : ""}.` : "Mọi ý tưởng trong file đều đã có sẵn trong bể.");
  });
  function doExport() {
    const text = store.exportText();
    const d = new Date(), pad = (n) => String(n).padStart(2, "0");
    const name = `be-y-tuong-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = h("a", { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast("Đã tải file sao lưu về máy.");
  }
  function renderBackup() {
    const last = store.meta().lastBackup;
    backupInfo.textContent = last ? `Sao lưu lần cuối: ${M.agoText(last)}.` : "Chưa sao lưu lần nào.";
    backupInfo.style.color = backupOverdue() ? "#ffcf8a" : "";
  }

  /* ---------- Biển (đã cất đi) ---------- */
  const sea = h("div");
  function renderSea() {
    const list = store.released().sort((a, b) => b.touched - a.touched);
    sea.replaceChildren(...(list.length ? list.map((i) => h("div", { class: "linkcard" },
      h("div", { class: "linkcard__main" }, h("span", { class: "dot", style: `background:${species(i.cat).main}` }),
        h("div", { class: "linkcard__body" }, h("div", { class: "linkcard__title" }, i.title), h("div", { class: "linkcard__why" }, `${M.stageInfo(M.stageOf(i)).name} · ghi ${M.agoText(i.created)}`))),
      h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => { store.restore(i.id); toast("Đã đón về bể."); } }, "Đón về"),
      h("button", { class: "linkcard__x", type: "button", "aria-label": `Xoá hẳn ${i.title}`, html: icon("trash"), onclick: async () => {
        if (await confirmBox({ title: "Xoá hẳn ý tưởng này?", text: `"${i.title}" sẽ mất luôn, không lấy lại được.`, ok: "Xoá hẳn", danger: true })) store.remove(i.id);
      } }))) : [h("p", { class: "muted small", style: "margin:0" }, "Chưa thả ý tưởng nào về biển.")]));
  }

  /* ---------- Cá mẫu, xoá hết ---------- */
  const extra = h("div", { class: "btnrow" });
  function renderExtra() {
    const samples = store.all().some((i) => i.sample);
    fill(extra,
      samples ? h("button", { class: "btn btn--soft btn--sm", type: "button", onclick: () => { const n = store.removeSamples(); toast(`Đã dọn ${n} con cá mẫu.`); } }, "Dọn cá mẫu") : null,
      h("button", { class: "btn btn--danger btn--sm", type: "button", onclick: async () => {
        if (!(await confirmBox({ title: "Xoá toàn bộ ý tưởng?", text: "Mọi ý tưởng trong bể và ngoài biển sẽ mất, không lấy lại được. Nên tải file sao lưu trước.", ok: "Xoá toàn bộ", danger: true }))) return;
        store.wipe(); toast("Bể đã trống.");
      } }, "Xoá toàn bộ"));
  }

  const legend = h("div", { class: "legend" }, ...M.CATS.map((c) => {
    const cv = h("canvas", { width: 46, height: 32 });
    requestAnimationFrame(() => drawPortrait(cv, { cat: c.id, seed: 5, stage: "adult", sleep: 0, ready: false }));
    return h("div", { class: "legend__item" }, cv, h("span", null, c.name));
  }));

  body.append(
    h("section", { class: "set" },
      h("h3", { class: "set__title" }, "Nối với Claude"),
      h("p", null, "Có khoá Claude thì mỗi ý tưởng thả vào sẽ được đặt tên, tóm tắt, nối với các ý tưởng liên quan và vạch sẵn lộ trình. Chưa có khoá, app vẫn lưu ý tưởng và cho tự viết lộ trình."),
      h("div", { class: "keyrow" }, keyInput, showBtn),
      h("div", { class: "btnrow", style: "margin-top:8px" }, saveBtn),
      status,
      h("p", { class: "small", style: "margin-top:10px" }, "Lấy khoá ở ", h("a", { href: "https://platform.claude.com/settings/keys", target: "_blank", rel: "noopener" }, "platform.claude.com"), ". Khoá chỉ nằm trên máy này và chỉ được gửi thẳng tới Claude; nó không nằm trong file sao lưu."),
      h("h3", { class: "set__title", style: "margin-top:16px;font-size:15px" }, "Mức suy nghĩ"), models),
    h("section", { class: "set" },
      h("h3", { class: "set__title" }, "Hiển thị"),
      h("div", { class: "switchrow" }, h("div", null, h("div", { style: "font-weight:700" }, "Bể tĩnh lặng"), h("div", { class: "small muted" }, "Cá bơi chậm lại, đỡ rối mắt")), calm),
      h("div", { style: "margin-top:10px;font-weight:700" }, "Tên ý tưởng trong bể"),
      h("div", { class: "small muted", style: "margin-bottom:8px" }, "Tự động: hiện tên khi bể còn thưa cá, ẩn khi đông."), labelsOpt),
    h("section", { class: "set" }, h("h3", { class: "set__title" }, "Mỗi lĩnh vực một loài cá"), legend),
    h("section", { class: "set" },
      h("h3", { class: "set__title" }, "Sao lưu"),
      h("p", null, "Ý tưởng chỉ nằm trên máy này. Thỉnh thoảng tải một file sao lưu về để phòng khi đổi máy hoặc trình duyệt dọn dữ liệu."),
      backupInfo,
      h("div", { class: "btnrow" },
        h("button", { class: "btn btn--sm", type: "button", html: icon("down") + "<span>Tải file sao lưu</span>", onclick: doExport }),
        h("button", { class: "btn btn--soft btn--sm", type: "button", html: icon("up") + "<span>Nhập từ file</span>", onclick: () => fileInput.click() }), fileInput)),
    h("section", { class: "set" }, h("h3", { class: "set__title" }, "Biển"), h("p", null, "Những ý tưởng đã cất đi. Đón về bất cứ lúc nào."), sea),
    h("section", { class: "set" }, h("h3", { class: "set__title" }, "Dọn dẹp"), extra),
    h("p", { class: "about" }, `Bể Ý Tưởng ${APP_VERSION} · làm bởi Dreamer`));

  const renderAll = () => { renderModels(); renderDisplay(); renderBackup(); renderSea(); renderExtra(); };
  const unsub = store.subscribe((ev) => { if (ev.type !== "save-failed") renderAll(); });
  renderAll();
  return sheet;
}
