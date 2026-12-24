'use strict';
/* Skála: tvar věže či stěny, vrstvy, spáry, voštiny, škrapy – a chyty jako skutečná geometrie */
(() => {
  const N = 1024, DS = .125, VT = -40, UT = -64;
  const pw = G.pw = (k, x) => { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x < k[i][0]) { const t = (x - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return mix(k[i - 1][1], k[i][1], t * t * (3 - 2 * t)); } return k[k.length - 1][1]; };
  const pl1 = G.pl1 = (k, x) => { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x < k[i][0]) return mix(k[i - 1][1], k[i][1], (x - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k[k.length - 1][1]; };

  /* základní plocha P(u,v): tabulky pro JS i GPU */
  G.makeBase = pl => {
    const T = new Float32Array(N * 8), i0 = Math.round(-VT / DS), y = new Float64Array(N), z = new Float64Array(N), st = DS / 10;
    let Y = 0, Z = 0; for (let i = i0; i < N; i++) { y[i] = Y; z[i] = Z; for (let k = 0; k < 10; k++) { const a = pw(pl.prof, VT + i * DS + (k + .5) * st) * DEG; Y += Math.cos(a) * st; Z += Math.sin(a) * st; } }
    Y = Z = 0; for (let i = i0; i >= 0; i--) { y[i] = Y; z[i] = Z; for (let k = 0; k < 10; k++) { const a = pw(pl.prof, VT + i * DS - (k + .5) * st) * DEG; Y -= Math.cos(a) * st; Z -= Math.sin(a) * st; } }
    if (pl.kind === 'tower') for (let i = i0; i < N; i++) if (pl.R + z[i] < pl.R * .03) { for (let k = i; k < N; k++) { y[k] = y[i]; z[k] = -pl.R * .97; } break; }
    const R = pl.R, tower = pl.kind === 'tower', j0 = Math.round(-UT / DS), rf = f => 1 + .05 * Math.cos(2 * f + 1.1) + .035 * Math.cos(3 * f + 2.4) + .02 * Math.cos(5 * f + pl.seed);
    for (let i = 0; i < N; i++) { T[i * 4] = y[i]; T[i * 4 + 1] = tower ? -R : z[i]; T[i * 4 + 2] = tower ? Math.max(.03, (R + z[i]) / R) : 1; }
    if (tower) for (let i = 0; i < N; i++) { const f = clamp((UT + i * DS) / R, -Math.PI, Math.PI), r = R * rf(f) / rf(0); T[(N + i) * 4] = r * Math.sin(f); T[(N + i) * 4 + 1] = r * Math.cos(f); }
    else { let X = 0, W = 0; for (let i = j0; i < N; i++) { T[(N + i) * 4] = X; T[(N + i) * 4 + 1] = W; for (let k = 0; k < 10; k++) { const b = pw(pl.plan, UT + i * DS + (k + .5) * st) * DEG; X += Math.cos(b) * st; W -= Math.sin(b) * st; } } X = W = 0; for (let i = j0; i >= 0; i--) { T[(N + i) * 4] = X; T[(N + i) * 4 + 1] = W; for (let k = 0; k < 10; k++) { const b = pw(pl.plan, UT + i * DS - (k + .5) * st) * DEG; X -= Math.cos(b) * st; W += Math.sin(b) * st; } } }
    const tab = (s, row, o) => { const c = clamp(s, 0, N - 1.001), i = c | 0, f = s - i, a = (row * N + i) * 4; for (let k = 0; k < 3; k++) o[k] = T[a + k] + (T[a + 4 + k] - T[a + k]) * f; return o; };
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], e = [0, 0, 0], q = [0, 0, 0], w = [0, 0, 0];
    const B = { T, pl, tower, R };
    B.at = (u, v) => {
      const sv = (v - VT) / DS, su = (u - UT) / DS; tab(sv, 0, a); tab(sv + .5, 0, b); tab(sv - .5, 0, c); tab(su, 1, e); tab(su + .5, 1, q); tab(su - .5, 1, w); const k = 1 / DS;
      const P = [a[2] * e[0], a[0], a[1] + a[2] * e[1]], Tu = [a[2] * (q[0] - w[0]) * k, 0, a[2] * (q[1] - w[1]) * k], Tv = [(b[2] - c[2]) * k * e[0], (b[0] - c[0]) * k, (b[1] - c[1]) * k + (b[2] - c[2]) * k * e[1]];
      return { P, N: V.norm(V.cross(Tu, Tv)), Tu, Tv };
    };
    return B;
  };
  G.SURF_GLSL = `const float DS=${DS},VT0=${VT.toFixed(1)},UT0=${UT.toFixed(1)};uniform sampler2D uBase;
vec3 tab(float s,int r){float c=clamp(s,0.,${(N - 1.001).toFixed(3)});int i=int(c);vec3 a=texelFetch(uBase,ivec2(i,r),0).xyz,b=texelFetch(uBase,ivec2(i+1,r),0).xyz;return a+(b-a)*(s-float(i));}
void baseSurf(vec2 uv,out vec3 P,out vec3 Tu,out vec3 Tv,out vec3 N){float sv=(uv.y-VT0)/DS,su=(uv.x-UT0)/DS;vec3 a=tab(sv,0),b=tab(sv+.5,0),c=tab(sv-.5,0),e=tab(su,1),q=tab(su+.5,1),w=tab(su-.5,1);
P=vec3(a.z*e.x,a.x,a.y+a.z*e.y);Tu=vec3(a.z*(q.x-w.x),0.,a.z*(q.y-w.y))/DS;Tv=vec3((b.z-c.z)*e.x,b.x-c.x,b.y-c.y+(b.z-c.z)*e.y)/DS;N=normalize(cross(Tu,Tv));}`;

  /* ---- vrstvy ---- */
  const crack = (g, H, M, c, pl) => {
    const { W, H: hh, u0, v0, d } = g, gran = pl.geo === 'granite', rd = Math.max(c.round, d * .4), L = c.fall || 1.6, k1 = gran ? .004 : .012, k2 = gran ? .0025 : .007, sd = (c.v0 * 7.3 | 0) & 63;
    for (let j = 0; j < hh; j++) {
      const v = v0 + j * d; if (v < c.v0 - 1.5 || v > c.v1 + 1.5) continue; const en = sstep(c.v0 - .2, c.v0 + .4, v) * sstep(c.v1 + .2, c.v1 - .4, v), es = sstep(c.v0 - 1.5, c.v0 + .5, v) * sstep(c.v1 + 1.5, c.v1 - .5, v);
      const uc = G.crackU(c, v, gran), w = Math.max(.003, G.crackW(c, v)), b = j * W, i0 = Math.max(0, Math.floor((uc - L * 3 - u0) / d)), i1 = Math.min(W - 1, Math.ceil((uc + L * 3 - u0) / d));
      const el = k1 * G.noise(v * 6, sd + 1) + k2 * G.noise(v * 19, sd + 2), er = k1 * G.noise(v * 6, sd + 11) + k2 * G.noise(v * 19, sd + 12), rl = rd * (1 + 1.1 * G.noise(v * 1.3, sd + 3)), rr = rd * (1 + 1.1 * G.noise(v * 1.3, sd + 7)), st = c.step ? c.step * es * (1 + .5 * G.noise(v * .3, sd)) : 0, dp = c.depth * (.8 + .5 * G.noise(v * 1.7, sd + 5));
      for (let i = i0; i <= i1; i++) {
        const x = u0 + i * d - uc, R = x > 0, hw = w * .5 + (R ? er : el), ax = Math.abs(x), ro = Math.max(.002, R ? rr : rl); let h = 0; if (st) h += st * (sstep(-.012 - rd * .6, .012 + rd * .6, x) - .5) * Math.exp(-ax / L);
        if (ax < hw) h -= en * (dp * sstep(hw, hw - Math.max(d, w * .2), ax) + ro * .8); else if (ax < hw + ro * 5) h -= en * ro * .8 * Math.exp(-(ax - hw) / ro);
        H[b + i] += h;
      }
    }
  };
  G.crackU = (c, v, gran) => pw(c.u, v) + (gran ? .006 * G.noise(v * .9, c.v0) + .002 * G.noise(v * 5, 3) : .05 * G.noise(v * .55, c.v0) + .012 * G.noise(v * 2.6, 3) + .004 * G.noise(v * 9, 5));
  G.crackW = (c, v) => pl1(c.w, v) * (1 + .22 * G.noise(v * 1.9, 9) + .1 * G.noise(v * 7, 4));

  // rozpouštěcí misky s ostrými hřebínky (sgn -1) nebo oblé boule (+1)
  const facets = (g, H, cs, amp, tilt, seed, sgn = 1) => {
    const { W, H: hh, u0, v0, d } = g, hsh = (i, j, k) => PERM[(PERM[(PERM[(i + seed * 17) & 255] + j) & 255] + k) & 255] / 255 - .5, K = 2.6 / (cs * cs) * amp;
    const nc = Math.ceil(W * d / cs) + 4, c0 = Math.floor(u0 / cs) - 1, pc = new Float32Array(nc * 3 * 5); let lastJ = 1e9;
    for (let j = 0; j < hh; j++) {
      const v = v0 + j * d, cj = Math.floor(v / cs);
      if (cj !== lastJ) { lastJ = cj; for (let r = 0; r < 3; r++) for (let i = 0; i < nc; i++) { const a = (r * nc + i) * 5, I = c0 + i, J = cj + r - 1; pc[a] = (I + .5 + hsh(I, J, 1) * .9) * cs; pc[a + 1] = (J + .5 + hsh(I, J, 2) * .9) * cs; pc[a + 2] = hsh(I, J, 3) * amp; pc[a + 3] = hsh(I, J, 4) * tilt; pc[a + 4] = hsh(I, J, 5) * tilt; } }
      for (let i = 0, b = j * W; i < W; i++) {
        const u = u0 + i * d, ci = Math.floor(u / cs) - c0; let m = -1e9;
        for (let r = 0; r < 3; r++) for (let q = ci - 1; q <= ci + 1; q++) { const a = (r * nc + q) * 5, x = u - pc[a], y = v - pc[a + 1], h = pc[a + 2] + pc[a + 3] * x + pc[a + 4] * y - K * (x * x + y * y); if (h > m) m = h; }
        H[b + i] += sgn * m;
      }
    }
  };
  // hranaté bloky: každá buňka má vlastní rovinu, na hranicích schod a prasklina
  const blocks = (g, H, cu, cv, amp, tilt, ch, grv, dip, seed) => {
    const { W, H: hh, u0, v0, d } = g, hs = (i, j, k) => PERM[(PERM[(PERM[(i + seed * 29) & 255] + j) & 255] + k) & 255] / 255 - .5, cd = Math.cos(dip), sd = Math.sin(dip), wp = Math.min(cu, cv);
    for (let j = 0, b = 0; j < hh; j++) for (let i = 0; i < W; i++, b++) {
      let u = u0 + i * d, v = v0 + j * d; const wu = .10 * wp * G.noise(u / wp * 1.3 + 9, v / wp * 1.3), wv = .10 * wp * G.noise(u / wp * 1.3, v / wp * 1.3 + 9); u += wu; v += wv; const x = (u * cd + v * sd) / cu, y = (v * cd - u * sd) / cv, X = Math.floor(x), Y = Math.floor(y); let f1 = 9, f2 = 9, h1 = 0, h2 = 0, s1 = 0;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const I = X + p, J = Y + q, a = I + .5 + hs(I, J, 1) * .92 - x, c = J + .5 + hs(I, J, 2) * .92 - y, e = a * a + c * c; if (e < f2) { const h = hs(I, J, 3) * amp - (hs(I, J, 4) * a * cu + hs(I, J, 5) * c * cv) * tilt * 2; if (e < f1) { f2 = f1; h2 = h1; f1 = e; h1 = h; s1 = hs(I, J, 6); } else { f2 = e; h2 = h; } } }
      const e = (Math.sqrt(f2) - Math.sqrt(f1)) * wp * .5, t = sstep(-ch, ch, e); H[b] += h2 + (h1 - h2) * t - (e < ch * 1.6 ? grv * Math.max(0, .3 + s1) * (1 - e / (ch * 1.6)) : 0);
    }
  };
  // velké tvary stěny, u cesty zeslabené
  const wide = (g, H, cu, cv, amp, tilt, ch, grv, dip, seed) => { const t = new Float32Array(H.length); blocks(g, t, cu, cv, amp, tilt, Math.max(ch, g.d * 1.2), grv, dip, seed); for (let j = 0, k = 0; j < g.H; j++) for (let i = 0; i < g.W; i++, k++) H[k] += t[k] * mix(.12, 1, sstep(3.2, 11, Math.abs(g.u0 + i * g.d))); };
  // vrstevnatost: 1D profil podél v s posunem podle u
  const beds = (g, H, M, p, seed) => {
    const { W, H: hh, u0, v0, d } = g, r = G.rng(seed), A = -340, Z = 66, res = .008, n = Math.ceil((Z - A) / res), TO = new Float32Array(n), TS = new Float32Array(n), TI = new Uint8Array(n), SK = new Uint8Array(n); let v = A, k = 0;
    const F = (x, i, w, h) => h * Math.pow(1 + (x / w) * (x / w), -1.4);
    while (v < Z) {
      const th = r.r(p.th[0], p.th[1]), off = (r() - .5) * 2 * p.off, bul = p.bulge * th * r.r(.4, 1.2), sd = p.seam * Math.pow(r(), 1.6), sw = p.sw * r.r(.5, 1.5), a = Math.floor((v - A) / res), b = Math.min(n, Math.floor((v + th - A) / res)), id = 40 + r() * 215 | 0;
      for (let i = Math.max(0, a); i < b; i++) { const t = (i - a) / (b - a), q = 2 * t - 1; TO[i] += off + bul * (1 - q * q * q * q); TI[i] = id; }
      const s0 = Math.floor((v - sw * 7 - A) / res), s1 = Math.floor((v + sw * 7 - A) / res); for (let i = Math.max(0, s0); i < Math.min(n, s1); i++) { const x = i * res + A - v; const y = F(x, k, x > 0 ? sw * .6 : sw, sd); if (y > TS[i]) { TS[i] = y; SK[i] = k & 255; } } v += th; k++;
    }
    const sh = p.sharp; if (!sh) { const t = TO.slice(), w = Math.round(.03 / res); let s = 0; for (let i = 0; i < n; i++) { s += t[i]; if (i >= 2 * w) s -= t[i - 2 * w]; if (i >= w) TO[Math.max(0, i - w)] = s / Math.min(i + 1, 2 * w); } }
    const jg = p.jag === undefined ? .02 : p.jag, br = p.brk === undefined ? .15 : p.brk;
    for (let i = 0; i < W; i++) {
      const u = u0 + i * d, s = (p.tilt || 0) * u + (p.wav || .1) * G.noise(u * .19, seed) + .04 * G.noise(u * .9, seed + 5) + jg * G.noise(u * 3.1, seed + 6) + jg * .45 * G.noise(u * 9.7, seed + 7), mm = .7 + .6 * G.noise(u * .13, seed + 2);
      for (let j = 0; j < hh; j++) { const x = (v0 + j * d + s - A) / res; if (x < 0 || x >= n - 1) continue; const q = x | 0, f = x - q, b = j * W + i, id = TI[q], ts = TS[q] + (TS[q + 1] - TS[q]) * f; H[b] += (TO[q] + (TO[q + 1] - TO[q]) * f) * mm; if (ts > .0015) { const m = clamp(sstep(-.42, .42, G.noise(u * .42 + SK[q] * 3.7, SK[q] * 1.3 + 4) + br) * 1.35 * (1 + .5 * G.noise(u * 2.3 + SK[q], 8)), 0, 1.6); H[b] -= ts * m; } if (M && p.id) M[b * 4 + 3] = id; }
    }
  };
  const honey = (g, H, zone, cu, cv, dep, seed) => {
    const { W, H: hh, u0, v0, d } = g, hsh = (i, j, k) => PERM[(PERM[(PERM[(i + seed * 13) & 255] + j) & 255] + k) & 255] / 255;
    for (let j = 0, b = 0; j < hh; j++) for (let i = 0; i < W; i++, b++) {
      const z = zone[b]; if (z < .02) continue; const x = (u0 + i * d) / cu, y = (v0 + j * d) / cv, X = Math.floor(x), Y = Math.floor(y); let f1 = 9, f2 = 9;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const a = X + p + .5 + (hsh(X + p, Y + q, 1) - .5) * .85 - x, c = Y + q + .5 + (hsh(X + p, Y + q, 2) - .5) * .85 - y, e = Math.sqrt(a * a + c * c); if (e < f1) { f2 = f1; f1 = e; } else if (e < f2) f2 = e; }
      H[b] -= dep * z * sstep(.04, .34, f2 - f1) * (1 - .35 * f1);
    }
  };
  const pits = (g, H, cs, prob, r0, r1, dp, seed, sharp) => {
    const { W, H: hh, u0, v0, d } = g, r = G.rng(seed), a = Math.floor(u0 / cs), b = Math.floor(v0 / cs), nu = Math.ceil(W * d / cs), nv = Math.ceil(hh * d / cs);
    for (let q = 0; q < nv; q++) for (let p = 0; p < nu; p++) { const k = r(), x = (a + p + r()) * cs, y = (b + q + r()) * cs, rx = r.r(r0, r1), ry = rx * r.r(.6, 1.1), de = dp * rx * r.r(.5, 1.3); if (k < prob) hole(g, H, x, y, rx, ry, de, sharp); }
  };
  const hole = (g, H, x, y, rx, ry, de, sharp) => {
    const { W, H: hh, u0, v0, d } = g, e = 1.5, i0 = Math.max(0, Math.floor((x - rx * e - u0) / d)), i1 = Math.min(W - 1, Math.ceil((x + rx * e - u0) / d)), j0 = Math.max(0, Math.floor((y - ry * e - v0) / d)), j1 = Math.min(hh - 1, Math.ceil((y + ry * e - v0) / d)), ph = x * 9 + y * 5;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = (u0 + i * d - x) / rx, b = (v0 + j * d - y) / ry, an = Math.atan2(b, a), q = Math.hypot(a, b) * (1 + .12 * Math.sin(an * 2 + ph) + .08 * Math.sin(an * 3 + ph * 2)); const k = sharp ? sstep(1.04, .72, q) * (1 - .25 * q) : Math.pow(Math.max(0, 1 - q * q * .62), 1.6); H[j * W + i] -= de * k; }
  };

  /* ---- chyty ---- */
  const stamp = (g, H, M, h, pl) => {
    const { W, H: hh, u0, v0, d } = g, soft = pl.geo === 'sand', R = (h.w * .5 + .22), i0 = Math.max(0, Math.floor((h.u - R - u0) / d)), i1 = Math.min(W - 1, Math.ceil((h.u + R - u0) / d)), j0 = Math.max(0, Math.floor((h.v - R - v0) / d)), j1 = Math.min(hh - 1, Math.ceil((h.v + R - v0) / d));
    if (h.t === 'pocket') { hole(g, H, h.u, h.v + h.p * .2, h.w * .5, h.w * .36, h.p * 1.25, true); return; }
    if (h.t === 'thread') { hole(g, H, h.u - .075, h.v, .055, .075, .14, true); hole(g, H, h.u + .075, h.v, .055, .075, .14, true); return; }
    const c = Math.cos(h.rot * DEG), s = Math.sin(h.rot * DEG), hb = h.t === 'sloper' ? .16 : h.t === 'ledge' ? .3 : h.t === 'knob' ? .05 : soft ? .075 : .05, ht = h.t === 'sloper' ? .11 : soft ? .02 : .009, tp = h.t === 'edge' && soft ? .2 : h.t === 'ledge' ? .35 : .05;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = u0 + i * d - h.u, y = v0 + j * d - h.v, a = x * c + y * s, wob = .008 * G.noise(a * 14 + h.id, 2.5) + (soft ? .012 : .004) * G.noise(a * 5 + h.id, 7.5), t = -x * s + y * c + wob, k = 1 - sstep(h.w * .36, h.w * .5 + tp, Math.abs(a)); if (k <= 0) continue;
      const p = h.p * (1 + .22 * G.noise(a * 11 + h.id * 3.1, 4.4)); let e = t <= 0 ? Math.pow(clamp(1 + t / (hb * (1 + p * 3)), 0, 1), h.t === 'sloper' ? 1 : 1.5) : 1 - sstep(0, ht, t);
      H[j * W + i] += p * e * k; if ((h.t === 'jug' || h.t === 'ledge') && t > 0) H[j * W + i] -= Math.min(h.p, .13) * .55 * k * Math.exp(-t / .035) * sstep(0, ht, t);
      if (soft && h.iron && M) { const q = k * Math.exp(-(t * t) / .0011), b = (j * W + i) * 4 + 1; M[b] = Math.max(M[b], 235 * q); }
    }
  };

  const setRoute = (pl, B) => {
    const r = G.rng(pl.seed * 101 + 7), out = [], soft = pl.geo === 'sand', id = () => out.length + 1;
    const put = (t, u, v, q, o = {}) => {
      if (Math.abs(u) > 4.6 || v < .2 || v > pl.top - .15) return null; const near = o.min || .17; for (const h of out) if (Math.abs(h.v - v) < near && Math.abs(h.u - u) < near + .05) return null;
      if (pl.crack && t !== 'ledge' && v > pl.crack.v0 && v < pl.crack.v1 && Math.abs(u - G.crackU(pl.crack, v, pl.geo === 'granite')) < .13) return null;
      const h = { id: id(), t, u, v, q, rot: o.rot || 0, w: 0, p: 0, main: !!o.main, foot: !!o.foot, iron: soft && t === 'edge' };
      switch (t) {
        case 'edge': h.w = r.r(.09, .16) * (soft ? 1.25 : 1); h.p = .006 + .034 * q * q + (soft ? .004 : 0); break;
        case 'side': h.t = 'edge'; h.side = true; h.w = r.r(.12, .2); h.p = .01 + .03 * q; h.rot = r() < .5 ? r.r(62, 88) : -r.r(62, 88); break;
        case 'pocket': h.w = .035 + .085 * q * r.r(.8, 1.2); h.p = .018 + .045 * q; break;
        case 'sloper': h.w = r.r(.2, .34); h.p = .035 + .05 * q; h.rot = r.r(-12, 12); break;
        case 'jug': h.w = r.r(.14, .22); h.p = .05; break; case 'ledge': h.w = r.r(.5, .8); h.p = .13; break;
        case 'knob': h.w = r.r(.05, .08); h.p = .03 + .03 * q; break; case 'thread': h.w = .2; h.p = .07; break; case 'foot': h.t = 'edge'; h.foot = true; h.w = r.r(.05, .12); h.p = .006 + .016 * q; h.rot = r.r(-18, 18); break;
      }
      if (t === 'edge') h.rot = r.r(-14, 14); if (pl.loose && t !== 'ledge' && !o.safe && r() < pl.loose) h.loose = true; out.push(h); return h;
    };
    const mixPick = m => { let s = 0; for (const k in m) s += m[k]; let x = r() * s; for (const k in m) if ((x -= m[k]) <= 0) return k; return 'edge'; };
    if (pl.kind === 'wall') out.push({ id: 1, t: 'ledge', u: -.3, v: .02, q: 1, rot: 0, w: 2.7, p: .36, main: true, foot: false, iron: false });
    for (const [v, du, q] of [[1.66, -.2, .95], [1.92, .2, .9], [.34, -.14, .9], [.58, .2, .9]]) put(v < 1 ? 'foot' : 'edge', pw(pl.line, v) + du, v, q, { main: 1, safe: 1, min: .12 });
    for (const v of pl.rests) { put('ledge', pw(pl.line, v) + .1, v - 1.45, 1, { main: 1, safe: 1 }); put('jug', pw(pl.line, v) - .2, v, 1, { main: 1, safe: 1 }); put('jug', pw(pl.line, v) + .3, v + .12, 1, { main: 1, safe: 1 }); }
    for (const [dv, du, t] of [[2.05, -.22, 'jug'], [1.62, .26, 'jug'], [1.2, -.16, 'jug'], [.86, .24, 'jug'], [.5, -.1, 'jug']]) put(t, pw(pl.line, pl.top - dv) + du, pl.top - dv, 1, { main: 1, safe: 1, min: .12 }); for (const dv of [2.7, 3.1, 3.5]) put('ledge', pw(pl.line, pl.top - dv) + (dv > 3 ? .2 : -.2), pl.top - dv, 1, { min: .1 });
    for (const v of pl.threads) put('thread', pw(pl.line, v) + .42, v, .95, { main: 1, safe: 1 });
    let side = 1;
    for (const s of pl.route) if (s.type !== 'crack') for (let v = s.v0 + .15; v < s.v1; v += r.r(.3, .42)) {
      const c = s.crux ? Math.exp(-Math.pow((v - s.crux) / 1.7, 2)) : 0, q = clamp(r.r(s.q[0], s.q[1]) - c * .16, .22, 1), u = pw(pl.line, v) + side * r.r(.14, .34); side = -side; put(mixPick(s.mix), u, v, q, { main: 1, safe: c > .4 });
    }
    // stupy a „klamavé“ chyty okolo
    for (let v = .35; v < pl.top - .4; v += .2) { const u = pw(pl.line, v), cr = pl.crack && v > pl.crack.v0 && v < pl.crack.v1; put('foot', u + (r() < .5 ? -1 : 1) * r.r(.12, cr ? .5 : .55), v, r.r(.25, .9)); if (r() < .4) put('foot', u + r.r(-1.1, 1.1), v, r.r(.1, .8)); if (r() < .2) put(r() < .5 ? 'edge' : soft ? 'pocket' : 'side', u + (r() < .5 ? -1 : 1) * r.r(.5, 1.5), v, r.r(.1, .62)); }
    for (let i = 0; i < 160; i++) put(r() < .6 ? 'edge' : soft ? 'pocket' : 'edge', r.r(-4.4, 4.4), r.r(.4, pl.top - .4), r.r(.05, .55), { min: .3 });
    return out;
  };

  /* ---- skládání podle horniny ---- */
  const GEO = {
    sand(g, H, M, pl, hi, ch) {
      const n = g.W * g.H, dk = pl.dark, lt = pl.light, S = pl.seed;
      G.addNoise(g, H, .17, .05, dk ? .42 : .34, S); G.addNoise(g, H, .5, .11, dk ? .1 : .2, S + 1); G.addNoise(g, H, .9, .6, .07, S + 21); G.addNoise(g, H, 2.1, 1.2, .03, S + 2); if (hi) { G.addNoise(g, H, 4.6, 3.4, .011, S + 3); G.addNoise(g, H, 13, 9, .0035, S + 4); }
      if (dk) wide(g, H, 9, 14, 1.8, .06, .3, .5, .03, S + 7); beds(g, H, M, dk ? { th: [.4, 2.6], off: .13, bulge: .02, seam: .22, sw: .032, tilt: .03, wav: .2, jag: .03, brk: .1, id: 1 } : { th: [.7, 5.5], off: .06, bulge: .012, seam: .2, sw: .06, tilt: .02, wav: .35, jag: .05, brk: -.02, id: 1 }, S);
      const z = new Float32Array(n); G.addNoise(g, z, .33, .42, 1, S + 6); G.addNoise(g, z, 1.1, 1.6, .35, S + 7); const zt = lt ? .1 : dk ? .42 : .26; for (let i = 0; i < n; i++) z[i] = sstep(zt, zt + .24, z[i]);
      if (hi) {
        if (dk) { blocks(g, H, .9, .3, .03, .1, .03, .006, .03, S); } honey(g, H, z, .07, .052, .034, S); pits(g, H, .4, lt ? .4 : .22, .012, .03, .9, S + 3, true);
        for (let k = 0; k < (dk ? 26 : 16); k++) { const r = G.rng(S * 7 + k), vb = r.r(-1, 38), a = r.r(.006, .017); for (let i = 0; i < g.W; i++) { const u = g.u0 + i * g.d, vc = vb + .3 * G.noise(u * .45, k * 3 + S) + .05 * G.noise(u * 2.1, k), am = a * sstep(-.12, .35, G.noise(u * .8, k * 5 + 2)); if (am < .0006) continue; const j0 = Math.round((vc - g.v0) / g.d); for (let j = Math.max(0, j0 - 7); j < Math.min(g.H, j0 + 5); j++) { const t = g.v0 + j * g.d - vc, e = t < 0 ? Math.exp(-t * t / .0009) : Math.exp(-t * t / .00012), b = j * g.W + i; H[b] += am * e; M[b * 4 + 1] = Math.max(M[b * 4 + 1], 230 * Math.exp(-t * t / .0007) * am / a); } } }
      }
      const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n); G.addNoise(g, a, 1.1, .035, .75, S + 11); G.addNoise(g, a, 3.7, .08, .5, S + 12); G.addNoise(g, a, 11, .14, .3, S + 32); G.addNoise(g, a, .12, .1, .8, S + 13); G.addNoise(g, b, .22, .3, .9, S + 14); G.addNoise(g, b, .9, 1.3, .5, S + 15); G.addNoise(g, c, .45, .4, .8, S + 16); G.addNoise(g, c, 2.2, 1.9, .6, S + 17);
      for (let j = 0, i = 0; j < g.H; j++) { const v = g.v0 + j * g.d, low = sstep(9, -2, v); for (let q = 0; q < g.W; q++, i++) { M[i * 4] = 255 * clamp(sstep(dk ? -.32 : -.05, dk ? .5 : .75, a[i]) * (1 - .7 * z[i]) * (lt ? .55 : 1), 0, 1); M[i * 4 + 1] = Math.max(M[i * 4 + 1], 150 * sstep(.1, .8, b[i])); M[i * 4 + 2] = 255 * clamp(sstep(.12, .7, c[i]) * .7 + low * sstep(-.3, .5, c[i]) * (dk ? .4 : .75), 0, 1); } }
    },
    granite(g, H, M, pl, hi) {
      const n = g.W * g.H, S = pl.seed, { W } = g; const A = new Float32Array(n);
      G.addNoise(g, A, .085, .06, 1.2, S); G.addNoise(g, A, .23, .15, .55, S + 1); G.addNoise(g, A, .8, .5, .1, S + 2); blocks(g, A, 1.7, 2.6, .5, .1, .02, 0, .25, S); if (hi) blocks(g, A, .5, .8, .03, .04, .02, 0, .1, S + 1); const k = 2.2, h = .085;
      for (let i = 0; i < n; i++) { const gx = (A[i + 1 < n ? i + 1 : i] - A[i]) / g.d, gy = (A[i + W < n ? i + W : i] - A[i]) / g.d, x = A[i] * k + 40, q = Math.floor(x), f = x - q, e = clamp(Math.hypot(gx, gy) * k * Math.max(.026, g.d * .8), .006, .6); H[i] += h * (q - 40 + sstep(1 - e, 1, f)) - h * .55 * f; }
      wide(g, H, 15, 42, 2.6, .05, .5, .5, .12, S + 7); wide(g, H, 5.5, 13, .7, .05, .2, .25, .2, S + 8); G.addNoise(g, H, .1, .05, .5, S + 3); if (hi) { G.addNoise(g, H, 2.2, 1.7, .009, S + 4); G.addNoise(g, H, 7, 6, .0022, S + 5); G.addNoise(g, H, 19, 17, .0009, S + 6); }
      for (let i = 0; i < n; i++) M[i * 4 + 3] = 128; const r = G.rng(S * 3);
      for (let q = 0; q < (hi ? 7 : 30); q++) { const th = r.r(-1.1, 1.1), cs = Math.cos(th), sn = Math.sin(th), c0 = hi ? r.r(-2, 34) * cs : r.r(-70, 60), wd = Math.max(r.r(.012, .05), g.d * .6); for (let j = 0; j < g.H; j++) { const v = g.v0 + j * g.d; for (let i = 0; i < W; i++) { const u = g.u0 + i * g.d, e = v * cs - u * sn - c0; if (Math.abs(e) > wd * 2.5) continue; const x = Math.abs(e + .02 * G.noise(u * 1.7, v * 1.7 + q)) / wd; if (x < 1) { const b = j * W + i; M[b * 4 + 3] = 255; H[b] += .005 * sstep(1, .7, x); } } } }
      if (hi) for (let q = 0; q < 46; q++) { const u = r.r(-5, 5), v = r.r(-1, 39), rx = r.r(.03, .16), ry = rx * r.r(.35, .8), j0 = Math.max(0, Math.floor((v - rx - g.v0) / g.d)), j1 = Math.min(g.H - 1, Math.floor((v + rx - g.v0) / g.d)); for (let j = j0; j <= j1; j++) for (let i = Math.max(0, Math.floor((u - rx - g.u0) / g.d)); i < Math.min(W, (u + rx - g.u0) / g.d); i++) { const a = (g.u0 + i * g.d - u) / rx, b = (g.v0 + j * g.d - v) / ry; if (a * a + b * b < 1 + .3 * G.noise(a * 2 + q, b * 2)) M[(j * W + i) * 4 + 3] = 10; } }
      const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n); G.addNoise(g, a, .5, .012, .8, S + 11); G.addNoise(g, a, 2.4, .03, .5, S + 12); G.addNoise(g, a, 8, .06, .22, S + 13); G.addNoise(g, a, .07, .05, .6, S + 14); G.addNoise(g, b, .8, .04, .7, S + 15); G.addNoise(g, b, .15, .16, .7, S + 16); G.addNoise(g, c, .7, .6, .8, S + 17); G.addNoise(g, c, 3.1, 2.7, .6, S + 18);
      for (let i = 0; i < n; i++) { M[i * 4] = 255 * sstep(.12, .62, a[i]); M[i * 4 + 1] = 255 * sstep(.22, .85, b[i]); M[i * 4 + 2] = 255 * sstep(.38, .85, c[i]); }
    },
    lime(g, H, M, pl, hi) {
      const n = g.W * g.H, S = pl.seed, { W } = g; wide(g, H, 11, 24, 2.2, .1, .4, .5, -.3, S + 7); G.addNoise(g, H, .13, .09, .5, S); blocks(g, H, 1.5, 2.3, .2, .16, .07, .03, -.35, S); blocks(g, H, .55, .8, .05, .16, .035, .012, -.3, S + 1); facets(g, H, .55, .055, .1, S + 1, -1); if (hi) { facets(g, H, .2, .017, .08, S + 2, -1); facets(g, H, .075, .005, .06, S + 3, -1); }
      beds(g, H, null, { th: [1.4, 4.5], off: .05, bulge: .02, seam: .13, sw: .03, tilt: -.36, wav: .5, sharp: 1, jag: .05, brk: -.12 }, S);
      const z = new Float32Array(n), w = new Float32Array(n), z2 = new Float32Array(n); G.addNoise(g, z, .28, .1, 1, S + 6); G.addNoise(g, z, 1, .3, .4, S + 7); G.addNoise(g, w, .9, .5, .35, S + 8); G.addNoise(g, w, 3, 1.1, .07, S + 9); G.addNoise(g, z2, .2, .13, 1, S + 10);
      for (let j = 0, b = 0; j < g.H; j++) for (let i = 0; i < W; i++, b++) { const u = g.u0 + i * g.d, m2 = sstep(-.15, .4, z2[b]); let x = (u + w[b] * 1.3) / .52, f = x - Math.floor(x), q = 4 * f * (1 - f); H[b] -= .055 * m2 * q; if (hi) { const m = sstep(-.12, .3, z[b]); if (m > .01) { x = (u + w[b] * .5) / .062; f = x - Math.floor(x); q = 4 * f * (1 - f); H[b] -= .0105 * m * q; } } }
      if (hi) { G.addNoise(g, H, 6, 5, .006, S + 3); G.addNoise(g, H, 17, 15, .0026, S + 4); pits(g, H, .3, .5, .01, .035, 1, S + 5, true); pits(g, H, .11, .4, .004, .012, .9, S + 6, true); }
      const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n); G.addNoise(g, a, .8, .03, .8, S + 11); G.addNoise(g, a, 3, .07, .45, S + 12); G.addNoise(g, a, .1, .08, .6, S + 13); G.addNoise(g, b, .14, .1, .9, S + 14); G.addNoise(g, b, .7, .25, .5, S + 15); G.addNoise(g, c, .5, .45, .8, S + 16); G.addNoise(g, c, 2.6, 2.4, .6, S + 17);
      for (let i = 0; i < n; i++) { M[i * 4] = 255 * sstep(.05, .75, a[i]); M[i * 4 + 1] = 255 * sstep(.28, .8, b[i]); M[i * 4 + 2] = 255 * sstep(.2, .8, c[i]); }
      if (hi) { const r = G.rng(S * 5); for (let q = 0; q < 40; q++) { const u0 = r.r(-5, 5), v0 = r.r(-1, 39), th = r.r(0, 3.1), L = r.r(.4, 2.6), wd = r.r(.002, .009); for (let s = 0; s < L; s += .004) { const x = u0 + Math.cos(th) * s + .05 * G.noise(s * 3, q), y = v0 + Math.sin(th) * s + .05 * G.noise(s * 3, q + 50), i = Math.round((x - g.u0) / g.d), j = Math.round((y - g.v0) / g.d); if (i > 0 && j > 0 && i < W - 1 && j < g.H - 1) { M[(j * W + i) * 4 + 3] = 255; if (wd > .005) M[(j * W + i + 1) * 4 + 3] = 255; } } } }
    },
    dach(g, H, M, pl, hi) {
      const n = g.W * g.H, S = pl.seed, { W } = g; wide(g, H, 13, 16, 2.6, .16, .35, .6, .07, S + 7); wide(g, H, 4.5, 6, .7, .16, .15, .3, .1, S + 8); G.addNoise(g, H, .1, .07, .7, S); beds(g, H, null, { th: [.5, 2.1], off: .17, bulge: .02, seam: .2, sw: .03, tilt: .07, wav: .25, sharp: 1, jag: .045, brk: .02 }, S);
      blocks(g, H, 1.3, .85, .2, .3, .03, .03, .07, S); blocks(g, H, .42, .3, .07, .32, .014, .016, .1, S + 1); if (hi) blocks(g, H, .15, .11, .018, .3, .008, .005, .05, S + 2); if (hi) { G.addNoise(g, H, 7, 6, .005, S + 3); G.addNoise(g, H, 18, 16, .0024, S + 4); pits(g, H, .3, .25, .006, .02, .9, S + 5, true); }
      const a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n); G.addNoise(g, a, .6, .03, .8, S + 11); G.addNoise(g, a, 2.8, .06, .45, S + 12); G.addNoise(g, a, .08, .06, .7, S + 13); G.addNoise(g, b, .12, .14, .9, S + 14); G.addNoise(g, b, .6, .5, .5, S + 15); G.addNoise(g, c, .4, .6, .8, S + 16); G.addNoise(g, c, 2.2, 2.6, .6, S + 17);
      for (let i = 0; i < n; i++) { M[i * 4] = 255 * sstep(.1, .8, a[i]); M[i * 4 + 1] = 255 * sstep(.2, .75, b[i]); M[i * 4 + 2] = 255 * sstep(.25, .8, c[i]); }
    }
  };
  const joints = pl => { // vedlejší spáry ve stěně mimo cestu
    const r = G.rng(pl.seed * 19), L = [], t = pl.kind === 'tower', E = t ? Math.PI * pl.R : 78, sp = { sand: 5.5, granite: 9, lime: 6, dach: 4.5 }[pl.geo], sd = pl.geo === 'sand';
    for (let u = -E + 2; u < E - 1; u += sp * r.r(.5, 1.5)) { if (Math.abs(u) < 2.4) continue; const v0 = t ? -12 : r.r(-100, 10), v1 = v0 + (t ? 60 : r.r(18, 90)), sl = r.r(-.06, .06), w = r.r(.02, sd ? .3 : .12); L.push({ v0, v1, u: [[v0, u - sl * 20], [(v0 + v1) / 2, u + r.r(-.6, .6)], [v1, u + sl * 20]], w: [[v0, w], [(v0 + v1) / 2, w * r.r(.5, 1.6)], [v1, w * .4]], depth: sd ? .5 : .35, round: sd ? .07 : .012, step: r.r(-.35, .35) * (pl.geo === 'granite' ? 1.4 : 1), fall: r.r(1, 3) }); }
    return L;
  };

  /* stejný šum jako v GLSL (gn), aby stromy a balvany na vrcholu stály na zemi */
  const pcg = v => { v = v >>> 0; const s = (Math.imul(v, 747796405) + 2891336453) >>> 0, w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; }, gnJ = G.gn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = t => t * t * t * (t * (t * 6 - 15) + 10), ps = pcg(s), r = (a, b) => { const an = pcg((i + a + pcg((j + b + ps) >>> 0)) >>> 0) / 4294967295 * 6.2832; return Math.cos(an) * (f - a) + Math.sin(an) * (g - b); }, u = q(f), v = q(g); return mix(mix(r(0, 0), r(1, 0), u), mix(r(0, 1), r(1, 1), u), v) * 1.42; };
  G.topoP = pl => pl.tp || (pl.tp = pl.kind === 'tower' ? { p: [pl.top + .9, .34, 5, 0], q: [1.3, 3.2, 2.4, 4.2] } : { p: [pl.top + 1.3, { labak: 1.7, elcap: 1.9, paklenica: 1.7, triglav: 2.1 }[pl.id0] || 2, 1, { labak: .62, elcap: .17, paklenica: .28, triglav: .15 }[pl.id0] || 0], q: [4, 13, 5.8, 13.5] });
  G.topo = (pl, u, v) => { const { p: a, q } = G.topoP(pl), t = sstep(a[0], a[0] + q[3] * .33, v); if (t <= 0) return 0; const k = Math.max(sstep(q[0], q[1], Math.abs(u)), sstep(a[0] + q[2], a[0] + q[3], v)); if (k <= 0) return 0; const x = u * a[2], y = v * a[2], A = gnJ(x * .043, y * .043, 61) * 1.5 + gnJ(x * .11, y * .11, 62) * .85, b = Math.abs(gnJ(x * .23 + A * .3, y * .23 + A * .3, 63)), c = gnJ(x * .62, y * .62, 64); return t * k * a[1] * (A * 1.9 + .30 * sstep(.02, .34, b) - .1 + c * .03); };
  G.rim = (pl, u, v) => { const { p: a } = G.topoP(pl); if (a[2] > 1) return 0; const s = sstep(a[0] - 19, a[0] - 1, v), g = sstep(7, 17, Math.abs(u)); if (s <= 0 || g <= 0) return 0; const A = gnJ(u * .029, 3.7, 65) * 1.6 + gnJ(u * .071, 9.1, 66) * .95, b = gnJ(u * .19, 5.3, 67); return s * g * a[1] * (A * 3.1 + .55 * sstep(-.14, .14, b) + .12 * b); };
  /* bod na náhorní plošině nad stěnou pro dané x, z */
  G.plat = (S, x, z) => { const B = S.B; let a = -400, b = 400; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (B.at(m, 60).P[0] < x) a = m; else b = m; } const u = (a + b) / 2; a = S.pl.top + 1; b = 260; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (B.at(u, m).P[2] > z) a = m; else b = m; } const v = (a + b) / 2, s = B.at(u, v), h = G.topo(S.pl, u, v), P = V.mad(s.P, s.N, h); P[1] += G.rim(S.pl, u, v); return { u, v, P }; };
  const calmTop = (g, H, pl) => { for (let j = 0, k = 0; j < g.H; j++) { const f = 1 - .82 * sstep(pl.top - 1.2, pl.top + 1.6, g.v0 + j * g.d); for (let i = 0; i < g.W; i++, k++) H[k] *= f; } };
  G.buildRock = async (pl, prog = () => { }) => {
    const B = G.makeBase(pl), t = pl.kind === 'tower', S = { pl, B }, J = joints(pl), E = Math.PI * (pl.R || 1);
    // hrubá mapa celé stěny
    const mg = t ? { W: 512, H: 1024, u0: -E, v0: -14, d: 2 * E / 511 } : { W: 1024, H: 1024, u0: -80, v0: -100, d: 160 / 1023 }, mH = new Float32Array(mg.W * mg.H), mM = new Uint8Array(mg.W * mg.H * 4); prog(.05); await G.tick();
    GEO[pl.geo](mg, mH, mM, pl, false); for (const c of J) crack(mg, mH, mM, c, pl); if (pl.crack) crack(mg, mH, mM, pl.crack, pl); calmTop(mg, mH, pl); S.macro = { g: mg, H: mH, M: mM }; prog(.2); await G.tick();
    // podrobná mapa cesty, 1 cm
    const rg = { W: 1024, H: 4096, u0: -5.12, v0: -1.5, d: .01 }, H = new Float32Array(rg.W * rg.H), M = new Uint8Array(rg.W * rg.H * 4);
    GEO[pl.geo](rg, H, M, pl, true); prog(.5); await G.tick();
    for (const c of J) crack(rg, H, M, c, pl); if (pl.crack) crack(rg, H, M, pl.crack, pl); calmTop(rg, H, pl); prog(.58); await G.tick();
    const holds = S.holds = setRoute(pl, B); for (const h of holds) stamp(rg, H, M, h, pl);
    { // jemné vyhlazení, aby šikmé hrany nebyly zubaté
      const W_ = rg.W, n_ = pl.geo === 'granite' ? 2 : 1; for (let q = 0; q < n_; q++) { for (let j = 0; j < rg.H; j++) { let p = H[j * W_]; for (let i = 1; i < W_ - 1; i++) { const k = j * W_ + i, c = H[k]; H[k] = (p + 2 * c + H[k + 1]) * .25; p = c; } } const pr = H.slice(0, W_); for (let j = 1; j < rg.H - 1; j++) for (let i = 0; i < W_; i++) { const k = j * W_ + i, c = H[k]; H[k] = (pr[i] + 2 * c + H[k + W_]) * .25; pr[i] = c; } }
    }
    const at = (u, v) => { const x = clamp((u - rg.u0) / rg.d, 0, rg.W - 1.01), y = clamp((v - rg.v0) / rg.d, 0, rg.H - 1.01), i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * rg.W + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + rg.W] * (1 - a) + H[k + rg.W + 1] * a) * b; };
    S.h = at; S.route = { g: rg, H, M }; prog(.68); await G.tick();
    // zastínění dutin
    const sm = G.boxBlur(H, rg.W, rg.H, 30), n = H.length, ao = new Float32Array(n).fill(1), rad = [[2, .55], [6, .8], [16, .8], [40, .7]]; let cur = H;
    for (const [r, k] of rad) { const bl = G.boxBlur(cur, rg.W, rg.H, r); for (let i = 0; i < n; i++) { const x = (bl[i] - H[i]) / (r * rg.d); if (x > 0) ao[i] *= 1 / (1 + k * 1.7 * x); } prog(.7 + r * .003); await G.tick(); }
    S.route.ao = ao;
    /* vyhlazený tvar má krok 30 cm, stačí každý čtvrtý bod */
    const s4 = (rg.W >> 2) + 2, h4 = (rg.H >> 2) + 2, sq = new Float32Array(s4 * h4); for (let j = 0; j < h4; j++) for (let i = 0; i < s4; i++) sq[j * s4 + i] = sm[Math.min(rg.H - 1, j * 4) * rg.W + Math.min(rg.W - 1, i * 4)];
    const hs = S.hs = (u, v) => { const x = clamp((u - rg.u0) / rg.d, 0, rg.W - 1) * .25, y = clamp((v - rg.v0) / rg.d, 0, rg.H - 1) * .25, i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * s4 + i; return (sq[k] * (1 - a) + sq[k + 1] * a) * (1 - b) + (sq[k + s4] * (1 - a) + sq[k + s4 + 1] * a) * b; };
    // skutečné polohy chytů v prostoru
    S.pos = (u, v, h) => { const s = B.at(u, v); return V.mad(s.P, s.N, h); };
    S.frame = (u, v) => { const s = B.at(u, v), e = .12, gu = (hs(u + e, v) - hs(u - e, v)) / (2 * e), gv = (hs(u, v + e) - hs(u, v - e)) / (2 * e), tu = V.norm(s.Tu), tv = V.norm(s.Tv), n = V.norm([s.N[0] - tu[0] * gu - tv[0] * gv, s.N[1] - tu[1] * gu - tv[1] * gv, s.N[2] - tu[2] * gu - tv[2] * gv]); return { P: V.mad(s.P, s.N, hs(u, v)), N: n, B: s.N, U: tu, V: tv }; };
    for (const h of holds) {
      const s = B.at(h.u, h.v), tu = V.norm(s.Tu), tv = V.norm(s.Tv), c = Math.cos(h.rot * DEG), sn = Math.sin(h.rot * DEG), nu = -sn, nv = c, lip = Math.max(at(h.u - nu * .01, h.v - nv * .01), at(h.u, h.v));
      const pk = h.t === 'pocket' || h.t === 'thread', e = pk ? .5 : 0; h.P = V.mad(V.mad(V.mad(s.P, s.N, pk ? at(h.u, h.v - h.w * .45) - .004 : lip - h.p * .45), tu, nu * .004), tv, pk ? -h.w * .2 : nv * .004); h.N = s.N; h.U = tu; h.V = tv;
      h.dir = V.norm(V.add(V.mul(tu, nu), V.mul(tv, nv))); // směr, kterým chyt „drží“ (kolmo na hranu)
    }
    S.crackAt = pl.crack ? v => { const c = pl.crack; if (v < Math.max(c.v0, 0) + .15 || v > c.v1 - .25) return null; const u = G.crackU(c, v, pl.geo === 'granite'), w = G.crackW(c, v), s = B.at(u, v), a_ = at(u - w * .5 - .03, v), b_ = at(u + w * .5 + .03, v), e = Math.max(a_, b_); return { t: 'crack', crack: true, vd: Math.min(.06, Math.abs(a_ - b_)), u, v, w, p: .05, q: 1, rot: 0, P: V.mad(s.P, s.N, e - .035), N: s.N, U: V.norm(s.Tu), V: V.norm(s.Tv), dir: V.norm(s.Tv), id: 100000 + Math.round(v * 100), main: true }; } : () => null;
    prog(.85); await G.tick(); return S;
  };
})();
