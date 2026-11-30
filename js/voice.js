// voice.js — nói ý tưởng thay vì gõ (nhận giọng nói tiếng Việt của trình duyệt, nếu máy có).
// Mỗi lần bấm micro là một lượt nói: ngừng nói một nhịp thì máy tự dừng, chữ được nối vào ô nhập.
// Lưu ý: trên Chrome, việc nhận giọng nói do dịch vụ của Google làm (âm thanh được gửi tới Google); app không tự gửi gì đi.

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const voiceSupported = typeof SR === "function";

/**
 * @param {object} o
 * @param {(finalText:string, interim:string)=>void} o.onText  chữ đã chắc và chữ đang nghe dở của lượt nói hiện tại
 * @param {(on:boolean)=>void} o.onState
 * @param {(code:string)=>void} o.onError  "denied" | "nomic" | "network" | "other"
 */
export function createVoice({ onText, onState, onError }) {
  let rec = null, on = false;
  function start() {
    if (!voiceSupported || on) return;
    rec = new SR();
    rec.lang = "vi-VN"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let fin = "", interim = "";
      for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
      onText(fin.trim(), interim.trim());
    };
    rec.onerror = (e) => {
      const c = e.error;
      if (c === "no-speech" || c === "aborted") return;
      onError(c === "not-allowed" || c === "service-not-allowed" ? "denied" : c === "audio-capture" ? "nomic" : c === "network" ? "network" : "other");
    };
    rec.onend = () => { on = false; rec = null; onState(false); };
    try { rec.start(); on = true; onState(true); } catch { on = false; rec = null; onError("other"); }
  }
  /** Dừng nghe; phần đã nghe được vẫn được trả về qua onText. */
  function stop() { if (rec) { try { rec.stop(); } catch {} } }
  /** Bỏ hẳn lượt đang nghe: không nhận thêm chữ nào của lượt đó nữa. */
  function cancel() {
    if (!rec) return;
    rec.onresult = null;
    try { rec.abort(); } catch {}
  }
  return { start, stop, cancel, toggle: () => (on ? stop() : start()), isOn: () => on };
}
