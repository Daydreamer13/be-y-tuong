// Kiểm tra "vỏ app": danh sách file lưu sẵn trong sw.js phải khớp với các file thật, để app cài lên máy chạy được khi mất mạng.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const sw = read("sw.js");
/** Đọc một danh sách file khai báo trong sw.js (đoạn giữa "const TÊN = [" và "];"). */
function list(name) {
  const from = sw.indexOf(`const ${name} = [`);
  assert.ok(from >= 0, `sw.js không có danh sách ${name}`);
  const body = sw.slice(from, sw.indexOf("];", from));
  return [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}
const SHELL = list("SHELL"), LATER = list("LATER");

test("mọi file trong danh sách lưu sẵn đều có thật", () => {
  for (const f of [...SHELL, ...LATER]) if (f !== "./") assert.ok(existsSync(join(root, f)), `thiếu file: ${f}`);
});

test("mọi file mã, kiểu chữ và phông của app đều nằm trong danh sách lưu sẵn", () => {
  const need = [
    ...readdirSync(join(root, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`),
    ...readdirSync(join(root, "js/views")).map((f) => `js/views/${f}`),
    ...readdirSync(join(root, "css")).map((f) => `css/${f}`),
    ...readdirSync(join(root, "fonts")).filter((f) => f.endsWith(".woff2")).map((f) => `fonts/${f}`),
  ];
  for (const f of need) assert.ok(SHELL.includes(f), `sw.js chưa lưu sẵn: ${f}`);
});

test("trang chính chỉ nạp file của app và có hàng rào CSP", () => {
  const html = read("index.html");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src 'self' https:\/\/api\.anthropic\.com;/);
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(!/^https?:/.test(m[1]), `trang chính trỏ ra ngoài: ${m[1]}`);
    assert.ok(existsSync(join(root, m[1])), `trang chính trỏ tới file không có: ${m[1]}`);
  }
});

test("số phiên bản ở sw.js và ở Cài đặt giống nhau", () => {
  const a = sw.match(/const VERSION = "([^"]+)"/)[1];
  const b = read("js/views/settings.js").match(/APP_VERSION = "([^"]+)"/)[1];
  assert.equal(a, b);
});

test("biểu tượng trong manifest đều có thật", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  for (const i of m.icons) assert.ok(existsSync(join(root, i.src)), `thiếu biểu tượng: ${i.src}`);
});

test("mã của app không dùng hàm .at() (iPhone trước iOS 15.4 chưa có; riêng SDK thì đã được bù trong js/ai.js)", () => {
  const files = [...readdirSync(join(root, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`), ...readdirSync(join(root, "js/views")).map((f) => `js/views/${f}`)];
  for (const f of files) assert.ok(!/\.at\(/.test(read(f)), `${f} dùng .at()`);
  assert.match(read("js/ai.js"), /polyfillAt\(\);/);
});

test("trang chính được lưu dưới địa chỉ thư mục, không phải index.html (nơi đặt app có thể chuyển hướng index.html)", () => {
  assert.ok(SHELL.includes("./"));
  assert.ok(!SHELL.includes("index.html"));
  assert.ok(!/c\.match\("index\.html"\)/.test(sw));
});

test("mã chạy trên điện thoại không dùng cú pháp nhìn lùi của biểu thức chính quy (iPhone Safari trước 16.4 không đọc được)", () => {
  const files = [...readdirSync(join(root, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`), ...readdirSync(join(root, "js/views")).map((f) => `js/views/${f}`), "vendor/anthropic-sdk.js"];
  for (const f of files) assert.ok(!/\(\?<[=!]/.test(read(f)), `${f} có cú pháp nhìn lùi`);
});
