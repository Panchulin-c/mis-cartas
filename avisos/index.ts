// Función de Supabase que manda los avisos al celular. La llama solo la base (ver private.av_llamar) con su propia clave.
import { bajas, newKeys, send } from './push.js';
const APP = 'https://mis-cartas-flax.vercel.app/', URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
const rpc = async (f: string, b: unknown) => { const r = await fetch(`${URL_}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: KEY, ...(KEY.startsWith('ey') ? { authorization: 'Bearer ' + KEY } : {}), 'content-type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json().catch(() => null); };
const file = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('sin datos'); return r.json(); };
Deno.serve(async (q: Request) => {
  const clave = q.headers.get('x-clave') || ''; if (q.method !== 'POST' || clave.length < 40) return new Response('no', { status: 403 });
  try {
    const b = await q.json().catch(() => ({}));
    if (b.tarea === 'claves') { const k = await newKeys(); return Response.json({ nuevas: await rpc('avisos_claves', { clave, pub: k.pub, priv: k.priv }) }); }
    if (b.tarea === 'precios') {
      const W = await rpc('avisos_buscadas', { clave }); if (W.length) { const [P, V, C, F] = await Promise.all([file(APP + 'precios.json'), file(APP + 'versiones.json').catch(() => null), file(APP + 'catalog.json'), file('https://open.er-api.com/v6/latest/USD')]); if (!(F.rates?.CLP > 0)) throw new Error('sin cambio'); await rpc('avisos_bajas', { clave, l: bajas(W, P, V, { USD: 1, EUR: F.rates.EUR, CLP: F.rates.CLP }, C) }); }
    }
    const t = await rpc('avisos_tomar', { clave }), R = await Promise.all((t.l || []).map(async (x: any) => [x.id, await send(x, x.m, t, APP)])), fuera = R.filter(x => x[1] === 'fuera').map(x => x[0]);
    if (fuera.length) await rpc('avisos_fuera', { clave, ids: [...new Set(fuera)] }); return Response.json({ ok: R.filter(x => x[1] === 'ok').length, n: R.length });
  } catch (e) { console.log(String((e as Error).message)); return new Response('error', { status: /40[0-9]$/.test(String((e as Error).message)) ? 403 : 500 }); }
});
