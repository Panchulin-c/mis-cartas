// Escribe docs/sumas.json: versión de la app y huella de cada archivo publicado. sw.js la usa para bajar solo lo que cambió.
//   node sumas.mjs         recalcula (al final de la actualización diaria y después de resolver un choque en git)
//   node sumas.mjs subir   además sube en uno el número de versión de la app; hay que hacerlo en cada publicación con cambios de código
import { readFileSync as rd, writeFileSync as wr, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
let v = +rd('docs/sw.js', 'utf8').match(/'app-(\d+)'/)[1];
if (process.argv[2] === 'subir') {
  for (const f of ['index.html', 'app.js', 'escaner.js']) { const p = 'docs/' + f, s = rd(p, 'utf8'); if (!s.includes('v=' + v)) throw new Error(`${f} no tiene v=${v}`); wr(p, s.replaceAll('v=' + v, 'v=' + (v + 1))); }
  wr('docs/sw.js', rd('docs/sw.js', 'utf8').replace(`'app-${v}'`, `'app-${v + 1}'`)); v++;
}
const f = {};
for (const e of readdirSync('docs', { recursive: true, withFileTypes: true })) {
  const p = `${e.parentPath}/${e.name}`.slice(5); if (!e.isFile() || /(^|\/)\./.test(p) || /^(sw\.js|sumas\.json|index\.html)$/.test(p)) continue;
  f[p] = createHash('sha256').update(rd('docs/' + p)).digest('hex').slice(0, 10);
}
wr('docs/sumas.json', JSON.stringify({ v, f: Object.fromEntries(Object.entries(f).sort(([a], [b]) => a < b ? -1 : 1)) }));
console.log(`versión ${v}, ${Object.keys(f).length} archivos`);
