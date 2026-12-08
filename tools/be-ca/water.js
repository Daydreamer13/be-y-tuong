// water.js — vẽ nước bằng WebGL2: cột nước đổi màu theo giờ, tia sáng xiên từ mặt nước, vệt sáng lăn tăn (caustic),
// núi đá mờ xa, đáy cát, sinh vật phù du phát sáng, rồi ghép lớp sinh vật (vẽ bằng canvas 2D) lên trên, thêm quầng sáng
// (bloom), gợn sóng khi chạm và ánh sáng lăn tăn chạy trên lưng cá.
//
// Mỗi khung hình gồm: (1) nền nước ở nửa độ phân giải, kèm một "bản đồ ánh sáng"; (2) lọc phần sáng chói rồi làm nhoè
// để ra quầng sáng; (3) ghép tất cả lên màn hình. Máy yếu thì tự hạ độ phân giải của bước 1 và bỏ bớt bước 2.

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const NOISE = `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash11(i), hash11(i + 1.), f); }
`;

const BG_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oLight;
uniform vec2 uRes, uPar;
uniform float uTime, uAspect, uFloor, uRay, uNight, uSeed, uDetail;
uniform vec3 uTop, uMid, uDeep, uGlow;
${NOISE}
float ridge(float x){ return n1(x) * .55 + n1(x * 2.3 + 7.) * .3 + n1(x * 5.1 + 3.) * .15; }

// Khoảng cách tới mép ô gần nhất của một lưới điểm đang trôi: mép ô chính là các vệt sáng.
float cellEdge(vec2 p, float t){
  vec2 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 o = hash22(i + g); o = .5 + .42 * sin(t + 6.2831 * o);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return d2 - d1;
}
float caustic(vec2 p, float t){
  vec2 w = vec2(vnoise(p * .7 + t * .1), vnoise(p * .7 + vec2(5.2, 1.3) - t * .08)) - .5;
  float a = cellEdge(p + w * .9, t * .9);
  float b = cellEdge(p * 1.63 + 11.3 - w * .7, t * 1.2 + 2.);
  float la = 1. - smoothstep(0., .2, a), lb = 1. - smoothstep(0., .24, b);
  return la * la * .7 + lb * lb * .45 + la * lb * 1.1;
}
// Hạt lơ lửng: mỗi ô lưới một hạt, trôi chậm, lấp lánh.
float specks(vec2 p, float t, float scale, float seed){
  vec2 q = p * scale + vec2(t * .05 + seed, t * .11 * (.4 + .6 * hash11(seed)));
  vec2 i = floor(q), f = fract(q);
  vec2 o = hash22(i + seed);
  float keep = step(.5, hash21(i + seed + 3.));
  float r = .05 + .11 * hash21(i + seed + 7.);
  float tw = .55 + .45 * sin(t * (.5 + 2.2 * o.x) + o.y * 40.);
  float d = length(f - (.2 + .6 * o));
  return (1. - smoothstep(r * .15, r, d)) * tw * keep;
}

void main(){
  vec2 uv = vUv; float yt = 1. - uv.y; float t = uTime;
  vec2 p = vec2(uv.x * uAspect, uv.y);
  float px = 1.5 / uRes.y;

  // --- cột nước
  vec3 col = mix(uTop, uMid, smoothstep(0., .46, yt));
  col = mix(col, uDeep, smoothstep(.3, 1., yt));
  float haze = fbm(p * 1.7 + vec2(t * .016, -t * .011));
  col *= .88 + .26 * haze;
  vec3 fogc = mix(uMid, uDeep, .62);

  // --- tia sáng xiên từ một nguồn ở trên mặt nước
  vec2 lo = vec2(uAspect * (.34 + .07 * sin(t * .05)) + uPar.x * .06, 1.42);
  vec2 dl = p - lo; float ang = atan(dl.x, -dl.y);
  float r1 = n1(ang * 8. + t * .10), r2 = n1(ang * 21. - t * .16 + 4.), r3 = n1(ang * 47. + t * .22 + 9.);
  float rays = pow(r1 * .58 + r2 * .30 + r3 * .12, 2.4) * 2.3;
  rays *= exp(-yt * 1.55) * (.75 + .25 * n1(length(dl) * 6. - t * .5 + ang * 3.));

  // --- mặt nước nhìn từ dưới lên: một dải sáng gợn sóng ở mép trên
  float sy = .024 + .009 * sin(p.x * 7. + t * .9) + .006 * sin(p.x * 17. - t * 1.4) + .003 * sin(p.x * 33. + t * 2.2);
  float glowS = exp(-max(yt - sy, 0.) * 11.);
  float spark = pow(vnoise(vec2(p.x * 26. + t * .7, t * .9)), 5.) * exp(-max(yt - sy, 0.) * 30.);
  col += (uTop * .55 + .18) * glowS * (.28 + .42 * (1. - uNight)) + vec3(1., .98, .9) * spark * .7 * (.4 + .6 * (1. - uNight));
  float above = 1. - smoothstep(sy - .006, sy + .006, yt);
  col = mix(col, uTop * 1.12 + .10, above * .55);

  // --- ánh sáng lăn tăn trong nước (đưa sang bước ghép để rọi lên lưng cá)
  float cw = 0.;
  if (uDetail > .5) cw = caustic(p * 5.2 + vec2(0., t * .05), t * .55) * exp(-yt * 1.25);
  col += (uTop * .5 + .3) * cw * .045 * (1. - .5 * uNight);

  // --- núi đá mờ xa, ba lớp xa dần
  float fy = 1. - uFloor;
  float yr = uv.y - fy;
  // một dải nước sáng mờ ở tầm chân núi: nhờ nó mà dáng núi nổi lên, kể cả ban đêm
  float hg = (yr - .16) * 4.2;
  col += (uMid * .55 + uGlow * .12) * exp(-hg * hg) * (.22 + .2 * uNight) * (.7 + .5 * haze);
  for (int i = 0; i < 3; i++) {
    float k = float(i) * .5;
    float x = p.x * mix(2.0, 3.6, k) + uSeed * (float(i) + 1.) * 13.7 + uPar.x * (.015 + .04 * k);
    float h = mix(.07, .012, k) + mix(.52, .13, k) * pow(ridge(x), mix(2.1, 1.5, k));
    float m = 1. - smoothstep(h - px, h + px, yr);
    vec3 rc = mix(fogc, uDeep * .22, .34 + .46 * k);
    rc *= .8 + .3 * vnoise(vec2(x * 9., yr * 26.));                 // vân đá
    float rim = exp(-max(h - yr, 0.) * mix(34., 80., k));
    rc += (uTop * .4 + uGlow * .5) * rim * (.10 + .12 * k);
    // đốm phát sáng bám trên sườn núi (rõ về đêm)
    vec2 gq = vec2(x * 38., yr * 60. / max(uAspect, .6));
    vec2 gi = floor(gq), gf = fract(gq);
    float on = step(.90, hash21(gi + float(i) * 31.)) * (1. - smoothstep(0., .1, h - yr - .008)) * step(yr, h - .004);
    float dot_ = (1. - smoothstep(.05, .34, length(gf - .5))) * (.5 + .5 * sin(t * (1. + 2. * hash21(gi)) + 6.28 * hash21(gi + 5.)));
    rc += uGlow * on * dot_ * (.25 + .95 * uNight);
    col = mix(col, rc, m * (.62 + .32 * k));
  }

  // --- đáy cát (mặt phẳng lùi về xa)
  float dune = .006 * sin(p.x * 5. + 1.3) + .004 * sin(p.x * 11.7 + .4);
  float fl = fy + dune;
  float fm = 1. - smoothstep(fl - px, fl + px, uv.y);
  if (fm > 0.) {
    float d01 = clamp((fl - uv.y) / max(fl, 1e-3), 0., 1.);
    float z = 1. / (.12 + d01 * 1.5);
    vec2 fp = vec2((p.x - uAspect * .5) * z * 1.6 + uPar.x * .3, z * 2.4);
    vec3 sand = mix(vec3(.95, .84, .64), vec3(.60, .48, .36), d01 * .55);
    sand = mix(sand, uDeep * 1.35 + vec3(.02, .03, .05), .46 + .26 * uNight);
    float rp = sin(fp.y * 7. + vnoise(fp * 1.4) * 5.);
    sand *= .9 + .09 * rp;
    sand *= .95 + .1 * hash21(floor(gl_FragCoord.xy * .8));
    float cf = uDetail > .5 ? caustic(fp * 1.25 + vec2(t * .03, 0.), t * .6) : 0.;
    sand += (uTop * .6 + vec3(.35, .32, .22)) * cf * (.10 + .20 * (1. - uNight));
    sand += uGlow * cf * .10 * uNight;
    sand = mix(sand, fogc, exp(-d01 * 10.) * .85);
    // bóng đổ mờ dưới chân núi
    sand *= 1. - .25 * exp(-d01 * 5.);
    col = mix(col, sand, fm);
    cw = mix(cw, cf * .5, fm);
  }

  // --- tia sáng phủ lên
  vec3 rayCol = mix(vec3(1., .97, .86), uTop, .38 + .3 * uNight);
  col += rayCol * rays * uRay * (1. - .65 * fm);

  // --- sinh vật phù du / bụi nước
  float s1 = specks(p, t, 13., 1.7), s2 = specks(p, t * .8, 25., 9.1), s3 = specks(p, t * .6, 44., 23.3);
  float sp = s1 * .9 + s2 * .6 + s3 * .4;
  vec3 spCol = mix(vec3(1.), uGlow, .25 + .75 * uNight);
  col += spCol * sp * (.07 + .30 * uNight) * (1. - .7 * fm);

  oCol = vec4(col, 1.);
  oLight = vec4(clamp(cw, 0., 1.), clamp(rays * uRay * 2.2, 0., 1.), clamp(sp * uNight, 0., 1.), 1.);
}`;

const BRIGHT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uBg, uLight, uLayer;
uniform float uNight;
void main(){
  vec4 L = texture(uLayer, vUv);
  // chỉ những chỗ sáng gần trắng (ánh phản chiếu, đốm phát quang, vàng kim) mới toả quầng; màu đậm thì không
  float l = dot(L.rgb, vec3(.30, .50, .20));
  vec3 c = L.rgb * smoothstep(.70, .98, l) * .85;
  vec3 lf = texture(uLight, vUv).rgb;
  vec3 B = texture(uBg, vUv).rgb;
  c += B * lf.b * .9 * (1. - L.a);                       // phù du phát sáng ban đêm
  c += B * smoothstep(.86, 1.25, max(B.r, max(B.g, B.b))) * .35 * (1. - L.a);
  o = vec4(c, 1.);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec3 c = texture(uTex, vUv).rgb * .227027;
  c += (texture(uTex, vUv + uDir * 1.3846).rgb + texture(uTex, vUv - uDir * 1.3846).rgb) * .316216;
  c += (texture(uTex, vUv + uDir * 3.2308).rgb + texture(uTex, vUv - uDir * 3.2308).rgb) * .070270;
  o = vec4(c, 1.);
}`;

const FINAL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uBg, uLight, uLayer, uBloom;
uniform vec2 uRes;
uniform float uTime, uAspect, uNight, uBloomK, uDim, uFlash, uFlashR;
uniform vec3 uTop, uGlow, uFlashCol;
uniform vec2 uFlashAt;
uniform vec4 uRip[6];
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 uv = vUv; float t = uTime;
  // nước làm méo nhẹ mọi thứ
  vec2 d = .0011 * vec2(sin(uv.y * 41. + t * 1.3) + sin(uv.y * 17. - t * .7), cos(uv.x * 33. - t * 1.1));
  float ring = 0.;
  for (int i = 0; i < 6; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.) continue;
    vec2 q = (uv - r.xy) * vec2(uAspect, 1.);
    float dist = length(q) + 1e-4, rad = r.z * .42 + .012;
    float rg = (dist - rad) * 24.;
    float w = exp(-rg * rg) * r.w * exp(-r.z * 2.4);
    d += (q / dist) * w * .016;
    ring += w;
  }
  vec3 lf = texture(uLight, uv + d).rgb;
  vec3 B = texture(uBg, uv + d).rgb;
  vec4 L = texture(uLayer, uv + d * .7);
  // ánh sáng lăn tăn rọi lên sinh vật, tia sáng phủ một lớp mỏng phía trước chúng
  vec3 lit = L.rgb * (1. + lf.r * (.42 - .2 * uNight));
  vec3 c = B * (1. - L.a) + lit;
  c += mix(vec3(1., .97, .86), uTop, .4) * lf.g * L.a * .16;
  // quầng sáng: chỗ đã sáng sẵn thì cộng ít lại, để hình không bị cháy trắng mà vẫn có vầng toả quanh
  float lum0 = dot(c, vec3(.299, .587, .114));
  c += texture(uBloom, uv).rgb * uBloomK * (1. - .75 * smoothstep(.55, 1.1, lum0));
  c += (uTop * .5 + .5) * ring * .22;
  // loé sáng (trứng nở, hoá rồng)
  if (uFlash > 0.) {
    vec2 q = (uv - uFlashAt) * vec2(uAspect, 1.);
    float fl = exp(-dot(q, q) * uFlashR) * uFlash;
    c += uFlashCol * fl * 1.3;
  }
  // tối bốn góc, đậm màu thêm một chút
  vec2 vq = uv - .5;
  float vig = 1. - smoothstep(.25, 1.05, length(vq * vec2(1., 1.18)));
  c *= mix(.62, 1., vig) * (1. - .22 * uDim);
  float lum = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(lum), c, 1.12);
  c = c * (1.04 + .1 * c) / (1. + .1 * c * c);
  c += (hash21(gl_FragCoord.xy + fract(t) * 91.7) - .5) / 255. * 1.6;   // khử vằn màu
  o = vec4(c, 1.);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error("shader: " + log); }
  return s;
}
function program(gl, frag) {
  const p = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ""); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/** "#rrggbb" hoặc "rgb(r,g,b)" → [r,g,b] trong khoảng 0..1 */
function rgb01(c) {
  if (Array.isArray(c)) return c;
  if (c.charCodeAt(0) === 35) { const n = parseInt(c.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  const m = c.match(/\d+(?:\.\d+)?/g) || [];
  return [(Number(m[0]) || 0) / 255, (Number(m[1]) || 0) / 255, (Number(m[2]) || 0) / 255];
}

/**
 * @param {HTMLCanvasElement} canvas  canvas hiển thị
 * @returns {null | {resize, draw, quality, isLost, destroy}}  null nếu máy không có WebGL2
 */
export function createWater(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  let R = null;        // tài nguyên GPU (dựng lại sau khi mất ngữ cảnh)
  let lost = false, broken = false;
  let W = 0, H = 0;    // kích thước canvas (điểm ảnh thật)
  let level = 2;       // 2 = đầy đủ, 1 = nền thô hơn + quầng sáng một lượt, 0 = không quầng sáng, không vệt sáng
  let layerSize = "";

  function makeTex(w, h, filter = gl.LINEAR) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Math.max(1, w), Math.max(1, h), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function makeFbo(w, h, n = 1) {
    const fb = gl.createFramebuffer(); const tex = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (let i = 0; i < n; i++) { const t = makeTex(w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); tex.push(t); }
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) throw new Error("framebuffer");
    return { fb, tex, w: Math.max(1, w), h: Math.max(1, h) };
  }
  function freeFbo(f) { if (!f) return; gl.deleteFramebuffer(f.fb); for (const t of f.tex) gl.deleteTexture(t); }

  function init() {
    R = { bg: program(gl, BG_FRAG), bright: program(gl, BRIGHT_FRAG), blur: program(gl, BLUR_FRAG), fin: program(gl, FINAL_FRAG), vao: gl.createVertexArray(), vbo: gl.createBuffer(), layer: gl.createTexture(), fBg: null, fA: null, fB: null, black: makeTex(1, 1) };
    // một tam giác lớn phủ kín màn hình
    gl.bindVertexArray(R.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, R.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, R.layer);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    layerSize = "";
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    freeFbo(makeFbo(4, 4, 2));
    alloc();
  }
  function alloc() {
    if (!R || !W || !H) return;
    freeFbo(R.fBg); freeFbo(R.fA); freeFbo(R.fB);
    const s = level === 2 ? 0.5 : level === 1 ? 0.36 : 0.28;
    R.fBg = makeFbo(Math.round(W * s), Math.round(H * s), 2);
    R.fA = makeFbo(Math.round(W / 4), Math.round(H / 4));
    R.fB = makeFbo(Math.round(W / 4), Math.round(H / 4));
  }

  try { init(); } catch (e) { console.warn("Bể Ý Tưởng: không dựng được WebGL, chuyển sang vẽ thường.", e); return null; }

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; R = null; });
  canvas.addEventListener("webglcontextrestored", () => { try { init(); lost = false; broken = false; } catch (e) { lost = true; } });

  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const rip = new Float32Array(24);

  /**
   * @param {object} s  time; sky {top, mid, deep, glow, ray, night}; floor (0..1 tính từ trên xuống); layer: canvas 2D chứa sinh vật;
   *                    ripples [{x,y (0..1, gốc trên-trái), age, amp}]; par [x,y]; dim 0..1; flash {x,y,k,col,tight} (tight càng lớn quầng loé càng gọn)
   */
  function draw(s) {
    if (lost || broken || !R || !W || !H) return;
    const aspect = W / H;
    gl.bindVertexArray(R.vao);

    // (1) nền nước + bản đồ ánh sáng
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.fBg.fb);
    gl.viewport(0, 0, R.fBg.w, R.fBg.h);
    gl.useProgram(R.bg.p);
    let u = R.bg.u;
    gl.uniform2f(u.uRes, R.fBg.w, R.fBg.h); gl.uniform2f(u.uPar, s.par[0], s.par[1]);
    gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uFloor, s.floor);
    gl.uniform1f(u.uRay, s.sky.ray); gl.uniform1f(u.uNight, s.sky.night); gl.uniform1f(u.uSeed, 3.7); gl.uniform1f(u.uDetail, level > 0 ? 1 : 0);
    gl.uniform3fv(u.uTop, rgb01(s.sky.top)); gl.uniform3fv(u.uMid, rgb01(s.sky.mid)); gl.uniform3fv(u.uDeep, rgb01(s.sky.deep)); gl.uniform3fv(u.uGlow, rgb01(s.sky.glow));
    tri();

    // lớp sinh vật: chép canvas 2D lên GPU
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    bind(2, R.layer);
    const key = s.layer.width + "x" + s.layer.height;
    if (key !== layerSize) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.layer); layerSize = key; }
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.layer);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    bind(0, R.fBg.tex[0]); bind(1, R.fBg.tex[1]);

    // (2) quầng sáng
    let bloomTex = R.black;
    if (level > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, R.fA.fb); gl.viewport(0, 0, R.fA.w, R.fA.h);
      gl.useProgram(R.bright.p); u = R.bright.u;
      gl.uniform1i(u.uBg, 0); gl.uniform1i(u.uLight, 1); gl.uniform1i(u.uLayer, 2); gl.uniform1f(u.uNight, s.sky.night);
      tri();
      gl.useProgram(R.blur.p); u = R.blur.u; gl.uniform1i(u.uTex, 3);
      const passes = level === 2 ? [1, 2.2] : [1.6];
      for (const k of passes) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, R.fB.fb); bind(3, R.fA.tex[0]); gl.uniform2f(u.uDir, k / R.fA.w, 0); tri();
        gl.bindFramebuffer(gl.FRAMEBUFFER, R.fA.fb); bind(3, R.fB.tex[0]); gl.uniform2f(u.uDir, 0, k / R.fA.h); tri();
      }
      bloomTex = R.fA.tex[0];
    }

    // (3) ghép lên màn hình
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(R.fin.p); u = R.fin.u;
    bind(3, bloomTex);
    gl.uniform1i(u.uBg, 0); gl.uniform1i(u.uLight, 1); gl.uniform1i(u.uLayer, 2); gl.uniform1i(u.uBloom, 3);
    gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uNight, s.sky.night);
    gl.uniform1f(u.uBloomK, level > 0 ? 0.42 + 0.48 * s.sky.night : 0); gl.uniform1f(u.uDim, s.dim || 0);
    gl.uniform3fv(u.uTop, rgb01(s.sky.top)); gl.uniform3fv(u.uGlow, rgb01(s.sky.glow));
    rip.fill(0);
    const rs = s.ripples || [];
    for (let i = 0; i < Math.min(6, rs.length); i++) { rip[i * 4] = rs[i].x; rip[i * 4 + 1] = 1 - rs[i].y; rip[i * 4 + 2] = rs[i].age; rip[i * 4 + 3] = rs[i].amp; }
    gl.uniform4fv(u.uRip, rip);
    const f = s.flash;
    gl.uniform1f(u.uFlash, f ? f.k : 0);
    if (f) { gl.uniform2f(u.uFlashAt, f.x, 1 - f.y); gl.uniform3fv(u.uFlashCol, rgb01(f.col)); gl.uniform1f(u.uFlashR, f.tight || 7); }
    tri();
    gl.bindVertexArray(null);
  }

  return {
    resize(w, h) { if (w === W && h === H && !broken) return; W = w; H = h; if (!lost) { try { alloc(); broken = false; } catch (e) { broken = true; } } },
    draw,
    /** Hạ (hoặc đặt) mức chi tiết: 2 đầy đủ → 0 nhẹ nhất. */
    quality(l) { if (l == null) return level; l = Math.max(0, Math.min(2, l)); if (l !== level) { level = l; if (!lost) { try { alloc(); broken = false; } catch (e) { broken = true; } } } return level; },
    /** Đang không vẽ được (mất ngữ cảnh, hoặc dựng khung đệm hỏng): bể sẽ tạm vẽ lớp sinh vật ở lớp tên. */
    isLost: () => lost || broken,
    destroy() { const ext = gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); },
  };
}
