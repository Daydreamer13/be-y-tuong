// Bảng hình vẽ: mọi loài cá ở mọi giai đoạn, vẽ to để soi nét khi chỉnh js/art.js. Không thuộc app (không được lưu sẵn).
// Mở: http://localhost:8797/tools/gallery.html   (thêm ?still để đứng hình)
import { drawFish, drawEgg, drawDragon, SPECIES } from "../js/art.js";

const canvas = document.getElementById("c"), ctx = canvas.getContext("2d");
const cats = Object.keys(SPECIES);
const still = new URLSearchParams(location.search).has("still");
const cols = ["Trứng", "Cá bột", "Cá con", "Cá lớn", "Lờ đờ", "Ngủ", "Sẵn sàng", "Rồng"];
const CW = 150, CH = 96, LEFT = 110, TOP = 34;
const Z = Number(new URLSearchParams(location.search).get("zoom")) || 1;
const dpr = Math.min(2, devicePixelRatio || 1) * Z;
canvas.width = (LEFT + CW * cols.length + 60) * dpr; canvas.height = (TOP + CH * cats.length + 20) * dpr;
canvas.style.width = (canvas.width / dpr) * Z + "px"; canvas.style.height = (canvas.height / dpr) * Z + "px";

function frame(t) {
  const phase = still ? 0.9 : t / 260;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff"; ctx.font = "700 13px Nunito, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  cols.forEach((c, i) => ctx.fillText(c, LEFT + CW * (i + 0.5), 16));
  cats.forEach((cat, r) => {
    const y = TOP + CH * (r + 0.5);
    ctx.textAlign = "left"; ctx.fillText(`${cat}`, 8, y - 8); ctx.font = "600 11px Nunito, system-ui, sans-serif"; ctx.fillText(SPECIES[cat].label, 8, y + 8); ctx.font = "700 13px Nunito, system-ui, sans-serif"; ctx.textAlign = "center";
    const x = (i) => LEFT + CW * (i + 0.5);
    drawEgg(ctx, { x: x(0), y, r: 16, cat, phase, pending: r % 3 === 0, error: r % 3 === 1 });
    drawFish(ctx, { x: x(1), y, len: 40, face: 1, phase, cat, seed: r * 7 + 1, stage: "fry" });
    drawFish(ctx, { x: x(2), y, len: 62, face: 1, phase, cat, seed: r * 7 + 2, stage: "young" });
    drawFish(ctx, { x: x(3), y, len: 90, face: 1, phase, cat, seed: r * 7 + 3, stage: "adult" });
    drawFish(ctx, { x: x(4), y, len: 90, face: -1, phase, cat, seed: r * 7 + 4, stage: "adult", sleepy: 0.45 });
    drawFish(ctx, { x: x(5), y, len: 90, face: 1, phase, cat, seed: r * 7 + 5, stage: "adult", sleepy: 1 });
    drawFish(ctx, { x: x(6), y, len: 90, face: 1, phase, cat, seed: r * 7 + 6, stage: "adult", glow: 1 });
    drawDragon(ctx, { x: x(7) + 70, y, len: 170, face: 1, phase, cat });
  });
  if (!still) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => still && frame(0));
