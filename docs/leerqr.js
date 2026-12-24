'use strict';
/* Lector de códigos QR para las etiquetas de la app: nivel L, versiones 1 a 5 (un solo bloque), texto en bytes. Se carga antes que app.js. */
const QRE = [0, 7, 10, 15, 20, 26], QRT = [0, 26, 44, 70, 100, 134], GF = (() => { const e = new Uint8Array(512), l = new Uint8Array(256); let x = 1; for (let i = 0; i < 255; i++) { e[i] = x; l[x] = i; x <<= 1; if (x & 256) x ^= 285; } for (let i = 255; i < 512; i++) e[i] = e[i - 255]; return { e, l }; })();
const gmul = (a, b) => a && b ? GF.e[GF.l[a] + GF.l[b]] : 0, ginv = a => GF.e[255 - GF.l[a]], pev = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = gmul(y, x) ^ p[i]; return y; };
function rsFix(c, n) { // corrige hasta n/2 bytes; null si no se puede
  const N = c.length, syn = d => Array.from({ length: n }, (_, i) => d.reduce((y, v) => gmul(y, GF.e[i]) ^ v, 0)), S = syn(c); if (S.every(x => !x)) return c;
  let C = [1], B = [1], L = 0, m = 1, b = 1; for (let k = 0; k < n; k++) { let d = S[k]; for (let i = 1; i <= L; i++) d ^= gmul(C[i] || 0, S[k - i]); if (!d) { m++; continue; } const T = C.slice(), f = gmul(d, ginv(b)); for (let i = 0; i < B.length; i++) C[i + m] = (C[i + m] || 0) ^ gmul(f, B[i]); for (let i = 0; i < C.length; i++) C[i] ||= 0; if (2 * L <= k) { L = k + 1 - L; B = T; b = d; m = 1; } else m++; }
  if (L > n / 2) return null; const O = Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j <= Math.min(i, L); j++) O[i] ^= gmul(C[j] || 0, S[i - j]); const o = c.slice(); let hit = 0;
  for (let p = 0; p < N; p++) { const xi = GF.e[(255 - p) % 255]; if (pev(C, xi)) continue; hit++; let den = 0; for (let i = 1; i < C.length; i += 2) den ^= gmul(C[i], GF.e[GF.l[xi] * (i - 1) % 255]); if (!den) return null; o[N - 1 - p] ^= gmul(GF.e[p % 255], gmul(pev(O, xi), ginv(den))); }
  return hit === L && syn(o).every(x => !x) ? o : null;
}
const QMASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + (c / 3 | 0)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
function qrBits(at, v) { // at(fila, columna) -> 1 negro
  const n = 17 + 4 * v; let f = 0; for (const [r, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) f = f << 1 | at(r, c);
  let mk = -1, best = 4; for (let d = 8; d < 16; d++) { let x = d << 10; for (let i = 14; i >= 10; i--) if (x >> i & 1) x ^= 0x537 << i - 10; let e = (d << 10 | x) ^ 0x5412 ^ f, k = 0; while (e) { k += e & 1; e >>= 1; } if (k < best) { best = k; mk = d & 7; } } if (mk < 0) return null;
  const fn = (r, c) => r < 9 && (c < 9 || c >= n - 8) || r >= n - 8 && c < 9 || r === 6 || c === 6 || v > 1 && Math.abs(r - n + 7) < 3 && Math.abs(c - n + 7) < 3, out = []; let b = 0, k = 0, up = true;
  for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const x of [c, c - 1]) if (!fn(r, x)) { b = b << 1 | at(r, x) ^ !QMASK[mk](r, x); if (++k === 8) { out.push(b); b = k = 0; } } } up = !up; }
  const d = rsFix(out.slice(0, QRT[v]), QRE[v]); if (!d || d[0] >> 4 !== 4) return null; const len = (d[0] & 15) << 4 | d[1] >> 4; if (len > QRT[v] - QRE[v] - 2) return null;
  return new TextDecoder().decode(Uint8Array.from({ length: len }, (_, i) => (d[i + 1] & 15) << 4 | d[i + 2] >> 4));
}
function quad(P, Q) { // homografía de 4 puntos P -> Q
  const A = []; P.forEach(([x, y], i) => { const [u, w] = Q[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -w * x, -w * y, w]); });
  for (let i = 0; i < 8; i++) { let p = i; for (let j = i; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-9) return null; for (let j = 0; j < 8; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 9; k++) A[j][k] -= f * A[i][k]; } }
  const h = A.map((r, i) => r[8] / r[i]); return (x, y) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; };
}
function readQR(px, w, h) { // px: RGBA; devuelve el texto o ''
  const g = new Uint8Array(w * h), I = new Float64Array((w + 1) * (h + 1)), B = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  const R = Math.max(8, Math.min(w, h) >> 4); for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0)); B[y * w + x] = g[y * w + x] < m * .9 - 3 ? 1 : 0; } }
  const blk = (x, y) => { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < w && y < h ? B[y * w + x] : 0; };
  const okR = a => { const t = a[0] + a[1] + a[2] + a[3] + a[4], m = t / 7; return m >= 1.2 && Math.abs(a[0] - m) < m * .7 && Math.abs(a[1] - m) < m * .7 && Math.abs(a[2] - 3 * m) < m * 1.5 && Math.abs(a[3] - m) < m * .7 && Math.abs(a[4] - m) < m * .7 && m; };
  const cross = (x, y, dx, dy) => { const a = [0, 0, 0, 0, 0], go = (s, i, j, k) => { let t = s > 0 ? 1 : 0; for (const [q, c] of [[i, 1], [j, 0], [k, 1]]) while (true) { const X = x + dx * s * t, Y = y + dy * s * t; if (X < 0 || Y < 0 || X >= w || Y >= h || blk(X, Y) !== c || a[q] > w / 3) break; a[q]++; t++; } }; go(-1, 2, 1, 0); const l = a[2]; go(1, 2, 3, 4); const m = okR(a); return m ? { m, o: (a[2] - l) / 2 - l / 2 + .5 } : null; };
  const F = []; for (let y = 1; y < h; y += 2) { const r = [0, 0, 0, 0, 0]; let c = 0, x0 = 0, runs = []; for (let x = 0; x <= w; x++) { const b = x < w ? B[y * w + x] : 2; if (b !== c) { runs.push([c, x - x0, x0]); c = b; x0 = x; } } for (let i = 0; i + 4 < runs.length; i++) { if (runs[i][0] !== 1) continue; for (let k = 0; k < 5; k++) r[k] = runs[i + k][1]; if (!okR(r)) continue; let X = runs[i + 2][2] + r[2] / 2, Y = y; const v = cross(X | 0, Y, 0, 1); if (!v) continue; Y += v.o; const q = cross(X | 0, Y | 0, 1, 0); if (!q) continue; X = (X | 0) + q.o; const m = (v.m + q.m) / 2, f = F.find(f => Math.hypot(f.x - X, f.y - Y) < m * 3); if (f) { f.x = (f.x * f.n + X) / (f.n + 1); f.y = (f.y * f.n + Y) / (f.n + 1); f.m = (f.m * f.n + m) / (f.n + 1); f.n++; } else F.push({ x: X, y: Y, m, n: 1 }); } }
  const T = F.sort((a, b) => b.n - a.n).slice(0, 9), C = []; for (let i = 0; i < T.length; i++) for (let j = 0; j < T.length; j++) for (let k = j + 1; k < T.length; k++) { if (i === j || i === k) continue; let a = T[i], b = T[j], c = T[k]; const d1 = Math.hypot(b.x - a.x, b.y - a.y), d2 = Math.hypot(c.x - a.x, c.y - a.y), cs = Math.abs(((b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y)) / d1 / d2), rt = Math.max(d1, d2) / Math.min(d1, d2), mr = Math.max(a.m, b.m, c.m) / Math.min(a.m, b.m, c.m); if (cs > .6 || rt > 2 || mr > 2.2) continue; if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b]; C.push({ a, b, c, s: cs + rt - 1 + mr - 1, d: (d1 + d2) / 2, m: (a.m + b.m + c.m) / 3 }); }
  for (const t of C.sort((p, q) => p.s - q.s).slice(0, 12)) { const v0 = Math.round((t.d / t.m + 7 - 17) / 4); for (const v of [v0, v0 + 1, v0 - 1, v0 + 2]) { if (v < 1 || v > 5) continue; const s = qrTry(t, v, blk); if (s) return s; } } return '';
}
function qrTry({ a, b, c }, v, blk) { // a: esquina, b: derecha, c: abajo
  const n = 17 + 4 * v, e = n - 3.5, P3 = [[3.5, 3.5], [e, 3.5], [3.5, e]], Q3 = [[a.x, a.y], [b.x, b.y], [c.x, c.y]], tryH = H => { if (!H) return null; const at = (r, k) => blk(...H(k + .5, r + .5)); return qrBits(at, v); };
  for (const p of [0, .67, .4, 1]) { // la cuarta esquina se estima con el tamaño de las otras tres: más chica es más lejos
  const wa = a.m ** -p, wb = b.m ** -p, wc = c.m ** -p, wd = wb + wc - wa; if (wd <= 0) continue; const D = [(b.x * wb + c.x * wc - a.x * wa) / wd, (b.y * wb + c.y * wc - a.y * wa) / wd];
  const H0 = quad([...P3, [e, e]], [...Q3, D]); if (!H0) continue; if (v > 1) { // el cuadrito de abajo a la derecha corrige la perspectiva
    const z = n - 6.5, best = []; for (let i = -28; i <= 28; i++) for (let j = -28; j <= 28; j++) { const X = z + i / 4, Y = z + j / 4; let k = 0; for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) k += blk(...H0(X + q, Y + r)) === (Math.max(Math.abs(r), Math.abs(q)) === 1 ? 0 : 1); if (k >= 21) best.push([k, X, Y, Math.hypot(i, j)]); }
    best.sort((p, q) => q[0] - p[0] || p[3] - q[3]); const G = []; for (const p of best) { const f = G.find(f => Math.hypot(f.x / f.n - p[1], f.y / f.n - p[2]) < 1.2); if (f) { if (p[0] === f.k) { f.x += p[1]; f.y += p[2]; f.n++; } } else if (G.length < 4) G.push({ x: p[1], y: p[2], n: 1, k: p[0] }); }
    for (const f of G) { const s = tryH(quad([...P3, [z, z]], [...Q3, H0(f.x / f.n, f.y / f.n)])); if (s) return s; } }
  const s = tryH(H0); if (s) return s; }
  return '';
}
