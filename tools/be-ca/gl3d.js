// gl3d.js — bộ dựng hình 3D của bể (WebGL2 viết tay, không dùng thư viện). Dùng bởi js/tank3d.js.
//
// Mỗi khung hình: (1) vẽ cả cảnh 3D vào một khung đệm có lưu độ sâu — nền nước, đáy cát, đá, san hô, rừng rong, trứng, cá,
// rồng, đốm sáng; (2) làm nhoè bản thu nhỏ để có "xoá phông" (vật ở xa và ở sát ống kính thì mờ) và quầng sáng; (3) ghép lên
// màn hình kèm tia sáng, gợn sóng khi chạm, loé sáng. Mọi vật đều chìm dần vào màu nước theo khoảng cách.

import { SPECIES } from "./art.js";
import { buildFish, buildDragonHead, buildDragonBody, buildSphere, buildRock, buildCoral, buildBlade, buildFloor, buildQuad } from "./geo3d.js";

const CATS = Object.keys(SPECIES);
const PATTERN = { plain: 0, koi: 1, swoosh: 2, veil: 3, neon: 4, bands: 5, spots: 6, clown: 7, scales: 8 };

/* ------------------------------ Mã shader dùng chung ------------------------------ */

const NOISE = `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash11(i), hash11(i + 1.), f); }
`;

/** Phần chung của mọi shader tô màu vật thể: màu nước, sương nước theo khoảng cách, vệt sáng lăn tăn, ánh sáng. */
const LIT = `
precision highp float;
uniform vec3 uCam, uTop, uMid, uDeep, uGlow;
uniform vec2 uRes, uFog;
uniform float uTime, uNight, uCaustic;
${NOISE}
float cellEdge(vec2 p, float t){
  vec2 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 o = hash22(i + g); o = .5 + .42 * sin(t + 6.2831 * o);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return d2 - d1;
}
// vệt sáng lăn tăn rọi từ mặt nước xuống, tính theo vị trí thật (x, z) của điểm trong bể
float caustic(vec3 w){
  if (uCaustic < .5) return 0.;
  vec2 p = w.xz * .42 + vec2(uTime * .03, 0.);
  float a = 1. - smoothstep(0., .2, cellEdge(p, uTime * .6));
  if (uCaustic < 1.5) return a * a * 1.4;
  float b = 1. - smoothstep(0., .24, cellEdge(p * 1.63 + 11.3, uTime * .8 + 2.));
  return a * a * .7 + b * b * .45 + a * b * 1.1;
}
vec3 waterCol(){
  float yt = 1. - gl_FragCoord.y / uRes.y;
  vec3 c = mix(uTop, uMid, smoothstep(0., .46, yt));
  return mix(c, uDeep, smoothstep(.3, 1., yt)) * .93;
}
float fogAmt(vec3 w){ return clamp(1. - exp(-max(distance(w, uCam) - uFog.x, 0.) * uFog.y), 0., 1.); }
const vec3 SUN = vec3(.2425, .9701, .0);
vec3 shade(vec3 base, vec3 n, vec3 w, float spec, float cau){
  vec3 L = normalize(vec3(.22, 1., .38)), V = normalize(uCam - w);
  float wrap = dot(n, L) * .5 + .5;
  float lit = smoothstep(.12, .9, wrap);
  vec3 sun = mix(vec3(1., .97, .88), uTop, .3) * (1.05 - .5 * uNight) * mix(.62, 1., smoothstep(0., 10., w.y));
  vec3 amb = mix(uDeep * 1.15 + .12, uMid * .9 + .22, .5 + .5 * n.y) * .86;
  vec3 c = base * (amb + sun * lit * .9);
  c += base * sun * caustic(w) * max(n.y, 0.) * cau;
  float rim = pow(1. - max(dot(n, V), 0.), 3.);
  c += (uTop * .5 + .25) * rim * .42;
  c += sun * pow(max(dot(n, normalize(L + V)), 0.), 46.) * spec;
  return c;
}
`;

const VS_HEAD = `#version 300 es
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec4 aAux; layout(location = 3) in vec3 aRef;
uniform mat4 uVP; uniform float uTime;
`;

/* ------------------------------ Nền nước (phủ kín màn hình, nằm sau mọi thứ) ------------------------------ */

const FS_QUAD_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

const RAYS = `
float rays(vec2 uv, float aspect, float t, float par){
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec2 lo = vec2(aspect * (.34 + .07 * sin(t * .05)) + par * .06, 1.42);
  vec2 dl = p - lo; float ang = atan(dl.x, -dl.y);
  float r1 = n1(ang * 8. + t * .10), r2 = n1(ang * 21. - t * .16 + 4.), r3 = n1(ang * 47. + t * .22 + 9.);
  float r = pow(r1 * .58 + r2 * .30 + r3 * .12, 2.4) * 2.3;
  return r * exp(-(1. - uv.y) * 1.55) * (.75 + .25 * n1(length(dl) * 6. - t * .5 + ang * 3.));
}`;

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes, uPar;
uniform float uTime, uAspect, uHorizon, uRay, uNight;
uniform vec3 uTop, uMid, uDeep, uGlow;
${NOISE}
${RAYS}
float ridge(float x){ return n1(x) * .55 + n1(x * 2.3 + 7.) * .3 + n1(x * 5.1 + 3.) * .15; }
void main(){
  vec2 uv = vUv; float yt = 1. - uv.y, t = uTime;
  vec2 p = vec2(uv.x * uAspect, uv.y);
  float px = 1.5 / uRes.y;
  vec3 col = mix(uTop, uMid, smoothstep(0., .46, yt));
  col = mix(col, uDeep, smoothstep(.3, 1., yt));
  float haze = vnoise(p * 1.7 + vec2(t * .016, -t * .011)) * .6 + vnoise(p * 3.9 - vec2(t * .01, 0.)) * .4;
  col *= .86 + .28 * haze;
  vec3 fogc = mix(uMid, uDeep, .62);
  // mặt nước nhìn từ dưới lên
  float sy = .024 + .009 * sin(p.x * 7. + t * .9) + .006 * sin(p.x * 17. - t * 1.4) + .003 * sin(p.x * 33. + t * 2.2);
  float glowS = exp(-max(yt - sy, 0.) * 11.);
  float spark = pow(vnoise(vec2(p.x * 26. + t * .7, t * .9)), 5.) * exp(-max(yt - sy, 0.) * 30.);
  col += (uTop * .55 + .18) * glowS * (.28 + .42 * (1. - uNight)) + vec3(1., .98, .9) * spark * .7 * (.4 + .6 * (1. - uNight));
  // dãy núi ngầm ở tận chân trời (đáy biển 3D chạy tới đó)
  float yr = uv.y - (1. - uHorizon);
  float hg = (yr - .1) * 4.2;
  col += (uMid * .55 + uGlow * .12) * exp(-hg * hg) * (.22 + .2 * uNight) * (.7 + .5 * haze);
  for (int i = 0; i < 3; i++) {
    float k = float(i) * .5;
    float x = p.x * mix(2.0, 3.6, k) + float(i) * 51.4 + 3.7 + uPar.x * (.02 + .05 * k);
    float h = mix(.05, .008, k) + mix(.42, .1, k) * pow(ridge(x), mix(2.1, 1.5, k));
    float m = 1. - smoothstep(h - px, h + px, yr);
    vec3 rc = mix(fogc, uDeep * .22, .3 + .4 * k);
    rc *= .8 + .3 * vnoise(vec2(x * 9., yr * 26.));
    rc += (uTop * .4 + uGlow * .5) * exp(-max(h - yr, 0.) * mix(34., 80., k)) * (.10 + .12 * k);
    col = mix(col, rc, m * (.55 + .3 * k));
  }
  vec3 rayCol = mix(vec3(1., .97, .86), uTop, .38 + .3 * uNight);
  col += rayCol * rays(uv, uAspect, t, uPar.x) * uRay;
  o = vec4(col, 1.);
}`;

/* ------------------------------ Đáy cát ------------------------------ */

const FLOOR_VS = VS_HEAD + `
out vec3 vW;
float dune(vec2 q){ return .16 * sin(q.x * .33 + 1.3) * sin(q.y * .29) + .09 * sin(q.x * .85 + q.y * .7); }
void main(){
  vec3 p = aPos; p.y = dune(p.xz) * smoothstep(3., 9., abs(p.z + 1.) + abs(p.x) * .15);
  vW = p; gl_Position = uVP * vec4(p, 1.);
}`;
const FLOOR_FS = `#version 300 es
${LIT}
in vec3 vW; out vec4 o;
void main(){
  vec2 q = vW.xz;
  float rp = sin(q.y * 5.5 + vnoise(q * .9) * 5. + q.x * .6);
  vec3 n = normalize(vec3(.12 * cos(q.x * .33 + 1.3), 1., .10 * rp));
  vec3 sand = mix(vec3(.93, .82, .62), vec3(.72, .60, .44), vnoise(q * .35));
  sand *= .9 + .1 * rp;
  sand *= .94 + .12 * hash21(floor(q * 26.));
  sand = mix(sand, uDeep * 1.5 + vec3(.03, .04, .06), .3 + .3 * uNight);
  vec3 c = shade(sand, n, vW, .0, 1.25);
  c += uGlow * caustic(vW) * .12 * uNight;
  // đốm phát quang rải rác trên cát (rõ về đêm)
  vec2 gi = floor(q * 1.6), gf = fract(q * 1.6);
  float on = step(.9, hash21(gi));
  c += uGlow * on * (1. - smoothstep(.02, .12, length(gf - .5))) * (.5 + .5 * sin(uTime * (1. + hash21(gi + 3.)) + 6.28 * hash21(gi + 5.))) * (.15 + .9 * uNight);
  o = vec4(mix(c, waterCol(), fogAmt(vW)), 1.);
}`;

/* ------------------------------ Đá, san hô ------------------------------ */

const PROP_VS = VS_HEAD + `
layout(location = 4) in vec4 iM0; layout(location = 5) in vec4 iM1; layout(location = 6) in vec4 iM2; layout(location = 7) in vec4 iM3;
layout(location = 8) in vec4 iCol; layout(location = 9) in vec4 iTip;
out vec3 vW, vN, vO; out vec4 vAux, vCol, vTip;
void main(){
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec3 p = aPos;
  if (aAux.z > 10.5) p.x += sin(uTime * .8 + iM3.x * 3. + aAux.x * 2.) * .03 * aAux.x;   // san hô đung đưa rất nhẹ
  vec4 w = M * vec4(p, 1.);
  vW = w.xyz; vN = normalize(mat3(M) * aNrm); vO = aPos; vAux = aAux; vCol = iCol; vTip = iTip;
  gl_Position = uVP * w;
}`;
const PROP_FS = `#version 300 es
${LIT}
in vec3 vW, vN, vO; in vec4 vAux, vCol, vTip; out vec4 o;
void main(){
  vec3 n = normalize(vN), c;
  if (vAux.z < 10.5) {   // đá: loang lổ, rêu bám mặt trên
    float m = vnoise(vO.xz * 5. + vO.y * 3.);
    vec3 base = vCol.rgb * (.7 + .55 * m);
    base = mix(base, vec3(.62, .56, .5), .25 * vnoise(vO.xz * 2.3 + 7.));
    base = mix(base, vTip.rgb, smoothstep(.45, .9, n.y) * (.35 + .4 * vnoise(vO.xz * 9.)));
    c = shade(base, n, vW, .08, 1.);
    vec2 gq = vO.xz * 6. + vO.y * 4., gi = floor(gq), gf = fract(gq);
    float gd = (1. - smoothstep(.06, .26, length(gf - .5))) * step(.8, hash21(gi));
    c += uGlow * gd * smoothstep(.3, .8, n.y) * (.1 + .75 * uNight) * (.6 + .4 * sin(uTime * 1.3 + 6.28 * hash21(gi + 2.)));
  } else {               // san hô: đầu nhánh sáng dần và phát quang
    float t = vAux.x;
    vec3 base = mix(vCol.rgb, vTip.rgb, smoothstep(.1, 1., t));
    c = shade(base, n, vW, .25, .8);
    c += vTip.rgb * smoothstep(.72, 1., t) * (.16 + .5 * uNight) * vCol.a;
  }
  o = vec4(mix(c, waterCol(), fogAmt(vW)), 1.);
}`;

/* ------------------------------ Rừng rong ------------------------------ */

const KELP_VS = VS_HEAD + `
layout(location = 4) in vec4 iBase; layout(location = 5) in vec4 iK;
out vec3 vW, vN; out vec4 vAux; out float vTone;
void main(){
  float h = aAux.x, side = aAux.y, H = iBase.w, ph = iK.y;
  float sway = sin(uTime * .7 + ph - h * 2.3) * .1 * h + sin(uTime * .31 + ph * 1.7 - h * 1.1) * .06 * h;
  float w = iK.x * (1. - pow(h, 2.2)) * (.6 + .4 * sin(3.14159 * min(1., h * 1.3 + .1)));
  vec3 dir = normalize(vec3(1., 0., .5 * sin(ph * 5.)));
  vec3 p = iBase.xyz + vec3(sway * H, h * H, sway * H * .5 * cos(ph * 3.)) + dir * w * side;
  p.x += sin(h * 9. + ph * 2.) * iK.x * .5 * h;                       // lá hơi uốn lượn
  vW = p; vN = normalize(cross(vec3(0., 1., 0.), dir) + vec3(0., 0., .001)); vAux = aAux; vTone = iK.z;
  gl_Position = uVP * vec4(p, 1.);
}`;
const KELP_FS = `#version 300 es
${LIT}
in vec3 vW, vN; in vec4 vAux; in float vTone; out vec4 o;
void main(){
  float h = vAux.x;
  vec3 base = mix(vec3(.04, .30, .24), vec3(.30, .78, .52), h);
  base = mix(base, vec3(.50, .85, .40), vTone * h * .7);
  base *= .8 + .2 * (1. - smoothstep(0., 1., abs(vAux.y)));                 // gân giữa sáng hơn mép
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(vW - uCam);
  vec3 c = shade(base, n, vW, .1, .5);
  c += base * pow(max(dot(V, normalize(vec3(.22, 1., .38))), 0.), 2.) * .55 * (1. - uNight * .6);   // ánh sáng xuyên qua lá
  o = vec4(mix(c, waterCol(), fogAmt(vW)), 1.);
}`;

/* ------------------------------ Cá (và đầu rồng: cùng kiểu đỉnh) ------------------------------ */

const FISH_VS = VS_HEAD + `
layout(location = 4) in vec4 iM0; layout(location = 5) in vec4 iM1; layout(location = 6) in vec4 iM2; layout(location = 7) in vec4 iM3;
layout(location = 8) in vec4 iP;   // nhịp quẫy, biên độ uốn, độ "non" (cá bột = 1), độ buồn ngủ
layout(location = 9) in vec4 iQ;   // hạt giống, hào quang sẵn sàng, độ mờ đi (khi con khác đang được chọn), 0
uniform float uFlutter, uWave;
out vec3 vW, vN, vO; out vec4 vAux, vP, vQ;
void main(){
  vec3 p = aPos; float part = aAux.z, young = iP.z, sleepy = iP.w;
  if (part > 1.5 && part < 2.5) p = mix(p, aRef, young * .85);            // cá bột chưa mọc vây lưng
  if (part > 3.5 && part < 4.5) p = aRef + (p - aRef) * (1. + young * .7);  // cá bột mắt to
  float bt = clamp(.5 - p.x, 0., 1.9);
  p.z += iP.y * pow(bt, 1.5) * sin(iP.x - bt * 2.4);                        // thân uốn, đuôi quẫy mạnh nhất
  if (part > .5 && part < 3.5) {
    p += aNrm * sin(iP.x * 1.3 - aAux.w * 3. + aAux.y * 2.) * uFlutter * aAux.w * (1. - sleepy * .7);
    p.y += sin(iP.x * 1.1 - aAux.w * 4. + aRef.y * 3. + aRef.z * 2.) * uWave * aAux.w;
  }
  mat4 M = mat4(iM0, iM1, iM2, iM3);
  vec4 w = M * vec4(p, 1.);
  vW = w.xyz; vN = mat3(M) * aNrm; vO = aPos; vAux = aAux; vP = iP; vQ = iQ;
  gl_Position = uVP * w;
}`;
const FISH_FS = `#version 300 es
${LIT}
uniform vec3 cBack, cMain, cBelly, cAccent, cFin, cTip, cGlow, cIris;
uniform float uPattern, uWave;
in vec3 vW, vN, vO; in vec4 vAux, vP, vQ; out vec4 o;
vec3 bodyColor(float t, float v, float side, float seed, out float emis){
  vec3 c = mix(cBelly, cMain, smoothstep(-.8, -.1, v));
  c = mix(c, cBack, smoothstep(.2, .95, v));
  emis = 0.;
  int p = int(uPattern + .5);
  if (p == 1) {          // cá chép: mảng trắng loang, một đốm đen
    float n = vnoise(vec2(t * 4.2 + seed * 7.3, v * 1.5 + side * 2.3 + seed));
    c = mix(c, cAccent, smoothstep(.5, .58, n) * smoothstep(.14, .3, t) * smoothstep(-.6, -.1, v) * .95);
    c = mix(c, vec3(.12, .13, .19), smoothstep(.78, .84, vnoise(vec2(t * 7. + seed * 3.1, v * 3. + side * 5.))) * step(.3, t) * .8);
  } else if (p == 2) {   // một dải vàng cong dọc lưng, mảng sẫm giữa thân
    float mid = mix(.72, .05, smoothstep(.25, .95, t));
    c = mix(c, cAccent, (1. - smoothstep(.1, .24, abs(v - mid))) * step(.22, t));
    c = mix(c, vec3(.06, .1, .36), (1. - smoothstep(.7, 1., length(vec2((t - .48) / .2, (v + .1) / .3)))) * .5);
  } else if (p == 3) {   // hồng chuyển tím về phía đuôi
    c = mix(c, cAccent, smoothstep(.3, 1., t) * .75);
  } else if (p == 4) {   // sọc dạ quang dọc thân, bụng sau đỏ
    c = mix(c, vec3(1., .33, .41), (1. - smoothstep(-.4, -.05, v)) * smoothstep(.45, .6, t) * .9);
    float s = (1. - smoothstep(.07, .17, abs(v - .12))) * step(.2, t) * step(t, .95);
    c = mix(c, cAccent, s); emis = s * (.5 + .5 * uNight);
  } else if (p == 5) {   // sọc đen dọc
    float b = 0.;
    b = max(b, 1. - smoothstep(.02, .035, abs(t - .17)));
    b = max(b, 1. - smoothstep(.03, .045, abs(t - .45)));
    b = max(b, 1. - smoothstep(.03, .045, abs(t - .70)));
    b = max(b, 1. - smoothstep(.03, .045, abs(t - .93)));
    c = mix(c, cAccent, b * .86);
  } else if (p == 6) {   // chấm trắng
    vec2 q = vec2(t * 9., v * 3.5 + side * 2.) + seed;
    vec2 i = floor(q), f = fract(q);
    float d = length(f - (.25 + .5 * hash22(i)));
    c = mix(c, cAccent, (1. - smoothstep(.1, .19, d)) * step(.45, hash21(i + 3.)) * step(.25, t) * .9);
  } else if (p == 7) {   // khoang trắng viền sẫm
    float e = 0., wh = 0.;
    float d1 = abs(t - .26), d2 = abs(t - .55), d3 = abs(t - .86);
    e = max(e, 1. - smoothstep(.05, .066, d1)); wh = max(wh, 1. - smoothstep(.034, .048, d1));
    e = max(e, 1. - smoothstep(.062, .078, d2)); wh = max(wh, 1. - smoothstep(.046, .06, d2));
    e = max(e, 1. - smoothstep(.05, .066, d3)); wh = max(wh, 1. - smoothstep(.034, .048, d3));
    c = mix(c, vec3(.16, .08, .12), e * .6); c = mix(c, cAccent, wh);
  }
  // vảy: p == 8 thì vảy lớn ánh kim, các loài khác chỉ gợn rất nhẹ
  float k = p == 8 ? 1. : .28;
  vec2 q = vec2(t * (p == 8 ? 12. : 20.), (v * .5 + side) * (p == 8 ? 3.2 : 5.));
  float s = fract(q.x + .5 * floor(q.y));
  float m = step(.27, t);
  c *= 1. - .26 * k * m * smoothstep(.72, 1., s);
  c += .2 * k * m * smoothstep(0., .14, s) * (1. - smoothstep(.14, .42, s));
  return c;
}
void main(){
  float part = vAux.z, young = vP.z, sleepy = vP.w, dim = vQ.z;
  vec3 n = normalize(vN), V = normalize(uCam - vW), c; float a = 1.;
  if (part < .5) {                     // thân
    float emis;
    vec3 base = bodyColor(vAux.x, vAux.y, sign(vO.z), vQ.x, emis);
    // dãy đốm phát sáng dọc thân về đêm
    float gx = fract((vAux.x - .3) / .11) - .5;
    float dots = (1. - smoothstep(.1, .28, length(vec2(gx * 1.1, (vAux.y - .05) * 1.5)))) * step(.28, vAux.x) * step(vAux.x, .92) * (1. - young);
    base = mix(base, vec3(.42, .53, .64), sleepy * .5);
    c = shade(base, n, vW, .55 * (1. - sleepy * .6), .55);
    c += cGlow * (emis + dots * uNight * .8) * (1. - sleepy);
    c += vec3(1., .82, .42) * pow(1. - max(dot(n, V), 0.), 2.) * vQ.y * 1.1;      // viền vàng khi sẵn sàng hoá rồng
  } else if (part > 3.5 && part < 4.5) {   // mắt
    vec2 e = vAux.xy;
    float r = length(e - vec2(.12, .03));
    c = vec3(.97, .98, 1.);
    c = mix(c, cIris, 1. - smoothstep(.56, .62, r));
    c = mix(c, vec3(.03, .05, .09), 1. - smoothstep(.36, .42, r));
    c = mix(c, vec3(1.), 1. - smoothstep(.13, .18, length(e - vec2(.4, .3))));
    c *= .75 + .35 * (dot(n, vec3(.22, 1., .38)) * .5 + .5);
    if (sleepy > .9) { c = cBack * .8; c = mix(c, vec3(.06, .1, .17), 1. - smoothstep(.05, .1, abs(e.y + .12))); }
    else if (sleepy > .3) c = mix(c, cBack * .85, step(.25, e.y));
  } else if (part > 4.5) {             // gạc rồng
    c = shade(vec3(1., .88, .55), n, vW, .7, .3) + vec3(1., .8, .36) * .22;
  } else {                             // vây: trong dần về ngọn, có tia vây, ánh sáng xuyên qua
    float u = vAux.w;
    vec3 base = mix(cFin, cTip, u);
    float ray = .78 + .22 * sin(vAux.y * 24.);
    if (!gl_FrontFacing) n = -n;
    vec3 L = normalize(vec3(.22, 1., .38));
    c = base * (.55 + .5 * (abs(dot(n, L)) * .5 + .5)) * ray;
    c += base * pow(max(dot(-V, L), 0.), 2.) * .5 + (uTop * .4 + .2) * pow(1. - abs(dot(n, V)), 2.) * .25;
    c = mix(c, vec3(.42, .53, .64), sleepy * .5);
    c += base * uWave * 1.2 + cGlow * u * .18 * uNight;
    a = mix(.98, .5, u) * (.84 + .16 * ray);
  }
  vec3 fc = waterCol(); float f = fogAmt(vW);
  c = mix(c, fc, f);
  c = mix(c, fc * .9, dim * .62);
  o = vec4(c, a * (1. - f * .5));
}`;

/* ------------------------------ Thân rồng ------------------------------ */

const DRAGON_VS = VS_HEAD + `
uniform mat4 uM; uniform float uPh;
out vec3 vW, vN; out vec4 vK;
vec3 spine(float u){ float e = .22 + .78 * min(1., u * 2.2);
  return vec3(-u * .94, .11 * e * sin(uPh - u * 6.) + .035 * e * sin(uPh * .6 - u * 2.3 + 1.), .1 * e * sin(uPh * .8 - u * 4.6 + 1.3)); }
float rad(float u){ return .13 * (1. - .84 * pow(u, 1.4)) * (.84 + .22 * sin(min(1., u * 4.) * 3.14159)); }
void main(){
  float u = aAux.x, kind = aAux.z, ua = clamp(u + (kind > .5 && kind < 1.5 ? aAux.w : 0.), 0., 1.);
  vec3 P = spine(ua), T = normalize(spine(ua - .012) - spine(ua + .012));
  vec3 S = normalize(cross(T, vec3(0., 1., 0.))), B = cross(S, T), p, n;
  if (kind < .5) {                       // thân ống
    vec3 d = S * cos(aAux.y) + B * sin(aAux.y);
    p = P + d * rad(u); n = d; vK = vec4(u, sin(aAux.y), 0., aAux.y);
  } else if (kind < 1.5) {               // vây lửa trên lưng
    float hgt = rad(u) * (2.7 - 1.3 * u) * (1. + .22 * sin(uPh * 1.6 - aRef.x * 1.3)) * min(1., u * 8. + .3);
    p = P + B * (rad(ua) * .8 + aAux.y * hgt); n = S; vK = vec4(u, aAux.y, 1., 0.);
  } else {                               // chùm lông đuôi
    float kk = (aRef.x - 2.) * .5, s = aAux.y, Lr = .13 * (4.2 - abs(kk) * 1.8);
    float wave = sin(uPh * 1.5 - s * 3. + kk * 4.) * .04 * s;
    p = P - T * Lr * s + B * (Lr * kk * .62 * s + wave) + B * .028 * pow(1. - s, .8) * aAux.w + S * sin(uPh * 1.2 + kk * 3. - s * 2.) * .03 * s;
    n = S; vK = vec4(1., s, 2., 0.);
  }
  vec4 w = uM * vec4(p, 1.);
  vW = w.xyz; vN = mat3(uM) * n;
  gl_Position = uVP * w;
}`;
const DRAGON_FS = `#version 300 es
${LIT}
uniform vec3 cBack, cMain, cBelly;
in vec3 vW, vN; in vec4 vK; out vec4 o;
void main(){
  vec3 n = normalize(vN), V = normalize(uCam - vW), c; float a = 1.;
  const vec3 GOLD = vec3(1., .84, .42), GOLDL = vec3(1., .95, .76), GOLDD = vec3(.91, .66, .17);
  if (vK.z < .5) {
    float u = vK.x, v = vK.y;
    vec3 base = mix(cMain, cBack, .15 + .45 * u);
    base = mix(base, cBack, smoothstep(.3, 1., v) * .5);
    // yếm bụng có vạch từng đốt
    float belly = 1. - smoothstep(-.62, -.42, v);
    vec3 bc = mix(cBelly, GOLDL, .35) * (1. - .2 * smoothstep(.8, 1., fract(u * 44.)));
    base = mix(base, bc, belly);
    // vảy viền vàng
    float s = fract(u * 46. + .5 * floor(vK.w * 2.2));
    float sc = (1. - belly) * step(.04, u);
    base *= 1. - .3 * sc * smoothstep(.7, 1., s);
    base += GOLDL * .22 * sc * smoothstep(0., .12, s) * (1. - smoothstep(.12, .4, s));
    c = shade(base, n, vW, .6, .55);
    // đốm vàng phát sáng dọc sống lưng
    float gx = fract(u * 9.) - .5;
    c += GOLD * (1. - smoothstep(.12, .3, length(vec2(gx, (v - .25) * 1.3)))) * (.25 + .5 * uNight) * step(.08, u);
  } else {
    if (!gl_FrontFacing) n = -n;
    float t = vK.y;
    vec3 base = mix(GOLDD, GOLD, smoothstep(0., .45, t));
    base = mix(base, GOLDL, smoothstep(.45, 1., t));
    c = base * (.72 + .4 * (abs(dot(n, normalize(vec3(.22, 1., .38)))) * .5 + .5)) + GOLD * .12;
    a = vK.z < 1.5 ? mix(1., .7, t) : mix(.97, .25, t);
  }
  float f = fogAmt(vW);
  o = vec4(mix(c, waterCol(), f), a * (1. - f * .5));
}`;

/* ------------------------------ Trứng (khối cầu thuỷ tinh) ------------------------------ */

const EGG_VS = VS_HEAD + `
layout(location = 4) in vec4 iPosR; layout(location = 5) in vec4 iColA; layout(location = 6) in vec4 iColB;
uniform mat4 uV;
out vec3 vW, vN, vNv; out vec4 vColA, vColB;
void main(){
  float r = iPosR.w * (1. + .045 * sin(iColB.a * 1.6));
  vec3 w = iPosR.xyz + aPos * r;
  vW = w; vN = aNrm; vNv = mat3(uV) * aNrm; vColA = iColA; vColB = iColB;
  gl_Position = uVP * vec4(w, 1.);
}`;
const EGG_FS = `#version 300 es
${LIT}
in vec3 vW, vN, vNv; in vec4 vColA, vColB; out vec4 o;
void main(){
  vec3 n = normalize(vN), nv = normalize(vNv), V = normalize(uCam - vW);
  float ph = vColB.a, rr = length(nv.xy);
  // lòng trứng nhuốm màu của loài; phôi là một vòng cung cuộn tròn có mắt
  vec3 c = mix(vColA.rgb * 1.25 + .2, vColA.rgb * .55, smoothstep(.1, 1., rr));
  float ang = atan(nv.y, nv.x + 1e-5) + ph * .5 + sin(ph * .23) * .6;
  float arc = (1. - smoothstep(.07, .11, abs(rr - .34))) * step(fract(ang / 6.2831), .6);
  c = mix(c, vColA.rgb * .32, arc * .85);
  vec2 hd = .34 * vec2(cos(-ph * .5 - sin(ph * .23) * .6), sin(-ph * .5 - sin(ph * .23) * .6));
  c = mix(c, vec3(.04, .06, .12), 1. - smoothstep(.05, .08, length(nv.xy - hd)));
  // vỏ thuỷ tinh: mép sáng, hai ánh phản chiếu
  float fr = pow(1. - max(dot(n, V), 0.), 2.2);
  c = mix(c, vec3(1.), fr * .75);
  c += vec3(1.) * (1. - smoothstep(.1, .16, length(nv.xy - vec2(-.42, .5)))) * .9;
  c += vec3(1.) * (1. - smoothstep(.03, .06, length(nv.xy - vec2(-.2, .7)))) * .8;
  c += vColB.rgb * (.25 + .5 * vColA.a * (.6 + .4 * sin(ph * 2.)));
  o = vec4(mix(c, waterCol(), fogAmt(vW) * .8), 1.);
}`;

/* ------------------------------ Đốm sáng (luôn quay mặt về máy quay) ------------------------------ */

const SPRITE_VS = VS_HEAD + `
layout(location = 4) in vec4 iPosS; layout(location = 5) in vec4 iCol; layout(location = 6) in vec4 iK;
uniform vec3 uRight, uUp, uCam; uniform vec2 uFog;
out vec2 vUv; out vec4 vCol; out float vKind;
void main(){
  vec3 w = iPosS.xyz + (uRight * aPos.x + uUp * aPos.y) * iPosS.w;
  float f = exp(-max(distance(iPosS.xyz, uCam) - uFog.x, 0.) * uFog.y);
  vUv = aPos.xy; vCol = vec4(iCol.rgb, iCol.a * f); vKind = iK.x;
  gl_Position = uVP * vec4(w, 1.);
}`;
const SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vCol; in float vKind; out vec4 o;
void main(){
  float r = length(vUv), a;
  if (vKind < .5) a = exp(-r * r * 3.6) * (1. - smoothstep(.85, 1., r));                       // quầng mềm
  else if (vKind < 1.5) a = (1. - smoothstep(.06, .12, abs(r - .8))) * .7 + (1. - smoothstep(.1, .2, length(vUv - vec2(-.35, .38)))) * .9;   // bong bóng
  else if (vKind < 2.5) a = clamp(1. - (abs(vUv.x) * abs(vUv.y) * 60. + r * 1.15), 0., 1.);   // tia lấp lánh bốn cánh
  else a = (1. - smoothstep(.2, 1., r));                                                       // hạt phù du
  o = vec4(vCol.rgb * vCol.a * a, 1.);
}`;

/* ------------------------------ Hậu kỳ ------------------------------ */

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec3 c = texture(uTex, vUv).rgb * .227027;
  c += (texture(uTex, vUv + uDir * 1.3846).rgb + texture(uTex, vUv - uDir * 1.3846).rgb) * .316216;
  c += (texture(uTex, vUv + uDir * 3.2308).rgb + texture(uTex, vUv - uDir * 3.2308).rgb) * .070270;
  o = vec4(c, 1.);
}`;
const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
void main(){ vec3 c = texture(uTex, vUv).rgb; float l = dot(c, vec3(.30, .50, .20)); o = vec4(c * smoothstep(.72, 1.02, l), 1.); }`;
const FINAL_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uDepth, uBlur, uBloom;
uniform vec2 uNF, uPar;
uniform float uTime, uAspect, uNight, uFocus, uRay, uBloomK, uDim, uFlash, uFlashR;
uniform vec3 uTop, uFlashCol; uniform vec2 uFlashAt;
uniform vec4 uRip[6];
${NOISE}
${RAYS}
void main(){
  vec2 uv = vUv; float t = uTime;
  vec2 d = .0009 * vec2(sin(uv.y * 41. + t * 1.3) + sin(uv.y * 17. - t * .7), cos(uv.x * 33. - t * 1.1));
  float ring = 0.;
  for (int i = 0; i < 6; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.) continue;
    vec2 q = (uv - r.xy) * vec2(uAspect, 1.);
    float dist = length(q) + 1e-4, rg = (dist - (r.z * .42 + .012)) * 24.;
    float w = exp(-rg * rg) * r.w * exp(-r.z * 2.4);
    d += (q / dist) * w * .016; ring += w;
  }
  vec2 su = uv + d;
  float z = texture(uDepth, su).r * 2. - 1.;
  float dist = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
  // xoá phông: nét ở tầm đàn cá, mờ dần khi ra xa hoặc lại sát ống kính
  float far = smoothstep(uFocus * 1.22, uFocus * 2.3, dist), near = 1. - smoothstep(uFocus * .55, uFocus * .84, dist);
  float coc = max(far * .85, near);
  vec3 c = mix(texture(uScene, su).rgb, texture(uBlur, su).rgb, coc);
  // tia sáng phủ phía trước những vật ở xa
  c += mix(vec3(1., .97, .86), uTop, .4) * rays(uv, uAspect, t, uPar.x) * uRay * .45 * smoothstep(uFocus * .9, uFocus * 2.5, dist);
  float lum0 = dot(c, vec3(.299, .587, .114));
  c += texture(uBloom, uv).rgb * uBloomK * (1. - .7 * smoothstep(.55, 1.1, lum0));
  c += (uTop * .5 + .5) * ring * .22;
  if (uFlash > 0.) { vec2 q = (uv - uFlashAt) * vec2(uAspect, 1.); c += uFlashCol * exp(-dot(q, q) * uFlashR) * uFlash; }
  vec2 vq = uv - .5;
  float vig = 1. - smoothstep(.25, 1.05, length(vq * vec2(1., 1.18)));
  c *= mix(.6, 1., vig) * (1. - .22 * uDim);
  float lum = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(lum), c, 1.14);
  c = c * (1.04 + .1 * c) / (1. + .1 * c * c);
  c += (hash21(gl_FragCoord.xy + fract(t) * 91.7) - .5) / 255. * 1.6;
  o = vec4(c, 1.);
}`;

/* ------------------------------ Dựng ------------------------------ */

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error("shader: " + log); }
  return s;
}
function program(gl, vsSrc, fsSrc) {
  const p = gl.createProgram(), vs = compile(gl, gl.VERTEX_SHADER, vsSrc), fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ""); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function rgb01(c) {
  if (Array.isArray(c)) return c;
  if (c.charCodeAt(0) === 35) { const n = parseInt(c.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  const m = c.match(/\d+(?:\.\d+)?/g) || [];
  return [(Number(m[0]) || 0) / 255, (Number(m[1]) || 0) / 255, (Number(m[2]) || 0) / 255];
}

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {null | object}  null nếu máy không có WebGL2 (hoặc không dựng nổi)
 */
export function createRenderer3D(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  let R = null, lost = false, W = 0, H = 0, level = 2;

  /** Một lưới trên GPU, kèm (nếu có) bộ đệm cho dữ liệu của từng bản sao. layout: số ô của mỗi thuộc tính, bắt đầu từ vị trí 4. */
  function mesh(geo, layout) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [];
    const attr = (loc, data, size) => { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
    attr(0, geo.pos, 3); attr(1, geo.nrm, 3); attr(2, geo.aux, 4); attr(3, geo.ref, 3);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);
    const m = { vao, solid: geo.solid, sheer: geo.sheer, inst: null, stride: 0, cap: 0, n: 0 };
    if (layout) {
      m.inst = gl.createBuffer(); m.stride = layout.reduce((a, b) => a + b, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      let off = 0;
      layout.forEach((size, i) => { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, size, gl.FLOAT, false, m.stride * 4, off * 4); gl.vertexAttribDivisor(4 + i, 1); off += size; });
    }
    gl.bindVertexArray(null);
    return m;
  }
  /** Nạp dữ liệu của n bản sao (Float32Array) vào lưới. */
  function fill(m, data, n, usage) {
    m.n = n;
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
    if (n > m.cap) { m.cap = Math.max(n, Math.ceil(m.cap * 1.5), 16); gl.bufferData(gl.ARRAY_BUFFER, m.cap * m.stride * 4, usage || gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * m.stride);
  }
  const drawSolid = (m) => { if (m.inst ? m.n : 1) { gl.bindVertexArray(m.vao); if (m.inst) gl.drawElementsInstanced(gl.TRIANGLES, m.solid, gl.UNSIGNED_SHORT, 0, m.n); else gl.drawElements(gl.TRIANGLES, m.solid, gl.UNSIGNED_SHORT, 0); } };
  const drawSheer = (m) => { if (m.sheer && (m.inst ? m.n : 1)) { gl.bindVertexArray(m.vao); if (m.inst) gl.drawElementsInstanced(gl.TRIANGLES, m.sheer, gl.UNSIGNED_SHORT, m.solid * 2, m.n); else gl.drawElements(gl.TRIANGLES, m.sheer, gl.UNSIGNED_SHORT, m.solid * 2); } };

  function tex(w, h, depth) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (depth) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = depth ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fbo(w, h, withDepth) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const fb = gl.createFramebuffer(), color = tex(w, h, false), depth = withDepth ? tex(w, h, true) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) throw new Error("framebuffer");
    return { fb, color, depth, w, h };
  }
  const freeFbo = (f) => { if (!f) return; gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.color); if (f.depth) gl.deleteTexture(f.depth); };

  function init() {
    const fsq = gl.createVertexArray(), fsb = gl.createBuffer();
    gl.bindVertexArray(fsq); gl.bindBuffer(gl.ARRAY_BUFFER, fsb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const M16 = [4, 4, 4, 4];
    R = {
      fsq,
      pBg: program(gl, FS_QUAD_VS, BG_FS), pFloor: program(gl, FLOOR_VS, FLOOR_FS), pProp: program(gl, PROP_VS, PROP_FS), pKelp: program(gl, KELP_VS, KELP_FS),
      pFish: program(gl, FISH_VS, FISH_FS), pDragon: program(gl, DRAGON_VS, DRAGON_FS), pEgg: program(gl, EGG_VS, EGG_FS), pSprite: program(gl, SPRITE_VS, SPRITE_FS),
      pBlur: program(gl, FS_QUAD_VS, BLUR_FS), pBright: program(gl, FS_QUAD_VS, BRIGHT_FS), pFinal: program(gl, FS_QUAD_VS, FINAL_FS),
      fish: {}, head: mesh(buildDragonHead(), [...M16, 4, 4]), body: mesh(buildDragonBody(), null),
      egg: mesh(buildSphere(), [4, 4, 4]), sprite: mesh(buildQuad(), [4, 4, 4]), kelp: mesh(buildBlade(), [4, 4]),
      rocks: [11, 23, 37].map((s) => mesh(buildRock(s), [...M16, 4, 4])), corals: [5, 17, 29].map((s) => mesh(buildCoral(s), [...M16, 4, 4])),
      floor: mesh(buildFloor(-90, 90, -120, 30), null),
      scene: null, half: null, half2: null, q1: null, q2: null,
    };
    for (const cat of CATS) R.fish[cat] = mesh(buildFish(cat), [...M16, 4, 4]);
    freeFbo(fbo(4, 4, true));   // thử dựng một khung đệm có độ sâu: không được thì báo ngay để bể dùng kiểu vẽ khác
    alloc();
  }
  function alloc() {
    if (!R || !W || !H) return;
    for (const k of ["scene", "half", "half2", "q1", "q2"]) freeFbo(R[k]);
    R.scene = fbo(W, H, true); R.half = fbo(W / 2, H / 2); R.half2 = fbo(W / 2, H / 2); R.q1 = fbo(W / 4, H / 4); R.q2 = fbo(W / 4, H / 4);
  }
  try { init(); } catch (e) { console.warn("Bể Ý Tưởng: không dựng được bể 3D.", e); return null; }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; R = null; });
  canvas.addEventListener("webglcontextrestored", () => { try { init(); lost = false; if (scenery) setScenery(scenery); } catch (e) { lost = true; } });

  let scenery = null;
  /** Cảnh vật đứng yên: s = { kelp: {data, n}, rocks: [{data, n} ×3], corals: [{data, n} ×3] } */
  function setScenery(s) {
    scenery = s;
    if (lost || !R) return;
    fill(R.kelp, s.kelp.data, s.kelp.n, gl.STATIC_DRAW);
    s.rocks.forEach((r, i) => fill(R.rocks[i], r.data, r.n, gl.STATIC_DRAW));
    s.corals.forEach((r, i) => fill(R.corals[i], r.data, r.n, gl.STATIC_DRAW));
  }

  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const tri = () => { gl.bindVertexArray(R.fsq); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const rip = new Float32Array(24);

  /** Đặt các thông số chung (máy quay, màu nước, sương) cho một shader tô vật thể. */
  function common(pr, f) {
    const u = pr.u;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(u.uVP, false, f.vp);
    gl.uniform3fv(u.uCam, f.cam); gl.uniform1f(u.uTime, f.time); gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uFog, f.fog[0], f.fog[1]);
    gl.uniform3fv(u.uTop, f.c.top); gl.uniform3fv(u.uMid, f.c.mid); gl.uniform3fv(u.uDeep, f.c.deep); gl.uniform3fv(u.uGlow, f.c.glow);
    gl.uniform1f(u.uNight, f.sky.night); gl.uniform1f(u.uCaustic, level);
    return u;
  }
  function speciesColors(u, cat) {
    const S = SPECIES[cat] || SPECIES.khac;
    gl.uniform3fv(u.cBack, rgb01(S.back)); gl.uniform3fv(u.cMain, rgb01(S.main)); gl.uniform3fv(u.cBelly, rgb01(S.belly));
    return S;
  }

  /**
   * @param {object} f  time; sky; vp, view (ma trận); cam [x,y,z]; right, up (trục của máy quay); near, far; focus (khoảng nét);
   *   horizon (0..1 từ trên xuống); fog [bắt đầu, độ dày]; par [x,y]; fish {cat: {data, n}}; heads {data, n, cats[]};
   *   dragons [{m, ph, cat}]; eggs {data, n}; sprites {data, n}; ripples; flash; dim
   */
  function draw(f) {
    if (lost || !R || !W || !H) return;
    const aspect = W / H;
    f.c = { top: rgb01(f.sky.top), mid: rgb01(f.sky.mid), deep: rgb01(f.sky.deep), glow: rgb01(f.sky.glow) };

    /* ---- (1) cảnh 3D ---- */
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.scene.fb); gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.depthMask(false);
    gl.useProgram(R.pBg.p); let u = R.pBg.u;
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uPar, f.par[0], f.par[1]); gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uHorizon, f.horizon); gl.uniform1f(u.uRay, f.sky.ray); gl.uniform1f(u.uNight, f.sky.night);
    gl.uniform3fv(u.uTop, f.c.top); gl.uniform3fv(u.uMid, f.c.mid); gl.uniform3fv(u.uDeep, f.c.deep); gl.uniform3fv(u.uGlow, f.c.glow);
    tri();

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    common(R.pFloor, f); drawSolid(R.floor);
    common(R.pProp, f);
    for (const m of R.rocks) drawSolid(m);
    for (const m of R.corals) drawSolid(m);
    common(R.pKelp, f); drawSheer(R.kelp);
    u = common(R.pEgg, f); gl.uniformMatrix4fv(u.uV, false, f.view);
    fill(R.egg, f.eggs.data, f.eggs.n); drawSolid(R.egg);

    // cá: phần đặc (thân, mắt) trước
    u = common(R.pFish, f); gl.uniform1f(u.uFlutter, 0.035); gl.uniform1f(u.uWave, 0);
    for (const cat of CATS) {
      const g = f.fish[cat], m = R.fish[cat];
      fill(m, g ? g.data : null, g ? g.n : 0);
      if (!m.n) continue;
      const S = speciesColors(u, cat);
      gl.uniform3fv(u.cAccent, rgb01(S.accent)); gl.uniform3fv(u.cFin, rgb01(S.fin)); gl.uniform3fv(u.cTip, rgb01(S.tip)); gl.uniform3fv(u.cGlow, rgb01(S.glow)); gl.uniform3fv(u.cIris, rgb01(S.iris));
      gl.uniform1f(u.uPattern, PATTERN[S.pattern] || 0);
      drawSolid(m);
    }
    // đầu rồng (dùng chung shader với cá; bờm và râu màu vàng)
    const headPass = (fn) => {
      gl.uniform1f(u.uFlutter, 0.3); gl.uniform1f(u.uWave, 0.34); gl.uniform1f(u.uPattern, 0);
      gl.uniform3f(u.cFin, 1, 0.84, 0.42); gl.uniform3f(u.cTip, 1, 0.95, 0.76); gl.uniform3f(u.cGlow, 1, 0.84, 0.42); gl.uniform3f(u.cIris, 0.91, 0.66, 0.17);
      f.dragons.forEach((d, i) => { speciesColors(u, d.cat); fill(R.head, f.heads.data.subarray(i * 24, i * 24 + 24), 1); fn(R.head); });
    };
    if (f.dragons.length) headPass(drawSolid);
    // thân rồng
    if (f.dragons.length) {
      const ud = common(R.pDragon, f);
      for (const d of f.dragons) { speciesColors(ud, d.cat); gl.uniformMatrix4fv(ud.uM, false, d.m); gl.uniform1f(ud.uPh, d.ph); drawSolid(R.body); }
    }

    /* phần trong suốt: vây cá, bờm râu rồng, vây lửa; không ghi độ sâu */
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (f.dragons.length) {
      const ud = R.pDragon.u; gl.useProgram(R.pDragon.p);
      for (const d of f.dragons) { speciesColors(ud, d.cat); gl.uniformMatrix4fv(ud.uM, false, d.m); gl.uniform1f(ud.uPh, d.ph); drawSheer(R.body); }
    }
    gl.useProgram(R.pFish.p); u = R.pFish.u; gl.uniform1f(u.uFlutter, 0.035); gl.uniform1f(u.uWave, 0);
    for (const cat of CATS) {
      const m = R.fish[cat];
      if (!m.n) continue;
      const S = speciesColors(u, cat);
      gl.uniform3fv(u.cAccent, rgb01(S.accent)); gl.uniform3fv(u.cFin, rgb01(S.fin)); gl.uniform3fv(u.cTip, rgb01(S.tip)); gl.uniform3fv(u.cGlow, rgb01(S.glow)); gl.uniform3fv(u.cIris, rgb01(S.iris));
      gl.uniform1f(u.uPattern, PATTERN[S.pattern] || 0);
      drawSheer(m);
    }
    if (f.dragons.length) headPass(drawSheer);

    /* đốm sáng: cộng sáng */
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(R.pSprite.p); u = R.pSprite.u;
    gl.uniformMatrix4fv(u.uVP, false, f.vp); gl.uniform3fv(u.uRight, f.right); gl.uniform3fv(u.uUp, f.up); gl.uniform3fv(u.uCam, f.cam); gl.uniform2f(u.uFog, f.fog[0], f.fog[1]);
    fill(R.sprite, f.sprites.data, f.sprites.n); drawSolid(R.sprite);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);

    /* ---- (2) bản nhoè cho xoá phông và quầng sáng ---- */
    const blur = (src, dst, dx, dy) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h); bind(0, src.color); gl.uniform2f(R.pBlur.u.uDir, dx / dst.w, dy / dst.h); tri(); };
    gl.useProgram(R.pBlur.p); gl.uniform1i(R.pBlur.u.uTex, 0);
    blur(R.scene, R.half, 1.2, 0); blur(R.half, R.half2, 0, 1.2);
    if (level > 0) { blur(R.half2, R.half, 2.2, 0); blur(R.half, R.half2, 0, 2.2); }
    let bloom = null;
    if (level > 0) {
      gl.useProgram(R.pBright.p); gl.uniform1i(R.pBright.u.uTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, R.q1.fb); gl.viewport(0, 0, R.q1.w, R.q1.h); bind(0, R.half2.color); tri();
      gl.useProgram(R.pBlur.p);
      blur(R.q1, R.q2, 1.4, 0); blur(R.q2, R.q1, 0, 1.4); blur(R.q1, R.q2, 2.6, 0); blur(R.q2, R.q1, 0, 2.6);
      bloom = R.q1.color;
    }

    /* ---- (3) ghép lên màn hình ---- */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(R.pFinal.p); u = R.pFinal.u;
    bind(0, R.scene.color); bind(1, R.scene.depth); bind(2, R.half2.color); bind(3, bloom || R.half2.color);
    gl.uniform1i(u.uScene, 0); gl.uniform1i(u.uDepth, 1); gl.uniform1i(u.uBlur, 2); gl.uniform1i(u.uBloom, 3);
    gl.uniform2f(u.uNF, f.near, f.far); gl.uniform2f(u.uPar, f.par[0], f.par[1]);
    gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uNight, f.sky.night); gl.uniform1f(u.uFocus, f.focus);
    gl.uniform1f(u.uRay, f.sky.ray); gl.uniform1f(u.uBloomK, bloom ? 0.5 + 0.45 * f.sky.night : 0); gl.uniform1f(u.uDim, f.dim || 0);
    gl.uniform3fv(u.uTop, f.c.top);
    rip.fill(0);
    const rs = f.ripples || [];
    for (let i = 0; i < Math.min(6, rs.length); i++) { rip[i * 4] = rs[i].x; rip[i * 4 + 1] = 1 - rs[i].y; rip[i * 4 + 2] = rs[i].age; rip[i * 4 + 3] = rs[i].amp; }
    gl.uniform4fv(u.uRip, rip);
    const fl = f.flash;
    gl.uniform1f(u.uFlash, fl ? fl.k : 0);
    if (fl) { gl.uniform2f(u.uFlashAt, fl.x, 1 - fl.y); gl.uniform3fv(u.uFlashCol, rgb01(fl.col)); gl.uniform1f(u.uFlashR, fl.tight || 7); }
    tri();
    gl.bindVertexArray(null);
  }

  return {
    resize(w, h) { if (w === W && h === H) return; W = w; H = h; if (!lost) { try { alloc(); } catch (e) { lost = true; } } },
    draw, setScenery,
    quality(l) { if (l == null) return level; level = Math.max(0, Math.min(2, l)); return level; },
    isLost: () => lost,
    destroy() { const ext = gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); },
  };
}
