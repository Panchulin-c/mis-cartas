// Avisos web cifrados (RFC 8291 y 8292) solo con lo que trae el navegador o Deno. Sin librerías.
const te = new TextEncoder(), S = crypto.subtle;
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await S.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SG = { name: 'ECDSA', namedCurve: 'P-256' };
// solo los servicios de avisos de los navegadores: nunca otra dirección
export const okHost = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && !x.username && (/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/.test(x.hostname) || /\.(push\.apple\.com|notify\.windows\.com)$/.test(x.hostname)); } catch { return false; } };
export async function newKeys() { const k = await S.generateKey(SG, true, ['sign', 'verify']); return { pub: b64(await S.exportKey('raw', k.publicKey)), priv: JSON.stringify(await S.exportKey('jwk', k.privateKey)) }; }
export async function seal(text, p256dh, auth) {
  const ua = un64(p256dh), k = await S.generateKey(EC, true, ['deriveBits']), me = new Uint8Array(await S.exportKey('raw', k.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const sh = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', ua, EC, false, []) }, k.privateKey, 256)), ikm = await hkdf(un64(auth), sh, cat(te.encode('WebPush: info\0'), ua, me), 32);
  const key = await S.importKey('raw', await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), me, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, cat(te.encode(text), new Uint8Array([2])))));
}
export async function vapid(url, sub, pub, priv) {
  const j = o => b64(te.encode(JSON.stringify(o))), t = `${j({ typ: 'JWT', alg: 'ES256' })}.${j({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })}`;
  const jwk = JSON.parse(priv), k = await S.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, SG, false, ['sign']); return `vapid t=${t}.${b64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, te.encode(t)))}, k=${pub}`;
}
export async function send(d, msg, K, sub, go = fetch) { // 'ok', 'fuera' si ese equipo ya no existe, o 'falla'
  if (!okHost(d.e)) return 'fuera';
  try {
    const body = await seal(JSON.stringify(msg), d.p, d.a), call = async () => go(d.e, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { authorization: await vapid(d.e, sub, K.pub, K.priv), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' }, body });
    let r = await call(); if (r.status === 429 || r.status >= 500) { await new Promise(x => setTimeout(x, 1500)); r = await call(); } if (!r.ok) console.log('aviso', new URL(d.e).hostname, r.status);
    return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'fuera' : 'falla';
  } catch (e) { console.log('aviso', String(e?.name)); return 'falla'; }
}
// cartas de Busco que hoy están a su precio
export function bajas(W, P, V, fx, C) {
  const names = new Map(), out = [], want = new Set(W.map(w => w.c)); for (const c of C?.cards || []) { const id = `${C.sets[c[0]]?.[0]}-${c[1]}`; if (want.has(id)) names.set(id, c[2]); }
  for (const w of W) {
    const i = w.c.lastIndexOf('-'), s = w.c.slice(0, i), l = w.c.slice(i + 1), usd = w.v ? V?.v?.[w.v]?.[s]?.[l] : P?.s?.[s]?.[l]; if (!(w.max > 0) || !fx[w.cur] || !names.has(w.c)) continue;
    const p = !w.v && w.tm > 0 ? w.tm / fx.CLP * fx[w.cur] : usd > 0 ? usd * fx[w.cur] : 0; if (p > 0 && p <= w.max) out.push({ u: w.u, c: w.c, n: names.get(w.c), p: new Intl.NumberFormat('es-CL', { style: 'currency', currency: w.cur, maximumFractionDigits: w.cur === 'CLP' ? 0 : 2 }).format(p) });
  }
  return out;
}
