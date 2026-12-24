'use strict';
/* Lee el registro de batalla que copia Pokémon TCG Live (inglés, español y portugués). Se carga antes que app.js. */
function readLive(txt, knownMe) { // -> {names, me, res, first, turns, seen:{nombre: [cartas]}}; no guarda nombres de rivales
  const L = txt.replace(/\r/g, '').replace(/[’`]/g, "'").replace(/\((?:[a-z0-9.-]+)_\w+\)\s*/gi, '').split('\n').map(s => s.trim()), names = [], hands = {}; let own = '';
  for (let i = 0; i < L.length; i++) { const m = L[i].match(/^(.+?) (?:drew \d+ cards? for the opening hand|ha robado \d+ cartas? de la mano inicial|robó \d+ cartas? de la mano inicial|comprou \d+ cartas? para a mão inicial)/i); if (!m) continue; if (!names.includes(m[1])) names.push(m[1]); for (let j = i + 1; j < Math.min(i + 3, L.length); j++) if (/^•/.test(L[j])) { own = own || m[1]; hands[m[1]] = L[j]; } else if (!/^-/.test(L[j])) break; }
  if (names.length !== 2) return null; const me = own || names.find(n => norm(n) === norm(knownMe || '')) || '', out = { names, me, win: '', first: '', turns: 0, seen: { [names[0]]: [], [names[1]]: [] } }, other = n => names.find(x => x !== n);
  const see = (n, c) => { c = c.replace(/[.!¡]+$/, '').trim(); if (c && !out.seen[n].includes(c)) out.seen[n].push(c); }; let multi = '', turn = '';
  for (const raw of L) {
    if (multi && /^•/.test(raw)) { raw.slice(1).split(', ').forEach(c => see(multi, c)); multi = ''; continue; } const s = raw.replace(/^-\s*/, ''); multi = '';
    const t = names.find(n => s === `${n}'s Turn` || s === `Turno de ${n}` || s.replace(/^.*?- /, '') === `${n}'s Turn`); if (t) { out.turns++; turn = turn || t; continue; }
    const w = s.match(/^.+\. (.+?) (?:wins|ha ganado|ganó|venceu)\.?$/); if (w && names.includes(w[1])) { out.win = w[1]; continue; }
    const n = names.filter(n => s.startsWith(n + ' ') || s.startsWith(n + "'s ")).sort((a, b) => b.length - a.length)[0]; if (!n) continue; const r = s.slice(n.length).trim(); let m;
    if (/^(decided to go first|ha decidido empezar en primer|decidió empezar en primer|decidiu jogar primeiro)/.test(r)) out.first = n; else if (/^(decided to go second|ha decidido empezar en segundo|decidió empezar en segundo|decidiu ser o segundo)/.test(r)) out.first = other(n);
    else if (/^(drew|ha robado|robó|comprou) \d+ .*(Bench|Banca|Banco)/.test(r)) multi = n;
    else if ((m = r.match(/^(?:played|ha puesto en juego a|puso en juego a|jogou) (.+?) (?:to the (?:Active Spot|Bench)|en el Puesto Activo|en la Banca|no Campo Ativo|no Banco)/) || r.match(/^(?:drew|ha robado|robó|comprou) (.+?) (?:and played it to the|y lo (?:ha colocado|colocó|ha puesto|puso) en|e a jogou no)/) || r.match(/^'s (.+?) used /))) see(n, m[1]);
    else if ((m = r.match(/^evolved (.+?) to (.+?)(?: in the Active Spot| on the Bench)?\.?$/) || r.match(/^(?:ha hecho|hizo) que (?:el )?(.+?)(?: del Puesto Activo| en Banca)? evolucione a (.+?)\.?$/) || r.match(/^evoluiu (.+?) para (.+?)(?: no Campo Ativo| no Banco)?\.?$/))) { see(n, m[1]); see(n, m[2]); }
  }
  out.first = out.first || turn; return out;
}
const isPoke = c => c && !/Trainer|Energy/.test(tyOf(c)), nmHas = (c, s) => c.nm.split('|').includes(s);
function guessDeck(seen) { // qué mazo es, según los Pokémon que aparecieron
  const S = seen.map(norm); let best = null; for (const d of metaAll()) { const P = d.l.map(([c]) => byId.get(c)).filter(isPoke), main = byId.get(d.c); if (!main || !S.some(s => nmHas(main, s))) continue; const hit = S.filter(s => P.some(c => nmHas(c, s))).length, sc = hit - (S.length - hit) * .7 + norm(d.name).split(/\s+/).filter(w => w.length > 3 && S.some(s => s.includes(w))).length; if (!best || sc > best.sc) best = { n: d.name, sc }; }
  if (best && best.sc > 0) return best.n; const known = seen.filter(s => { const k = norm(s); return cards.some(c => nmHas(c, k) && isPoke(c)); }), big = known.filter(s => / (ex|V|VMAX|VSTAR)$/i.test(s)); return (big.at(-1) || known.at(-1) || '').replace(/ (ex|V|VMAX|VSTAR)$/i, '');
}
function myDeck(seen) { const S = seen.map(norm); let b = null; for (const d of all('deck')) { const P = (d.lines || []).map(l => byId.get(l.c)).filter(isPoke); if (!P.length || !S.length) continue; const f = S.filter(s => P.some(c => nmHas(c, s))).length / S.length; if (f >= .6 && (!b || f > b.f)) b = { id: d.id, f }; } return b?.id || ''; }
const liveKey = t => { let h = 5381; for (const c of t.replace(/\s+/g, '')) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return 'live' + h.toString(36) + t.length.toString(36); };
function liveSheet(err = '') {
  cur = { k: 'live' }; sheet(`${head('Traer de TCG Live')}<ol class="stp"><li>Al terminar la partida en TCG Live, abre el <b>registro de batalla</b> y cópialo.</li><li>Vuelve aquí y toca <b>Pegar partida</b>.</li></ol>${err ? `<p class="loss" role="alert">${esc(err)}</p>` : ''}${navigator.clipboard?.readText ? '<button class="pri big1" data-a="livepaste">Pegar partida</button>' : ''}<label>O pégalo aquí<textarea id="livet" rows="5" autocomplete="off" spellcheck="false"></textarea></label><p class="dim">Se guarda el resultado, quién partió y los mazos. El nombre de tu rival no se guarda.</p>`);
}
async function takeLive(t) {
  const x = readLive(t, ls.get('ptcgl')); if (!x) return liveSheet(t.trim() ? 'Eso no parece un registro de TCG Live. Cópialo completo, desde el principio de la partida.' : 'No hay nada copiado todavía.');
  const now = cur = { k: 'live', x, id: liveKey(t), me: x.me, txt: t }; const old = recs.get(cur.id); if (old && !old.del && old.an) { await keepLog(old.id, anon(t, x, x.me || x.names[0])); reviewSheet(old.id); return toast('Esta partida ya estaba guardada'); } await Promise.race([loadSup(), new Promise(r => setTimeout(r, 4000))]); if (cur === now) drawLive();
}
function drawLive() {
  const { x, me } = cur; if (!me) return sheet(`${head('¿Cuál eres tú?')}<div class="two">${x.names.map((n, i) => `<button class="big1" data-a="liveme" data-i="${i}">${esc(n)}</button>`).join('')}</div>`);
  const op = x.names.find(n => n !== me), D = all('deck').sort((a, b) => a.name.localeCompare(b.name)), mine = myDeck(x.seen[me]), guess = guessDeck(x.seen[me]), opp = guessDeck(x.seen[op]), res = x.win ? x.win === me ? 'W' : 'L' : 'T';
  sheet(`${head('Tu partida')}<div class="lvr ${res}"><b>${{ W: 'Ganaste', L: 'Perdiste', T: 'Sin resultado' }[res]}</b><span>${x.turns} ${x.turns === 1 ? 'turno' : 'turnos'}${x.first ? ` · partiste ${x.first === me ? 'primero' : 'segundo'}` : ''}</span></div>
  ${x.win ? '' : '<p class="dim">El registro no dice quién ganó. Elígelo aquí.</p>'}<label>Resultado<select id="lvres">${opts({ W: 'Ganada', L: 'Perdida', T: 'Empate' }, res)}</select></label>
  <label>Tu mazo<select id="lvdk">${D.map(d => `<option value="${esc(d.id)}"${d.id === mine ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}<option value=""${mine ? '' : ' selected'}>${esc(guess || 'Otro mazo')}</option></select></label>
  <label>Mazo rival<input id="lvop" value="${esc(opp)}" list="lvn" autocomplete="off" placeholder="No lo reconocí, escríbelo"></label><datalist id="lvn">${oppList(all('game')).map(o => `<option value="${esc(o)}">`).join('')}</datalist>
  ${x.seen[op].length ? `<p class="dim">Le viste: ${esc(x.seen[op].slice(0, 10).join(', '))}</p>` : ''}<button class="pri big1" data-a="livesave">Guardar y ver el repaso</button>`); cur.guess = guess; const log = cur.txt ? anon(cur.txt, x, me) : ''; cur.log = log; cur.an = log ? review(log) : null;
}
const LIVE = {
  live: () => liveSheet(), livepaste: async () => { try { takeLive(await navigator.clipboard.readText()); } catch { toast('Tu navegador no dio permiso. Pégalo en el cuadro.'); $('#livet')?.focus(); } }, liveme: e => { cur.me = cur.x.names[+e.i]; drawLive(); },
  livesave: async () => { const { x, me, id, guess, log, an } = cur, d = $('#lvdk').value, typed = $('#lvop').value.trim(), known = all('game').find(y => norm(y.opp || '') === norm(typed)), res = $('#lvres').value, old = recs.get(id); ls.set('ptcgl', me); if (!an) close(); put({ id, type: 'game', deck: d, ...d ? {} : { dname: guess }, opp: known?.opp || typed, res, first: x.first ? x.first === me : null, date: old && !old.del ? old.date : today(), note: old?.note || '', net: 1, tn: x.turns, ...an ? { an } : {} }, `${{ W: 'Ganada', L: 'Perdida', T: 'Empate' }[res]}${typed ? ' contra ' + typed : ''}`); if (an) { await keepLog(id, log); reviewSheet(id); } },
};
