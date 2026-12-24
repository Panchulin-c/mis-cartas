'use strict';
/* Reconoce una carta comparando su imagen con las huellas de huellas.bin. Corre aparte (Web Worker)
   y todo ocurre en el equipo: ninguna foto sale de aquí.
   Huella: la carta en 24x33 colores, normalizada (quita brillo y tono) y proyectada a D números. */
const W = 24, H = 33, F = W * H * 3, GW = 120, GH = 165, IW = 150, IH = 206; // la guía ocupa GWxGH dentro de IWxIH
let ids, D, N, mu, P, B, ready;
const load = async () => {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r; };
  const m = await (await get('huellas.json')).json();
  const [b, base] = await Promise.all([get('huellas.bin?at=' + m.at).then(r => r.arrayBuffer()), get('huellas-base.bin?v=' + m.v).then(r => r.arrayBuffer())]);
  ids = m.ids; D = m.D; N = ids.length; B = new Int8Array(b); mu = new Float32Array(base, 0, F); P = new Float32Array(base, F * 4, F * D);
  if (B.length !== N * D) throw new Error('huellas incompletas');
};
const R = Math.PI / 180, C = 40, KEEP = 300; // paso 1: todas las cartas con C números; paso 2: las KEEP mejores con todos
const poses = (rs, ss, ds) => rs.flatMap(r => ss.flatMap(s => ds.flatMap(dx => ds.map(dy => [r * R, s, dx, dy]))));
const FAST = poses([0], [.84, .92, 1, 1.09, 1.18], [-.045, 0, .045]), FINE = poses([-3, 0, 3], [.82, .88, .94, 1, 1.06, 1.13, 1.2], [-.05, -.025, 0, .025, .05]);
function project(px, list, dims) {
  const Q = new Float32Array(list.length * dims), f = new Float32Array(F);
  list.forEach(([r, s, dx, dy], v) => {
    const c = Math.cos(r), n = Math.sin(r), cx = IW / 2 + dx * GW, cy = IH / 2 + dy * GH, sum = [0, 0, 0], sq = [0, 0, 0]; let o = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++, o += 3) {
      let a = 0, b = 0, d = 0;
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const u = ((x + (i + .5) / 3) / W - .5) * GW * s, w = ((y + (j + .5) / 3) / H - .5) * GH * s;
        const X = Math.min(IW - 1, Math.max(0, cx + u * c - w * n)) | 0, Y = Math.min(IH - 1, Math.max(0, cy + u * n + w * c)) | 0, k = (Y * IW + X) * 4;
        a += px[k]; b += px[k + 1]; d += px[k + 2];
      }
      f[o] = a / 9; f[o + 1] = b / 9; f[o + 2] = d / 9;
    }
    for (let i = 0; i < F; i++) { sum[i % 3] += f[i]; sq[i % 3] += f[i] * f[i]; }
    const m = sum.map(x => x / (W * H)), sd = sq.map((x, i) => Math.sqrt(Math.max(0, x / (W * H) - m[i] * m[i])) + 8), q = Q.subarray(v * dims, v * dims + dims);
    for (let i = 0; i < F; i++) { const t = (f[i] - m[i % 3]) / sd[i % 3] - mu[i], p = i * D; for (let k = 0; k < dims; k++) q[k] += t * P[p + k]; }
    let l = 0; for (let k = 0; k < dims; k++) l += q[k] * q[k]; l = 1 / Math.sqrt(l || 1); for (let k = 0; k < dims; k++) q[k] *= l;
  });
  return Q;
}
let bestV = 0;
function score(p, norm, Q, dims) {
  let best = -1e9;
  for (let q = 0; q < Q.length; q += dims) { let s = 0; for (let k = 0; k < dims; k += 4) s += B[p + k] * Q[q + k] + B[p + k + 1] * Q[q + k + 1] + B[p + k + 2] * Q[q + k + 2] + B[p + k + 3] * Q[q + k + 3]; if (s > best) { best = s; bestV = q / dims; } }
  return best / norm;
}
const FAR = .76, far = l => l.map(([r, s, x, y]) => [r, s * FAR, x, y]), SETS = [[FAST, FINE], [far(FAST), far(FINE)]];
let nC, nD, zoom = 0; // zoom 1: la carta se ve más chica que el marco; se alterna mientras no reconozca nada
const prep = () => { if (!nC) { nC = new Float32Array(N); nD = new Float32Array(N); for (let i = 0; i < N; i++) { let l = 0; for (let k = 0; k < D; k++) { l += B[i * D + k] ** 2; if (k === C - 1) nC[i] = Math.sqrt(l) || 1; } nD[i] = Math.sqrt(l) || 1; } } };
function match(px) {
  prep();
  // un fondo liso no es una carta: sin esto se parece un poco a cualquiera
  const m = [0, 0, 0], e = [0, 0, 0]; let k = 0;
  for (let y = 26; y < IH - 26; y += 3) for (let x = 20; x < IW - 20; x += 3, k++) for (let c = 0; c < 3; c++) { let v = 0; for (const o of [0, 4, IW * 4, IW * 4 + 4]) v += px[(y * IW + x) * 4 + o + c] / 4; m[c] += v; e[c] += v * v; }
  if (m.reduce((a, x, c) => a + Math.sqrt(Math.max(0, e[c] / k - (x / k) ** 2)), 0) / 3 < 13) { track = null; return []; }
  const [fast, fine] = SETS[zoom], q1 = project(px, fast, C), s1 = new Float32Array(N); for (let i = 0; i < N; i++) s1[i] = score(i * D, nC[i], q1, C);
  const cut = s1.slice().sort()[Math.max(0, N - KEEP)], q2 = project(px, fine, D), out = [];
  for (let i = 0; i < N; i++) if (s1[i] >= cut) out.push([ids[i], score(i * D, nD[i], q2, D)]);
  out.sort((a, b) => b[1] - a[1]); score(ids.indexOf(out[0][0]) * D, 1, q2, D);
  const [a, z, dx, dy] = fine[bestV], c = Math.cos(a), n = Math.sin(a); // postura de la carta, punto de partida para seguirla
  track = { h: [GW * z * c, -GH * z * n, IW / 2 + dx * GW, GW * z * n, GH * z * c, IH / 2 + dy * GH, 0, 0], px: px.slice(), seq: [], mv: [] };
  if (out[0][1] < .62) zoom = 1 - zoom;
  return out.slice(0, 20);
}
/* ---------- brillo: normal, holo o reverse ----------
   Sigue la carta cuadro a cuadro (perspectiva completa) y mide cuánto cambian sus colores al inclinarla.
   En la holo cambia la ilustración; en la reverse, todo lo demás. Un reflejo blanco (funda, lámpara) suma lo mismo
   a rojo, verde y azul, así que se miran solo las diferencias entre colores. */
let track = null;
const SW = 48, SH = 66, SN = SW * SH, U = new Float32Array(SN), Y_ = new Float32Array(SN);
for (let i = 0; i < SN; i++) { U[i] = (i % SW + .5) / SW - .5; Y_[i] = ((i / SW | 0) + .5) / SH - .5; }
const warp = (h, u, v) => { const w = 1 / (h[6] * u + h[7] * v + 1); return [(h[0] * u + h[1] * v + h[2]) * w, (h[3] * u + h[4] * v + h[5]) * w, w]; };
function bil(px, x, y, c) {
  x = Math.min(IW - 1.001, Math.max(0, x - .5)); y = Math.min(IH - 1.001, Math.max(0, y - .5)); const a = x | 0, b = y | 0, f = x - a, g = y - b, p = (b * IW + a) * 4 + c;
  return (px[p] * (1 - f) + px[p + 4] * f) * (1 - g) + (px[p + IW * 4] * (1 - f) + px[p + IW * 4 + 4] * f) * g;
}
const lum = (px, x, y) => .3 * bil(px, x, y, 0) + .6 * bil(px, x, y, 1) + .1 * bil(px, x, y, 2);
function solve(A, n) { // Gauss con pivote; A es n x (n+1)
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    if (Math.abs(A[p][i]) < 1e-9) return null; [A[i], A[p]] = [A[p], A[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}
function corr(px, h, T, step) { let a = 0, b = 0, aa = 0, bb = 0, ab = 0, n = 0; for (let i = 0; i < SN; i += step) { const [x, y] = warp(h, U[i], Y_[i]), v = lum(px, x, y), t = T[i]; a += v; b += t; aa += v * v; bb += t * t; ab += v * t; n++; } return (ab - a * b / n) / Math.sqrt((aa - a * a / n) * (bb - b * b / n) + 1e-6); }
function align(px, h0, T) { // busca la nueva postura a partir de la anterior
  let h = h0, best = -2;
  for (const s of [1, .95, 1.05]) for (let dx = -12; dx <= 12; dx += 4) for (let dy = -12; dy <= 12; dy += 4) { const k = [h0[0] * s, h0[1] * s, h0[2] + dx, h0[3] * s, h0[4] * s, h0[5] + dy, h0[6], h0[7]], c = corr(px, k, T, 13); if (c > best) { best = c; h = k; } }
  if (best < .4) return null;
  let g = 1, b = 0;
  for (let it = 0; it < 14; it++) {
    const e = it < 5 ? 3 : it < 9 ? 2 : 1, step = it < 9 ? 3 : 1, np = it < 4 ? 6 : 8, n = np + 2, A = Array.from({ length: n }, () => new Float64Array(n + 1)), J = new Float64Array(n + 1);
    for (let i = 0; i < SN; i += step) {
      const u = U[i], v = Y_[i], [x, y, w] = warp(h, u, v), I = lum(px, x, y), gx = (lum(px, x + e, y) - lum(px, x - e, y)) / (2 * e) * g, gy = (lum(px, x, y + e) - lum(px, x, y - e)) / (2 * e) * g, d = T[i] - (g * I + b), k = Math.abs(d) < 12 ? 1 : 12 / Math.abs(d);
      J[0] = gx * u * w; J[1] = gx * v * w; J[2] = gx * w; J[3] = gy * u * w; J[4] = gy * v * w; J[5] = gy * w;
      if (np === 8) { const q = -(gx * x + gy * y) * w; J[6] = q * u; J[7] = q * v; } J[np] = I; J[np + 1] = 1; J[n] = d;
      for (let r = 0; r < n; r++) { const f = k * J[r]; for (let c = r; c <= n; c++) A[r][c] += f * J[c]; }
    }
    for (let r = 0; r < n; r++) { for (let c = 0; c < r; c++) A[r][c] = A[c][r]; A[r][r] *= 1.0001; }
    const s = solve(A, n); if (!s) return null;
    h = h.map((x, i) => x + (i < np ? s[i] : 0)); g += s[np]; b += s[np + 1];
  }
  const z = Math.hypot(h[0], h[3]) / GW; return z > .5 && z < 1.6 && corr(px, h, T, 3) > .6 ? h : null;
}
function sample(px, h) { // colores de la carta enderezada
  const o = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) for (const [a, b] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) { const [x, y] = warp(h, U[i] + a / SW, Y_[i] + b / SH); for (let c = 0; c < 3; c++) o[i * 3 + c] += bil(px, x, y, c) / 4; }
  return o;
}
const inArt = i => Math.abs(U[i]) < .4 && Y_[i] > -.34 && Y_[i] < -.06, inBody = i => Math.abs(U[i]) < .42 && Y_[i] > .06 && Y_[i] < .43;
function shine(px, can, hi, list, pairs) {
  if (can.includes('s')) can += 'lg'; // el sello ayuda a saber cuál Staff es
  const t = track; if (!t) return null;
  if (!t.ref) { t.ref = sample(t.px, t.h); t.T = new Float32Array(SN); for (let i = 0; i < SN; i++) t.T[i] = .3 * t.ref[i * 3] + .6 * t.ref[i * 3 + 1] + .1 * t.ref[i * 3 + 2]; t.seq.push(t.ref); t.mv.push(t.h); }
  const h = align(px, t.h, t.T); if (!h) return null;
  t.h = h; (t.seals ||= [seal(t.px, t.mv[0], can)]).push(seal(px, h, can)); const s = sample(px, h);
  for (let c = 0; c < 3; c++) { // iguala brillo y tono general con el primer cuadro
    let g = 1, b = 0; for (let it = 0; it < 4; it++) { let w = 0, x = 0, y = 0, xx = 0, xy = 0; for (let i = c; i < SN * 3; i += 3) { const d = Math.abs(t.ref[i] - g * s[i] - b), k = it && d > 8 ? 8 / d : 1; w += k; x += k * s[i]; y += k * t.ref[i]; xx += k * s[i] * s[i]; xy += k * s[i] * t.ref[i]; } g = (xy - x * y / w) / (xx - x * x / w + 1e-6); b = (y - g * x) / w; }
    for (let i = c; i < SN * 3; i += 3) s[i] = s[i] > 248 ? NaN : g * s[i] + b; // quemado: no dice nada del color
  }
  t.seq.push(s); t.mv.push(h); if (t.seq.length > 40) { t.seq.splice(1, 1); t.mv.splice(1, 1); }
  const m = measure(t), at = (k, q) => t.seals.map(x => x[k]).sort((a, b) => a - b)[t.seals.length * q | 0]; m.seal = { l: at('l', .5), g: at('g', .8) }; if (hi && list?.length) m.staff = staffOf(t.staff ||= {}, hi, h, list) || { n: 0, s: 0 }; // un reflejo puede tapar el regional en varios cuadros
  if (hi && can.includes('f')) { const q = t.ed ||= { n: 0, s: 0 }; q.n++; q.s += edition(hi, h); m.ed = { n: q.n, s: q.s / q.n }; }
  if (hi && pairs?.length) { // sello Prerelease: promedio de los cuadros en que calzó bien
    for (const b of pairs) { const k = stamped(hi, h, b), q = (t.pre ||= {})[b.id] ||= { n: 0, s: 0, r: 0 }; if (k.r > .25) { q.n++; q.s += k.s; q.r += k.r; } }
    const q = Object.entries(t.pre).filter(x => x[1].n).sort((a, b) => b[1].r / b[1].n - a[1].r / a[1].n)[0]; m.pre = q ? { id: q[0], n: q[1].n, s: q[1].s / q[1].n } : { n: 0, s: 0 };
  }
  return m;
}
/* ---------- marca STAFF ----------
   La palabra es chica y a veces dorada sobre un dibujo recargado. Como ya se sabe qué carta es, se resta su dibujo original
   (fondos/<id>.bin: zona, x, y, margen y un recorte de 64x50 en luz y azul) y se busca STAFF en su lugar, promediando varios cuadros. */
const ZW = 64, ZH = 50, ZP = 12, ZONES = [[10, 136], [170, 136], [6, 40], [10, 124]], TW = 34, TH = 14, STAFF = .42;
const TS = Float32Array.from(atob('EQ8QFRcXGBkbHSMdGRkgHR4eGxwhIiQkIRwaGRcXFRMSExQSFh8gHh4kJiYsJCIiJSQlJBwhJigrJyghHB0eHRsXExMVEgTv6AYV/PT4/Pj8GyD5+xwmJxT7/Pb9EwLq6+jwChEUE/fDtbLG99C2s7W2xQwKvbb7Jivxtrq8xPzZra+0zP0VExPdsNgD/w8PCMK8+xMh8Lyy3CYq9K/WDA8b17DQ+wQSFhQX6a/PHCEiKBvJwxYsJ9y7v8QWLPKy7CwqJNWr9iAZFxcVFwrCqNcTICIZy78WLBnC0+S0/S7sssTd6QfYo7jQ5gkWFBIRBsSr4hcoHMvDDS/+t+UGtuIq8ba/wckJ1KWyuM0DExUWFBoHu7UHJR3Hwgsr5rTG2bPOI/W65RwYI9ep4BMSFxQVFwT/CM6x9ycZysIPI9G42Nu5vh/vt+8qJCPar/0cGhsbFxjhwbyzyREjFsu+FxO7ySEq5K4B9bbtKyYk3q38IB4aHBsVBOPM3gEeJRft4B8S2/ErMw7gAgjjAyglJPTdAiUhHBwfFhQYGBkeHBwfKCknIycsLCwpKCgsKywnJiYmISEfICAgHxQVGB8eHB8iIyYmJyUnKikqKyknKyklHyQeHSEeGRocHR0='), c => c.charCodeAt(0) << 24 >> 24); { const m = TS.reduce((a, x) => a + x, 0) / TS.length, d = Math.sqrt(TS.reduce((a, x) => a + (x - m) ** 2, 0) / TS.length); for (let i = 0; i < TS.length; i++) TS[i] = (TS[i] - m) / d; }
const bgs = new Map();
const bg = id => { if (!bgs.has(id)) bgs.set(id, fetch(`fondos/${id}.bin`).then(async r => { if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()); return { id, z: ZONES[b[0]], at: b.subarray(1, 4), m: b[0] === 1 ? [0, 50] : [14, ZW], a: Float32Array.from(b.subarray(4)) }; }).catch(() => { bgs.delete(id); return null; })); return bgs.get(id); };
function soft(a) { // quita el fondo suave: resta el promedio de 15x15 alrededor
  const t = new Float32Array(a.length), o = new Float32Array(a.length), cl = (v, m) => v < 0 ? 0 : v > m ? m : v;
  for (let y = 0; y < ZH; y++) for (let x = 0; x < ZW; x++) { let s = 0; for (let i = -7; i <= 7; i++) s += a[y * ZW + cl(x + i, ZW - 1)]; t[y * ZW + x] = s / 15; }
  for (let y = 0; y < ZH; y++) for (let x = 0; x < ZW; x++) { let s = 0; for (let i = -7; i <= 7; i++) s += t[cl(y + i, ZH - 1) * ZW + x]; o[y * ZW + x] = a[y * ZW + x] - s / 15; }
  return o;
}
function rest(hi, h, b, from) { // resta el dibujo original a la foto (hi: 300x412): [parecido, lo que sobra en luz, en azul]
  const w = ZW + 2 * ZP, hh = ZH + 2 * ZP, G = new Float32Array(w * hh * 2);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let [X, Y] = warp(h, (b.z[0] - ZP + x + .5) / 240 - .5, (b.z[1] - ZP + y + .5) / 330 - .5);
    X = Math.min(298.9, Math.max(0, X * 2 - .5)); Y = Math.min(410.9, Math.max(0, Y * 2 - .5)); const i = X | 0, j = Y | 0, f = X - i, g = Y - j, p = (j * 300 + i) * 4, c = [0, 0, 0];
    for (let k = 0; k < 3; k++) c[k] = (hi[p + k] * (1 - f) + hi[p + 4 + k] * f) * (1 - g) + (hi[p + 1200 + k] * (1 - f) + hi[p + 1204 + k] * f) * g;
    G[(y * w + x) * 2] = .3 * c[0] + .6 * c[1] + .1 * c[2]; G[(y * w + x) * 2 + 1] = c[2];
  }
  const at = (x, y, s, dx, dy, c, q) => { const X0 = (x + .5 - ZW / 2) * s, Y0 = (y + .5 - ZH / 2) * s, X = Math.min(w - 1.01, Math.max(0, X0 - Y0 * q + ZW / 2 - .5 + ZP + dx)), Y = Math.min(hh - 1.01, Math.max(0, Y0 + X0 * q + ZH / 2 - .5 + ZP + dy)), i = X | 0, j = Y | 0, f = X - i, g = Y - j, p = (j * w + i) * 2 + c; return (G[p] * (1 - f) + G[p + 2] * f) * (1 - g) + (G[p + w * 2] * (1 - f) + G[p + w * 2 + 2] * f) * g; };
  let best = [-9, 1, 0, 0, 0]; // calza solo con la ilustración: en las reverse cambia el resto
  const go = (s, dx, dy, st, q) => { let tot = 0; for (const c of [0, 1]) { let a = 0, d = 0, aa = 0, dd = 0, ad = 0, n = 0; for (let y = 0; y < 32; y += st) for (let x = b.m[0]; x < b.m[1]; x += st) { const u = at(x, y, s, dx, dy, c, q), v = b.a[(y * ZW + x) * 2 + c]; a += u; d += v; aa += u * u; dd += v * v; ad += u * v; n++; } tot += (ad - a * d / n) / Math.sqrt((aa - a * a / n) * (dd - d * d / n) + 1) / 2; }
    const r = tot - .008 * Math.hypot(dx, dy) - Math.abs(s - 1); if (r > best[0]) best = [r, s, dx, dy, q]; }; // en un dibujo liso, prefiere no moverse
  if (from) best = from; // el corrimiento es el mismo mientras se sigue la carta: solo se afina
  else for (const q of [-.04, 0, .04]) for (const s of [.95, 1, 1.05]) for (let dx = -10; dx <= 10; dx += 2) for (let dy = -10; dy <= 10; dy += 2) go(s, dx, dy, 3, q);
  for (const e of from ? [.4] : [1, .5, .3]) { const [, s, x, y, q] = best; best[0] = -9; for (const er of [-.03 * e, 0, .03 * e]) for (const es of [-.02 * e, 0, .02 * e]) for (const ex of [-e, 0, e]) for (const ey of [-e, 0, e]) go(s + es, x + ex, y + ey, 2, q + er); }
  const [r, s, dx, dy, q] = best, out = [r]; out.p = best;
  for (const c of [0, 1]) {
    const n = ZW * ZH, u = new Float32Array(n), e = new Float32Array(n); let g = 1, o = 0, lim = 1e9;
    for (let y = 0; y < ZH; y++) for (let x = 0; x < ZW; x++) u[y * ZW + x] = at(x, y, s, dx, dy, c, q);
    for (let it = 0; it < 6; it++) {
      let W = 0, X = 0, Y = 0, XX = 0, XY = 0; for (let i = 0; i < n; i++) { const x = b.a[i * 2 + c], d = Math.abs(u[i] - g * x - o), k = !it || d < lim ? 1 : lim / d; W += k; X += k * x; Y += k * u[i]; XX += k * x * x; XY += k * x * u[i]; }
      g = (XY - X * Y / W) / (XX - X * X / W + 1); o = (Y - g * X) / W; for (let i = 0; i < n; i++) e[i] = u[i] - g * b.a[i * 2 + c] - o;
      lim = Float32Array.from(e, Math.abs).sort()[n >> 1] * 1.5 + 1;
    }
    out.push(soft(e.map(x => x / Math.max(.3, g))));
  }
  return out;
}
const INKS = [[150, 55], [35, 32], [205, 160], [215, 120]]; // dorada, negra, plateada y dorada clara: luz y azul
const N1 = TW * TH, dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const drop = (v, Q) => { for (const q of Q) { const k = dot(v, q); for (let i = 0; i < v.length; i++) v[i] -= k * q[i]; } return v; };
const cut_ = (a, x, y) => { const o = new Float32Array(N1); for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) o[j * TW + i] = a[(y + j) * ZW + x + i]; return o; };
function marks(b) { // cómo se vería STAFF impreso sobre este dibujo, en cada lugar y tinta posibles
  if (b.k) return b.k; b.k = []; const lo = Math.min(...TS), hi = Math.max(...TS) - .35, [x0, y0, t] = b.at, u = [0, 1].map(c => Float32Array.from({ length: ZW * ZH }, (_, i) => b.a[i * 2 + c]));
  // lo que el propio dibujo deja al restarlo si la foto está algo desenfocada o corrida: no cuenta como palabra
  const noise = u.map(a => { const g = soft(a), at = (x, y) => a[Math.min(ZH - 1, Math.max(0, y)) * ZW + Math.min(ZW - 1, Math.max(0, x))], f = k => Float32Array.from(a, (_, i) => k(i % ZW, i / ZW | 0)); return [f(() => 1), g, f((x, y) => at(x + 1, y) - at(x - 1, y)), f((x, y) => at(x, y + 1) - at(x, y - 1)), f((x, y) => at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1) - 4 * at(x, y)), f((x, y) => at(x + 2, y) + at(x - 2, y) + at(x, y + 2) + at(x, y - 2) - 4 * at(x, y))]; });
  for (let y = Math.max(0, y0 - t); y <= Math.min(ZH - TH, y0 + t); y++) for (let x = Math.max(0, x0 - t); x <= Math.min(ZW - TW, x0 + t); x++) {
    const Q = noise.map(l => { const o = []; for (const a of l) { const v = cut_(a, x, y), n0 = Math.sqrt(dot(v, v)); drop(v, o); const n = Math.sqrt(dot(v, v)); if (n > .02 * n0 + 1e-3) o.push(v.map(z => z / n)); } return o; }), T = [];
    for (const ink of INKS) {
      const h = [0, 1].map(c => { const d = new Float32Array(ZW * ZH); for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const p = (y + j) * ZW + x + i; d[p] = Math.min(1, Math.max(0, (hi - TS[j * TW + i]) / (hi - lo))) * (ink[c] - u[c][p]); } return drop(cut_(soft(d), x, y), Q[c]); }), e = dot(h[0], h[0]) + dot(h[1], h[1]);
      if (e / N1 > 60) T.push([h, Math.sqrt(e)]); // si la tinta casi no contrasta, no sirve para decidir
    }
    b.k.push({ x, y, Q, T });
  }
  return b.k;
}
function word(a, b) { // mayor parecido entre lo que sobra y la palabra impresa ahí
  let best = 0;
  for (const { x, y, Q, T } of marks(b)) { const r = [0, 1].map(c => drop(cut_(a[c], x, y), Q[c])), n = Math.sqrt(dot(r[0], r[0]) + dot(r[1], r[1]) + 18 * N1); for (const [h, e] of T) best = Math.max(best, (dot(r[0], h[0]) + dot(r[1], h[1])) / (e * n)); }
  return best;
}
function staffOf(sum, hi, h, list) { // suma este cuadro y devuelve { s: parecido, n: cuadros útiles, id } de la carta que mejor calza
  let best = null;
  for (const b of list) {
    let t = sum[b.id]; const r = rest(hi, h, b, t?.k > 1 && t.p[0] > .4 ? t.p : 0); t = sum[b.id] ||= { k: 0, n: 0, r: 0, a: [new Float32Array(ZW * ZH), new Float32Array(ZW * ZH)] };
    t.k++; if (!t.p || r[0] > t.p[0]) t.p = r.p;
    if (r[0] > .3) { t.n++; t.r += r[0]; for (const c of [0, 1]) for (let i = 0; i < ZW * ZH; i++) t.a[c][i] += r[c + 1][i]; }
    if (t.n && (!best || t.r / t.n > best.r)) best = { id: b.id, n: t.n, r: t.r / t.n, t, b };
  }
  return best && { id: best.id, n: best.n, r: best.r, s: word(best.t.a.map(a => a.map(x => x / best.n)), best.b) };
}
/* ---------- sello Prerelease en cartas antiguas ----------
   Cambia en cada época, así que no hay una plantilla: fondos/<id>.p.bin trae la esquina del dibujo sin sello y con sello
   (80x50 sobre una carta de 160x220, luz y azul) y se mira a cuál de las dos se parece más la foto. */
const PW = 80, PH = 50, PM = 8, PRE = { si: .055, no: 0 }, prs = new Map(); // medido con fotos simuladas de otras copias
function high(a, w, h) { // resta el promedio de 9x9: deja solo el detalle
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -4; i <= 4; i++) s += a[y * w + Math.min(w - 1, Math.max(0, x + i))]; t[y * w + x] = s / 9; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -4; i <= 4; i++) s += t[Math.min(h - 1, Math.max(0, y + i)) * w + x]; o[y * w + x] = a[y * w + x] - s / 9; }
  return o;
}
const pr = id => { if (!prs.has(id)) prs.set(id, fetch(`fondos/${id}.p.bin`).then(async r => {
  if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()), n = PW * PH, blur = a => { const o = new Float32Array(n); for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += a[(y + j) * PW + x + i]; o[y * PW + x] = s / 9; } return o; };
  const v = [0, 1].map(k => [0, 1].map(c => high(blur(Float32Array.from({ length: n }, (_, i) => b[(k * n + i) * 2 + c])), PW, PH)));
  let w = Float32Array.from({ length: n }, (_, i) => (v[0][0][i] - v[1][0][i]) ** 2 + (v[0][1][i] - v[1][1][i]) ** 2); for (let i = 0; i < n; i++) { const y = i / PW | 0, x = i % PW; if (y < 14 || y > 37 || x < 5 || x > 76) w[i] = 0; } w = blur(blur(w)); // donde difieren
  return { id, v, w };
}).catch(() => null)); return prs.get(id); };
function stamped(hi, h, b) { // más que cero: se parece a la que tiene sello
  const w = PW + 2 * PM, hh = PH + 2 * PM, G = [new Float32Array(w * hh), new Float32Array(w * hh)];
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let [X, Y] = warp(h, (72 - PM + x + .5) / 160 - .5, (72 - PM + y + .5) / 220 - .5); X = Math.min(298.9, Math.max(0, X * 2 - .5)); Y = Math.min(410.9, Math.max(0, Y * 2 - .5));
    const i = X | 0, j = Y | 0, f = X - i, g = Y - j, p = (j * 300 + i) * 4, c = [0, 1, 2].map(k => (hi[p + k] * (1 - f) + hi[p + 4 + k] * f) * (1 - g) + (hi[p + 1200 + k] * (1 - f) + hi[p + 1204 + k] * f) * g);
    G[0][y * w + x] = .3 * c[0] + .6 * c[1] + .1 * c[2]; G[1][y * w + x] = c[2];
  }
  const g = G.map(a => high(a, w, hh)), nc = (T, W, s, dx, dy, st) => { // parecido entre la foto corrida y T, con pesos W
    let A = 0, B = 0, AB = 0;
    for (let y = 1; y < PH - 1; y += st) for (let x = 1; x < PW - 1; x += st) {
      const q = W ? W[y * PW + x] : 1; if (!q) continue; const X = Math.min(w - 1.01, Math.max(0, (x - PW / 2) * s + PW / 2 + PM + dx)), Y = Math.min(hh - 1.01, Math.max(0, (y - PH / 2) * s + PH / 2 + PM + dy)), i = X | 0, j = Y | 0, f = X - i, e = Y - j, k = j * w + i;
      for (const c of [0, 1]) { const a = g[c], u = (a[k] * (1 - f) + a[k + 1] * f) * (1 - e) + (a[k + w] * (1 - f) + a[k + w + 1] * f) * e, v = T[c][y * PW + x]; A += q * u * u; B += q * v * v; AB += q * u * v; }
    }
    return AB / Math.sqrt(A * B + 1e-3);
  };
  const r = b.v.map(T => { // cada versión con su mejor calce
    let m = [-2, 1, 0, 0]; const go = (s, dx, dy, st) => { const c = nc(T, null, s, dx, dy, st) - .003 * Math.hypot(dx, dy); if (c > m[0]) m = [c, s, dx, dy]; };
    for (const s of [.96, 1, 1.04]) for (let dx = -6; dx <= 6; dx += 1.5) for (let dy = -6; dy <= 6; dy += 1.5) go(s, dx, dy, 3);
    for (const e of [.8, .4]) { const [, s, x, y] = m; m = [-2, s, x, y]; for (const es of [-.02, 0, .02]) for (const ex of [-e, 0, e]) for (const ey of [-e, 0, e]) go(s + es * e, x + ex, y + ey, 2); }
    return m;
  }), k = r[0][0] > r[1][0] ? r[0] : r[1];
  return { r: k[0], s: Math.max(...r.map(m => nc(b.v[1], b.w, m[1], m[2], m[3], 1))) - Math.max(...r.map(m => nc(b.v[0], b.w, m[1], m[2], m[3], 1))) };
}
/* ---------- 1ª edición ----------
   El mismo sello negro en todas (1999 a 2002): bajo la ilustración a la izquierda en los Pokémon, abajo en los entrenadores. */
const EW = 18, EH = 13, FIRST = { si: .62, no: .57 }, ED = Float32Array.from(atob('S0xNTEpKTUw0JCI0NiocEAP3S0xOTU5OFSYYr8km8wssHREITU5PVFBb9c5HzPAqsxMtGiIZUFFSMef0Kbcg5fX6xhfGuQYsUVJN1bXJ7vfw9Ovm/9HSvOQ9UlRVJcm81wWwnZ2o6sq51C1HVEY0UCrR2ZuT6vOLh9X4+/vkWCHJ5/j+vIGRCiaQgqL4uomqVRquo6fZoIaD7R6PhYvlwpa3T0YtFAQGm4iE7xuOho3xEx44T01NT1Q8s4eL+CmViJ0lYllXTktHRkdOBI6Y9hKxiuVRVVNTT05LSktNSwCvnpus6UZZVVZU'), c => c.charCodeAt(0) << 24 >> 24), EN = Math.sqrt(ED.reduce((a, x) => a + x * x, 0));
function edition(hi, h) {
  let best = -1;
  for (const [x0, y0, w, hh] of [[3, 167, 32, 29], [31, 283, 32, 25]]) for (const k of [.94, 1, 1.06]) {
    const G = new Float32Array(w * hh), cx = x0 + w / 2, cy = y0 + hh / 2;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      let [X, Y] = warp(h, (cx + (x + .5 - w / 2) * k) / 240 - .5, (cy + (y + .5 - hh / 2) * k) / 330 - .5); X = Math.min(298.9, Math.max(0, X * 2 - .5)); Y = Math.min(410.9, Math.max(0, Y * 2 - .5));
      const i = X | 0, j = Y | 0, f = X - i, g = Y - j, p = (j * 300 + i) * 4, c = q => .3 * hi[q] + .6 * hi[q + 1] + .1 * hi[q + 2]; G[y * w + x] = (c(p) * (1 - f) + c(p + 4) * f) * (1 - g) + (c(p + 1200) * (1 - f) + c(p + 1204) * f) * g;
    }
    for (let y = 0; y + EH <= hh; y++) for (let x = 0; x + EW <= w; x++) {
      let a = 0, aa = 0, ab = 0; for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) { const v = G[(y + j) * w + x + i]; a += v; aa += v * v; ab += v * ED[j * EW + i]; }
      const s = ab / (EN * Math.sqrt(aa - a * a / (EW * EH) + 15 * EW * EH)); if (s > best) best = s;
    }
  }
  return best;
}
function measure(t) {
  const n = t.seq.length, art = [], body = [], d = [0, 0];
  let m = 0; for (let i = 0; i < SN; i++) m += t.T[i] / SN;
  for (let i = 0; i < SN; i++) {
    const L = inArt(i) ? art : inBody(i) ? body : 0; if (!L) continue;
    let v = 0;
    for (const c of [0, 2]) {
      let a = 0, aa = 0, k = 0; for (const s of t.seq) { const x = s[i * 3 + c] - s[i * 3 + 1]; if (x === x) { a += x; aa += x * x; k++; } }
      if (k < 4) { v = NaN; break; } v += Math.max(0, aa / k - (a / k) ** 2);
      const f = j => t.ref[j * 3 + c] - t.ref[j * 3 + 1], gx = (f(i + 1) - f(i - 1)) / 2, gy = (f(i + SW) - f(i - SW)) / 2; v -= .06 * (gx * gx + gy * gy); // lo que explica un pequeño desajuste
    }
    if (v === v) L.push(Math.sqrt(Math.max(0, v)));
  }
  const q = L => L.length < 60 ? 0 : L.sort((a, b) => a - b)[L.length * .6 | 0] / m * 100;
  const f = t.mv.map(h => [h[6], h[7], Math.log(Math.hypot(h[0], h[3]) / Math.hypot(h[1], h[4]))]), sp = k => { const a = f.map(x => x[k]).sort((x, y) => x - y); return a[a.length * .9 | 0] - a[a.length * .1 | 0]; };
  return { n, art: q(art), body: q(body), tilt: sp(0) + sp(1) + sp(2) };
}
/* ---------- sellos de liga ----------
   Siempre el mismo dibujo, en el borde derecho o izquierdo (al pie de la ilustración, o abajo en las energías): se buscan con plantillas de colores. */
const SEALED = { l: .5, g: .63 }; // medido con fotos simuladas
const STAMPS = [[24, 18, '+/LoBfXvCvvvB/nyCgcCBQD8AQL1CQYAB///BgH+BgL0DAX4Awf5/QTz/fz1A/j1DgkCEAwMDQkJJBcUGhUGFBH3JhvpKiLpAvLzCPf4A/nyCgL6CAcCCAUECwEHCwH0CQH6Bfv1BPv5Awf6CAb6Awb5Avz3+/fyDA0AFBAJDwgHIhEKExEFFRT7JhzrKiHp/fn3AP/7/Pn0AgH2DAH8CQH8CwHzCfzv/Pvy//71/wT3/v3w/gDu9/33/vv39O7tCfsADgYJDgQIIxYMFBQFExQAJh3tJyLp/vr6AQD9DAD+Avv9B/vvFATqEQHzCvnt/fnqBQDy+AHy+P7z+PTr8fLr8PDo8Ov0Bv4ACgUCDwoIJBgLGRMKFRH+Ih7xKiLw8e3o7Ovo7uvl7uvm7efn7OXf7+fk7+rn8ejn8unn6OXm4+Hg5uHg5+Ph6OPm6eLl7ebn7Onr7Ojs7u3u7+3r7ObmAf/tIB/97Ovr6unq6urq6urp6ero6ejnBAUDFxkZD/j5E+zsEe3tEuzsEOvrEOvrEuvsEezuFeztFeztFezuFe3uFOzsF+3u/+vo9vvnsLCxsK+ww8LC/v0ACAQC7e7tMjMyOTg3NRwbKsPHMr7CMb7CMb7CMb7CMb7DMb7DMr7DM77CMb7BMr7BL77DLb7BKOLk6+nis7GzxMXGFxkYMhkXL+TnLu3vNA0LL9ziNQICL/X1Mbq9M7i9M7i9NLe9NLi9NLm9Mri9M7q8M7m9Mri9Mbu+Lr7CK97h6unhysvLMTAwMicmMOjqMsnJL7zAMru+Mbu+LrrBK9PULdzaM7m9M7m9NLi9M7i+L8vPM/P2NAQGL+nuMru/Mbu+Lr7CK97i6ejj2NjXNS4rJ9PUHufkDe3sE+bmGdrdEdjaB9jYIfLxNRkULMzONLi9Mbq9Mb7CNAkKOjw7PTw6ODU0MgUEL77DLb7CKt3g6unhxcDCKezsJNrYBvr7NDM08fDy4+Lh+Pj3CAoJLCwtPD08OigkL7zAMM/RNQEBOjY0PT0+PT49PTo6OTQyLdbWL77CK93f6ungzsrIIdja/t/e7eXl//n76urqMTEyPT09Pj4+PT4+PT49NickLru+Mrq9LNHVOzc0PT0+PT09OTo5OSopKcDGL77CKt7f6eng8PHy/vDzAf39Hx8fFBMTISIjPDw8Pj4+Pj4+Pj4+Pj4+PDc3MgYFMefmK9PXOCMfPDw8Ozo5Ojg4OAoHL7zALb3BK97f6unf5+rpCQkJNjU2Ojo6Pj4+Pj4+Pj4+Pj4/Pj4+Pj4+Pj4+PT4+PD09PDs8PDc3ODIxOzo6NCUkNfPzL73CM7m+Lr7CLN7f6+nftLSz3N3dGhoaODg4PDw9Pj4+Pj4+Pj4+PT09OTk5ODg4PDw8Pj4+Pj4+Pj4+PT4+PT09NSEgLb3AMrm9Mbu+Lb3CK97f6ungr6+vsK+vu728/v7+NDQ0Nzc3Ojo6ODg4IiIi3Nzc1dXVFxcXPDw8Pj4+Pj4+Pj4+Pj4+Ozk2MO7tNL3DLsTKLcTILN7g6unfr6+vr6+vra2ssLCwvLy8yMnJzc7OwcHCsrKyrq2urayuuru6IyMjPj4+Pj4+Pj4+Pj4+PT09NSwqMMvQL/XzLwcHKeDi6urir6+vrq6urKysrayrraysraysraysraysraysraytrayssbGxLS8vPj4+Pj4+Pj4+Pj09PT08Ozo5MObqLgMFLPf3KuDi6uri', 'l'], // Prize Pack (Play! Pokémon)
  [22, 22, 'Av727eDdG/DwI+rnJOjkJunjJenjJunkKeniKurjK+rkLuvlK+rmLenlLuvlLenjLOvlJfHv8+Th8/TlAPjtGRIHA/z09+HeIM7MLbiwKLWvMreuNbavN7WwObSvNbiwOLiwObevObiwPbexQbiwObmvOLuwK8G+C+rq6uPi/gDuGxkLA/Tw+ODfJcjHMbSrOLKoN7OqOLWsMrWwLLqzMMK/NMS+NL+3NLqzObavPLWrQLerPbitN8K5COjl6+Pe/PjvHBYKAffs+ODfJcbDNbOqNrKpN7WuLbu0Jd3XD+Pk/OHg+N/eCeLeJuXfLce9N7uwO7WtO7esOMO5COrm5+Hb+PHkGhULC/ru+eHfJ8rHN7SsO7OsMLm0I+bk59PT9/L3LzM0OTk8EQ0N3tDQHerjKsa9PbmuQLitN8S8B+rk5eLZ9fDfGg8I/vLq+eDhJMnGNbavL7ayJ+Lc4NDSGhgYSk1NTFBRTVBQTU9POTg62cnKHuLdLsC0OLmvMsG9Curp6eHb+vLqFhAG+/Xv9+XkIOXdIN3XF+Tl/ufq29zeSUpLTU5PTk9QTk9RUE9QS01OCQwK6tjVHOrmJ+TaK+DgBfDz5+Pc+PPgFhAG9/nt8Ono7uHkx7vAs6+wrquwBAcJNzg5Tk5OT09RT1BQTk9QOzxAKSwstrK2ta6xv7a339HS9uzv5eHZ9vPlFxAJ+vnu6Ofntbm+q6yzrbG5rbK3/wECHBweSEhITU5PTk5PSUpMHh8gIyYqsrS5rrO5q66yr7K25+Xp6ePe8ufeGA4G+/vy6+rq7OzyAAUFExYa4ufoy8zOJSYlAgIFMDAxOzs+BQUIHx8c5+jrwsfMEhYdBgQK6uzt8u/16OPf+PHfFwsNAAH08O7uPTxARkhJSElLKS4vubq86ertJScmDw0MAgIGIyUoBgQItLe5BAkPSEpLRUpIQEJDBQAE5+Le8e3hGQkN+vns8+/uTE9PTlBQTk9QSktNCw8Qt7m8ur2+4+fn6evww8fKr7K44+frRUVHTlBQT1BQT1FQBwUJ497Z7N7fEQYL/Pbu8+7tTE9PTlBRTlBRTU9QSEtLLCst4+Pjw8PHvL7Dz9DVDQ8RRUhITU5PTlBQT1BQT1BQCQUG4dvX49jXFQoM+/Pr8u/uTE5PTk9QTE5QTE9QTE5PS01OSEpKPj8/Nzo9RklLTE1OTE5PTE9PTU9QTk9QTE9PCQUK4t3Y4trYFggJ+PHp8u7wKywwCAUIHhodCwwNGBobDAsOJiYnCAsMExMSGRkZIiIhJScpCAoLHR8eExQRJyglBQMH4OLX5OrUFgsM9vDk8+vuExUU6Orq/wAC6ert8/X22NjbCAkL09XX9ff82tnazs7S9/b65ebq+fr83t7i5ufqBwMJ4d/Z4ufUFg0M9u/l9OvwJScqQEBAOz9DAQEGGRkaNjo7FRYXMjM2EhYYBwkKICAkJSYnGh4fJikqCwoNGhscCAQJ5N/Z4OjUFw4L++7n8+zt8PDzDg8QGRkevL3A+fn7HR8fwcTFFRUT0tTTxMXJBgkN5ubo5+joAQYIvr/B/Pz+BgEI4d3c4OnUFg4I+e3p6+roGxweFhgaKisrGBocICIlKCgqKywtKSgqISElGRwdLzAxGh4gGh0fMTM0GBgdGx0e7uru5ODg4ufcFQ8KAejj8uLl7Ojn7u3u7unr6+np7Ons6+np7err7Orr7Ovs7urr7e3q6+vq6urp6urr6u3t5efn4uHe4ujd2+DcFQ4H++ji+ejk8ejk9ufm8+vl8Onj9uvl+PHt+PLq+O3p+Orm8+3l9e7h8+7l8ezj7+zi8Oji6+ff5eLd4NzY5eXkGhENGBMPGRQQFxQQFxYQHBgOFRcRFRQVIhsUIBYVIBURGBQPExAJDAoJDQwICwoJEwwKFgwLFwoNFwj7EggCGg4MCQD9', 'l'], // Pokémon League
  // campeonatos regionales: 2011 a 2022, 2023 a 2024, época Diamante y Perla, y desde 2025
  [25, 23, 'gICAgICAgICAgICAgICA3ODa3NbYgICAgICA2d/j5ePlzdbZ/wUM8fX92t3Z2+Hc0dLRgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA5uTdCgLfHhLa+Pfs5ujqAgHuBgLtBgEF8vf4Cw4QEwPrGxHv+vL2+vP2/fDs697l39PegICAgICAgICAgICAgICAgICAgICA1N3d+O7nUDLQOh67HwniA/vpKhbBOinPCPjKFgnX9+u+Rim6QCjOCALqCvXSIAnLIRDz3djdgICAgICAgICAgICAgICAgICAgICA6dve2ePmEAG+Lxm+CPjMGAHFOBK+KA++JQjEJBHWB/DINiDQIwTAHADEKwu8QSmyJRPm08/JgICAgICAgICAgICAgICAgICAgICA5+3mzsPG9+vOHQzY+ua8KBLRDPLPDurREOvQEPDqFOvX+dnP/9/JEfDUF/O+PiDNB/bf1szR5/DogICAgICAgICAgICAgICA5eLe+e/VOwjeKQDj/eTPDOviF/XVC+zYG/DUDuLOEerUF+XEG+/UGPDXIPLWB+TaD+fQKPfgKv3m6+Lh8+vjgICAgICAgICAgICA5tzTRQfiSPOoGurG+urfAe/jDPzzLBsUGQz959bH/vbpFxD/Gw3/6djOAvDj9+bcFfDjIduyVPW4FfDd9uXegICAgICAgICAgICA4t/UVhHYM+WoA/TbFRIHDQj9Aezg9unY8N/R5tTJ79zG69rJ9enV49bHBv/vGw8KMyohHePLS/a3Ffvb9vDkgICAgICAgICAgICA6N/QTwzlM/C55caz1MW618fA7+neGREIBgH7AP/0LTAr/wL5Dgv++/rwC/vq28zI4dDGB9a5R/HADPvf8undgICAgICAgICAgICA2NnSBO7Y9t7K/fLw6eroRUpDPTk3PT83JSUkGh4cKS4pLSsoY2lnHBwULywnHhoTHBsTBvrxGgX16OTe8PPigICAgICAgICA+QcEJigkICAaHiAgISgmCAj/aG1iNDk4My8f8u3hGyEYOzYxICEhVlBJCwwELCcmNjQuMjMwGxwXNz8xFRYRIiAc7eXfgICAgICABwkH6OvrGR4XHyIeNC4dIRUMDfTgC/DbCurTGvHOFu7KMP3ZDu/LEe/SE/PZHQ7zFQPvHBQQGxsUQkFCCQ8BIyQj2trQgICAgICABAYEHx0i/gD4B+zdCeG2I+zARQvNXB7ecSHZbxu+exe4eha9dxjBch3PbB3bWQ7ZQPzEHua6DufK7eDagICAMC0r8OTUgICAgICAgICADgr45t3dHP3gVA3CYw/JaB3YdyPMdxq0fxuxfRu2fBu1fRq0fxq1ehzBcR7WbhzIYgm+Uw3W6d3T9vTwGRAN7N7UgICAgICAgICAgICAgICA79rMXBfjaBXLbh7UeBq5fRiweheqfyfMfzrZfh6zfhWvfxi0fCHPahTJYhbSNA/o3tTJgICAgICAgICAgICAgICAgICAgICAgICA+OjeAurWYBradCbQbQ+5cxG2eCPIfy3hfzngdyHKehu/dhGvdBvMax7XTyDu4tjJgICAgICAgICAgICAgICAgICAgICAgICAgICA9u/l6OPRMQPlZCnnZyXXf0sFf1ALfED5djT1f0sOf08Hf0D0biXhWSrx6+Xa/Ovk+PjugICAgICAgICAgICAgICAgICAgICA593Wzs/S0tDN7NjTMg72Qxz3SjEQUzYRTjAOTi4OTS0PUTARSib+OBH4FAT8vcC9z9HPztHOgICAgICAgICAgICAgICAgICAgICA4+Dgz8/YMDc2/wD+9fX05+rnBAYC5OPjCQcD9Pj1AwQD+P3xFxUUBwsHFxwXTk5MgICAycjJgICAgICAgICAgICAgICAgICAgICA7Obn0tHVXGFhBgoI8vb30tnW8fj419fbBAT97ezo9Pzw6e/q+/v8+wEB+/72gICAIiQqgICAgICAgICAgICAgICAgICAgICAgICAgICA19LR09TU1NbT1NXV3dTY4NfY3uDd/PrxCQn1+vv/2tvr09ba1trZzdLU09vZgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA5+Pf8OLXEhX51trR+fHxgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA9PDt3eHTgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA', 'g'],
  [24, 22, 'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAzdb7ytfbwtPb0uDq0+LhHyUogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAt83k1c3U09bZvcPjsr3aydbf19vqv9DX7PMY3dvp3Nna2Nzbw8zK1uLc4dvggICAgICAgICAgICAgICAgICAgICAgICAvtHp3+fjOyjbRCXZCvb41trnIhXpFgbs+vP1DgP4+u/XJhHTIBb65uzwIxgE+v714ODjgICAgICAgICAgICAgICAgICAgICA197mz97gGwjkJwjXEf/oEf3kQR/bMRLfIg7gKRHuCPfcWDnbKxPfGQfgPiTWOSPe8OnV7+PYgICAgICAgICAgICAgICAgICAgICAwb/O39/SNR3oAe3gKBDiEf/l/erVBPbn/OPl9tvX583YEP7vHQv0NxjdMyPn0ce9AOvhgICAgICAgICAgICAgICAgICAzr/N4sW78dvN+e7x/97gA9/OAdbKHOvdBenWFvDbJPDXCenZB+TQ/OLW69THFvny++DQ3NXUgICAgICAgICAgICAgICA2uHkHe3UTvXBIe/O9+XZ/ujUBu7dFPnqF/3qDvflB+3ZIQDtLw/6A+fTD/HcB+vhEurMMPnDNvXUgICAgICAgICAgICAgICA4ezjMvzcLuKoH+zQKhUJJB0OEwj4gICAB/Tp/uLW/ujaAOnZHQn1COneJBwPPCoiLRMFK+q1NvDHgICAgICAgICAgICAgICAgICAMAHiMfC26tC6gICA+vLm8OzigICAgICAgICAgICAgICAgICAgICA8uLU/OnW/OTTLOzAM/bRgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAODs2gICAgICAgICARURGQkxHUk1PP0I+HRkUSUs+JSETDOfTF/3qgICAgICAgICAgICAgICAgICAgICAgICAPkpDERwVgICANzozgICAgICANTIsSEZAOzMuW1lWgICAgICAV1lcLC0kOjovTEdGgICAgICAgICAgICAgICAgICAGyQmQz05QjcuJhkRHfrkFPPmgICAgICAgICALgDmgICAgICAKAL0HwLoOy4eKiojOz42gICAgICAgICAgICAgICAgICAgICAFgkLFPjjDN/EFOnNMvPPTgrbXyHYbyPZdSTYcSTZbSbhZiflVBjdPwLPH+XGDN+9/+jZgICAgICAgICAgICAgICA//32EggG5+nfBO/PUQvFVBDKWhXUXRvWax/VciHVbiLaax/bdCLabyHUYB3WWBbWUg7OUg/TgICAgICAgICAgICAgICAgICAJQcXGAwTgICA6tDFQA3UUgvLWRbTaR3TchzPbRzOdzPmeDbvbBrTdh7Tah3UXxvZVhHUMgvZgICAgICAgICAgICAgICAgICAgICAgICAgICAgICABvXTVBbcWxfTYRnQZhrLaB3SbS/odS7maiXXaxvSYxjTWxrXTRDagICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAFv7ZVhnhaSrdfkoSgICAakIJaDz/gICAgICAby32UBrlgICAyLu0gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAEPrZFgHZgICAgICAgICAgICAgICAgICAAvLa/ujV6erYzs/Cu77CgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA+fzxy9XTCQbw/PnoDwIK6u/cAv/8/vz4Avb7FyYtgICAgICA4uDRgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA//764eXl/v736evnC/Xw7Onj+PHy+e/wB/j+CPn6+fn6gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAsLbDtLnA0dPVC/vlD/7uyb/CtbnFrK++rrTCgICAgICAgICAgICAgICAgICAgICA', 'g'],
  [28, 23, 'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA2q205b7HgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA6d/nAgEE9PH28Ozv7PDw8PTw//7/Av34CQD++PHy9dvc2a+z05uqzJynsJSPs6KjgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA9OnsFAbuDALRAfHO/fPSBvfZ7efG+u/HEAXUAvPXAvfgBPXjgICAvbC2taOisZyYwp2igICAgICA1bO5gICAgICAgICAgICAgICAgICAgICA9eXb9uzt9vDo9O7c9O7DBf/U8u7N+fHS9uvM8OrJ/fPPAPfZKCcRgICAgICAgICA7Njh1sbT0Ke7xqWlw6Skv6a0gICAgICAgICAgICAgICALikAgICA8ur0gICAD+zv/uLnDvfuDv/8HQsIGQEKIPoFCPLvAO/0GxsNPEFDgICA+Ojw38/WgICAyrbB3K65za2vvKaugICAgICAgICAgICAIiYACAr/KScxOzw/JBwfBff+B/DtCO7sCOrrB+fqCOzuBe7rAu3rCPr7Ky8rKiozLDE9Li02gICAgICA27nC37PC1q24gICAgICAgICAgICAgICAKTAzLjUyJScrKyoyNDU7HxIdDgMLDf0GDgQHEfsFEfoCDgIAEAYLGBETICUuJSYpMC4wHiYoHyUuNTI1CwILgICAgICAgICAgICAgICAgICAgICA5ujq6ery1NTc2djk4+Pl5ubs1NDV3N3h2Nnezc3Tv77Bx8vK3t3hy8rQ8fHz8vP22t3hBgwN5ObuExkfOjk418vLgICAgICAgICAgICAgICAgICAgICA0s3Ww8PK2dbZz83R4+LoqKuyw8jO4Nrm3dneu77GztLYgICAwcLJ4ePr3t/jt7i9CwIJ6OrzHCEqMjU64NPRgICAgICAgICAgICAgICAgICAgICAsbK0yc3O4erp/gL9AgID8/Dy7ObtEQsOFAwQ/Pf+//r+gICAEw8SAwED/f/+wcbD4eXh09fd/wcLKi43gICAxrazgICAgICAEQXwgICAPyw0OiwsQCclUCgqSxoiSg4WRwIKSP0GPvD8O+3zOerxNe70OvP8NvUAQvwERQoNSRQXShYZSiEmQCQhPCstKRwggICAwbu8uq+zD+PiJPHoJujmMeblMdzZMObgMNjeNOjtRwABQgQDSAIFUg4KSAH9TAoKWBkOPwD8Tw8GOPLwQ/fwNu7rQ/XzLd7dJNraMufrLOPoHOnrCuTY19DYG9neJt/bRu/2URgSQg4JZT00RhsSTzM2TzIpSiYaSCMiSRYNNwX+UCcnWS0YSSEbUSERJ+nwRyIWQRUNRx0XSxUWRhcQVBoTShQPP/r7JsrL3c7JG9zdIu3pOPHtNwH6Rw0MWCIdRv4BSAH6QfT3NOXsL9nhMMvQKb2/LtTZLd7fLNjZLdjhKN7dNfPzPPX0O+z8QPLxRPz4LtjZQAkBM+XeC9vVtK60Je/oGeHjJcnGKdjUI9LYL+PqNPD1OQAFPwgSPA0VQhkeRx4gRx8mQB0pQiMpQiEjRh4gPhgYPgkOPQoNOQEBNvb1KtziK8DPMePjG8nFBujZt7K2MfzvIfb1NPz5NxkaOiQiJiMiJSEmKS40LDU4NjQ+OztDQD9GS0BDTEREQEBDQzpFOTs+MTU6LS0yLyswJSEkHBkZKRwkPSQmLv0AJ+ryDOTpgICAB+vm3LS8gICAJB4GHSQxJyYxKy02MS45MDI8NTpBOTxCgICA68DJ86ey/6y9JwEJKSsuMDc+LzQ9LS42KCgwKScuNTI2LSgs2dHSgICAzL7EgICAgICA0Ke0upmogICAgICAExEkJyw/Lzc/KTI1LDQ3gICA6p2mEam1IqexHqm1DLG6gICALzI4LDQ7LzE6MjpBNTM3B/v7z8DBgICA1bm5wpyjgICAgICAgICAgICAgICAgICAgICAgICAHyU0KC82gICAgICA2qGj9Kux8bi79bm59qqugICAKjI8NDM8MDI2/P3/gICAgICAgICAgICAv5eX0pyfgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA/fT4+OXp4OHn8enp+9je7+fzJB8hB/3/gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICARENDLy4uMS81gICA5eHp4tzdgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAvbHO1d34gICAgICAMC40gICA6u7pgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA', 'g'],
  [27, 23, 'gICAgICAJBwSKi8XJywgPjIq8f//5/fz4ePn7/D23t7n8vD33eXm+Pj53uDg+fsA7+/64eDt6PT50tnj3+Dq+vrzgICAgICAgICAgICAgICAgICAOTIXLR8R7fnq1tvj4dbb3t3q9Pb++v38DQ/4+Pz7/AUT1+Ty8fP9AQH5ExcE/gcCCA4G+/wH3urz/v4M3d3n2trogICAgICAODkvVVRNPiALQTYdgICA/PbsNkEdSUM5BAL5/AD32tzlBgkE+fv+8/z+4Or57O709/8D9gEJBAr/AQUC/f8L3uTzgICA29jfGRESgICAgICA+vXtWFZQDgYBMjkh4+HfgICAUEUzKgUC3dbg1NHa1NDX4+Xh0tHe09LegICA0dHczdPggICAgICAgICA1Nbc0c7X1tfbz8vT+O3mKiMhAgQH+ffzVldPKS0YLzAy29negICA9uDn4M7a7uvy8/T95OXuDA4X9PX81tjkgICA4u3zgICAgICAgICAgICA/Pf38fP5397r7+3p3NrjgICAgICAAP/+WFlVMjEp4d/j8PP2gICAgICAgICAgICAgICAgICA9P4M8vT45ObtgICA6vgD8wAJgICAgICAgICAgICAgICAgICAHRwGgICAgICAgICAExISW1xOGBIGGx4BgICAgICAgICAgICAgICAgICAgICAgICAgICA6vf2gICA5/IA9gQLgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAIyMgW1tOFRH1JyIWgICAgICAgICAgICAgICAgICAgICAgICA39ja0s3S2NXY1svL3dbY39bY0M7Q3drcgICAgICAgICAgICAgICAgICAgICAgICAgICAHxD5IiASgICA3eHg6OnjztXW1M/Y2svU6tbe/d/Q/urZ+d/V19bU9/Tc+Nze+vfb8tfW+eTW28/T29DU4OPi0dTT4uDcgICAgICAgICAgICAIxD1HSAR4ePl++Th7uXYAQTp/+zfBvDg8uHV/ura4tbU0czS18vI3dXP3c/D5t3R19HR8+ra5dfQ+e3g6eHZ8+XYE/XjCfT0gICAgICAgICAgICANTYUGiIIAO7j3Nnc4t3b3czL3cLF6sLI47/Mz8bLzbS87b3C9sbM8svN6MrJyru/yr2+ycDC0MHG2cLF08PP19DS6N7d8uznU1I8gICAgICAgICAHRMJgICA6d3egICAQc3FOdfSQNTOCNTR5bm/CMzPCM7SCc7PBtPUKdnX/NHW38vL8LzH8c3L+s/P7tPHBwcLxcHKIh4XQUlJXVtXgICAgICAgICAFxcOgICAgICAgICAXNXLRsvK6bfA/8rPB8zPCsvPCM/OgICAgICAgICA29fa3LjEA7fHBsHDKwgF8O3zBPfwQzo0QDI0Xl1UgICAgICAgICAHQIKFBwCgICAgICAWefjNsbH9rTGQszR98rR78rPgICAgICAgICAgICAgICAgICAALnCBt3gKCAh0tLbMSskNCMeNjE0Xl5TgICAgICAgICAHC0IJiMUgICAEhggVAMIKNze3bzJ8MnGgICAgICAgICAgICAgICAgICAgICAgICA/r3FLAsL6OjsBAD3MkJDgICANzc7XV9XgICAgICAgICAgICAJCsgBhwL5eDeMhIV8N3l4L/SgICAgICAgICAgICAgICAaGVVamdrPDw94rvJGOjtGBEX2drjMC8rgICAgICAPCwrYV1SgICAgICAgICAgICAgICAOCEXAQQK4d7fGBkc1tnggICAbGtmb2xzcXBzbGxvampubWVjFgwS79fSIiAh1dPZBv/+gICAgICAgICANzU1XV5SgICAgICAgICAgICAgICAMzMnCQsFJSkv1dTh//0O5uvrSEhQcXB1cHBycG1uamtoMjEs3tLaIB0d19rfCQj5gICAgICAgICAgICAOzM3Xl1RgICAgICAgICAgICAgICAPDw6MCsn8vH74+frCw8RDA8O6N7lgICAGRkWExAU8+vv1s/YEhMT5ebt6vb4gICAgICAgICAgICAgICAQzEtYF5RgICAgICAgICAgICAgICAgICAPEA7GRccgICA4ujvCAsLQCgwgICA8sbP5tHU39DQIRoZ4+bq3+jwgICAgICAgICAgICAgICAgICANzc3X2BXgICAgICAgICAgICAgICAgICAgICAOSUyWFhZgICAgICA9fb6USIlUe4AHv/wIxoe293k8Pv+OTo7gICAgICAgICAgICAgICAgICAPjMoY2BSgICAgICAgICAgICAgICAgICAgICAgICAMkA6QkE/gICAgICA3dzlLywrEAwTyNDZDg0MPkNBgICAgICAgICAgICAgICAgICAgICAPjcyYGFRgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA3eDr1tLXNjY2XF1LgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA', 'g']]
  .map(([w, h, d, kind]) => { // -128 marca lo que no es parte del sello
    const t = Int8Array.from(atob(d), c => c.charCodeAt(0)), at = [], v = [];
    for (let i = 0; i < w * h; i++) if (t[i * 3] !== -128) { at.push(i % w, i / w | 0); v.push(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]); }
    const m = v.reduce((a, x) => a + x, 0) / v.length, z = Float32Array.from(v, x => x - m); return { w, h, kind, at, z, n: Math.sqrt(z.reduce((a, x) => a + x * x, 0)) };
  });
function seal(px, h, can) { // mayor parecido con los sellos de liga (l) y de regionales (g), de -1 a 1
  const best = { l: -1, g: -1 }, y0 = 40, hh = 124; let at;
  for (const [x0, x1] of [[74, 120], [0, 32]]) {
    const w = x1 - x0, C = new Float32Array(w * hh * 3);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const [X, Y] = warp(h, (x0 + x + .5) / 120 - .5, (y0 + y + .5) / 165 - .5); for (let c = 0; c < 3; c++) C[(y * w + x) * 3 + c] = bil(px, X, Y, c); }
    for (const S of STAMPS) {
      const g = S.kind === 'g'; if (!can.includes(S.kind) || (g && !x0)) continue; // los regionales van siempre a la derecha, junto a la ilustración
      const n = S.z.length, o = new Int32Array(n / 3); for (let i = 0; i < o.length; i++) o[i] = (S.at[i * 2 + 1] * w + S.at[i * 2]) * 3;
      for (let y = 0; y + S.h <= (g ? 75 : hh); y++) for (let x = !g && x0 ? 12 : 0; x + S.w <= w; x++) {
        const p = (y * w + x) * 3; let a = 0, aa = 0, ab = 0, k = 0;
        for (let i = 0; i < o.length; i++) for (let q = p + o[i], e = q + 3; q < e; q++) { const v = C[q]; a += v; aa += v * v; ab += v * S.z[k++]; }
        const s = ab / (S.n * Math.sqrt(aa - a * a / n + 1e-3)); if (s > best[S.kind]) { best[S.kind] = s; if (g) at = [S, x0 + x, y0 + y]; }
      }
    }
  }
  // el encuadre nunca es exacto: si el regional queda en duda, prueba ahí mismo algo más grande, chico o girado
  if (at && best.g > .4 && best.g < .72) {
    const [S, X0, Y0] = at, n = S.z.length, m = 2, w = S.w + 2 * m, hh = S.h + 2 * m, mx = X0 + S.w / 2, my = Y0 + S.h / 2, C = new Float32Array(w * hh * 3);
    for (const k of [.94, 1, 1.06]) for (const r of [-.05, 0, .05]) {
      if (k === 1 && !r) continue; const c = Math.cos(r) * k, q = Math.sin(r) * k;
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const a = x + .5 - w / 2, b = y + .5 - hh / 2, [X, Y] = warp(h, (mx + a * c - b * q) / 120 - .5, (my + a * q + b * c) / 165 - .5); for (let j = 0; j < 3; j++) C[(y * w + x) * 3 + j] = bil(px, X, Y, j); }
      for (let y = 0; y <= 2 * m; y++) for (let x = 0; x <= 2 * m; x++) {
        let a = 0, aa = 0, ab = 0, i = 0;
        for (let p = 0; p < S.at.length; p += 2) for (let t = ((y + S.at[p + 1]) * w + x + S.at[p]) * 3, e = t + 3; t < e; t++) { const v = C[t]; a += v; aa += v * v; ab += v * S.z[i++]; }
        const s = ab / (S.n * Math.sqrt(aa - a * a / n + 1e-3)); if (s > best.g) best.g = s;
      }
    }
  }
  return best;
}
// el sello más claro entre los que esa carta puede tener: [letra, cuánto supera (o le falta) al mínimo]
const sealed = (m, can) => ['l', 'g'].filter(k => can.includes(k)).map(k => [k, m[k] - SEALED[k]]).sort((a, b) => b[1] - a[1])[0] || ['', -1];
// can: versiones que existen de la carta, con letras n, h, r. Devuelve una de ellas o '' si no está claro.
function decide(m, can) {
  if (!m) return '';
  if (can.includes('s')) {
    const s = m.staff; if (s && s.n >= 3 && s.s >= STAFF) return 's';
    if (m.n < 9 || (s && (s.n < 3 || s.s >= STAFF - .16))) return ''; // antes de decir que no es Staff, mira más cuadros; si queda en duda, que lo confirme la persona
    const own = can.replace('s', ''); if (/^[lg]$/.test(own)) return own; can = own; // esa ficha siempre lleva sello
  }
  if (can.includes('p')) {
    const p = m.pre; if (p) { if (p.n >= 3 && p.s >= PRE.si) return 'p'; if (p.n < 3 ? m.n < 12 : p.n < 5 || p.s > PRE.no) return ''; }
    can = can.replace('p', ''); if (can.length === 1) return can;
  }
  if (can.includes('f')) {
    const f = m.ed; if (f?.n >= 3 && f.s >= FIRST.si) return 'f'; if (!f || f.n < 10 || f.s > FIRST.no) return '';
    can = can.replace('f', ''); if (can.length === 1) return can;
  }
  if (/[lg]/.test(can)) { // primero el sello: no hace falta inclinar la carta para verlo
    const [k, over] = sealed(m.seal, can); if (m.n < 4 || (over < 0 && m.n < 14 && (over >= -.08 || can.includes('g')))) return ''; // antes de descartar un sello, mira más cuadros
    if (over >= 0 && k === 'g') return 'g';
    if (over < 0 && can.includes('g') && m.seal.g - SEALED.g >= -.07) return ''; // casi parece regional: que lo confirme la persona, porque cambia mucho el precio
    if (over >= 0) return !can.includes('m') ? 'l' : m.n >= 5 && Math.max(m.art, m.body) > 7 ? 'm' : m.n >= 12 && m.tilt > .1 && Math.max(m.art, m.body) < 3.5 ? 'l' : '';
    can = can.replace(/[lmg]/g, ''); if (can.length === 1) return can;
  }
  if (m.n < 5) return '';
  const { art: a, body: b } = m, has = x => can.includes(x);
  if (has('r') && b > 6 && b > 1.4 * a) return 'r';
  if (has('h') && a > (has('n') ? 7 : 5.5) && a > 1.6 * b) return 'h';
  if (has('n') && m.n >= 12 && m.tilt > .1 && (!has('r') || b < 3) && (!has('h') || a < 3.5)) return 'n'; // sin brillo aunque se inclinó bastante
  return '';
}
async function extras(top, hi) { // lo que se ve en una foto quieta: Staff, Prerelease, 1ª edición y sellos
  const o = { staff: '', pre: '', first: false, seal: '' }; if (!track || !(top[0]?.[1] > .5)) return o; const l = [...new Set(top.filter(x => x[1] > top[0][1] - .12).map(x => x[0].split('|')[0]))];
  if (hi) {
    const map = await (await fetch('staff.json')).json(), a = l.filter(x => map[x]).slice(0, 4), s = a.length && staffOf({}, hi, track.h, (await Promise.all(a.map(bg))).filter(Boolean)); if (s && s.s >= STAFF) o.staff = s.id;
    const mp = await (await fetch('pre.json')).json(); for (const b of (await Promise.all(l.filter(x => Array.isArray(mp[x])).slice(0, 3).map(pr))).filter(Boolean)) { const k = stamped(hi, track.h, b); if (k.r > .25 && k.s >= PRE.si) o.pre = b.id; }
    o.first = edition(hi, track.h) >= FIRST.si;
  }
  const [k, over] = sealed(seal(track.px, track.h, 'lg'), 'lg'); if (over >= 0) o.seal = k; return o;
}
importScripts('varias.js?v=28'); // varias cartas en una toma
onmessage = async e => {
  try {
    await (ready ||= load()); const d = e.data; if (!d) return postMessage({ ready: N });
    const t = performance.now();
    if (d.can) { const m = shine(d.px, d.can, d.hi, d.hi && (await Promise.all((d.ids || []).map(bg))).filter(Boolean), d.hi && (await Promise.all((d.pids || []).map(pr))).filter(Boolean)), v = decide(m, d.can), [k, over] = m ? sealed(m.seal, d.can.includes('s') ? 'lg' : d.can) : []; if (track) { track.same = v && v === track.v ? track.same + 1 : 1; track.v = v; } return postMessage({ shine: m, v: v && track.same >= 2 ? v : '', sealed: m?.n >= 4 && over >= 0 ? k : '', staff: v === 's' ? m.staff.id : '', pair: !!m?.pre?.n, ms: performance.now() - t }); }
    if (d.w) return postMessage(await many(d));
    const top = match(d.px); postMessage({ top, ...d.once ? await extras(top, d.hi) : { staff: '', pre: '', first: false, seal: '' }, ms: performance.now() - t });
  } catch (x) { ready = null; postMessage({ error: String(x.message || x) }); }
};
