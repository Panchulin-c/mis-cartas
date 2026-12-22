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
function match(px) {
  if (!nC) { nC = new Float32Array(N); nD = new Float32Array(N); for (let i = 0; i < N; i++) { let l = 0; for (let k = 0; k < D; k++) { l += B[i * D + k] ** 2; if (k === C - 1) nC[i] = Math.sqrt(l) || 1; } nD[i] = Math.sqrt(l) || 1; } }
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
  return out.slice(0, 12);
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
function shine(px) {
  const t = track; if (!t) return null;
  if (!t.ref) { t.ref = sample(t.px, t.h); t.T = new Float32Array(SN); for (let i = 0; i < SN; i++) t.T[i] = .3 * t.ref[i * 3] + .6 * t.ref[i * 3 + 1] + .1 * t.ref[i * 3 + 2]; t.seq.push(t.ref); t.mv.push(t.h); }
  const h = align(px, t.h, t.T); if (!h) return null;
  t.h = h; const s = sample(px, h);
  for (let c = 0; c < 3; c++) { // iguala brillo y tono general con el primer cuadro
    let g = 1, b = 0; for (let it = 0; it < 4; it++) { let w = 0, x = 0, y = 0, xx = 0, xy = 0; for (let i = c; i < SN * 3; i += 3) { const d = Math.abs(t.ref[i] - g * s[i] - b), k = it && d > 8 ? 8 / d : 1; w += k; x += k * s[i]; y += k * t.ref[i]; xx += k * s[i] * s[i]; xy += k * s[i] * t.ref[i]; } g = (xy - x * y / w) / (xx - x * x / w + 1e-6); b = (y - g * x) / w; }
    for (let i = c; i < SN * 3; i += 3) s[i] = s[i] > 248 ? NaN : g * s[i] + b; // quemado: no dice nada del color
  }
  t.seq.push(s); t.mv.push(h); if (t.seq.length > 40) { t.seq.splice(1, 1); t.mv.splice(1, 1); }
  return measure(t);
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
// can: versiones que existen de la carta, con letras n, h, r. Devuelve una de ellas o '' si no está claro.
function decide(m, can) {
  if (!m || m.n < 5) return '';
  const { art: a, body: b } = m, has = x => can.includes(x);
  if (has('r') && b > 6 && b > 1.4 * a) return 'r';
  if (has('h') && a > (has('n') ? 7 : 5.5) && a > 1.6 * b) return 'h';
  if (has('n') && m.n >= 12 && m.tilt > .1 && (!has('r') || b < 3) && (!has('h') || a < 3.5)) return 'n'; // sin brillo aunque se inclinó bastante
  return '';
}
onmessage = async e => {
  try {
    await (ready ||= load()); const d = e.data; if (!d) return postMessage({ ready: N });
    const t = performance.now();
    if (d.can) { const m = shine(d.px), v = decide(m, d.can); if (track) { track.same = v && v === track.v ? track.same + 1 : 1; track.v = v; } return postMessage({ shine: m, v: v && track.same >= 2 ? v : '', ms: performance.now() - t }); }
    postMessage({ top: match(d.px), ms: performance.now() - t });
  } catch (x) { ready = null; postMessage({ error: String(x.message || x) }); }
};
