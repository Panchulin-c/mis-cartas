'use strict';
/* Varias cartas en una sola toma. Lo carga escaner.js y usa su reconocedor.
   1. Busca formas de carta: separa el fondo por color y por bordes, con varios umbrales, y ajusta cuatro lados a cada forma.
   2. Si las cartas están pegadas (carpeta 3x3), prueba a dividir la forma en filas y columnas.
   3. Reconoce cada recorte derecho y al revés. Con las que acierta sabe el tamaño, y busca vecinas donde quedó un hueco. */
const MSURE = .68, MGAP = .09, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = q => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];
const area4 = q => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
const inside = (q, p) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (c * s < 0) return false; s = c || s; } return true; };
function homo(q) { // lleva (u, v) de -.5 a .5 a las cuatro esquinas: arriba izq, arriba der, abajo der, abajo izq
  const A = []; [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].forEach(([u, v], i) => { const [x, y] = q[i]; A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]); }); return solve(A, 8);
}
function crop(im, h, w, e, gw, gh) { // recorte enderezado, con el mismo margen que la guía de la cámara
  const o = new Uint8ClampedArray(w * e * 4), n = Math.max(1, Math.min(3, Math.round(Math.hypot(h[0], h[3]) / gw)));
  for (let y = 0, k = 0; y < e; y++) for (let x = 0; x < w; x++, k += 4) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [X, Y] = warp(h, (x + (i + .5) / n - w / 2) / gw, (y + (j + .5) / n - e / 2) / gh), a = Math.min(im.w - 1.01, Math.max(0, X - .5)), c = Math.min(im.h - 1.01, Math.max(0, Y - .5)), a0 = a | 0, c0 = c | 0, f = a - a0, t = c - c0, p = (c0 * im.w + a0) * 4, q = p + im.w * 4;
      const w0 = (1 - f) * (1 - t), w1 = f * (1 - t), w2 = (1 - f) * t, w3 = f * t, D = im.data; r += D[p] * w0 + D[p + 4] * w1 + D[q] * w2 + D[q + 4] * w3; g += D[p + 1] * w0 + D[p + 5] * w1 + D[q + 1] * w2 + D[q + 5] * w3; b += D[p + 2] * w0 + D[p + 6] * w1 + D[q + 2] * w2 + D[q + 6] * w3;
    }
    o[k] = r / n / n; o[k + 1] = g / n / n; o[k + 2] = b / n / n; o[k + 3] = 255;
  }
  return o;
}
function shrink(im, max) { // copia chica para buscar formas
  const k = Math.min(1, max / Math.max(im.w, im.h)), w = Math.round(im.w * k), h = Math.round(im.h * k), o = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = x / k | 0, x1 = Math.max(x0 + 1, Math.min(im.w, (x + 1) / k | 0)), y0 = y / k | 0, y1 = Math.max(y0 + 1, Math.min(im.h, (y + 1) / k | 0)); let n = 0, a = 0, b = 0, c = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = (j * im.w + i) * 4; a += im.data[p]; b += im.data[p + 1]; c += im.data[p + 2]; n++; }
    const p = (y * w + x) * 3; o[p] = a / n; o[p + 1] = b / n; o[p + 2] = c / n;
  }
  return { w, h, k, o };
}
function masks(s) { // posibles separaciones entre cartas y fondo
  const { w, h, o } = s, n = w * h, out = [], L = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = o[i * 3], g = o[i * 3 + 1], b = o[i * 3 + 2], y = .3 * r + .6 * g + .1 * b; L[i * 3] = y * .7; L[i * 3 + 1] = r - y; L[i * 3 + 2] = b - y; }
  // colores del borde de la foto: ahí casi siempre hay fondo
  const e = Math.max(3, Math.min(w, h) * .025 | 0), E = []; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < e || y < e || x >= w - e || y >= h - e) E.push((y * w + x) * 3);
  let K = [.1, .35, .65, .9].map(q => { const p = E.slice().sort((a, b) => L[a] - L[b])[E.length * q | 0]; return [L[p], L[p + 1], L[p + 2]]; }), cnt;
  for (let it = 0; it < 8; it++) { const S = K.map(() => [0, 0, 0, 0]); for (const p of E) { let b = 0, bd = 1e9; K.forEach((c, i) => { const d = (L[p] - c[0]) ** 2 + (L[p + 1] - c[1]) ** 2 + (L[p + 2] - c[2]) ** 2; if (d < bd) { bd = d; b = i; } }); S[b][0] += L[p]; S[b][1] += L[p + 1]; S[b][2] += L[p + 2]; S[b][3]++; } K = K.map((c, i) => S[i][3] ? S[i].slice(0, 3).map(x => x / S[i][3]) : c); cnt = S.map(x => x[3]); }
  K = K.filter((_, i) => cnt[i] > E.length * .08);
  const d = new Float32Array(n); for (let i = 0; i < n; i++) { let b = 1e9; for (const c of K) { const q = (L[i * 3] - c[0]) ** 2 + (L[i * 3 + 1] - c[1]) ** 2 + (L[i * 3 + 2] - c[2]) ** 2; if (q < b) b = q; } d[i] = Math.sqrt(b); }
  for (const t of [13, 22, 34, 50]) { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = d[i] > t ? 1 : 0; out.push(m); }
  // bordes: lo que rodea a cada carta corta el paso desde afuera
  const G = new Float32Array(n); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let g = 0; for (let c = 0; c < 3; c++) g = Math.max(g, Math.hypot(L[(i + 1) * 3 + c] - L[(i - 1) * 3 + c], L[(i + w) * 3 + c] - L[(i - w) * 3 + c])); G[i] = g; }
  for (const t of [14, 24, 38, 56]) { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = G[i] > t ? 1 : 0; out.push(m); }
  // cartas de borde claro sobre algo oscuro, y al revés
  const H = Array.from({ length: n / 3 | 0 }, (_, i) => L[i * 9]).sort((a, b) => a - b); for (const q of [.3, .5]) { const t = (H[H.length * .04 | 0] * (1 - q) + H[H.length * .96 | 0] * q), a = new Uint8Array(n), b = new Uint8Array(n); for (let i = 0; i < n; i++) { a[i] = L[i * 3] > t ? 1 : 0; b[i] = 1 - a[i]; } out.push(a, b); }
  return out;
}
function morph(m, w, h, grow) { const o = m.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (m[i] === grow) continue; if ((x && m[i - 1] === grow) || (x < w - 1 && m[i + 1] === grow) || (y && m[i - w] === grow) || (y < h - 1 && m[i + w] === grow)) o[i] = grow; } return o; }
function blobs(m, w, h) { // formas cerradas: rellena huecos y separa piezas
  const n = w * h, q = new Int32Array(n), lab = new Int32Array(n), out = []; let a = 0, b = 0;
  const go = (i, x) => { if (!m[i] && !lab[i]) { lab[i] = -1; q[b++] = i; } }; for (let x = 0; x < w; x++) { go(x); go(n - 1 - x); } for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1); }
  while (a < b) { const i = q[a++], x = i % w; if (x) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < n - w) go(i + w); }
  for (let s = 0; s < n; s++) if (!lab[s]) {
    const id = out.length + 1; a = b = 0; q[b++] = s; lab[s] = id; const edge = [];
    while (a < b) { const i = q[a++], x = i % w; let e = x === 0 || x === w - 1 || i < w || i >= n - w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w < n ? i + w : -1]) { if (j < 0) continue; if (lab[j] === -1) e = true; else if (!lab[j]) { lab[j] = id; q[b++] = j; } } if (e) edge.push([x + .5, (i / w | 0) + .5]); }
    out.push({ n: b, edge });
  }
  return out;
}
function quadOf(b) { // cuatro lados rectos que mejor siguen el contorno
  const P = b.edge.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]), half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  let H = [...half(P), ...half(P.slice().reverse())]; if (H.length < 4) return null;
  while (H.length > 4) { let k = 0, m = 1e9; for (let i = 0; i < H.length; i++) { const a = H[(i + H.length - 1) % H.length], c = H[i], d = H[(i + 1) % H.length], t = Math.abs((c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0])); if (t < m) { m = t; k = i; } } H.splice(k, 1); }
  const lines = H.map((a, i) => { const c = H[(i + 1) % 4], l = dist(a, c) || 1, ux = (c[0] - a[0]) / l, uy = (c[1] - a[1]) / l, S = b.edge.filter(p => { const t = ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l, d = Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux); return t > .12 && t < .88 && d < l * .05 + 1.5; }); if (S.length < 5) return [a[0], a[1], ux, uy];
    let mx = 0, my = 0; for (const p of S) { mx += p[0]; my += p[1]; } mx /= S.length; my /= S.length; let xx = 0, yy = 0, xy = 0; for (const p of S) { xx += (p[0] - mx) ** 2; yy += (p[1] - my) ** 2; xy += (p[0] - mx) * (p[1] - my); } const t = Math.atan2(2 * xy, xx - yy) / 2; return [mx, my, Math.cos(t), Math.sin(t)]; });
  const q = lines.map((l, i) => { const k = lines[(i + 3) % 4], d = k[2] * l[3] - k[3] * l[2]; if (Math.abs(d) < .3) return H[i]; const t = ((l[0] - k[0]) * l[3] - (l[1] - k[1]) * l[2]) / d; return [k[0] + k[2] * t, k[1] + k[3] * t]; });
  return q.every(p => p.every(Number.isFinite)) ? q : null;
}
function upright(q) { // empieza por el lado corto de más arriba, en el sentido del reloj
  let s = 0; q.forEach((p, i) => { const n = q[(i + 1) % 4]; s += p[0] * n[1] - n[0] * p[1]; }); if (s < 0) q = q.slice().reverse();
  const a = dist(q[0], q[1]) + dist(q[2], q[3]), b = dist(q[1], q[2]) + dist(q[3], q[0]), k = a < b ? 0 : 1, y = i => q[i][1] + q[(i + 1) % 4][1], s0 = y(k) <= y((k + 2) % 4) ? k : k + 2;
  return { q: [0, 1, 2, 3].map(i => q[(s0 + i) % 4]), r: Math.max(a, b) / Math.min(a, b) };
}
const sub = (q, r, c, i, j) => { const h = homo(q); return h && [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]].map(([x, y]) => warp(h, x / c - .5, y / r - .5).slice(0, 2)); };
const okShape = r => r > 1.14 && r < 1.72;
const LITE = poses([0], [.93, 1, 1.08], [0]).concat([[0, 1, -.045, 0], [0, 1, .045, 0], [0, 1, 0, -.045], [0, 1, 0, .045]]), NEAR = poses([0], [1], [-.08, 0, .08]);
const around = ([a, z, x, y], k) => [[a, z, x, y], [a, z, x - .035 * k, y], [a, z, x + .035 * k, y], [a, z, x, y - .035 * k], [a, z, x, y + .035 * k], [a, z * (1 - .06 * k), x, y], [a, z * (1 + .06 * k), x, y], [a - .045 * k, z, x, y], [a + .045 * k, z, x, y]];
function relief(px) { // cuánto cambia el color dentro del recorte, ya suavizado: la mesa y las sombras cambian poco
  const m = [0, 0, 0], e = [0, 0, 0]; let k = 0; for (let y = 24; y < IH - 30; y += 6) for (let x = 18; x < IW - 24; x += 6, k++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 6; j += 2) for (let i = 0; i < 6; i += 2) v += px[((y + j) * IW + x + i) * 4 + c]; v /= 9; m[c] += v; e[c] += v * v; }
  return m.reduce((a, x, c) => a + Math.sqrt(Math.max(0, e[c] / k - (x / k) ** 2)), 0) / 3;
}
function coarse(px, ps) { const q = project(px, ps, C), s = new Float32Array(N); let b = 0, v = 0; for (let i = 0; i < N; i++) { s[i] = score(i * D, nC[i], q, C); if (s[i] > b) { b = s[i]; v = bestV; } } return { s, b, p: ps[v] }; }
function finish(px, r) { // compara a fondo solo las más parecidas, afinando la postura en tres pasos
  const cut = r.s.slice().sort()[N - 160], L = [], S = new Float32Array(N); for (let i = 0; i < N; i++) if (r.s[i] >= cut) L.push(i);
  let p = r.p, B1 = -1, b = 0; for (const k of [1, .5, .5]) { const ps = around(p, k), q = project(px, ps, D); let v = -1; for (const i of k === 1 ? L : L.sort((x, y) => S[y] - S[x]).slice(0, 60)) { const x = score(i * D, nD[i], q, D); if (x > S[i]) S[i] = x; if (x > B1) { B1 = x; b = i; v = bestV; } } if (v > 0) p = ps[v]; else if (k < 1) break; }
  const top = L.map(i => [ids[i], S[i]]).sort((x, y) => y[1] - x[1]).slice(0, 20), [a, z, dx, dy] = p, c = Math.cos(a), n = Math.sin(a); return { top, h: [GW * z * c, -GH * z * n, IW / 2 + dx * GW, GW * z * n, GH * z * c, IH / 2 + dy * GH, 0, 0] };
}
const flip = q => [q[2], q[3], q[0], q[1]];
function read(im, q, turn = true, ps = LITE) { // qué carta hay en ese cuadrilátero
  let best = null; for (const k of turn ? [q, flip(q)] : [q]) { const h = homo(k); if (!h) continue; const px = crop(im, h, IW, IH, GW, GH); const rl = relief(px); if (rl < 10) return null; const r = coarse(px, ps); if (!best || r.b > best.r.b) best = { q: k, px, r, rl }; }
  if (!best || best.r.b < .66) return null; const f = finish(best.px, best.r), ja = i => i.startsWith('ja:');
  for (const t of f.top) if (/V-UNION/.test(rootOf(t[0]))) t[1] -= .1; f.top.sort((a, b) => b[1] - a[1]); const one = f.top[0][0], other = f.top.find(x => ja(x[0]) === ja(one) && rootOf(x[0]) !== rootOf(one)); // un cuarto de V-UNION se parece un poco a todo
  return { q: best.q, rl: best.rl, px: best.px, h: f.h, top: f.top, s: f.top[0][1], gap: f.top[0][1] - (other?.[1] ?? 0) };
}
function shared(a, b) { // parte de b que queda tapada por a, de 0 a 1
  let P = b.slice(); const o = mid(a); for (let i = 0; i < 4 && P.length; i++) { const p = a[i], n = a[(i + 1) % 4], f = q => (n[0] - p[0]) * (q[1] - p[1]) - (n[1] - p[1]) * (q[0] - p[0]), k = Math.sign(f(o)) || 1, O = []; P.forEach((c, j) => { const d = P[(j + 1) % P.length], x = f(c) * k, y = f(d) * k; if (x >= 0) O.push(c); if (x * y < 0) { const t = x / (x - y); O.push([c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t]); } }); P = O; }
  return P.length > 2 ? area4(P) / area4(b) : 0;
}
let names = {}; const rootOf = i => names[i.split('|')[0]] || i; // misma carta en otra edición: la app manda los nombres
function fit(c) { // ajusta las esquinas a la postura que encontró el reconocedor
  const g = homo(c.q); return [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([u, v]) => { const [x, y] = warp(c.h, u, v); return warp(g, (x - IW / 2) / GW, (y - IH / 2) / GH).slice(0, 2); });
}
function frames(s, sizes, busy) { // busca marcos del porte de una carta en cualquier ángulo, aunque el fondo esté recargado: mide cuánto borde hay justo en sus cuatro lados
  const { w, h, o } = s, n = w * h, A = 36, gx = new Float32Array(n), gy = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let b = 0; for (let c = 0; c < 3; c++) { const a = o[(i + 1) * 3 + c] - o[(i - 1) * 3 + c], d = o[(i + w) * 3 + c] - o[(i - w) * 3 + c], g = a * a + d * d; if (g > b) { b = g; gx[i] = a; gy[i] = d; } } }
  const E = Array.from({ length: A }, (_, k) => { const t = k * Math.PI / A, c = Math.cos(t), d = Math.sin(t), e = new Uint8Array(n), m = new Uint8Array(n); for (let i = 0; i < n; i++) e[i] = Math.min(100, Math.abs(gx[i] * c + gy[i] * d) * 2.6); for (let i = w + 1; i < n - w - 1; i++) m[i] = Math.max(e[i], e[i - 1], e[i + 1], e[i - w], e[i + w]); return m; });
  const L = [], K = 9, at = (cx, cy, k, W2, H2) => { // lados: arriba y abajo miran a lo alto, los otros a lo ancho
    const t = k * Math.PI / A, c = Math.cos(t), d = Math.sin(t), eu = E[k % A], ev = E[(k + A / 2) % A]; let sum = 0, low = 1e9;
    for (let q = 0; q < 4; q++) { let v = 0; for (let j = 0; j < K; j++) { const f = (j / (K - 1) - .5) * 1.64, u = q < 2 ? (q ? W2 : -W2) : f * W2, z = q < 2 ? f * H2 : (q === 2 ? -H2 : H2), x = cx + u * c - z * d | 0, y = cy + u * d + z * c | 0; if (x >= 0 && y >= 0 && x < w && y < h) v += (q < 2 ? eu : ev)[y * w + x]; } sum += v; if (v < low) low = v; }
    return (sum / 4 + low) / K / 2; };
  for (const z of sizes) { const W2 = z * Math.sqrt(63 / 88) / 2, H2 = z * Math.sqrt(88 / 63) / 2, st = Math.max(2, z * .035); for (let k = 0; k < A; k++) for (let y = W2; y < h - W2; y += st) for (let x = W2; x < w - W2; x += st) { if (busy(x, y)) continue; const v = at(x, y, k, W2, H2); if (v > 38) L.push([v, x, y, k, W2, H2]); } }
  L.sort((a, b) => b[0] - a[0]); const out = []; for (const m of L) { if (out.length > 45) break; if (out.some(q => Math.hypot(q[1] - m[1], q[2] - m[2]) < m[4] * .3 && Math.min((q[3] - m[3] + A) % A, (m[3] - q[3] + A) % A) < 3 && Math.abs(q[4] / m[4] - 1) < .12)) continue; out.push(m); }
  return out.map(([v, x, y, k, W2, H2]) => { const t = k * Math.PI / A, c = Math.cos(t), d = Math.sin(t); return upright([[-W2, -H2], [W2, -H2], [W2, H2], [-W2, H2]].map(([a, b]) => [(x + a * c - b * d) / s.k, (y + a * d + b * c) / s.k])).q; });
}
function inOrder(l) { // como se lee: por filas, de izquierda a derecha
  const o = [], r = l.map(c => ({ c, m: mid(c.q), t: Math.sqrt(area4(c.q)) })).sort((a, b) => a.m[1] - b.m[1]); while (r.length) { const f = r[0], row = r.filter(x => x.m[1] - f.m[1] < f.t * .55); o.push(...row.sort((a, b) => a.m[0] - b.m[0])); for (const x of row) r.splice(r.indexOf(x), 1); } return o.map(x => x.c);
}
async function many(d) { // responde de a poco: primero los recuadros que va encontrando, al final todo con sus sellos
  if (d.names) names = d.names; const im = { data: d.px, w: d.w, h: d.h }, r = several(im, l => postMessage({ many: l.map(c => ({ q: c.q })), n: d.n })), out = [];
  for (const c of r.l) { const w = (dist(c.q[0], c.q[1]) + dist(c.q[2], c.q[3])) / 2; let x = {}; if (c.sure && w >= 150) { track = { px: c.px, h: c.h, seq: [], mv: [] }; x = await extras(c.top, w >= 220 ? crop(im, homo(fitted(c)), IW * 2, IH * 2, GW * 2, GH * 2) : null); } out.push({ q: c.q, top: c.top, s: c.s, sure: c.sure, ...x }); }
  track = null; return { many: out, done: true, n: d.n, ms: r.ms };
}
const fitted = c => c.q0 || c.q;
function several(im, tell = () => {}) {
  prep(); const t0 = performance.now(), spent = () => performance.now() - t0, s = shrink(im, 420), min = s.w * s.h * .008, seen = [], shapes = [], got = [], doubt = [];
  for (const m0 of masks(s)) for (const op of [0, 1, 2]) {
    let m = m0; if (op === 0) m = morph(morph(m, s.w, s.h, 1), s.w, s.h, 0); else for (let i = 0; i < op; i++) m = morph(m, s.w, s.h, 0);
    for (const b of blobs(m, s.w, s.h)) {
      if (b.n < min || b.n > s.w * s.h * .97) continue; const q0 = quadOf(b); if (!q0) continue; const f = b.n / area4(q0); if (f < .8 || f > 1.15) continue;
      const u = upright(q0), g = op && op / 1, cen = mid(u.q), q = u.q.map((p, i) => { const l = dist(p, cen) || 1; return [(p[0] + (p[0] - cen[0]) / l * g * 1.4) / s.k, (p[1] + (p[1] - cen[1]) / l * g * 1.4) / s.k]; });
      const z = Math.sqrt(area4(q)); if (seen.some(x => dist(mid(x.q), mid(q)) < z * .05 && Math.abs(x.z / z - 1) < .05 && Math.abs(x.r / u.r - 1) < .06)) { const x = seen.find(x => dist(mid(x.q), mid(q)) < z * .05 && Math.abs(x.z / z - 1) < .05); if (x) x.v++; continue; }
      const x = { q, z, r: u.r, v: 1 }; seen.push(x); shapes.push(x);
    }
  }
  const clash = (q, l = got) => l.some(o => shared(o.q, q) > .2 || shared(q, o.q) > .2), out = q => q.some(([x, y]) => x < -im.w * .02 || y < -im.h * .02 || x > im.w * 1.02 || y > im.h * 1.02), rim = q => q.some(([x, y]) => x < 4 || y < 4 || x > im.w - 4 || y > im.h - 4);
  const good = (r, near) => r && (r.s >= (rim(r.q) ? .8 : .7) || (!near && !rim(r.q) && r.s >= MSURE && r.gap >= .12)) && r.gap >= (r.s > .85 ? .05 : MGAP), take = r => { r.q0 = r.q; r.q = fit(r); const h = got.filter(g => clash(r.q, [g])); if (h.some(g => g.s >= r.s)) return; for (const g of h) got.splice(got.indexOf(g), 1); got.push(r); tell(got); };
  const size = () => { const l = got.map(g => Math.sqrt(area4(g.q))).sort((a, b) => a - b); return l[l.length >> 1]; };
  // una carta por forma; con dos aciertos ya se sabe el tamaño y se saltan las demás formas
  for (const x of shapes.filter(x => okShape(x.r)).sort((a, b) => b.v - a.v)) { if (spent() > 5000) break; if (clash(x.q) || out(x.q) || (got.length > 1 && Math.abs(x.z / size() - 1) > .25)) continue; const r = read(im, x.q); if (good(r)) take(r); else doubt.push({ ...x, read: r }); }
  // vecinas: mismo tamaño y giro que una carta ya reconocida
  const done = [], near = (max, gaps, ps) => { done.length = 0; for (let i = 0; i < got.length && spent() < max; i++) {
    const g = got[i], h = homo(g.q); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const p of gaps) {
      const q = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([a, b]) => warp(h, a + u * p, b + v * (1 + (p - 1) * .72)).slice(0, 2)), c = mid(q);
      if (c[0] < 0 || c[1] < 0 || c[0] > im.w || c[1] > im.h || out(q) || got.some(o => inside(o.q, c)) || done.some(d => dist(d, c) < size() * .03)) continue; done.push(c); const r = read(im, q, false, ps); if (good(r, true)) { take(r); break; }
    }
  } };
  near(8000, [1.04, 1.13], NEAR);
  // marcos sueltos: fondos con dibujo y cartas giradas
  if (spent() < 8000) {
    const z0 = got.length ? size() * s.k : 0, m = Math.min(s.w, s.h), sizes = z0 ? [.93, 1, 1.07].map(x => x * z0) : [.24, .28, .33, .39, .46, .54, .63, .73].map(x => x * m), Q = got.map(g => g.q.map(p => p.map(x => x * s.k)));
    for (const q of frames(s, sizes, (x, y) => Q.some(o => inside(o, [x, y])))) { if (spent() > 9500) break; if (clash(q) || out(q)) continue; const r = read(im, q); if (good(r, true)) take(r); }
    if (got.length > Q.length) near(10000, [1.04, 1.13], NEAR);
  }
  // varias cartas pegadas
  for (const x of shapes.sort((a, b) => b.z - a.z)) {
    if (spent() > 11500) break; if (got.some(g => area4(g.q) > x.z * x.z * .7 && inside(x.q, mid(g.q)))) continue; const L = []; // x.r: alto dividido por ancho
    for (let r = 1; r <= 5; r++) for (let c = 1; c <= 5; c++) if (r * c > 1) { const v = x.r * c / r, e = v > 1 ? v : 1 / v; if (e > 1.22 && e < 1.62 && (!got.length || Math.abs(Math.sqrt(x.z * x.z / r / c) / size() - 1) < .2)) L.push([r, c, Math.abs(e - 1.4)]); }
    for (const [r, c] of L.sort((a, b) => a[2] - b[2]).slice(0, 5)) {
      const cells = []; for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) cells.push(sub(x.q, r, c, i, j)); let hit = 0, tried = 0;
      for (const q0 of cells) { if (!q0) continue; const q = upright(q0).q; if (clash(q)) { hit++; continue; } tried++; const y = read(im, q); if (good(y)) { take(y); hit++; } else if (tried >= 4 && !hit) break; }
      if (hit >= Math.max(2, r * c * .5)) break;
    }
  }
  // con dos cartas seguidas ya se sabe la separación exacta entre filas y columnas
  const frame = (g, p) => { const h = homo(g.q), c = mid(g.q), a = [h[0], h[3]], b = [h[1], h[4]], d = a[0] * b[1] - a[1] * b[0], x = p[0] - c[0], y = p[1] - c[1]; return [(x * b[1] - y * b[0]) / d, (a[0] * y - a[1] * x) / d]; }, med = l => l.sort((x, y) => x - y)[l.length >> 1];
  for (let turn = 0; turn < 3 && got.length > 1 && spent() < 12500; turn++) {
    const H = [], V = [], n0 = got.length; for (const g of got) for (const o of got) if (o !== g) { const [u, v] = frame(g, mid(o.q)); if (u > .9 && u < 1.5 && Math.abs(v) < .2) H.push([u, v]); if (v > .9 && v < 1.4 && Math.abs(u) < .25) V.push([u, v]); }
    const su = H.length ? [med(H.map(x => x[0])), med(H.map(x => x[1]))] : null, sv = V.length ? [med(V.map(x => x[0])), med(V.map(x => x[1]))] : null, tried = [];
    for (const g of got.slice()) for (const [st, k] of [[su, 1], [su, -1], [sv, 1], [sv, -1]]) {
      if (!st || spent() > 12500) continue; const h = homo(g.q), q = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([a, b]) => warp(h, a + st[0] * k, b + st[1] * k).slice(0, 2)), c = mid(q); if (out(q) || got.some(o => inside(o.q, c)) || tried.some(d => dist(d, c) < size() * .02)) continue; tried.push(c);
      const r = read(im, q, false); if (good(r, true)) take(r);
    }
    if (got.length === n0) break;
  }
  near(13000, [.99, 1.05, 1.11], LITE);
  if (got.length > 2) { const m = size(); for (let i = got.length; i--;) if (got[i].s < .8 && Math.abs(Math.sqrt(area4(got[i].q)) / m - 1) > .2) got.splice(i, 1); } // en una toma todas miden casi lo mismo
  // formas de carta que no se reconocieron: se muestran para elegirlas a mano
  const z = size(), left = []; for (const x of doubt.sort((a, b) => (b.read?.s || 0) - (a.read?.s || 0) || b.v - a.v)) { if (x.v < 2 || clash(x.q) || clash(x.q, left) || (z ? Math.abs(x.z / z - 1) > .22 : !x.read) || !okShape(x.r)) continue; const r = x.read || read(im, x.q); left.push(r ? { ...r, sure: false } : { q: x.q, top: [], sure: false, s: 0 }); }
  return { l: inOrder([...got.map(g => ({ ...g, sure: g.s >= .72 || g.gap >= .2 || got.length < 4 })), ...left]), ms: spent(), shapes: shapes.length };
}
