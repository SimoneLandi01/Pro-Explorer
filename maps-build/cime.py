"""Rimette le cime di OpenStreetMap sulla cima vera del terreno (docs/rilievo-quote.md, «Il rilievo a 26 m non basta»).
1) python maps-build/cime.py calcola   legge le cime dal .pbf e il terreno Mapterhorn al massimo dettaglio (1,6-6,6 m)
                                       -> maps-build/cime-correzioni.json
2) python maps-build/cime.py applica   scrive maps-build/data/nord-est-cime.osm.pbf, usato da npm run maps:build
Regola prudente: un punto si sposta solo dove anche la quota combacia; mai sulla cima più vicina e basta."""
import io, json, math, os, sys, threading, time, urllib.error, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import numpy as np

QUI = os.path.dirname(os.path.abspath(__file__))
PBF, NUOVO = f'{QUI}/data/nord-est-latest.osm.pbf', f'{QUI}/data/nord-est-cime.osm.pbf'
JSON, TESSERE = f'{QUI}/cime-correzioni.json', f'{QUI}/data/mapterhorn'
BBOX = (10.25, 44.75, 13.25, 47.25)
R = 150                      # metri guardati intorno a ogni punto

def cime_osm():
    """cime con nome dentro la zona, e quali sono anche punti di un sentiero o di un confine"""
    import osmium
    C = {}
    for o in osmium.FileProcessor(PBF, osmium.osm.NODE).with_filter(osmium.filter.KeyFilter('natural')):
        if o.tags.get('natural') in ('peak', 'volcano') and o.tags.get('name') and BBOX[0] <= o.location.lon <= BBOX[2] and BBOX[1] <= o.location.lat <= BBOX[3]:
            C[o.id] = dict(id=o.id, nome=o.tags['name'], lat=o.location.lat, lon=o.location.lon, scritta=o.tags.get('ele'))
    for w in osmium.FileProcessor(PBF, osmium.osm.WAY):
        for n in w.nodes:
            if n.ref in C: C[n.ref]['linea'] = 1
    return list(C.values())

def numero(s):
    """«2882», «2882 m», «2.882», «2882,5» -> metri; altrimenti None"""
    import re
    if not s: return None
    s = s.strip().lower().replace('m', '').strip()
    if re.fullmatch(r'\d\.\d{3}', s): s = s.replace('.', '')
    try: v = float(s.replace(',', '.'))
    except ValueError: return None
    return v if 0 < v < 4900 else None

BLOCCHI = [threading.Lock() for _ in range(256)]
def tessera(z, x, y):
    with BLOCCHI[(x*31+y) % 256]: return leggi_tessera(z, x, y)          # un filo solo per tessera: su Windows due si disturbano

@lru_cache(600)
def leggi_tessera(z, x, y):
    f = f'{TESSERE}/{z}/{x}/{y}.webp'
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True)
        for i in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', headers={'User-Agent': 'MountPro-data-build/1.0'}), timeout=60) as r: b = r.read()
                break
            except urllib.error.HTTPError as e:
                if e.code == 404: b = b''; break
                if i == 4: raise
            except OSError:
                if i == 4: raise
            time.sleep(1.5*(i+1))
        t = f'{f}.{os.getpid()}-{threading.get_ident()}'; open(t, 'wb').write(b)
        os.replace(t, f)
    b = open(f, 'rb').read(); return leggi(b) if b else None

def leggi(b):
    from PIL import Image
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype('f4'); return a[..., 0]*256+a[..., 1]+a[..., 2]/256-32768

def terreno(lon, lat, raggio=R+40):
    """quote intorno al punto al dettaglio migliore: matrice, metri a est, metri a nord, passo"""
    for z in (15, 14, 13):
        m = 40075016.686*math.cos(math.radians(lat))/2**z; k = raggio/m
        X, Y = (lon+180)/360*2**z, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z
        x0, x1, y0, y1 = int(X-k), int(X+k), int(Y-k), int(Y+k)
        T = [[tessera(z, x, y) for x in range(x0, x1+1)] for y in range(y0, y1+1)]
        if any(t is None for r in T for t in r): continue
        a = np.block(T); e = (x0+(np.arange(a.shape[1])+.5)/512-X)*m; n = -(y0+(np.arange(a.shape[0])+.5)/512-Y)*m
        i, j = abs(n) <= raggio, abs(e) <= raggio; return a[i][:, j], e[j], n[i], m/512
    return None

def guarda(c):
    """cime vere vicine e punti con la quota scritta"""
    from scipy.ndimage import maximum_filter
    q = terreno(c['lon'], c['lat']); c['quota'] = numero(c['scritta'])
    if not q: return c | dict(nota='senza terreno')
    a, e, n, passo = q; d = np.hypot(e[None], n[:, None]); k = max(1, round(25/passo))
    m = (maximum_filter(a, size=2*k+1) == a) & (d <= R)
    c['passo'] = round(passo, 1); c['sotto'] = round(float(a[np.unravel_index(d.argmin(), d.shape)]), 1)
    c['cime'] = sorted([round(float(d[i, j]), 1), round(float(a[i, j]), 1), round(float(e[j]), 1), round(float(n[i]), 1)] for i, j in zip(*np.nonzero(m)))[:12]
    v = a[d <= 100]; c['min'], c['max'] = round(float(v.min()), 1), round(float(v.max()), 1)
    if c['quota']:
        m = (d <= 60) & (abs(a-c['quota']) <= 1)
        if m.any(): i, j = np.unravel_index(np.where(m, d, 1e9).argmin(), d.shape); c['pari'] = [round(float(d[i, j]), 1), round(float(a[i, j]), 1), round(float(e[j]), 1), round(float(n[i]), 1)]
    return c

# Punto OSM troppo lontano per le regole (150 m): qui la quota scritta torna entro 3 m sul punto più alto dei 300 m attorno, e lì
# non c'è nessun'altra vetta con nome. id del nodo -> lat, lon, quota del rilievo
A_MANO = {
    722739688: (46.285416, 11.821426, 3181.5),    # Cimon della Pala, 3184
    294126023: (46.616646, 10.493458, 2762.6),    # Piz Chavalatsch, 2763
    388119927: (46.118898, 10.647659, 2472.0),    # Monte Altar, 2472
    514639026: (46.847137, 11.074681, 2994.1),    # Südliche Ferwallspitze, 2996
    2448276482: (46.773443, 12.32137, 2551.2),    # Monte della Chiesa - Strickberg, 2553
}

def scegli(C):
    """una decisione per cima. Regole nate dalla revisione del 24/12/2026 (difetto 107):
    - chi è già sul punto più alto dei 100 m attorno ci resta, anche se la quota scritta non torna
    - non si prende una cima più vicina al punto di un'altra vetta, più alta e con un altro nome (Anticima Sud / Cima Piccola)
    - due nomi diversi non finiscono a meno di 25 m l'uno dall'altro se prima erano più lontani, né si scambiano di posto
    - chi perde la cima migliore a favore di una vicina non salta oltre: solo posti più vicini al suo punto, o fermo
    - «versante» non porta mai giù da una vetta: sul punto (15 m) o la più alta dei dintorni entro 40 m"""
    def posto(c, t): return c['lat']+t[3]/111195, c['lon']+t[2]/(111195*math.cos(math.radians(c['lat'])))
    def dist(p, q): return math.hypot((p[0]-q[0])*111195, (p[1]-q[1])*111195*math.cos(math.radians(p[0])))
    byid = {c['id']: c for c in C}; dove = {c['id']: (c['lat'], c['lon']) for c in C}
    griglia = defaultdict(list)
    for c in C: griglia[round(c['lat']*200), round(c['lon']*140)].append(c['id'])          # celle di circa 550 m
    def vicine(c): return [i for a in (-1, 0, 1) for b in (-1, 0, 1) for i in griglia[round(c['lat']*200)+a, round(c['lon']*140)+b] if i != c['id'] and byid[i]['nome'] != c['nome']]
    vic = {c['id']: vicine(c) for c in C}
    def altrui(c, p):
        """p è la cima di un'altra vetta più alta?"""
        q = c.get('quota') or 0
        return any((byid[i].get('quota') or 0) > q and dist(p, dove[i]) < min(45, dist(p, dove[c['id']])) for i in vic[c['id']])
    P = []
    for c in C:
        q, i = c.get('quota'), c['id']
        su = [t for t in c.get('cime', []) if t[0] <= 15 and t[1] >= c['max']-.5]
        if su and not altrui(c, posto(c, su[0])): P.append((su[0][0], i, 'cima' if q and abs(su[0][1]-q) <= 15 else 'gia in cima' if q else 'senza quota', su[0])); continue
        if i in A_MANO:
            la, lo = A_MANO[i][:2]; e, n = (lo-c['lon'])*111195*math.cos(math.radians(c['lat'])), (la-c['lat'])*111195
            P.append((-1, i, 'a mano', [round(math.hypot(e, n), 1), A_MANO[i][2], e, n])); continue
        inizio = len(P)
        for t in c.get('cime', []):
            d, h = t[0], t[1]
            if q and abs(h-q) > 5 and any(v[0] <= 15 and v[1]-h > 15 and not altrui(c, posto(c, v)) for v in c['cime']): continue   # già su una vetta: si lascia solo per una quota che torna davvero (Cime del Ciadin)
            if q and d <= 100 and abs(h-q) <= 15: P.append((d+2*abs(h-q), i, 'cima', t))
            elif q and d <= R and abs(h-q) <= 4: P.append((d+2*abs(h-q)+60, i, 'cima lontana', t))
            elif q and d <= 40 and 15 < q-h <= 40: P.append((d+2*abs(h-q)+200, i, 'torre', t))   # il rilievo spiana le torri strette
            elif not q and d <= 40: P.append((d, i, 'senza quota', t))
        if q and c.get('pari'):
            vetta = [t for t in c.get('cime', []) if (t[0] <= 15 or t[0] <= 40 and t[1] >= c['max']-.5) and t[1]-c['pari'][1] > 15 and not altrui(c, posto(c, t))]
            if vetta: t = max(vetta, key=lambda t: t[1]); P.append((t[0]+400, i, 'gia in cima', t))
            else: P.append((c['pari'][0]+400, i, 'versante', c['pari']))
        if len(P) > inizio:
            primo = min(P[inizio:]); P[inizio:] = [p for p in P[inizio:] if (p is primo or p[3][0] <= primo[3][0]) and not altrui(c, posto(c, p[3]))]
    P.sort(key=lambda p: p[:2]); vietate = set()
    while True:
        S = {}
        for n, (_, i, come, t) in enumerate(P):
            if i in S or n in vietate: continue
            p = posto(byid[i], t)
            if any(k in S and dist(p, S[k][1]) < 12 for k in vic[i]): continue
            S[i] = (come, p, t, n)
        ora = {i: S[i][1] if i in S else dove[i] for i in dove}; tolte = set()
        for i, (_, p, t, n) in S.items():
            for k in vic[i]:
                d = dist(p, ora[k])
                prima = dist(dove[i], dove[k]); x = math.cos(math.radians(p[0]))**2
                scambio = 15 < prima < 200 and (p[0]-ora[k][0])*(dove[i][0]-dove[k][0])+(p[1]-ora[k][1])*(dove[i][1]-dove[k][1])*x < 0
                if (scambio or d < 25 and d < prima-3) and not (k in S and P[S[k][3]][0] > P[n][0]): tolte.add(n)
        if not tolte: break
        vietate |= tolte
    for c in C:
        for k in ('come', 'a', 'metri', 'alta'): c.pop(k, None)
        if c['id'] in S: come, p, t, _ = S[c['id']]; c.update(come=come, a=[round(p[0], 7), round(p[1], 7)], metri=t[0], alta=t[1])
        else: c['come'] = 'resta'
        q = c.get('quota')
        # quota scritta impossibile: fuori di oltre 60 m da tutto il terreno entro 100 m
        # o di oltre 50 m sotto la vetta su cui sta: il laser può spianare una torre, non inventarla
        c['sbagliata'] = bool(q and 'min' in c and (q < c['min']-60 or q > c['max']+60 or c['come'] == 'gia in cima' and c['alta']-q > 50)) and c['come'] != 'a mano'
    return C

def calcola():
    t0 = time.time(); K = f'{QUI}/data/cime-osm.json'
    if os.path.exists(K) and os.path.getmtime(K) > os.path.getmtime(PBF): C = json.load(open(K, encoding='utf8'))
    else: C = cime_osm(); json.dump(C, open(K, 'w', encoding='utf8'), ensure_ascii=False)
    print('cime con nome', len(C), 'con quota', sum(bool(numero(c['scritta'])) for c in C), 'su una linea', sum('linea' in c for c in C), round(time.time()-t0), 's', flush=True)
    C.sort(key=lambda c: (round(c['lon'], 1), c['lat'])); fatte = []
    with ThreadPoolExecutor(12) as ex:
        for i, c in enumerate(ex.map(guarda, C)):
            fatte.append(c)
            if i % 1000 == 999: print(i+1, round(time.time()-t0), 's', flush=True)
    json.dump(fatte, open(f'{QUI}/data/cime-grezze.json', 'w', encoding='utf8'), ensure_ascii=False); riassumi(scegli(fatte))

def riassumi(C):
    from collections import Counter
    print(Counter(c['come'] for c in C), 'quote impossibili', sum(c['sbagliata'] for c in C), 'senza terreno', sum('nota' in c for c in C))
    json.dump([{k: c[k] for k in ('id', 'nome', 'lat', 'lon', 'scritta', 'quota', 'sotto', 'min', 'max', 'passo', 'come', 'a', 'metri', 'alta', 'sbagliata', 'linea') if c.get(k) is not None and c[k] is not False} for c in C], open(JSON, 'w', encoding='utf8'), ensure_ascii=False, indent=0)

def applica():
    """copia il .pbf con le cime al posto giusto. L'id della cima resta lo stesso (preferiti e note non si perdono): se la cima
    era anche un punto di un sentiero o di un confine, quella linea riceve al suo posto un punto nuovo dove stava prima"""
    import osmium
    t0 = time.time(); C = {c['id']: c for c in json.load(open(JSON, encoding='utf8'))}
    sposta = {i: c['a'] for i, c in C.items() if c.get('a') and c['metri'] >= 3}; via = {i for i, c in C.items() if c.get('sbagliata')}
    if os.path.exists(NUOVO): os.remove(NUOVO)
    w = osmium.SimpleWriter(NUOVO); nodi = osmium.osm.NODE; ultimo = 0; fatti = 0
    F = osmium.FileProcessor(PBF, nodi).with_filter(osmium.filter.IdFilter(sorted(set(sposta) | via))).handler_for_filtered(w)
    for o in F:
        tag = {t.k: t.v for t in o.tags}
        if o.id in via: tag.pop('ele', None)
        p = sposta.get(o.id); w.add_node(o.replace(tags=tag, location=(p[1], p[0])) if p else o.replace(tags=tag)); fatti += 1
    nuovi = {}
    for k, i in enumerate(sorted(i for i in sposta if C[i].get('linea'))):
        nuovi[i] = 2*10**10+k; w.add_node(osmium.osm.mutable.Node(id=nuovi[i], version=1, visible=True, location=(C[i]['lon'], C[i]['lat']), tags={}))
    T = osmium.IdTracker(); [T.add_node(i) for i in nuovi]; linee = 0
    for o in osmium.FileProcessor(PBF, osmium.osm.WAY | osmium.osm.RELATION).with_filter(T.contains_filter()).handler_for_filtered(w):
        if o.is_way(): w.add_way(o.replace(nodes=[nuovi.get(n.ref, n.ref) for n in o.nodes])); linee += 1
        else: w.add_relation(o)
    w.close(); print('cime cambiate', fatti, 'spostate', len(sposta), 'quote tolte', len(via), 'punti nuovi', len(nuovi), 'linee', linee, round(time.time()-t0), 's', round(os.path.getsize(NUOVO)/1e6), 'MB')

if __name__ == '__main__':
    if sys.argv[1] == 'calcola': calcola()
    elif sys.argv[1] == 'scegli': riassumi(scegli(json.load(open(f'{QUI}/data/cime-grezze.json', encoding='utf8'))))
    elif sys.argv[1] == 'applica': applica()
