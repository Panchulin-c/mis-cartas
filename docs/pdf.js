'use strict';
/* PDF de imágenes a página completa, tamaño carta. Se carga antes que app.js. */
const PGW = 1275, PGH = 1650; // 150 puntos por pulgada
const newPage = () => { const k = document.createElement('canvas'); k.width = PGW; k.height = PGH; const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PGW, PGH); x.textBaseline = 'alphabetic'; return [k, x]; };
const jpgOf = async k => new Uint8Array(await (await new Promise(r => k.toBlob(r, 'image/jpeg', .86))).arrayBuffer());
function mkPdf(J, name) { // J: bytes JPEG, uno por página
  const E = new TextEncoder(), P = [], at = []; let n = 0; const w = s => { const b = typeof s === 'string' ? E.encode(s) : s; P.push(b); n += b.length; }, obj = (i, s, b) => { at[i] = n; w(`${i} 0 obj\n${s}`); if (b) { w('\nstream\n'); w(b); w('\nendstream'); } w('\nendobj\n'); };
  w('%PDF-1.4\n'); w(Uint8Array.of(37, 226, 227, 207, 211, 10)); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${J.length}/Kids[${J.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  J.forEach((b, i) => { const p = 3 + i * 3, c = E.encode(`q 612 0 0 792 0 0 cm /I Do Q`); obj(p, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</I ${p + 2} 0 R>>>>/Contents ${p + 1} 0 R>>`); obj(p + 1, `<</Length ${c.length}>>`, c); obj(p + 2, `<</Type/XObject/Subtype/Image/Width ${PGW}/Height ${PGH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${b.length}>>`, b); });
  const x = n, N = 3 + J.length * 3; w(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({ length: N - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${N}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); return new File(P, name, { type: 'application/pdf' });
}
const canPdf = () => !!navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] });
const givePdf = async f => { if (canPdf()) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } download(f.name, f.type, f); };
const cutTxt = (x, t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t.trim() + '…'; };
