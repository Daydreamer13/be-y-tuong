/* Service Worker — Bể Ý Tưởng
   Vỏ app được lưu sẵn để mở tức thì và chạy cả khi mất mạng.
   Mỗi lần phát hành: tăng VERSION (và APP_VERSION trong js/views/settings.js) → máy tự tải bản mới ở lần mở kế tiếp. */
const VERSION = "3.0.0";
const CACHE = `byt-${VERSION}`;

// Trang chính lưu dưới địa chỉ "./" (không lưu "index.html": có nơi đặt app — như Cloudflare — trả lời /index.html bằng một lệnh
// chuyển hướng về "./", mà câu trả lời đã qua chuyển hướng thì trình duyệt không cho dùng để mở trang).
const SHELL = [
  "./",
  "manifest.webmanifest",
  "css/fonts.css",
  "css/app.css",
  "fonts/nunito-vietnamese.woff2",
  "fonts/nunito-latin-ext.woff2",
  "fonts/nunito-latin.woff2",
  "fonts/quicksand-vietnamese.woff2",
  "fonts/quicksand-latin-ext.woff2",
  "fonts/quicksand-latin.woff2",
  "js/app.js",
  "js/model.js",
  "js/store.js",
  "js/ui.js",
  "js/layout.js",
  "js/map.js",
  "js/ai.js",
  "js/hatch.js",
  "js/voice.js",
  "js/samples.js",
  "js/views/idea.js",
  "js/views/link.js",
  "js/views/list.js",
  "js/views/road.js",
  "js/views/settings.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon.svg",
];
// Nặng và chỉ cần khi nhờ Claude: lưu thêm sau, không được làm hỏng việc cài đặt.
const LATER = ["vendor/anthropic-sdk.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
      c.addAll(LATER).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      // Chỉ dọn bộ nhớ đệm CŨ CỦA CHÍNH APP NÀY — cùng tên miền còn có app khác.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("byt-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const base = new URL(self.registration.scope).pathname;
  if (url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;

  // Chỉ địa chỉ của chính app (thư mục gốc hoặc index.html, kèm tham số gì cũng được) mới nhận vỏ app đã lưu;
  // tài liệu khác trong thư mục (giấy phép, hướng dẫn…) đi theo nhánh thường để mở đúng nội dung của nó.
  const isShell = req.mode === "navigate" && (url.pathname === base || url.pathname === base + "index.html");

  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = isShell ? await shellFrom(c) : await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (isShell) {
          // Vỏ app biến mất khỏi bộ nhớ đệm (máy tự xoá khi đầy…): có mạng thì lưu lại toàn bộ vỏ.
          if (res && res.ok) e.waitUntil(refill(c));
        } else if (res && res.ok && res.type === "basic" && !res.redirected && isAppFile(url.pathname, base)) c.put(req, res.clone());
        return res;
      } catch (err) {
        if (isShell) { const shell = await shellFrom(c); if (shell) return shell; }
        throw err;
      }
    })
  );
});

/** Lấy trang chính đã lưu. Nếu bản lưu lỡ mang dấu "đã qua chuyển hướng" thì dựng lại một câu trả lời sạch, vì trình duyệt
    không nhận câu trả lời đã qua chuyển hướng cho việc mở trang. */
async function shellFrom(c) {
  const hit = await c.match("./");
  if (!hit || !hit.redirected) return hit;
  return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers: hit.headers });
}

/** Đường dẫn này có phải một file của app (trong SHELL hoặc LATER) không — chỉ những file đó mới được lưu thêm lúc chạy. */
let appFiles = null;
function isAppFile(pathname, base) {
  if (!appFiles) appFiles = new Set([...SHELL, ...LATER].map((u) => (u === "./" ? base : base + u)));
  return appFiles.has(pathname);
}

/** Lưu lại toàn bộ vỏ app (dùng khi phát hiện bộ nhớ đệm bị mất). Hỏng giữa chừng thì thôi, lần mở sau thử lại. */
function refill(c) {
  return c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))
    .then(() => c.addAll(LATER))
    .catch(() => {});
}
