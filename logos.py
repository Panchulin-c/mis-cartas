"""Logo de cada expansión. Escribe docs/logos.json y copia a docs/logos/ los que TCGdex no tiene.
Valor: 'es' o 'en' (idioma en TCGdex), 'serie/set' (logo de otra expansión en TCGdex) o 'x.webp' (copia local)."""
import concurrent.futures as F, io, json, os, re, urllib.request as U
from PIL import Image  # pip install pillow
A = 'https://assets.tcgdex.net/'
PT = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/sets/en.json'
def get(url, method='GET'):
    return U.urlopen(U.Request(url, method=method, headers={'User-Agent': 'Mozilla/5.0'}), timeout=20)
def ok(url):
    try: return 'image' in get(url, 'HEAD').headers.get('content-type', '')
    except Exception: return False
norm = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())
sets = [s for s in json.load(open('docs/catalog.json'))['sets'] if not s[0].startswith('ja:')]
old = json.load(open('docs/logos.json')) if os.path.exists('docs/logos.json') else {}
L = json.load(get(PT))
pt = {x['id']: x['images']['logo'] for x in L}
by = {norm(x['name']): x['id'] for x in L}
SHARE = {'bp': 'tcg', 'sve': 'tcg', 'svp': 'promo', 'basep': 'promo', 'mcd22': 'mcd22'}  # el mismo dibujo sirve para varias
FIX = {'mep': 'svp', 'wp': 'svp', 'miscp': 'svp', 'sp': 'svp', 'jumbo': 'svp', 'svp': 'svp', 'sve': 'sve', 'mee': 'sve', '30th-c': 'me55', '2023sv': 'mcd21', '2024sv': 'mcd21', 'hgss3': 'hgss3'}
BORROW = {'rc': 'bw/bw11', 'exu': 'ex/ex10', 'xya': 'xy/xy1'}
os.makedirs('docs/logos', exist_ok=True)
def one(s):
    id, name, p = s[0], s[1], s[5]
    for l in ('es', 'en'):
        if p and ok(f'{A}{l}/{p}/logo.webp'): return id, l
    if id in BORROW: return id, BORROW[id]
    k = FIX.get(id) or by.get(norm(name))
    if k not in pt: return id, None
    return id, SHARE.get(k) or ('kit' if k.startswith('tk') else 'mcd' if re.match(r'mcd(?!22)', k) else k), pt[k]
with F.ThreadPoolExecutor(16) as e: R = list(e.map(one, sets))
out = {}
for r in R:
    if len(r) == 3:
        f = f'{r[1]}.webp'
        if not os.path.exists('docs/logos/' + f):
            try:
                im = Image.open(io.BytesIO(get(r[2]).read())).convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((420, 200)); im.save('docs/logos/' + f, quality=86)
            except Exception as x: print('sin', r[0], x); continue
        out[r[0]] = f
    elif r[1]: out[r[0]] = r[1]
for k, v in old.items(): out.setdefault(k, v)  # una falla de red no borra lo que ya había
if len(out) < 150: raise SystemExit('Muy pocos logos')
json.dump(out, open('docs/logos.json', 'w'), separators=(',', ':'))
print(len(out), 'con logo; sin:', [s[0] for s in sets if s[0] not in out])
