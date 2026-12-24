'use strict';
/* Repaso de una partida de TCG Live: carrera de premios, avisos por turno y errores que se repiten. Se carga antes que app.js. */
let supSet = null, supWait = null;
async function loadSup() { // nombres de los Partidarios, en todos los idiomas del catálogo
  if (supSet) return; const mk = l => { const en = new Set(l), s = new Set(); for (const c of cards) if (en.has(norm(c.en))) for (const n of c.nm.split('|')) s.add(n); supSet = s; };
  const old = await kvGet('sup').catch(() => null); if (old?.l && Date.now() - old.at < 30 * 24 * HOUR) return mk(old.l);
  try { const r = await getJson(`${API}/en/cards?trainerType=eq:Supporter`), l = [...new Set(r.map(x => norm(x.name)))]; if (l.length < 50) throw 0; kvSet('sup', { at: Date.now(), l }); mk(l); } catch { if (old?.l) mk(old.l); }
}
const isEn = n => /energ/i.test(n), isSup = n => !!supSet?.has(norm(n)), anon = (t, x, me) => { // deja "Yo" y "Rival" en vez de los nombres de usuario
  const op = x.names.find(n => n !== me), q = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return [[me, 'Yo'], [op, 'Rival']].sort((a, b) => b[0].length - a[0].length).reduce((s, [n, a]) => s.replace(new RegExp(`(^|[\\s¡])${q(n)}(?=$|[\\s'’.!,])`, 'gm'), `$1${a}`), t); };
function analyze(txt) { // txt con "Yo" y "Rival"
  const L = txt.replace(/\r/g, '').replace(/[’`]/g, "'").replace(/\((?:[a-z0-9.-]+)_\w+\)\s*/gi, '').split('\n').map(s => s.trim()), P = ['Yo', 'Rival'], T = []; let t = null, hand = [], play = { Yo: 0, Rival: 0 }, over = false, mul = 0;
  const has = c => hand.findIndex(h => norm(h) === norm(c)), out = c => { const i = has(c); if (i >= 0) { hand.splice(i, 1); return true; } return false; }, list = i => /^•/.test(L[i + 1] || '') ? L[i + 1].slice(1).split(', ').map(s => s.trim()) : null, num = s => /^\d+$/.test(s) ? +s : 1;
  const end = () => { if (!t) return; t.hand = hand.slice(); t.pokes = { ...play }; };
  for (let i = 0; i < L.length; i++) {
    const raw = L[i], sub = /^-/.test(raw), s = raw.replace(/^-\s*/, ''); if (!s || /^•/.test(s)) continue; let m;
    const who = P.find(n => s === `${n}'s Turn` || s === `Turno de ${n}` || s.endsWith(`- ${n}'s Turn`)); if (who) { end(); t = { n: T.length + 1, who, pz: { Yo: 0, Rival: 0 }, ko: [], en: 0, sup: '', atk: null, use: '', stop: false }; T.push(t); continue; }
    if (/(?:wins|ha ganado|ganó|venceu)\.?$/.test(s) && /\. (Yo|Rival) /.test(s)) { over = true; if (t) t.last = true; continue; }
    if ((m = s.match(/^¡?(?:El )?(.+?) de (Yo|Rival) (?:ha quedado Fuera|quedó Fuera|foi Nocauteado)/)) || (m = s.match(/^(Yo|Rival)'s (.+?) was Knocked Out/))) { const own = P.includes(m[1]) ? m[1] : m[2], c = own === m[1] ? m[2] : m[1]; play[own]--; t?.ko.push([own, c]); continue; }
    if ((m = s.match(/^(Yo|Rival) (?:took|ha cogido|tomó|pegou) (?:an?|una|uma|(\d+)) (?:Prize|carta de Premio|cartas de Premio|carta de Prêmio|cartas de Prêmio)/i))) { if (t) t.pz[m[1]] += m[2] ? +m[2] : 1; continue; }
    if ((m = s.match(/^(.+?) was added to Yo's hand/) || s.match(/^Se (?:ha añadido|añadió) (.+?) a la mano de Yo/) || s.match(/^(.+?) foi adicionada à mão de Yo/))) { if (!/^(a card|una carta|uma carta)$/i.test(m[1])) hand.push(m[1]); continue; }
    if (/^(Pokémon Checkup|Chequeo Pokémon|Checkup Pokémon|Checape Pokémon)/i.test(s)) { if (t) t.chk = true; continue; }
    if ((m = s.match(/^(Yo|Rival)'s (.+?) used (.+?)(?: on .+? for (\d+) damage.*)?\.?$/)) || (m = s.match(/^El (.+?) de (Yo|Rival) (?:ha usado|usó) (.+?)\.?$/)) || (m = s.match(/^(.+?) de (Yo|Rival) usou (.+?)(?: em .+? para causar (\d+) pontos.*)?\.?$/))) { const n = P.includes(m[1]) ? m[1] : m[2], c = n === m[1] ? m[2] : m[1]; if (t && n === t.who && !sub && !t.chk) { t.use = [c, m[3]]; t.snap = hand.slice(); if (m[4]) t.atk = [c, m[3], +m[4]]; } continue; }
    if ((m = s.match(/^El (.+?) de (Yo|Rival) (?:ha infligido|infligió) (\d+) puntos de daño usando (.+?) contra /))) { if (t && m[2] === t.who && !t.chk) { t.atk = [m[1], m[4], +m[3]]; t.snap = hand.slice(); } continue; }
    const n = P.find(n => s.startsWith(n + ' ')); if (!n) continue; const r = s.slice(n.length + 1), me = n === 'Yo'; let k;
    if (/^(ended their turn|ha terminado su turno|terminó su turno|encerrou seu turno|didn't take an action|no ha actuado|no realizó una acción|não tomou sua ação)/.test(r)) { if (t) t.stop = true; }
    else if (/^(?:took|ha declarado|declaró|comprou) .*(?:mulligan|nova mão|novas mãos)/.test(r)) { if (me) mul++; }
    else if (/opening hand|mano inicial|mão inicial/.test(r)) { if (me) { for (let j = i + 1; j < i + 4; j++) if (/^•/.test(L[j] || '')) { hand = L[j].slice(1).split(', ').map(s => s.trim()); break; } } }
    else if ((k = r.match(/^(?:drew|ha robado|robó|comprou) (\d+) .*(?:Bench|Banca|Banco)/))) play[n] += +k[1];
    else if ((k = r.match(/^(?:drew|ha robado|robó|comprou) (.+?) (?:and played it to the (?:Active|Bench)|y lo (?:ha colocado|colocó|ha puesto|puso) en|e a jogou no)/))) play[n]++;
    else if ((k = r.match(/^(?:drew|ha robado|robó|comprou) (.+?)\.?$/))) { if (me) { if (/^(\d+|una|uma|a) (?:more )?(?:cards?|cartas?|mais)/i.test(k[1])) (list(i) || []).forEach(c => hand.push(c)); else hand.push(k[1]); } }
    else if ((k = r.match(/^(?:moved|ha movido|movió|moveu) (?:.+?'s )?(.+?)(?: de (?:Yo|Rival))? (?:to their hand|a su mano|para a mão)/))) { if (me) { if (/^\d+ /.test(k[1])) (list(i) || []).forEach(c => hand.push(c)); else hand.push(k[1]); } }
    else if (/^(?:discarded|ha descartado|descartó|descartou) /.test(r)) { if (me) (list(i) || [r.replace(/^\S+(?: descartado)? /, '').replace(/\.$/, '')]).forEach(out); }
    else if (/^(?:shuffled|ha puesto|puso|put|embaralhou) .*(?:into their deck|of their deck|su baraja|su mazo|deck)/.test(r) && !/^(?:shuffled) their deck/.test(r)) { if (me) { const l = list(i), c = r.match(/^(?:shuffled|ha puesto|puso|put|embaralhou) (.+?) (?:into|on|en|no) /); if (l) { l.forEach(out); } else if (c && !/^\d/.test(c[1])) out(c[1]); else if (c) hand = []; } }
    else if ((k = r.match(/^(?:played|ha puesto en juego a|puso en juego a|jogou) (.+?) (?:to the (?:Active Spot|Bench)|en el Puesto Activo|en la Banca|no Campo Ativo|no Banco)/))) { play[n]++; if (me) out(k[1]); }
    else if ((k = r.match(/^(?:played|ha jugado|jugó|ha puesto en juego la carta de Estadio|puso en juego la carta de Estadio|jogou) (.+?)(?: to the Stadium spot| como Estádio)?\.?$/))) { if (me) out(k[1]); if (t && isSup(k[1])) t.sup = k[1]; }
    else if ((k = r.match(/^(?:attached|ha unido|unió|ligou) (.+?) (?:to|al?|a) /))) { if (!sub) { if (me) out(k[1]); if (t && isEn(k[1])) t.en++; } }
    else if ((k = r.match(/^evolved .+? to (.+?)(?: in the Active Spot| on the Bench)?\.?$/) || r.match(/^(?:ha hecho|hizo) que .+? evolucione a (.+?)\.?$/) || r.match(/^evoluiu .+? para (.+?)(?: no Campo Ativo| no Banco)?\.?$/))) { if (me) out(k[1]); }
  }
  end(); for (const x of T) if (!x.atk && !x.stop && !x.last && x.use) x.atk = [...x.use, 0]; for (const x of T) if (x.atk && !x.stop && x.snap) x.hand = x.snap; // el turno que no se termina a mano terminó con un ataque
  return { T, mul };
}
const joinY = (s, x, i, l) => s + (i ? i === l.length - 1 ? ' y ' : ', ' : '') + x;
function review(txt) { // resumen corto, que se guarda con la partida
  const { T, mul } = analyze(txt); if (!T.length) return null; const A = [], my = T.filter(t => t.who === 'Yo'), op = T.filter(t => t.who === 'Rival'), first = T[0].who === 'Yo', nth = l => { const i = l.findIndex(t => t.atk); return i < 0 ? 0 : i + 1; }, fa = nth(my), oa = nth(op); let me = 6, ri = 6;
  const p = T.map(t => { me = Math.max(0, me - t.pz.Yo); ri = Math.max(0, ri - t.pz.Rival); return [me, ri]; });
  T.forEach((t, i) => {
    const mineN = my.indexOf(t) + 1;
    if (t.who === 'Yo' && !t.last) {
      const e = t.hand.find(isEn), s = supSet && !(first && mineN === 1) && !t.sup && t.hand.find(isSup); if (!t.en && e) A.push([t.n, 'e', e]); if (s) A.push([t.n, 's', s]);
      if (!t.atk && !(first && mineN === 1) && mineN >= 2) A.push([t.n, 'a']); if (t.pokes.Yo === 1 && mineN <= 3) A.push([t.n, 'b']);
    }
    if (t.pz.Rival >= 2) A.push([t.n, 'p', t.ko.filter(k => k[0] === 'Yo').map(k => k[1]).reduce(joinY, ''), t.pz.Rival]); if (t.pz.Yo >= 2) A.push([t.n, 'g', t.ko.filter(k => k[0] === 'Rival').map(k => k[1]).reduce(joinY, ''), t.pz.Yo]);
  });
  let turn = 0; for (let i = 0; i < p.length; i++) { const d = p[i][1] - p[i][0], b = i ? p[i - 1][1] - p[i - 1][0] : 0; if (d < 0 && b >= 0) turn = -T[i].n; else if (d > 0 && b <= 0) turn = T[i].n; } // último cambio de mando: negativo si quedé atrás
  return { f: first ? 1 : 0, p, a: A.slice(0, 40), fa, oa, mt: my.length, mul, tn: turn };
}
const AN = { // código: [título, por qué]
  e: ['No uniste energía', x => `Terminaste con ${x[2]} en la mano. Cada turno sin unir energía suele atrasar un turno tu ataque.`], s: ['No jugaste ningún Partidario', x => `Tenías ${x[2]} en la mano. Revisa si te servía en ese momento, porque solo puedes jugar uno por turno y no se recupera.`],
  a: ['No atacaste', () => 'Un turno sin atacar le regala tiempo a tu rival. Revisa si podías subir a otro Pokémon o llegar a la energía.'], b: ['Quedaste con un solo Pokémon en juego', () => 'Si te lo debilitaban, perdías ahí mismo. Busca primero llenar la Banca.'],
  p: ['Tu rival tomó {n} premios', x => `${x[2] ? `Perdiste a ${x[2]}. ` : ''}${/ y /.test(x[2]) ? 'Cayeron juntos: revisa si podías retirar o proteger a los que ya estaban dañados.' : 'Revisa si podías dejar adelante un Pokémon que diera menos premios.'}`], g: ['Tomaste {n} premios', x => x[2] ? `Debilitaste a ${x[2]}.` : 'Un gran turno.'],
};
function raceSvg(an) { // premios que le quedan a cada uno
  const n = an.p.length, X = i => i / n * 100, Y = v => 4 + (6 - v) / 6 * 92, path = k => `M0 ${Y(6)}` + an.p.map((v, i) => `H${X(i + 1).toFixed(2)}V${Y(v[k]).toFixed(2)}`).join(''), z = an.p.at(-1), close_ = Math.abs(Y(z[0]) - Y(z[1])) < 13, dy = k => close_ ? (z[0] === z[1] ? k : z[k] < z[1 - k]) ? 7 : -7 : 0;
  return `<figure class="chart"><figcaption><span class="vtip" id="rtip">Premios que faltan por tomar</span></figcaption><div class="race" role="img" aria-label="Al final te faltaban ${z[0]} premios y a tu rival ${z[1]}"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${an.tn ? `<rect class="tp" x="${X(Math.abs(an.tn) - 1)}" y="0" width="${100 / n}" height="100"/>` : ''}<path class="gr" d="M0 ${Y(3)}H100M0 ${Y(0)}H100"/><path class="ri" d="${path(1)}"/><path class="yo" d="${path(0)}"/></svg><b class="yo num" style="top:${Y(z[0]) + dy(0)}%">Tú ${z[0]}</b><b class="ri num" style="top:${Y(z[1]) + dy(1)}%">Rival ${z[1]}</b></div><div class="ax dim num"><span>Turno 1</span><span>Turno ${n}</span></div></figure>`;
}
function reviewHtml(x) {
  const an = x.an, by = new Map(), bad = an.a.filter(a => a[1] !== 'g'), W = x.res === 'W', who = n => (n % 2 === 1) === !!an.f; for (const a of an.a) (by.get(a[0]) || by.set(a[0], []).get(a[0])).push(a);
  const first = an.fa ? an.oa ? an.fa > an.oa ? `Atacaste recién en tu turno ${an.fa}; tu rival, en su turno ${an.oa}.` : an.fa < an.oa ? `Atacaste antes que tu rival: tu turno ${an.fa} contra su turno ${an.oa}.` : `Los dos atacaron por primera vez en su turno ${an.fa}.` : `Atacaste desde tu turno ${an.fa}.` : 'No alcanzaste a atacar.';
  const key = an.tn < 0 ? `Quedaste atrás en el turno ${-an.tn}${W ? ', pero igual ganaste' : -an.tn === an.p.length ? ' y ahí terminó la partida' : ' y no lograste recuperarte'}.` : an.tn > 0 ? `Tomaste la ventaja en el turno ${an.tn}${W ? ' y no la soltaste' : ', pero no alcanzó'}.` : 'Nadie se despegó en premios.';
  return `${raceSvg(an)}<div class="stp0"><p><b>${key}</b> ${first}${an.mul ? ` Partiste con ${an.mul} ${an.mul === 1 ? 'mulligan' : 'mulligans'}.` : ''}</p></div>
  ${an.a.length ? `<h2>Turno a turno</h2>${[...by].map(([n, l]) => `<div class="tn${Math.abs(an.tn) === n ? ' key' : ''}"><b class="tnb num" aria-label="Turno ${n}">${n}</b><div><small>${who(n) ? 'Tu turno' : 'Turno del rival'}${Math.abs(an.tn) === n ? ' · aquí cambió la partida' : ''}</small>${l.map(a => `<p><strong class="${a[1] === 'g' ? 'win' : ''}">${AN[a[1]][0].replace('{n}', a[3])}.</strong> ${esc(AN[a[1]][1](a))}</p>`).join('')}</div></div>`).join('')}` : ''}
  ${bad.length ? '<p class="dim">Son cosas para revisar, no siempre errores: a veces guardar una carta era lo correcto.</p>' : '<p>No encontré turnos desaprovechados. Buen manejo.</p>'}`;
}
let logs = null; const getLogs = () => logs ||= kvGet('logs').then(l => l || {}, () => ({})); // una sola lectura, compartida
async function keepLog(id, t) { const l = await getLogs(); l[id] = t; const k = Object.keys(l); while (k.length > 40) delete l[k.shift()]; kvSet('logs', l); } // solo en este equipo, últimas 40
async function reviewSheet(id) {
  const x = recs.get(id); if (!x?.an) return; const me = cur = { k: 'rev', id }, l = await getLogs(); if (cur !== me) return;
  sheet(`${head(x.res === 'W' ? 'Cómo la ganaste' : x.res === 'L' ? 'Qué pasó en esta partida' : 'Repaso de la partida')}<p class="dim">${esc([deckOf(x), x.opp && 'contra ' + x.opp, fecha(x.date)].filter(Boolean).join(' · '))}</p>${versus(artOf1(x), artText(x.opp), deckOf(x), x.opp || '')}${reviewHtml(x)}
  ${l[id] ? `<div class="side"><h3><span>¿Quieres saber qué otra jugada tenías?</span></h3><p>Copia la partida con las preguntas listas y pégala en Claude.</p><button class="pri big1" data-a="ancopy" data-id="${esc(id)}">Copiar para analizar</button><p id="anout"></p></div>` : '<p class="dim">El análisis a fondo se puede copiar solo en el equipo donde pegaste la partida.</p>'}`);
}
function askText(x, log) {
  const d = recs.get(x.deck), l = (d?.lines || []).map(l => `${l.q} ${l.c ? `${byId.get(l.c)?.en || l.c} ${byId.has(l.c) ? `${setCode(byId.get(l.c))} ${byId.get(l.c).l}` : ''}` : l.n}`), av = x.an.a.filter(a => a[1] !== 'g').map(a => `- Turno ${a[0]}: ${AN[a[1]][0].replace('{n}', a[3])}. ${AN[a[1]][1](a)}`);
  return `Soy jugador de Pokémon TCG y quiero mejorar. Analiza esta partida de TCG Live que ${{ W: 'gané', L: 'perdí', T: 'empaté' }[x.res]}. Respóndeme en español simple.

Yo jugué ${deckOf(x)}. Mi rival jugó ${x.opp || 'un mazo que no reconocí'}. ${x.first === true ? 'Partí primero.' : x.first === false ? 'Partí segundo.' : ''}

Dime:
1. En qué turno se decidió la partida y por qué.
2. Las 3 jugadas mías que más me costaron. Para cada una: qué hice, qué otra jugada tenía con las cartas que se ven en el registro, y por qué era mejor.
3. Qué fue mala suerte y qué fue decisión mía.
4. Cómo jugar mejor este cruce la próxima vez, y si cambiarías alguna carta de mi mazo.
Usa solo lo que muestra el registro. Si no conoces el texto exacto de una carta, búscalo o dímelo, no lo inventes. No ves todas las cartas de mi mano ni la mano del rival.
${av.length ? `\nMi app marcó estos puntos, revisa si tienen sentido:\n${av.join('\n')}\n` : ''}${l.length ? `\nMi mazo:\n${l.join('\n')}\n` : ''}
Registro de la partida:
${log.trim()}`;
}
const HAB = [['e', 'dejaste energía en la mano sin unirla', 'Antes de terminar cada turno, pregúntate: ¿ya uní energía?'], ['s', 'terminaste un turno sin jugar el Partidario que tenías', 'Intenta jugar un Partidario todos los turnos, salvo que lo guardes para algo concreto.'], ['l', 'atacaste por primera vez en tu turno 3 o después', 'Prioriza preparar un atacante en los dos primeros turnos.'], ['o', 'tu rival atacó antes que tú', 'Revisa si tu mazo tiene suficientes cartas para partir rápido.'], ['b', 'quedaste con un solo Pokémon en juego al principio', 'Baja más Pokémon Básicos temprano, o suma cartas que los busquen.'], ['p', 'entregaste 2 o más premios en un turno', 'Cuida cuándo dejas adelante a tus Pokémon ex y a los que ya están dañados.']];
const habit = (an, k) => k === 'l' ? !an.fa && an.mt >= 3 || an.fa >= 3 : k === 'o' ? !!an.oa && (!an.fa || an.oa < an.fa) : an.a.some(a => a[1] === k);
function habitsHtml(L) { // lo que más se repite en las derrotas
  const G = L.filter(x => x.an), lo = G.filter(x => x.res === 'L'), wi = G.filter(x => x.res === 'W'); if (!G.length) return ''; if (lo.length < 3) return `<h2>Qué puedes mejorar</h2><p class="dim">Con ${3 - lo.length === 1 ? 'una derrota más' : `${3 - lo.length} derrotas más`} traídas de TCG Live, aquí verás qué se repite cuando pierdes.</p>`;
  const R = HAB.map(([k, t, tip]) => ({ t, tip, a: lo.filter(x => habit(x.an, k)).length, b: wi.filter(x => habit(x.an, k)).length })).map(r => ({ ...r, pa: r.a / lo.length, pb: wi.length ? r.b / wi.length : 0 })).filter(r => r.a >= 2 && r.pa >= .3 && r.pa >= r.pb).sort((a, b) => (b.pa - b.pb) - (a.pa - a.pb) || b.pa - a.pa).slice(0, 3);
  return `<h2>Qué puedes mejorar</h2>${R.length ? R.map(r => `<div class="hb"><p><b>En ${r.a} de tus ${lo.length} derrotas ${r.t}.</b>${wi.length ? ` <span class="dim">En tus victorias, ${r.b ? `${r.b} de ${wi.length}` : 'nunca'}.</span>` : ''}</p><p>${r.tip}</p></div>`).join('') : '<p class="dim">Tus derrotas no tienen un error que se repita. Mira el repaso de cada una.</p>'}`;
}
function raceTip(e) { const b = e.target.closest('.race'), x = recs.get(cur?.id), an = x?.an || cur?.an; if (!an) return; const q = b.getBoundingClientRect(), i = Math.max(0, Math.min(an.p.length - 1, Math.floor((e.clientX - q.left) / q.width * an.p.length))); $('#rtip').innerHTML = `<b class="num">Turno ${i + 1}:</b> te faltaban ${an.p[i][0]} y a tu rival ${an.p[i][1]}`; }
const REV = {
  rev: e => reviewSheet(e.id), ancopy: async e => { const t = askText(recs.get(e.id), (await getLogs())[e.id]), out = $('#anout'), go = '<a href="https://claude.ai/new" target="_blank" rel="noopener">Abrir Claude</a>'; try { await navigator.clipboard.writeText(t); out.innerHTML = `Copiado. ${go} y pégalo ahí.`; } catch { out.innerHTML = `Selecciona todo y cópialo. ${go}<textarea rows="6" readonly aria-label="Texto para copiar"></textarea>`; const a = out.querySelector('textarea'); a.value = t; a.select(); } },
};
