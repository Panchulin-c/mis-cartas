# Mapa simple de Valparaíso, Viña y Concón para docs/mapa.json. Se corre a mano, solo si se quiere rehacer: python3 mapa.py osm.json
# Datos © colaboradores de OpenStreetMap (ODbL), bajados de Overpass. Coordenadas: x = (lon - W) * C * K, y = (N - lat) * K.
import json, math, sys
W, S, E, N = -71.65, -33.075, -71.46, -32.895
C = math.cos(math.radians((S + N) / 2)); K = 10000 / ((E - W) * C); H = round((N - S) * K)
els = json.load(open(sys.argv[1]))['elements']; pt = lambda p: ((p['lon'] - W) * C * K, (N - p['lat']) * K)
def rdp(l, e):
    keep = {0, len(l) - 1}; st = [(0, len(l) - 1)]
    while st:
        a, b = st.pop(); (x1, y1), (x2, y2) = l[a], l[b]; d = math.hypot(x2 - x1, y2 - y1) or 1e-9; m, i = 0, 0
        for j in range(a + 1, b):
            q = abs((x2 - x1) * (y1 - l[j][1]) - (x1 - l[j][0]) * (y2 - y1)) / d if d > 1e-6 else math.hypot(l[j][0] - x1, l[j][1] - y1)
            if q > m: m, i = q, j
        if m > e: keep.add(i); st += [(a, i), (i, b)]
    return [l[i] for i in sorted(keep)]
def join(ways):
    L = [w[:] for w in ways]; go = True
    while go:
        go = False; ends = {}
        for i, w in enumerate(L):
            if w: ends.setdefault(w[0], []).append(i)
        for i, w in enumerate(L):
            if not w: continue
            while True:
                c = [j for j in ends.get(w[-1], []) if j != i and L[j]]
                if len(c) != 1: break
                w += L[c[0]][1:]; L[c[0]] = []; go = True
    return [w for w in L if w]
def path(ways, e, close=False):
    o = []
    for w in ways:
        r = [(round(x), round(y)) for x, y in rdp(w, e)]
        if len(r) < 2: continue
        s = f'M{r[0][0]} {r[0][1]}l' + ' '.join(f'{b[0] - a[0]} {b[1] - a[1]}' for a, b in zip(r, r[1:])); o.append(s.replace(' -', '-') + ('z' if close else ''))
    return ''.join(o)
W_ = lambda f: join([[pt(p) for p in e['geometry']] for e in els if f(e['tags'])])
coast = sorted(W_(lambda t: t.get('natural') == 'coastline'), key=len, reverse=True); print([(len(c), tuple(map(round, c[0])), tuple(map(round, c[-1]))) for c in coast[:6]])
main = coast[0]; a, b = main[0], main[-1]
sea = main + ([(-4000, b[1]), (-4000, a[1])]); sea = rdp(main, 5) + [(-4000, b[1]), (-4000, a[1])]
isl = [c for c in coast[1:] if c[0] == c[-1] and len(c) > 12]
out = {'b': [W, S, E, N], 'h': H, 'sea': path([sea], 0.1, True), 'r1': path(W_(lambda t: t.get('highway') in ('motorway', 'trunk', 'primary')), 7), 'r2': path(W_(lambda t: t.get('highway') == 'secondary'), 7), 'rv': path(W_(lambda t: t.get('waterway') == 'river'), 7)}
json.dump(out, open('docs/mapa.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in out.items() if isinstance(v, str)}, H)
