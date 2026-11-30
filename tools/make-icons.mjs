#!/usr/bin/env node
// Xuất các file PNG của biểu tượng app từ hai file SVG trong icons/ bằng Chrome không giao diện (không cần cài thêm gì).
//
//   node tools/make-icons.mjs
//   node tools/make-icons.mjs "C:\đường\dẫn\tới\chrome.exe"     ← nếu Chrome không nằm ở chỗ mặc định
//
// Chỉ cần chạy lại khi sửa icons/icon.svg hoặc icons/icon-maskable.svg.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const candidates = [
  process.argv[2],
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
].filter(Boolean);
const chrome = candidates.find((p) => existsSync(p));
if (!chrome) { console.error("Không tìm thấy Chrome. Chạy lại kèm đường dẫn tới chrome.exe."); process.exit(1); }

const JOBS = [
  ["icon.svg", "icon-512.png", 512],
  ["icon.svg", "icon-192.png", 192],
  ["icon-maskable.svg", "icon-maskable-512.png", 512],
  ["icon-maskable.svg", "apple-touch-icon.png", 180],
];
const tmp = mkdtempSync(join(tmpdir(), "byt-icons-"));
try {
  for (const [svg, png, size] of JOBS) {
    const page = join(tmp, "page.html");
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src="${pathToFileURL(join(root, "icons", svg))}">`);
    execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--default-background-color=00000000",
      `--user-data-dir=${join(tmp, "profile")}`, `--window-size=${size},${size}`, `--screenshot=${join(root, "icons", png)}`, String(pathToFileURL(page))], { stdio: "ignore" });
    console.log(`icons/${png}  (${size}×${size})`);
  }
} finally {
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
}
