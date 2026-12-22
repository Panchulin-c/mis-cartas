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
function score(p, norm, Q, dims) {
  let best = -1e9;
  for (let q = 0; q < Q.length; q += dims) { let s = 0; for (let k = 0; k < dims; k += 4) s += B[p + k] * Q[q + k] + B[p + k + 1] * Q[q + k + 1] + B[p + k + 2] * Q[q + k + 2] + B[p + k + 3] * Q[q + k + 3]; if (s > best) best = s; }
  return best / norm;
}
let nC, nD;
function match(px) {
  if (!nC) { nC = new Float32Array(N); nD = new Float32Array(N); for (let i = 0; i < N; i++) { let l = 0; for (let k = 0; k < D; k++) { l += B[i * D + k] ** 2; if (k === C - 1) nC[i] = Math.sqrt(l) || 1; } nD[i] = Math.sqrt(l) || 1; } }
  const q1 = project(px, FAST, C), s1 = new Float32Array(N); for (let i = 0; i < N; i++) s1[i] = score(i * D, nC[i], q1, C);
  const cut = s1.slice().sort()[Math.max(0, N - KEEP)], q2 = project(px, FINE, D), out = [];
  for (let i = 0; i < N; i++) if (s1[i] >= cut) out.push([ids[i], score(i * D, nD[i], q2, D)]);
  return out.sort((a, b) => b[1] - a[1]).slice(0, 12);
}
onmessage = async e => {
  try { await (ready ||= load()); if (!e.data) return postMessage({ ready: N }); const t = performance.now(); postMessage({ top: match(e.data), ms: performance.now() - t }); }
  catch (x) { ready = null; postMessage({ error: String(x.message || x) }); }
};
