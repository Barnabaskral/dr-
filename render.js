'use strict';
/* Vykreslování: atmosféra, stíny, stěna, obloha, závěrečný obraz */
const R = G.R = { q: 1, w: 0, h: 0, near: [], far: [], cast0: [], cast1: [], alpha: [], exposure: 1, sun: [0, 1, 0], sunCol: [1, 1, 1], over: 0, wet: 0, vis: {} };
(() => {
  const SUN = 20; let P = {}, T = {}, F = {}, wall = null;
  R.init = canvas => {
    if (!G.initGL(canvas)) return false; R.canvas = canvas;
    const q = (n, f, d) => P[n] = G.prog(n, G.FSQ, f, d); q('trans', G.FS_TRANS); q('ms', G.FS_MS); q('sky', G.FS_SKY); q('aer', G.FS_AER); q('irr', G.FS_IRR); q('det', G.FS_DET); q('rn', G.FS_RN); q('ra', G.FS_RA); q('rc', G.FS_RC); q('mn', G.FS_MN);
    P.wall = G.prog('wall', G.VS_WALL, G.FS_WALL); P.wallD = G.prog('wallD', G.VS_WALL, G.FS_DEPTH); P.bg = G.prog('bg', G.FSQ.replace('vec4(p,0.,1.)', 'vec4(p,1.,1.)'), G.FS_BG); q('lum', G.FS_LUM); q('post', G.FS_POST); q('blur', G.FS_BLUR); q('up', G.FS_UP); q('sharp', G.FS_SHARP); q('cloud', G.FS_CLOUD);
    const t = (n, w, h, f, o = {}) => T[n] = G.tex(Object.assign({ w, h, f }, o)), b = (n, ...a) => F[n] = G.fbo(...a);
    b('trans', [t('trans', 256, 64, 'rgba16f')]); b('ms', [t('ms', 32, 32, 'rgba16f')]); b('sky', [t('sky', 256, 160, 'rgba16f', { wrapS: 'repeat' })]); b('aer', [t('aer', 1024, 32, 'rgba16f')]); b('irr', [t('irr', 32, 16, 'rgba16f', { wrapS: 'repeat' })]);
    b('lum0', [t('lum0', 1, 1, 'rgba16f', { filter: 'nearest' })]); b('lum1', [t('lum1', 1, 1, 'rgba16f', { filter: 'nearest' })]);
    b('sh0', [], t('sh0', 2048, 2048, 'd16', { cmp: 1 })); b('sh1', [], t('sh1', 1536, 1536, 'd16', { cmp: 1 })); R.clW = R.q > 0 ? 3072 : 1536; b('cl', [t('cl', R.clW, R.clW / 4, 'rgba16f', { wrapS: 'repeat' })]); b('cl2', [t('cl2', R.clW, R.clW / 4, 'rgba16f', { wrapS: 'repeat' })]);
    R.T = T; R.P = P; R.F = F; mkGrid(R.q > 1 ? 240 : 192); noise3(); return true;
  };
  /* mřížka s úrovněmi (geometry clipmap) */
  const mkGrid = N => {
    const v = new Uint8Array((N + 1) * (N + 1) * 2); for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { v[k++] = i; v[k++] = j; }
    const mk = (hx, hy) => { const a = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (hx >= 0 && i >= hx && i < hx + N / 2 && j >= hy && j < hy + N / 2) continue; const q = j * (N + 1) + i; (i + j) & 1 ? a.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1) : a.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1); } return new Uint16Array(a); };
    const M = { N, g: [G.mesh({ 0: [v, 2] }, mk(-1, -1))] }; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) M.g.push(G.mesh({ 0: [v, 2] }, mk(N / 4 + x, N / 4 + y))); R.grid = M;
  };
  const noise3 = () => { // dlaždicový 3D šum pro mraky (Worley + Perlin)
    const n = 48, r = G.rng(5), pts = c => { const a = []; for (let i = 0; i < c * c * c; i++) a.push([r(), r(), r()]); return a; }, A = pts(4), B = pts(8), wor = (x, y, z, c, a) => { x *= c; y *= c; z *= c; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = a[((X + i + c) % c) + ((Y + j + c) % c) * c + ((Z + k + c) % c) * c * c], q = X + i + p[0] - x, s = Y + j + p[1] - y, t = Z + k + p[2] - z, e = q * q + s * s + t * t; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); };
    const gr = c => Array.from({ length: c * c * c }, () => { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); return [q * Math.cos(a), q * Math.sin(a), z]; }), gs = [3, 6, 12, 24].map(c => [c, gr(c)]), fd = t => t * t * t * (t * (t * 6 - 15) + 10), per = (x, y, z, c, g) => { x *= c; y *= c; z *= c; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = x - X, v = y - Y, w = z - Z, a = fd(u), b = fd(v), e = fd(w); let s = 0; for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = g[(X + i) % c + ((Y + j) % c) * c + ((Z + k) % c) * c * c]; s += (i ? a : 1 - a) * (j ? b : 1 - b) * (k ? e : 1 - e) * (q[0] * (u - i) + q[1] * (v - j) + q[2] * (w - k)); } return s; };
    const D = new Uint8Array(n * n * n * 4); for (let z = 0, k = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n, Y = y / n, Z = z / n, a = wor(X, Y, Z, 4, A), b = wor(X, Y, Z, 8, B); let p = 0, w = 1; for (const [c, g] of gs) { p += per(X, Y, Z, c, g) * w; w *= .52; } D[k++] = 255 * (a * .62 + b * .38); D[k++] = 255 * b; D[k++] = 255 * clamp(.5 + p * .78, 0, 1); D[k++] = 255; }
    T.n3 = G.tex({ w: n, h: n, depth: n, f: 'rgba8', data: D, wrap: 'repeat', mips: 1 });
  };
  R.resize = (w, h) => {
    const cw = gl.drawingBufferWidth, ch = gl.drawingBufferHeight, up = cw > w * 1.02 ? 1 : 0; if (R.w === w && R.h === h && R.up === up && R.cw === cw && R.ch === ch) return; R.w = w; R.h = h; R.up = up; R.cw = cw; R.ch = ch; for (const k of ['ldr', 'big']) { if (F[k]) F[k].free(); if (T[k]) T[k].free(); F[k] = T[k] = null; } if (up) { T.ldr = G.tex({ w, h, f: 'rgba8', filter: 'nearest' }); F.ldr = G.fbo([T.ldr]); T.big = G.tex({ w: cw, h: ch, f: 'rgba8', filter: 'nearest' }); F.big = G.fbo([T.big]); } for (const k of ['hdr', 'res', 'b0', 'b1', 'b2']) { if (F[k]) F[k].free(); if (T[k]) T[k].free(); } const ms = R.q > 0 ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) : 0;
    T.hdr = G.tex({ w, h, f: 'rgba16f', mips: 0 }); F.res = G.fbo([T.hdr], !ms); F.hdr = ms ? G.fbo([T.hdr], true, ms) : null; const a = w >> 2, b = h >> 2; T.b0 = G.tex({ w: a, h: b, f: 'rgba16f' }); F.b0 = G.fbo([T.b0]); T.b1 = G.tex({ w: a, h: b, f: 'rgba16f' }); F.b1 = G.fbo([T.b1]); T.lumS = T.lumS || G.tex({ w: 64, h: 64, f: 'rgba16f', mips: 0 }); if (!F.lumS) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, T.lumS.id); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); F.lumS = G.fbo([T.lumS]); }
  };
  const quad = (f, p, u) => { f.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); p.use(u); G.fsq(); };

  /* nahrání skály a pečení map */
  R.setRock = async (S, prog = () => { }) => {
    if (wall) { for (const k in wall.T) if (wall.T[k]) wall.T[k].free(); wall = R.wall = null; R.s1k = ''; } const W = { T: {}, S }, { route: r, macro: m } = S, pl = S.pl, gi = { sand: 0, granite: 1, lime: 2, dach: 3 }[pl.geo], rg = r.g, mg = m.g, tw = pl.kind === 'tower';
    W.T.base = G.tex({ w: 1024, h: 2, f: 'rgba32f', data: S.B.T, filter: 'nearest' });
    W.T.hr = G.tex({ w: rg.W, h: rg.H, f: 'r16f', data: r.H, mips: 1 }); W.T.hm = G.tex({ w: mg.W, h: mg.H, f: 'r16f', data: m.H, mips: 1, wrap: 'mirror' }); prog(.88); await G.tick();
    const a8 = new Uint8Array(r.ao.length); for (let i = 0; i < a8.length; i++) a8[i] = 255 * r.ao[i]; const mk = G.tex({ w: rg.W, h: rg.H, f: 'rgba8', data: r.M }), ao = G.tex({ w: rg.W, h: rg.H, f: 'r8', data: a8 }), mm = G.tex({ w: mg.W, h: mg.H, f: 'rgba8', data: m.M });
    W.uRd = [rg.u0 - rg.d / 2, rg.v0 - rg.d / 2, 1 / (rg.W * rg.d), 1 / (rg.H * rg.d)]; W.uMd = [mg.u0 - mg.d / 2, mg.v0 - mg.d / 2, 1 / (mg.W * mg.d), 1 / (mg.H * mg.d)]; W.mdn = mg.W; const dR = [W.uRd[0], W.uRd[1], rg.W * rg.d, rg.H * rg.d], dM = [W.uMd[0], W.uMd[1], mg.W * mg.d, mg.H * mg.d], vr = [pl.light || 0, pl.dark || 0, 0];
    const hi = R.q > 0 ? 2 : 1, big = Math.min(G.maxTex, rg.H * hi), bk = (n, w, h, p, u, o) => { W.T[n] = G.tex(Object.assign({ w, h, f: 'rgba8', mips: 1 }, o)); const f = G.fbo([W.T[n]]); quad(f, p, u); f.free(); W.T[n].mip(); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, R.q > 0 ? 8 : 4); };
    bk('rn', rg.W * hi, big, P.rn, { uHr: W.T.hr, uMk: mk, uAO: ao, uDom: dR, uGeo: gi }, { f: 'rg8' }); bk('ra', rg.W, rg.H, P.ra, { uMk: mk, uAO: ao }, { f: 'rg8' }); prog(.92); await G.tick(); bk('rc', rg.W, rg.H, P.rc, { uHr: W.T.hr, uMk: mk, uAO: ao, uDom: dR, uGeo: gi, uVar: vr }); prog(.94); await G.tick();
    bk('mn', mg.W, mg.H, P.mn, { uHr: W.T.hm, uD: mg.d }, { wrap: 'mirror' }); const one = G.tex({ w: 1, h: 1, f: 'r8', data: new Uint8Array([255]) }); bk('mc', mg.W, mg.H, P.rc, { uHr: W.T.hm, uMk: mm, uAO: one, uDom: dM, uGeo: gi, uVar: vr }, { wrap: 'mirror' }); prog(.96); await G.tick();
    const n = R.q > 0 ? 2048 : 1024, da = G.tex({ w: n, h: n, f: 'rgba8', mips: 1, wrap: 'repeat' }), dn = G.tex({ w: n, h: n, f: 'rgba8', mips: 1, wrap: 'repeat' }), fd = G.fbo([da, dn]); quad(fd, P.det, { uGeo: gi }); fd.free(); for (const t of [da, dn]) { t.mip(); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, R.q > 1 ? 8 : R.q > 0 ? 4 : 2); } W.T.da = da; W.T.dn = dn; { const mi = G.tex({ w: 1024, h: 1024, f: 'rgba8', mips: 1, wrap: 'repeat' }), fm = G.fbo([mi]); quad(fm, P.mic || (P.mic = G.prog('mic', G.FSQ, G.FS_MIC)), { uGeo: gi }); fm.free(); mi.mip(); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, R.q > 0 ? 8 : 4); W.T.mi = mi; }
    W.paint = { w: 512, h: 2048, d: new Uint8Array(512 * 2048 * 4) }; W.T.paint = G.tex({ w: 512, h: 2048, f: 'rgba8', data: W.paint.d }); mk.free(); ao.free(); mm.free(); one.free(); r.M = r.ao = m.M = null; W.geo = gi; wall = R.wall = W; gl.finish(); prog(1);
  };
  // stopa na skále: kanál 0 magnézium, 1 krev, 2 mokro
  R.dab = (u, v, r, ch, k) => {
    const p = wall.paint, x = (u - wall.uRd[0]) * wall.uRd[2] * p.w, y = (v - wall.uRd[1]) * wall.uRd[3] * p.h, q = r * wall.uRd[2] * p.w, x0 = Math.max(0, Math.floor(x - q * 1.5)), x1 = Math.min(p.w - 1, Math.ceil(x + q * 1.5)), y0 = Math.max(0, Math.floor(y - q * 1.5)), y1 = Math.min(p.h - 1, Math.ceil(y + q * 1.5)); if (x1 < x0 || y1 < y0) return; const w = x1 - x0 + 1, h = y1 - y0 + 1, o = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = ((y0 + j) * p.w + x0 + i) * 4, e = Math.hypot(x0 + i + .5 - x, y0 + j + .5 - y) / q * (1 + .5 * G.noise((x0 + i) * .55, (y0 + j) * .55)); if (e < 1.4) p.d[a + ch] = Math.min(255, p.d[a + ch] + 255 * k * sstep(1.3, .2, e)); for (let c = 0; c < 4; c++) o[(j * w + i) * 4 + c] = p.d[a + c]; }
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, wall.T.paint.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o);
  };
  R.cleanPaint = () => { wall.paint.d.fill(0); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, wall.T.paint.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 2048, gl.RGBA, gl.UNSIGNED_BYTE, wall.paint.d); };

  /* atmosféra */
  let hazeOld = -1, skyKey = '';
  const transCPU = (alt, mu, haze) => { const Rg = 6.36, Rt = 6.46, h = Rg + Math.max(alt, 1) * 1e-6, b = h * mu, c = h * h - Rt * Rt, D = -b + Math.sqrt(Math.max(0, b * b - c)), g = b * b - (h * h - Rg * Rg); if (mu < 0 && g > 0) return [0, 0, 0]; const o = [0, 0, 0]; let t = 0; for (let i = 0; i < 40; i++) { const n = (i + .3) / 40 * D, dt = n - t; t = n; const r = Math.sqrt(h * h + n * n + 2 * n * b), k = (r - Rg) * 1000, a = Math.exp(-k / 8), m = Math.exp(-k / 1.2) * haze * (3.996 + 1.1), z = Math.max(0, 1 - Math.abs(k - 25) / 15); o[0] += dt * (5.802 * a + m + .65 * z); o[1] += dt * (13.558 * a + m + 1.881 * z); o[2] += dt * (33.1 * a + m + .085 * z); } return o.map(x => Math.exp(-x)); };
  R.setSky = o => { // o: sun (směr), alt, haze, over 0..1, moon
    const night = sstep(-.02, -.16, o.sun[1]); R.night = night; R.skySun = o.sun; const tr = transCPU(o.alt, o.sun[1], o.haze); const edge = sstep(-.012, .006, o.sun[1]); const ov = o.over || 0;
    R.sunDir = o.sun; R.sunCol = tr.map(x => x * SUN * edge * (1 - ov * .97) * (o.shade === undefined ? 1 : o.shade)); R.moonK = 0;
    if (night > .3) { R.sunDir = o.moon || V.norm([.5, .6, .45]); const m = .016 * night * (1 - ov * .8); R.sunCol = [m * .82, m * .92, m * 1.1]; R.moonK = night; }
    if (o.haze !== hazeOld) { hazeOld = o.haze; quad(F.trans, P.trans, { uHaze: o.haze }); quad(F.ms, P.ms, { uHaze: o.haze, uTr: T.trans }); }
    quad(F.sky, P.sky, { uHaze: o.haze, uTr: T.trans, uMs: T.ms, uSkySun: o.sun, uAlt: o.alt });
    const el = Math.max(0, o.sun[1]), Eo = 20 * (.02 + .2 * Math.pow(el, .7)) * sstep(-.12, .1, o.sun[1]) + .004, gnd = o.gnd || [.10, .11, .07], es = R.sunCol.map(x => x * Math.max(0, R.sunDir[1])), sky = [.05, .062, .085].map(x => x * SUN * 3.14 * (.05 + Math.pow(el, .5) * .6));
    R.ovc = [Eo * .95 * ov, Eo * ov, Eo * 1.07 * ov]; R.gnd = gnd.map((g, i) => g / 3.14 * (es[i] + mix(sky[i], R.ovc[i] * 2.2 / Math.max(ov, .01), ov)) + .00025 * night); R.skyOpt = o;
    quad(F.irr, P.irr, { uClA: o.cover === undefined ? .4 : o.cover, uSky: T.sky, uSunDir: o.sun, uSunCol: R.sunCol, uGnd: R.gnd, uOvc: ov > .5 ? R.ovc.map(x => x / ov) : [0, 0, 0] }); R.night0 = night;
  };
  let clT = 0;
  R.clouds = (n, cover, time) => { // postupné přepočítání mraků po dílcích
    const NX = R.clW / 192, CT = NX * R.clW / 512; n = Math.min(n, CT); const f = F.cl2; f.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); P.cloud.use({ uN3: T.n3, uSky: T.sky, uTr: T.trans, uSkySun: R.skySun, uSunDir: R.sunDir, uSunCol: R.night > .3 ? R.sunCol : transCPU(3000, R.skySun[1], hazeOld).map(x => x * SUN * sstep(-.05, .0, R.skySun[1])), uCover: cover, uT: time, uIrr: T.irr, uHaze: hazeOld });
    for (let i = 0; i < n; i++) { const x = clT % NX, y = clT / NX | 0; gl.scissor(x * 192, y * 128, 192, 128); G.fsq(); if (++clT >= CT) { clT = 0; gl.disable(gl.SCISSOR_TEST); [F.cl, F.cl2] = [F.cl2, F.cl];[T.cl, T.cl2] = [T.cl2, T.cl]; if (n < CT) break; gl.enable(gl.SCISSOR_TEST); F.cl2.bind(); } }
    gl.disable(gl.SCISSOR_TEST);
  };

  const drawWall = (p, vp, c, levels, l0 = 0) => { // c = [u,v] střed
    const g = R.grid, N = g.N, s0 = R.q > 1 ? .016 : .02; p.use({ uBase: wall.T.base, uHr: wall.T.hr, uHm: wall.T.hm, uRd: wall.uRd, uMd: wall.uMd, uMdN: wall.mdn, uVP: vp, uGN: N, uTp: G.topoP(wall.S.pl).p, uTq: G.topoP(wall.S.pl).q });
    if (p === P.wall) { const w = wall.T; p.set({ uRC: w.rc, uRN: w.rn, uRA: w.ra, uMC: w.mc, uMN: w.mn, uDa: w.da, uDn: w.dn, uMi: w.mi, uPaint: w.paint, uGeo: wall.geo, uWet: R.wet, uFarS: 1, uPolish: 1, uQ: R.q, uTint: [1, 1, 1], uHint: R.hint || [0, 0, 0, 0] }); }
    const o = (k, a) => { const s = s0 * 2 ** k; return Math.floor(a / (2 * s)) * 2 * s - N / 2 * s; };
    for (let k = l0; k < levels; k++) { const s = s0 * 2 ** k; p.set1('uLv', [o(k, c[0]), o(k, c[1]), s, k]); let m = g.g[0]; if (k > l0) { const x = Math.round((o(k - 1, c[0]) - o(k, c[0])) / s) - N / 4, y = Math.round((o(k - 1, c[1]) - o(k, c[1])) / s) - N / 4; m = g.g[1 + x + y * 2]; } m.draw(); }
  };
  R.drawWall = drawWall;

  /* jeden snímek */
  R.frame = (cam, dt, st) => { // cam: {eye,at,up,fov}, st: {focus:[u,v], P:střed postavy, time,...}
    const w = R.w, h = R.h, asp = w / h, vw = M4.view(cam.eye, cam.at, cam.up || [0, 1, 0]), DN = 90, pn = M4.persp(cam.fov, asp, .045, DN), pf = M4.persp(cam.fov, asp, DN * .98, 160000), vpn = M4.mul(pn, vw), vpf = M4.mul(pf, vw); R.cam = cam; R.vpn = vpn; R.view = vw;
    const L = R.sunDir, up = Math.abs(L[1]) > .95 ? [1, 0, 0] : [0, 1, 0], sc = st.P, snap = (r, n) => { const v = M4.view(V.mad([0, 0, 0], L, 1), [0, 0, 0], up), q = M4.pt(v, sc), t = 2 * r / n; const cx = Math.round(q[0] / t) * t, cy = Math.round(q[1] / t) * t; return [v, cx, cy, q[2]]; };
    const mkS = (r, n, zr) => { const [v, x, y, z] = snap(r, n); return M4.mul(M4.ortho(x - r, x + r, y - r, y + r, -z - zr, -z + zr), v); }, s0 = mkS(st.shR || 3.4, 2048, 14); const q5 = [sc[0], sc[1], sc[2]].map(x => Math.round(x / 6) * 6), k1 = q5.join() + L.map(x => x.toFixed(3)).join(); let s1 = R.s1, fresh = 0; if (R.s1k !== k1) { fresh = 1; R.s1k = k1; const v = M4.view(V.mad([0, 0, 0], L, 1), [0, 0, 0], up), q = M4.pt(v, q5), r = 38; s1 = R.s1 = M4.mul(M4.ortho(q[0] - r, q[0] + r, q[1] - r, q[1] + r, -q[2] - 160, -q[2] + 160), v); }
    const lit = R.sunCol[0] + R.sunCol[1] > .0005; gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    if (lit) {
      gl.enable(gl.POLYGON_OFFSET_FILL); F.sh0.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); gl.polygonOffset(1.5, 2); if (R.vis.wall !== false) drawWall(P.wallD, s0, st.focus, 2); for (const o of R.cast0) o(s0, 'sh0');
      if (fresh) { F.sh1.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); gl.polygonOffset(2, 3); if (R.vis.wall !== false) drawWall(P.wallD, s1, st.focus, 6, 2); for (const o of R.cast1) o(s1, 'sh1'); } gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (G.World.sunMap) G.World.sunMap();
    quad(F.aer, P.aer, { uHaze: hazeOld, uTr: T.trans, uMs: T.ms, uSkySun: R.skySun, uCam: cam.eye, uIVP: M4.inv(vpf), uAlt: st.alt + cam.eye[1] });
    const nt = R.night, ov = R.skyOpt.over || 0; Object.assign(G.common, { uSunDir: L, uSunCol: R.sunCol, uCam: cam.eye, uIrr: T.irr, uAer: T.aer, uSh0: T.sh0, uSh1: T.sh1, uSM0: s0, uSM1: s1, uVPfar: vpf, uMist: st.mist || [0, 0, 1, 1], uMistC: st.mistC || [.5, .5, .5], uTime: st.time || 0, uFlash: st.flash || 0, uHeadP: st.headP || [0, 0, 0], uHeadD: st.headD || [0, 0, -1], uHeadC: st.headC || [0, 0, 0], uShOn: lit ? 1 : 0, uCsN: st.csn === undefined ? 1 : st.csn, uCsh: st.cl || [0, 0, 0, 0], uFogK: 1 - ov * .55 });
    const tgt = F.hdr || F.res; tgt.bind(); gl.clearColor(0, 0, 0, 1); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    gl.depthRange(0, .6); if (R.vis.wall !== false) drawWall(P.wall, vpn, st.focus, 7); for (const o of R.near) o(vpn, 'near');
    gl.depthRange(.6, 1); { const fr = Math.hypot(cam.eye[0], cam.eye[2]) > 45; if (R.vis.wall !== false && (wall.S.pl.kind !== 'tower' || fr)) drawWall(P.wall, vpf, st.focus, st.levels || 9, fr ? 2 : 5); } for (const o of R.far) o(vpf, 'far');
    gl.depthRange(0, 1); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); P.bg.use({ uIVP: M4.inv(vpf), uSky: T.sky, uCl: T.cl, uSkySun: R.skySun, uNight: nt, uOvc: R.ovc, uOv: ov, uSunVis: V.mul(transCPU(st.alt + cam.eye[1], R.skySun[1], hazeOld), SUN), uMoon: R.sunDir, uMoonK: R.moonK }); G.fsq();
    gl.depthMask(true); gl.depthFunc(gl.LESS); gl.depthRange(0, .6);
    gl.enable(gl.BLEND); gl.depthMask(false); for (const o of R.alpha) o(vpn, 'near'); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthRange(0, 1);
    if (F.hdr) { gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.hdr.id); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.res.id); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); }
    // expozice oka
    quad(F.lumS, P.blur, { uT: T.hdr, uD: [0, 0], uM: 1 }); T.lumS.mip(); quad(F.lum1, P.lum, { uT: T.lumS, uP: T.lum0, uK: st.snapExp ? 1 : 1 - Math.exp(-dt * 1.6), uNight: nt });[F.lum0, F.lum1] = [F.lum1, F.lum0];[T.lum0, T.lum1] = [T.lum1, T.lum0];
    quad(F.b0, P.blur, { uT: T.hdr, uD: [0, 0], uM: 2 }); for (let i = 0; i < 2; i++) { const s = 1 + i * 2.2; quad(F.b1, P.blur, { uT: T.b0, uD: [s / F.b0.w, 0], uM: 0 }); quad(F.b0, P.blur, { uT: T.b1, uD: [0, s / F.b0.h], uM: 0 }); }
    const last = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }; if (R.up) F.ldr.bind(); else last(); gl.disable(gl.DEPTH_TEST); P.post.use({ uGrain: R.up ? 0 : 1, uT: T.hdr, uB: T.b0, uL: T.lum0, uPx: [1 / w, 1 / h], uTime: st.time || 0, uFx: st.fx || [0, 0, 0, 0], uFx2: st.fx2 || [0, 0, 0, 0], uFade: st.fade || 0, uAA: F.hdr ? 0 : 1, uExpo: st.expo || 1, uNt: R.night0 || 0, uLook: st.look || [1, 1, 1] }); G.fsq();
    if (R.up) { F.big.bind(); P.up.use({ uT: T.ldr, uK: [w / R.cw, h / R.ch] }); G.fsq(); last(); P.sharp.use({ uT: T.big, uTime: st.time || 0, uS: R.sharp === undefined ? .87 : R.sharp }); G.fsq(); }
  };
  R.SUN = SUN;
})();

/* ---------- obloha s mraky, měsícem a hvězdami ---------- */
G.FS_BG = `#include <skymap>
#include <noise>
uniform mat4 uIVP;uniform vec3 uCam,uSkySun,uOvc,uSunVis,uMoon;uniform float uNight,uOv,uMoonK;uniform sampler2D uSky,uCl;in vec2 vUV;out vec4 o;
void main(){vec4 h=uIVP*vec4(vUV*2.-1.,.5,1.);vec3 d=normalize(h.xyz/h.w-uCam);vec3 c=texture(uSky,skyUV(d,uSkySun)).rgb*20.;float y=max(d.y,0.);c=mix(c,uOvc*(1.+2.*y)/3.*(.8+.4*uOv),smoothstep(.3,1.,uOv));
if(d.y>-.01){float ct=dot(d,uSkySun),a=acos(clamp(ct,-1.,1.));vec3 sun=vec3(0);if(a<.0062)sun=uSunVis*900.*(1.-.55*pow(a/.0062,2.));sun+=uSunVis*.9*exp(-a*70.)*.6;
if(uNight>.01){vec3 q=d*vec3(1.);vec2 sp=vec2(atan(q.z,q.x)*180.,asin(q.y)*230.);ivec2 id=ivec2(floor(sp));vec3 k=h3(id,3);vec2 f=fract(sp)-.2-.6*k.xy;float m=pow(k.z,26.);c+=vec3(.9,.95,1.1)*.05*m*exp(-dot(f,f)*70.)*uNight*(1.-uOv)*smoothstep(0.,.15,d.y);c+=vec3(.55,.6,.8)*.0011*uNight*(1.-uOv)*(1.+3.*pow(max(0.,1.-abs(dot(d,normalize(vec3(.5,.35,-.8))))*1.7),3.)*(.6+.5*gn(d.xz*6.,4,0)));float mt=acos(clamp(dot(d,uMoon),-1.,1.));if(mt<.0085){vec2 mp=vec2(gn(d.xz*400.,9,0),0.);c+=vec3(1.,.97,.9)*.9*uMoonK*(.8+.3*mp.x);}c+=vec3(.5,.6,.8)*.02*uMoonK*exp(-mt*18.);}
vec4 cl=vec4(0,0,0,1);if(d.y>0.){float az=atan(d.z,d.x)/6.2831853,v=sqrt(asin(clamp(d.y,0.,1.))/1.5707963);vec2 cu=vec2(az,v),ce=1./vec2(textureSize(uCl,0));cl=vec4(0);for(int i=0;i<9;i++)cl+=texture(uCl,cu+ce*vec2(float(i%3-1),float(i/3-1)));cl/=9.;}c=c*cl.a+cl.rgb;c+=sun*pow(cl.a,3.)*(1.-uOv);}
o=vec4(min(c,vec3(2000.)),1.);}`;
G.FS_CLOUD = `#include <skymap>
#include <noise>
uniform sampler3D uN3;uniform sampler2D uSky,uIrr;uniform vec3 uSkySun,uSunDir,uSunCol;uniform float uCover,uT;in vec2 vUV;out vec4 o;
const float B=1500.,H=1700.;
float dens(vec3 p,float lod){float h=(p.y-B)/H;if(h<0.||h>1.)return 0.;vec3 q=p+vec3(uT*9.,0,uT*4.);vec3 n0=textureLod(uN3,q/vec3(11500.,6000.,11500.),lod).rgb;float n=n0.b*.62+n0.r*.42,big=textureLod(uN3,q/vec3(47000.,60000.,47000.)+.3,0.).b;float cv=uCover*(.62+.9*big);float s=smoothstep(0.,.075,h)*smoothstep(.55+.55*big,.10+.42*big,h);float d=n*s-(1.-cv)*(.615+.25*h);if(d>0.){float e=1.-smoothstep(.0,.30,d);d-=.30*(1.-textureLod(uN3,q/vec3(1750.,1500.,1750.),lod).r)*e;if(lod<1.6&&d>0.)d-=.21*(1.-textureLod(uN3,q/vec3(510.,470.,510.)+.2,lod).r)*e;}return min(max(d,0.)*13.,2.2);}
void main(){float az=vUV.x*6.2831853,el=vUV.y*vUV.y*1.5707963;vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));if(uCover<.01||d.y<.006){o=vec4(0,0,0,1);return;}
float R0=6.36e6,b=d.y*R0;float t0=-b+sqrt(b*b+2.*R0*B),t1=-b+sqrt(b*b+2.*R0*(B+H));t1=min(t1,t0+26000.);float far=exp(-t0/52000.);int S=30;float dt=(t1-t0)/float(S);float T=1.;vec3 L=vec3(0);float ct=dot(d,uSunDir);float ph=mix(.0796*(1.-.36)/pow(1.36-1.2*ct,1.5),.0796*(1.-.09)/pow(1.09+.6*ct,1.5),.45);vec3 amb=texture(uIrr,vec2(0.,.98)).rgb/3.14159;
float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));for(int i=0;i<S;i++){float t=t0+(float(i)+j)*dt;vec3 p=d*t;p.y=length(vec3(p.x,p.y+R0,p.z))-R0;float q=dens(p,clamp(log2(t/16000.),0.,2.));if(q>.002){float s=0.,st=90.;vec3 l=p;for(int k=0;k<5;k++){l+=uSunDir*st;s+=dens(l,1.)*st;st*=1.7;}float e=q*.0042;float tr=exp(-e*dt);vec3 sc=uSunCol*(ph*exp(-s*.0021)+.030*exp(-s*.0005))*(1.-.65*exp(-q*3.))*2.2+amb*(.55+.75*clamp((p.y-B)/H,0.,1.));L+=T*sc*(1.-tr);T*=tr;if(T<.02)break;}}
vec3 hz=texture(uSky,skyUV(normalize(vec3(d.x,max(d.y,.02),d.z)),uSkySun)).rgb*20.;float al=1.-T;L=mix(hz*al,L,far);
float cy=smoothstep(.05,.5,fb(d.xz/(d.y+.12)*vec2(1.1,3.2)+uT*.0006,61,5,0)+.12)*smoothstep(.02,.25,d.y)*.32*min(uCover*2.5,1.);L+=T*uSunCol*cy*(.035+.2*ph);T*=1.-cy*.55;o=vec4(L,T);}`;
G.FS_BLUR = `uniform sampler2D uT;uniform vec2 uD;uniform int uM;in vec2 vUV;out vec4 o;void main(){if(uM==1){vec3 c=min(texture(uT,vUV).rgb,vec3(60.));float l=dot(c,vec3(.2126,.7152,.0722));vec2 q=vUV-.5;float w=exp(-dot(q,q)*4.);o=vec4(log2(l+1e-5)*w,w,0,1);return;}if(uM==2){vec2 e=1./vec2(textureSize(uT,0));vec3 c=vec3(0);for(int i=0;i<4;i++)c+=min(texture(uT,vUV+e*vec2(i&1?1.:-1.,i>1?1.:-1.)).rgb,vec3(400.));o=vec4(c*.25,1.);return;}float w[5]=float[](.227,.1946,.1216,.054,.0162);vec4 c=texture(uT,vUV)*w[0];for(int i=1;i<5;i++)c+=(texture(uT,vUV+uD*float(i))+texture(uT,vUV-uD*float(i)))*w[i];o=c;}`.replace('i&1?', '(i&1)==1?');
/* zvětšení podle AMD FidelityFX Super Resolution 1.0 (EASU a RCAS). Copyright (c) 2021 Advanced Micro Devices, Inc., licence MIT */
G.FS_UP = `uniform sampler2D uT;uniform vec2 uK;out vec4 o;
void tap(inout vec3 aC,inout float aW,vec2 off,vec2 dir,vec2 len,float lob,float clp,vec3 c){vec2 v=vec2(off.x*dir.x+off.y*dir.y,off.y*dir.x-off.x*dir.y)*len;float d2=min(dot(v,v),clp),wB=.4*d2-1.,wA=lob*d2-1.;wB*=wB;wA*=wA;wB=1.5625*wB-.5625;float w=wB*wA;aC+=c*w;aW+=w;}
void edge(inout vec2 dir,inout float len,float w,float a,float b,float c,float d,float e){float dc=d-c,cb=c-b,x=max(abs(dc),abs(cb)),dx=d-b;dir.x+=dx*w;x=x>0.?clamp(abs(dx)/x,0.,1.):0.;len+=x*x*w;float ec=e-c,ca=c-a,y=max(abs(ec),abs(ca)),dy=e-a;dir.y+=dy*w;y=y>0.?clamp(abs(dy)/y,0.,1.):0.;len+=y*y*w;}
#define L(q) (q.g+.5*(q.r+q.b))
void main(){vec2 pp=gl_FragCoord.xy*uK-.5,fp=floor(pp);pp-=fp;ivec2 p=ivec2(fp),mx=textureSize(uT,0)-1;
#define F(x,y) texelFetch(uT,clamp(p+ivec2(x,y),ivec2(0),mx),0).rgb
vec3 b=F(0,-1),c=F(1,-1),e=F(-1,0),f=F(0,0),g=F(1,0),h=F(2,0),i=F(-1,1),j=F(0,1),k=F(1,1),l=F(2,1),n=F(0,2),q=F(1,2);float bL=L(b),cL=L(c),eL=L(e),fL=L(f),gL=L(g),hL=L(h),iL=L(i),jL=L(j),kL=L(k),lL=L(l),nL=L(n),qL=L(q);
vec2 dir=vec2(0);float len=0.;edge(dir,len,(1.-pp.x)*(1.-pp.y),bL,eL,fL,gL,jL);edge(dir,len,pp.x*(1.-pp.y),cL,fL,gL,hL,kL);edge(dir,len,(1.-pp.x)*pp.y,fL,iL,jL,kL,nL);edge(dir,len,pp.x*pp.y,gL,jL,kL,lL,qL);
float dr=dot(dir,dir);if(dr<3.0517578e-5)dir=vec2(1,0);else dir*=inversesqrt(dr);len*=.5;len*=len;float st=dot(dir,dir)/max(abs(dir.x),abs(dir.y));vec2 l2=vec2(1.+(st-1.)*len,1.-.5*len);float lob=.5-.29*len,clp=1./lob;vec3 mn=min(min(f,g),min(j,k)),mxc=max(max(f,g),max(j,k)),aC=vec3(0);float aW=0.;
tap(aC,aW,vec2(0,-1)-pp,dir,l2,lob,clp,b);tap(aC,aW,vec2(1,-1)-pp,dir,l2,lob,clp,c);tap(aC,aW,vec2(-1,1)-pp,dir,l2,lob,clp,i);tap(aC,aW,vec2(0,1)-pp,dir,l2,lob,clp,j);tap(aC,aW,vec2(0,0)-pp,dir,l2,lob,clp,f);tap(aC,aW,vec2(-1,0)-pp,dir,l2,lob,clp,e);tap(aC,aW,vec2(1,1)-pp,dir,l2,lob,clp,k);tap(aC,aW,vec2(2,1)-pp,dir,l2,lob,clp,l);tap(aC,aW,vec2(2,0)-pp,dir,l2,lob,clp,h);tap(aC,aW,vec2(1,0)-pp,dir,l2,lob,clp,g);tap(aC,aW,vec2(1,2)-pp,dir,l2,lob,clp,q);tap(aC,aW,vec2(0,2)-pp,dir,l2,lob,clp,n);
o=vec4(min(mxc,max(mn,aC/aW)),1.);}`;
G.FS_SHARP = `#include <noise>
uniform sampler2D uT;uniform float uS,uTime;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),mx=textureSize(uT,0)-1;
#define F(x,y) texelFetch(uT,clamp(p+ivec2(x,y),ivec2(0),mx),0).rgb
vec3 b=F(0,-1),d=F(-1,0),e=F(0,0),f=F(1,0),h=F(0,1),mn=min(min(b,d),min(f,h)),mxc=max(max(b,d),max(f,h)),hn=min(mn,e)/(4.*mxc+1e-4),hx=(1.-max(mxc,e))/(4.*mn-4.-1e-4),lb=max(-hn,hx);float l=max(-.1875,min(max(lb.r,max(lb.g,lb.b)),0.))*uS;vec3 c=(l*(b+d+f+h)+e)/(4.*l+1.);c+=(h1(p,int(uTime*24.))-.5)*.016;o=vec4(c,1.);}`;
G.FS_LUM = `uniform sampler2D uT,uP;uniform float uK,uNight;in vec2 vUV;out vec4 o;void main(){vec2 a=textureLod(uT,vec2(.5),6.).rg;float l=a.x/max(a.y,1e-3),p=texelFetch(uP,ivec2(0),0).r;l=clamp(l,mix(-3.2,-10.5,uNight),4.5);o=vec4(mix(p,l,uK),0,0,1);}`;
/* ---------- závěrečný obraz ---------- */
G.FS_POST = `#include <noise>
uniform sampler2D uT,uB,uL;uniform vec2 uPx;uniform float uTime,uFade,uAA,uExpo,uNt,uGrain;uniform vec4 uFx,uFx2;uniform vec3 uLook;in vec2 vUV;out vec4 o;
vec3 agx(vec3 v){v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.22));l=dot(v,vec3(.2126,.7152,.0722));v=l+(v-l)*1.32;return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;}
vec3 S(vec2 u){return min(texture(uT,u).rgb,vec3(400.));}
void main(){vec2 uv=vUV;vec2 q=uv-.5; // uFx: x=stres, y=dvojité vidění, z=rozmazání, w=krev
if(uFx.y>0.)uv+=vec2(sin(uTime*1.7),cos(uTime*1.3))*.006*uFx.y;vec3 c;float ex=.17/exp2(texelFetch(uL,ivec2(0),0).r)*uExpo;
if(uAA>.5){vec3 M=S(uv),a=S(uv+uPx*vec2(-.5,-.5)),b=S(uv+uPx*vec2(.5,-.5)),d=S(uv+uPx*vec2(-.5,.5)),e=S(uv+uPx*vec2(.5,.5));vec3 k=vec3(.299,.587,.114);
#define LL(x) (dot(x,k)*ex/(1.+dot(x,k)*ex))
float lm=LL(M),l1=LL(a),l2=LL(b),l3=LL(d),l4=LL(e),mn=min(lm,min(min(l1,l2),min(l3,l4))),mx=max(lm,max(max(l1,l2),max(l3,l4)));vec2 dr=vec2(-((l1+l2)-(l3+l4)),(l1+l3)-(l2+l4));float rd=max((l1+l2+l3+l4)*.03,.008);dr=clamp(dr/(min(abs(dr.x),abs(dr.y))+rd),-8.,8.)*uPx;vec3 A=.5*(S(uv+dr*(1./3.-.5))+S(uv+dr*(2./3.-.5))),B=A*.5+.25*(S(uv-dr*.5)+S(uv+dr*.5));float lb=LL(B);c=mx-mn<.02?M:(lb<mn||lb>mx?A:B);}else c=S(uv);
if(uFx.y>0.)c=mix(c,S(uv+vec2(.012,.004)*uFx.y),.45*min(uFx.y,1.));float r2=dot(q,q);if(uFx.z>0.){vec3 s=c;for(int i=1;i<8;i++)s+=S(uv-q*float(i)*.012*uFx.z);c=mix(c,s/8.,clamp(uFx.z,0.,1.));}
c+=texture(uB,uv).rgb*.035;{float L0=dot(c,vec3(.2126,.7152,.0722)),L1=dot(texture(uB,uv).rgb,vec3(.2126,.7152,.0722));c*=pow(clamp((L0+1e-4)/(L1+1e-4),.45,2.2),.26);}c*=ex*uLook;if(uNt>.01){float L=dot(c,vec3(.2,.7,.1)),w=uNt*(1.-smoothstep(.08,.70,L));c=mix(c,L*vec3(.56,.72,1.08),w*.78)*mix(1.,.50,w);c=mix(c,c/(1.+.55*max(L-.6,0.)),uNt);}c*=1.-r2*.55;c=agx(c);
float st=clamp(uFx.x,0.,1.);float v=smoothstep(.16-.05*st,.62,r2*(1.+.5*st));c*=1.-v*st*(.75+.25*uFx2.x);float g=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(g),uFx2.y);
if(uFx.w>0.){float e=smoothstep(.12,.46,r2+.07*fb(uv*vec2(7.,4.),7,4,0));c=mix(c,vec3(.23,.012,.01)*(.35+g),e*uFx.w*.75);}
c+=(h1(ivec2(gl_FragCoord.xy),int(uTime*24.))-.5)*.016*uGrain;o=vec4(mix(c,vec3(0),uFade),1.);}`;
