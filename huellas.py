"""Agrega a docs/huellas.* la huella visual de las cartas nuevas del catálogo (la usa docs/escaner.js).
La base (promedio y proyección, docs/huellas-base.bin) es fija: se calculó una vez con unas 25.000 cartas.
También anota en docs/imagenes.json qué cartas sin imagen en TCGdex tienen foto en TCGplayer.
Medido con fotos simuladas (giro, reflejo, desenfoque): 83 a 91% reconoce la carta y 0 a 1% la confunde, según qué tan bien puesta esté. Aciertos con puntaje > .6 y ventaja > .08."""
import json, io, os, time, urllib.request, urllib.parse, concurrent.futures as cf
import numpy as np
from PIL import Image
W, H, D, V, SCALE = 24, 33, 128, 1, 254
UA = {'User-Agent': 'mis-cartas (uso personal)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20).read()
load = lambda f, d: json.load(open(f)) if os.path.exists(f) else d
def feat(a):
    a = a.astype(np.float32).reshape(len(a), H, 2, W, 2, 3).mean((2, 4))
    return ((a - a.mean((1, 2), keepdims=True)) / (a.std((1, 2), keepdims=True) + 8)).reshape(len(a), -1)
def encode(a, mu, P):
    b = (feat(a) - mu) @ P; b /= np.linalg.norm(b, axis=1, keepdims=True)
    return np.clip(np.round(b * SCALE), -127, 127).astype(np.int8)
def main():
    cat = load('docs/catalog.json', None); meta = load('docs/huellas.json', None); extra = load('docs/imagenes.json', {})
    base = np.fromfile('docs/huellas-base.bin', np.float32); F = W * H * 3; mu, P = base[:F], base[F:].reshape(F, D)
    B = np.fromfile('docs/huellas.bin', np.int8).reshape(-1, D); have = set(meta['ids']); skip = set(meta.get('skip', []))
    todo = []
    for x in cat['cards']:
        s = cat['sets'][x[0]]; i = s[0] + '-' + x[1]; g = next((g for b, g in ((1, 'en'), (2, 'es'), (4, 'pt'), (8, 'ja')) if x[4] & b), None)
        if i not in have and i not in skip and not i.startswith('liga') and (g or not i.startswith('ja:')): todo.append((i, g, s, x))
    liga = load('docs/liga.json', {}) # las de Prize Pack se ven distintas (sello, brillo): llevan huella propia, id|l e id|m
    for i, o in liga.items():
        if o[5]: # ficha propia: huella normal, salvo que repita la imagen de otra carta
            if o[5] == 1 and i not in have: todo.append((i, o[0], None, None))
            continue
        for k, n in (('l', o[0]), ('m', o[2]), ('g', o[7] if len(o) > 7 else 0)):
            if (o[4] or k == 'g') and n and i + '|' + k not in have and (k != 'm' or n != o[0]): todo.append((i + '|' + k, n, None, None))
    pre = load('docs/pre.json', {}) # prerelease: la carta normal con sello (id|p), y la foto de las promos que TCGdex no tiene
    todo = [(i, pre[i], None, None) if s and type(pre.get(i)) is int and not (g and s[5]) else (i, g, s, x) for i, g, s, x in todo]
    todo += [(i + '|p', o[0], None, None) for i, o in pre.items() if type(o) is list and i + '|p' not in have]
    def one(t):
        i, g, s, x = t
        try:
            if s is None: u = f'https://tcgplayer-cdn.tcgplayer.com/product/{g}_in_200x200.jpg'; n = g if pre.get(i) == g else 0 # la app usa esa misma foto
            elif g and s[5]: u = f'https://assets.tcgdex.net/{g}/{s[5]}/{x[1]}/low.webp'; n = 0
            else:
                d = json.loads(get('https://api.tcgdex.net/v2/en/cards/' + urllib.parse.quote(i)))
                ids = [v.get('productId') for v in ((d.get('pricing') or {}).get('tcgplayer') or {}).values() if isinstance(v, dict)] + [(v.get('thirdParty') or {}).get('tcgplayer') for v in d.get('variants_detailed') or [] if not v.get('stamp')]
                n = next((v for v in ids if v), 0)
                if not n: return i, None, 0
                u = f'https://tcgplayer-cdn.tcgplayer.com/product/{n}_in_200x200.jpg'
            return i, np.asarray(Image.open(io.BytesIO(get(u))).convert('RGB').resize((W * 2, H * 2), Image.BOX)), n
        except Exception: return i, None, 0
    with cf.ThreadPoolExecutor(8) as p: R = list(p.map(one, todo[:3000]))
    ok = [r for r in R if r[1] is not None]
    if ok:
        B = np.concatenate([B, encode(np.stack([r[1] for r in ok]), mu, P)]); meta['ids'] += [r[0] for r in ok]; meta['at'] = int(time.time())
        extra.update({r[0]: r[2] for r in ok if r[2]})
        B.tofile('docs/huellas.bin'); json.dump(meta, open('docs/huellas.json', 'w'), separators=(',', ':')); json.dump(extra, open('docs/imagenes.json', 'w'), separators=(',', ':'))
    print(len(ok), 'nuevas de', len(todo), 'pendientes;', len(meta['ids']), 'en total')
# marcas.json: dónde va la palabra STAFF en cada carta: [zona (0 abajo a la izquierda, 1 a la derecha, 2 arriba, 3 como 0 pero más alto), x, y, margen]; null si va en otro lugar o con otro tamaño
def fondos():
    """docs/fondos/<id>.bin: recorte del dibujo original de cada carta que tiene versión Staff. escaner.js lo resta para encontrar la palabra."""
    staff, liga, extra, cat = (load('docs/' + f + '.json', {}) for f in ('staff', 'liga', 'imagenes', 'catalog')); os.makedirs('docs/fondos', exist_ok=True)
    marca = load('marcas.json', {}); row = {cat['sets'][x[0]][0] + '-' + x[1]: x for x in cat['cards']}
    def one(i):
        f = f'docs/fondos/{i}.bin'
        m = marca.get(i, [3, 13, 16, 5] if any(x.startswith('ligapre') for x in staff[i]) else [0, 12, 19, 6])
        if os.path.exists(f) or not m: return 0
        x = row[i]; s = cat['sets'][x[0]]; o = liga.get(i, []); p = [extra.get(i)] + [o[k] for k in (0, 2, 7) if len(o) > k]; A = []
        us = ([f'https://assets.tcgdex.net/en/{s[5]}/{x[1]}/high.webp'] if s[5] and not i.startswith('liga') else []) + [f'https://tcgplayer-cdn.tcgplayer.com/product/{k}_in_1000x1000.jpg' for k in dict.fromkeys(p) if k]
        zx, zy = [(10, 136), (170, 136), (6, 40), (10, 124)][m[0]]
        for u in us:
            try: a = np.asarray(Image.open(io.BytesIO(get(u))).convert('RGB').resize((240, 330), Image.LANCZOS), np.float32)
            except Exception: continue
            A.append(np.stack([a @ np.array([.3, .6, .1], np.float32), a[..., 2]], -1)[zy:zy + 50, zx:zx + 64])
        if not A: return 0
        c = np.corrcoef([a[..., 0].ravel() for a in A]).reshape(len(A), -1).sum(1) # la foto que más se parece a las demás
        np.concatenate([m, np.round(A[int(c.argmax())]).ravel()]).astype(np.uint8).tofile(f); return 1
    with cf.ThreadPoolExecutor(8) as p: n = sum(p.map(one, staff))
    print(n, 'fondos nuevos de', len(staff))
def pares():
    """docs/fondos/<id>.p.bin: la esquina del dibujo donde va el sello Prerelease, primero sin sello y después con sello (80x50, luz y azul).
    escaner.js mira a cuál de las dos se parece más la foto."""
    pre, cat, extra = (load('docs/' + f + '.json', {}) for f in ('pre', 'catalog', 'imagenes')); row = {cat['sets'][x[0]][0] + '-' + x[1]: x for x in cat['cards']}
    A0, B0, M = 72, 72, 8
    def full(u): a = np.asarray(Image.open(io.BytesIO(get(u))).convert('RGB').resize((160, 220), Image.LANCZOS), np.float32); return np.stack([a @ np.array([.3, .6, .1], np.float32), a[..., 2]], -1)
    nc = lambda a, b: np.corrcoef(a.ravel(), b.ravel())[0, 1]
    def one(i):
        f = f'docs/fondos/{i}.p.bin'; s = cat['sets'][row[i][0]]
        if os.path.exists(f) or not s[5] or i == 'base2-1': return 0 # a esa Clefable el brillo le tapa el sello: se confirma a mano
        us = [f'https://assets.tcgdex.net/en/{s[5]}/{row[i][1]}/high.webp']; best = None
        try:
            d = json.loads(get('https://api.tcgdex.net/v2/en/cards/' + i)); k = next((v['productId'] for v in ((d.get('pricing') or {}).get('tcgplayer') or {}).values() if isinstance(v, dict) and v.get('productId')), 0)
            if k and k != pre[i][0]: us.append(f'https://tcgplayer-cdn.tcgplayer.com/product/{k}_in_1000x1000.jpg')
        except Exception: pass
        try: p = full(f'https://tcgplayer-cdn.tcgplayer.com/product/{pre[i][0]}_in_1000x1000.jpg')
        except Exception: return 0
        for u in us: # a veces la foto de la carta normal trae el sello: sirve la que menos se parezca a la sellada
            try: n = full(u)
            except Exception: continue
            q = n[30:100, 14:146, 0]; _, dx, dy = max((nc(p[30 + y:100 + y, 14 + x:146 + x, 0], q), x, y) for x in range(-6, 7) for y in range(-6, 7)) # calza las dos fotos
            o = np.stack([n[B0:B0 + 50, A0:A0 + 80], p[B0 + dy:B0 + dy + 50, A0 + dx:A0 + dx + 80]]); r = nc(o[0, 15:36, 10:, 0], o[1, 15:36, 10:, 0])
            if not best or r < best[0] - .25: best = (r, o)
        if not best: return 0
        np.round(best[1]).clip(0, 255).astype(np.uint8).tofile(f); return 1
    with cf.ThreadPoolExecutor(8) as p: print(sum(p.map(one, [i for i in pre if type(pre[i]) is list])), 'pares nuevos')
if __name__ == '__main__': main(); fondos(); pares()
