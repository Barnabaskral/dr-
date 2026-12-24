'use strict';
/* DRŽ – jádro: matematika, šum, WebGL2 pomocníci */
const G = window.G = {};

/* ---------- vektory, kvaterniony, matice ---------- */
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1e-9; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  // odstraní z a složku ve směru n
  reject: (a, n) => { const d = a[0] * n[0] + a[1] * n[1] + a[2] * n[2]; return [a[0] - n[0] * d, a[1] - n[1] * d, a[2] - n[2] * d]; }
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const vdamp = (a, b, k, dt) => V.lerp(a, b, 1 - Math.exp(-k * dt));
const DEG = Math.PI / 180;

const Q = {
  id: () => [0, 0, 0, 1],
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  inv: q => [-q[0], -q[1], -q[2], q[3]],
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  axis: (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; },
  rot: (q, v) => {
    const x = q[0], y = q[1], z = q[2], w = q[3], tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  },
  slerp: (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; }
    let k0 = 1 - t, k1 = t * s; if (d < 0.9995) { const th = Math.acos(d), si = Math.sin(th); k0 = Math.sin((1 - t) * th) / si; k1 = Math.sin(t * th) / si * s; }
    return Q.norm([a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1]);
  },
  // z ortonormální báze (sloupce x,y,z)
  basis: (x, y, z) => {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22; let s;
    if (t > 0) { s = 0.5 / Math.sqrt(t + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
    if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
    s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
  },
  // rotace, která převede dvojici (hlavní směr d0, pomocný n0) na (d1, n1)
  frame: (d, n) => { const y = V.norm(d), x = V.norm(V.cross(y, n)), z = V.cross(x, y); return Q.basis(x, y, z); },
  align: (d0, n0, d1, n1) => Q.mul(Q.frame(d1, n1), Q.inv(Q.frame(d0, n0))),
  fromTo: (a, b) => { const c = V.cross(a, b), d = V.dot(a, b); if (d < -0.9999) return Q.axis(V.norm(Math.abs(a[0]) < 0.9 ? V.cross(a, [1, 0, 0]) : V.cross(a, [0, 1, 0])), Math.PI); return Q.norm([c[0], c[1], c[2], 1 + d]); }
};
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
  ortho(l, r, b, t, n, f) { const o = new Float32Array(16); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1; return o; },
  view(eye, at, up) {
    const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
  inv(m) {
    const a = m, o = new Float32Array(16), b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6],
      b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o;
  },
  pt(m, p) { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; }
};

/* ---------- náhoda a šum ---------- */
G.rng = seed => { let a = seed >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.r = (lo, hi) => lo + (hi - lo) * f(); f.pick = a => a[f() * a.length | 0]; return f; };
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = G.rng(77), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = i / 256 * Math.PI * 2; GX[i] = Math.cos(a) * 1.42; GY[i] = Math.sin(a) * 1.42; } }
G.noise = (x, y, s = 0) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, X = ix & 255, Y = (iy + s * 57) & 255, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = PERM[PERM[X] + Y], b = PERM[PERM[(X + 1) & 255] + Y], c = PERM[PERM[X] + ((Y + 1) & 255)], d = PERM[PERM[(X + 1) & 255] + ((Y + 1) & 255)];
  const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy, n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  return (n0 + (n1 - n0) * u) * (1 - v) + (n2 + (n3 - n2) * u) * v;
};
G.fbm = (x, y, o, s = 0) => { let a = 0.5, r = 0; for (let i = 0; i < o; i++) { r += a * G.noise(x, y, s + i * 3); x *= 2.03; y *= 2.03; a *= 0.5; } return r; };
// rychlé přičtení šumu do mřížky: out += amp*noise(u*fu, v*fv)
G.addNoise = (g, out, fu, fv, amp, seed, mask) => {
  const { W, H, u0, v0, d } = g, cx = new Uint8Array(W), fxs = new Float32Array(W), us = new Float32Array(W);
  for (let i = 0; i < W; i++) { const x = (u0 + i * d) * fu + seed * 13.7, ix = Math.floor(x), f = x - ix; cx[i] = ix & 255; fxs[i] = f; us[i] = f * f * f * (f * (f * 6 - 15) + 10); }
  for (let j = 0, k = 0; j < H; j++) {
    const y = (v0 + j * d) * fv + seed * 7.31, iy = Math.floor(y), fy = y - iy, v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), Y0 = (iy + seed * 31) & 255, Y1 = (Y0 + 1) & 255; let last = -1, a = 0, b = 0, c = 0, e = 0;
    for (let i = 0; i < W; i++, k++) {
      const X = cx[i]; if (X !== last) { last = X; const X1 = (X + 1) & 255; a = PERM[PERM[X] + Y0]; b = PERM[PERM[X1] + Y0]; c = PERM[PERM[X] + Y1]; e = PERM[PERM[X1] + Y1]; }
      const fx = fxs[i], u = us[i], n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy, n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[e] * (fx - 1) + GY[e] * (fy - 1);
      const n = (n0 + (n1 - n0) * u) * (1 - v) + (n2 + (n3 - n2) * u) * v; out[k] += mask ? n * amp * mask[k] : n * amp;
    }
  }
};
// rozmazání čtvercovým oknem (O(n)), r v texelech
G.boxBlur = (src, W, H, r) => {
  const t = new Float32Array(src.length), o = new Float32Array(src.length), k = 1 / (2 * r + 1);
  for (let j = 0; j < H; j++) { const b = j * W; let s = 0; for (let i = -r; i <= r; i++) s += src[b + clamp(i, 0, W - 1)]; for (let i = 0; i < W; i++) { t[b + i] = s * k; s += src[b + Math.min(i + r + 1, W - 1)] - src[b + Math.max(i - r, 0)]; } }
  const s = new Float32Array(W); for (let j = -r; j <= r; j++) { const b = clamp(j, 0, H - 1) * W; for (let i = 0; i < W; i++) s[i] += t[b + i]; }
  for (let j = 0; j < H; j++) { const b = j * W, p = Math.min(j + r + 1, H - 1) * W, q = Math.max(j - r, 0) * W; for (let i = 0; i < W; i++) { o[b + i] = s[i] * k; s[i] += t[p + i] - t[q + i]; } }
  return o;
};

/* ---------- WebGL2 ---------- */
let gl = null;
G.initGL = canvas => {
  gl = G.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return false;
  for (const e of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_float_blend']) gl.getExtension(e);
  G.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); G.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  G.emptyVAO = gl.createVertexArray(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); return true;
};
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DShadow;precision highp sampler2DArray;\n';
G.chunks = {};
const expand = s => { for (let i = 0; i < 6 && /#include <(\w+)>/.test(s); i++) s = s.replace(/#include <(\w+)>/g, (m, n) => { if (!(n in G.chunks)) throw Error('chybí chunk ' + n); return G.chunks[n]; }); return s; };
G.progs = [];
G.prog = (name, vs, fs, defs = '') => {
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, HEAD + defs + '\n' + expand(s)); gl.compileShader(o); return o; };
  const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs), id = gl.createProgram(); gl.attachShader(id, a); gl.attachShader(id, b); gl.linkProgram(id);
  const P = { name, id, u: null, a, b };
  P.ready = () => {
    if (P.u) return; if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      const l = [a, b].map(s => { const t = gl.getShaderInfoLog(s) || ''; if (!t) return ''; const src = gl.getShaderSource(s).split('\n'); return t + [...t.matchAll(/ERROR: \d+:(\d+)/g)].slice(0, 4).map(m => '\n  ' + m[1] + ': ' + src[m[1] - 1]).join(''); }).join('\n');
      throw Error('Shader ' + name + ': ' + l + gl.getProgramInfoLog(id));
    }
    P.u = {}; const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); let unit = 0;
    for (let i = 0; i < n; i++) { const f = gl.getActiveUniform(id, i), k = f.name.replace('[0]', ''), T = f.type, sam = [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY].includes(T); P.u[k] = { l: gl.getUniformLocation(id, f.name), T, n: f.size, unit: sam ? unit++ : -1 }; }
  };
  P.use = o => { P.ready(); gl.useProgram(id); G.cur = P; for (const k in G.common) P.set1(k, G.common[k]); if (o) P.set(o); return P; };
  P.set = o => { for (const k in o) P.set1(k, o[k]); return P; };
  P.set1 = (k, v) => {
    const f = P.u[k]; if (!f || v === undefined || v === null) return; const l = f.l;
    switch (f.T) {
      case gl.FLOAT: f.n > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
      case gl.INT: case gl.BOOL: gl.uniform1i(l, v); break; case gl.INT_VEC2: gl.uniform2iv(l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(l, false, v); break; case gl.FLOAT_MAT2: gl.uniformMatrix2fv(l, false, v); break;
      default: gl.activeTexture(gl.TEXTURE0 + f.unit); gl.bindTexture(v.target, v.id); gl.uniform1i(l, f.unit);
    }
  };
  G.progs.push(P); return P;
};
G.common = {};
const FMT = () => ({ r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], rg8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], srgb8: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], r16f: [gl.R16F, gl.RED, gl.FLOAT], rg16f: [gl.RG16F, gl.RG, gl.FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], r11: [gl.R11F_G11F_B10F, gl.RGB, gl.FLOAT], d16: [gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT], d24: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], d32: [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT] });
G.tex = o => {
  const [i, f, t] = FMT()[o.f || 'rgba8'], T = o.depth ? gl.TEXTURE_3D : gl.TEXTURE_2D, x = { id: gl.createTexture(), target: T, w: o.w, h: o.h, f: o.f, o };
  gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, x.id); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip);
  if (o.img) { gl.texImage2D(T, 0, i, f, t, o.img); x.w = o.img.width; x.h = o.img.height; } else if (o.depth) gl.texImage3D(T, 0, i, o.w, o.h, o.depth, 0, f, t, o.data || null); else gl.texImage2D(T, 0, i, o.w, o.h, 0, f, t, o.data || null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const lin = o.filter !== 'nearest', wr = { repeat: gl.REPEAT, mirror: gl.MIRRORED_REPEAT, clamp: gl.CLAMP_TO_EDGE };
  gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, wr[o.wrapS || o.wrap || 'clamp']); gl.texParameteri(T, gl.TEXTURE_WRAP_T, wr[o.wrap || 'clamp']); if (o.depth) gl.texParameteri(T, gl.TEXTURE_WRAP_R, wr[o.wrap || 'clamp']);
  if (o.cmp) { gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
  if (o.mips && (o.data || o.img)) gl.generateMipmap(T); if (o.aniso && G.aniso) gl.texParameterf(T, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, o.aniso);
  if (o.img) G.drop(o.img); o.img = o.data = null; // data už má karta, v paměti počítače být nemusí
  x.mip = () => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, x.id); gl.generateMipmap(T); }; x.free = () => gl.deleteTexture(x.id); return x;
};
// cíl kreslení: colors = [tex...], depth = tex | true (renderbuffer)
G.fbo = (colors, depth, samples) => {
  const F = { id: gl.createFramebuffer(), w: 0, h: 0, colors, rb: [] }, ref = colors[0] || depth; F.w = ref.w; F.h = ref.h; gl.bindFramebuffer(gl.FRAMEBUFFER, F.id);
  if (samples) { colors.forEach((c, i) => { const r = gl.createRenderbuffer(); F.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, FMT()[c.f][0], F.w, F.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, r); }); }
  else colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.id, 0));
  if (depth && depth.id) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.id, 0);
  else if (depth) { const r = gl.createRenderbuffer(); F.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, F.w, F.h) : gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, F.w, F.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
  if (!colors.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } else gl.drawBuffers(colors.map((c, i) => gl.COLOR_ATTACHMENT0 + i));
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st !== gl.FRAMEBUFFER_COMPLETE) console.warn('FBO nekompletní', st, colors.map(c => c.f));
  F.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, F.id); gl.viewport(0, 0, F.w, F.h); return F; }; F.free = () => { gl.deleteFramebuffer(F.id); F.rb.forEach(r => gl.deleteRenderbuffer(r)); };
  return F;
};
G.FSQ = 'out vec2 vUV;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUV=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
G.fsq = () => { gl.bindVertexArray(G.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };
// síť: attrs = {lokace:[data,velikost,(normalizovat),(divisor)]}
G.mesh = (attrs, index, count) => {
  const M = { vao: gl.createVertexArray(), bufs: {}, n: 0, idx: null, inst: 0 }; gl.bindVertexArray(M.vao);
  for (const l in attrs) {
    const [d, s, norm, div, intg] = attrs[l], b = gl.createBuffer(); M.bufs[l] = b; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, div === -1 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const T = d instanceof Float32Array ? gl.FLOAT : d instanceof Uint8Array ? gl.UNSIGNED_BYTE : d instanceof Int8Array ? gl.BYTE : d instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.SHORT;
    gl.enableVertexAttribArray(l); intg ? gl.vertexAttribIPointer(l, s, T, 0, 0) : gl.vertexAttribPointer(l, s, T, !!norm, 0, 0); if (div > 0) { gl.vertexAttribDivisor(l, div); M.inst = d.length / s; } else if (!M.n) M.n = d.length / s;
  }
  if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); M.idx = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; M.n = index.length; }
  let ib = null; if (index) ib = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING); if (count) M.n = count; gl.bindVertexArray(null); if (G.bag) G.bag.push(M); M.free = () => { if (!M.vao) return; for (const l in M.bufs) gl.deleteBuffer(M.bufs[l]); if (ib) gl.deleteBuffer(ib); gl.deleteVertexArray(M.vao); M.vao = null; };
  M.up = (l, d) => { gl.bindBuffer(gl.ARRAY_BUFFER, M.bufs[l]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); };
  M.draw = (mode = gl.TRIANGLES, n = M.n, off = 0, inst = M.inst) => { gl.bindVertexArray(M.vao); if (M.idx) inst ? gl.drawElementsInstanced(mode, n, M.idx, off, inst) : gl.drawElements(mode, n, M.idx, off); else inst ? gl.drawArraysInstanced(mode, off, n, inst) : gl.drawArrays(mode, off, n); };
  return M;
};
// obrázek: při výpadku sítě to zkusí znovu, jednou stažený zůstane po ruce
const imgs = new Map(); G.drop = i => { for (const [k, p] of imgs) if (p.i === i) imgs.delete(k); };
G.img = src => { let p = imgs.get(src); if (!p) { p = new Promise((ok, no) => { let k = 0; const go = () => { const i = new Image(); let done = 0; const bad = () => { if (done) return; done = 1; clearTimeout(t); i.onload = i.onerror = null; if (++k > 5) no(Error('soubor ' + String(src).slice(0, 60) + ' se nestáhl')); else setTimeout(go, 250 * k * k); }, t = setTimeout(bad, 45000); i.onload = () => { if (!done) { done = 1; clearTimeout(t); p.i = i; ok(i); } }; i.onerror = bad; i.src = src; }; go(); }); imgs.set(src, p); p.catch(() => imgs.delete(src)); } return p; };
G.url = n => (window.ASSETS && window.ASSETS[n]) || 'data/' + n;
G.tick = () => new Promise(r => setTimeout(r, 0));
