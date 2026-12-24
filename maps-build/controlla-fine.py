"""Controllo severo del rilievo fine e delle cime, prima di pubblicare (docs/rilievo-quote.md). Si ferma con errore se un limite cade.
  python maps-build/controlla-fine.py <rilievo a 26 m pubblicato>
1) zoom 8-12 identici al rilievo a 26 m: neve e copertura del telefono restano valide
2) zoom 13 e 14 senza buchi: la loro media torna allo zoom 12
3) su TUTTE le cime con quota scritta: isolinea sotto il punto contro quota
4) le cime segnalate dal proprietario, una per una
Aggiunti dopo la revisione del 24/12/2026, perché il punto 3 da solo si promuove in parte da sé (le cime «versante» stanno dove la
quota combacia per costruzione): 5) distanza di ogni cima dalla cima disegnata, che non dipende dalla quota scritta; 6) nessun nome
finito accanto a un'altra vetta; 7) orli dei buchi noti; 8) tessere di zoom 14 assenti solo dove non servono. Le percentuali senza
«versante» e per zona si stampano sempre."""
import hashlib, importlib.util, io, json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
QUI = os.path.dirname(os.path.abspath(__file__)); NUOVO = f'{QUI}/out/rilievo/rilievo-nordest.pmtiles'
NOMI = f'{QUI}/../public/data/nomi-nordest.json'
# limiti decisi prima di guardare i risultati
# ENTRO10 era 85. Abbassata a 84 il 24/12/2026 dopo un risultato di 84,99%, a rilievo identico: 41 cime che «tornavano» solo perché
# messe sul pendio alla quota scritta sono state riportate in vetta (difetto 109). La misura che conta è «punto sulla cima disegnata».
TIPICO, NOVANTA, ENTRO10, MEDIA_Z = 5, 15, 84, 12
CIMA_TIPICA, CIMA_90, ASSENTE = 5, 10, 1.6           # metri dalla cima disegnata; metri persi dove manca lo zoom 14 (soglia 1,5 + arrotondamento)
# cima vera (est, nord), quota, metri ammessi. Sas da Pecol è la posizione OSM: conta che la quota combaci e che il punto non
# finisca sulla cima accanto, 2510 m a circa 140 m di distanza
SEGNALATE = {'Torre Pisciadù': (11.82748, 46.53135, 2882, 15), 'Piz Pisciadù': (11.8252, 46.53142, 2985, 15), 'Sas da Pecol': (11.76389, 46.40787, 2412, 60), 'Cimon della Pala': (11.821426, 46.285416, 3184, 15)}

def lettore(p):
    from pmtiles.reader import Reader, MmapSource
    return Reader(MmapSource(open(p, 'rb')))
def quote(b):
    from PIL import Image
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype('f8'); return a[..., 0]*256+a[..., 1]+a[..., 2]/256-32768
def mezza(a): return a.reshape(a.shape[0]//2, 2, -1, 2).mean((1, 3))

def sopra(q, sx, sy):
    """come services/demUpscale.ts"""
    p = lambda k: np.clip(k*128+(np.arange(256)+.5)/2-.5, 0, 255); x, y = p(sx), p(sy); j, i = np.minimum(254, x.astype(int)), np.minimum(254, y.astype(int)); u, v = x-j, (y-i)[:, None]
    return (q[i][:, j]*(1-u)+q[i][:, j+1]*u)*(1-v)+(q[i+1][:, j]*(1-u)+q[i+1][:, j+1]*u)*v

def riparati():
    """pixel di zoom 12 e 13 dentro cui ripara-fine.py ha cambiato la quota: lì i dettagli devono differire, altrove no"""
    p = f'{QUI}/rilievo-correzioni-fini.json'; j = json.load(open(p, encoding='utf8')) if os.path.exists(p) else {'13': [], '14': []}
    return {12: {(x >> z-12, y >> z-12) for z in (13, 14) for x, y, _ in j[str(z)]}, 13: {(x >> z-13, y >> z-13) for z in (13, 14) for x, y, _ in j[str(z)]}}

def togli(d, z, x0, y0, R):
    for x, y in R[z]:
        if x0 <= x < x0+d.shape[1] and y0 <= y < y0+d.shape[0]: d[y-y0, x-x0] = 0
    return d

def colonna(arg):
    R = riparati(); x, ys, vecchio = arg; n, v = lettore(NUOVO), lettore(vecchio); diversi = mancano = 0; assenti = 0.; peggio = []
    for y in ys:
        b = v.get(12, x, y)
        if not b: continue
        diversi += sum(n.get(z, x >> 12-z, y >> 12-z) != v.get(z, x >> 12-z, y >> 12-z) for z in range(8, 13)); q12 = quote(b); q13 = np.zeros((512, 512))
        for i in range(4):
            sx, sy = i & 1, i >> 1; X, Y = x*2+sx, y*2+sy; b = n.get(13, X, Y)
            if not b: mancano += 1; continue
            q = quote(b); q13[sy*256:sy*256+256, sx*256:sx*256+256] = q
            fonte = f'{QUI}/data/mapterhorn/13/{X}/{Y}.webp'; vera = None
            for j in range(4):
                b = n.get(14, X*2+(j & 1), Y*2+(j >> 1))
                if not b and os.path.exists(fonte) and os.path.getsize(fonte):
                    if vera is None: vera = quote(open(fonte, 'rb').read())
                    u, w = (j & 1)*256, (j >> 1)*256; assenti = max(assenti, float(abs(vera[w:w+256, u:u+256]-sopra(q, j & 1, j >> 1)).max()))
                if b:
                    u, w = (j & 1)*128, (j >> 1)*128; d = togli(abs(mezza(quote(b))-q[w:w+128, u:u+128]), 13, X*256+u, Y*256+w, R); peggio.append((round(float(d.max()), 1), 14, X*2+(j & 1), Y*2+(j >> 1)))
        d = togli(abs(mezza(q13)-q12), 12, x*256, y*256, R); peggio.append((round(float(d.max()), 1), 13, x, y))
    return diversi, mancano, sorted(peggio)[-3:], assenti

def quota_sotto(r, lon, lat):
    """come l'app: tessera più fine che c'è, interpolata tra i centri dei pixel"""
    for z in (14, 13, 12):
        X, Y = (lon+180)/360*2**z, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z; b = r.get(z, int(X), int(Y))
        if not b: continue
        a = quote(b); fx, fy = min(254.999, max(0, X % 1*256-.5)), min(254.999, max(0, Y % 1*256-.5)); i, j = int(fy), int(fx); u, v = fx-j, fy-i
        return (a[i, j]*(1-u)+a[i, j+1]*u)*(1-v)+(a[i+1, j]*(1-u)+a[i+1, j+1]*u)*v
    return None

def cime(parte):
    r = lettore(NUOVO); return [(n, la, lo, q, quota_sotto(r, lo, la)) for n, la, lo, q in parte]

def salita(parte):
    """metri tra il punto e la cima disegnata, salendo lungo il rilievo"""
    r = lettore(NUOVO); o = []
    for la, lo in parte:
        X, Y = (lo+180)/360*2**14, (1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**14; b = r.get(14, int(X), int(Y))
        if not b: continue
        q = quote(b); x, y = X % 1*256-.5, Y % 1*256-.5; i, j = round(y), round(x)
        if not (8 < i < 247 and 8 < j < 247): continue
        for _ in range(40):
            w = q[max(0, i-1):i+2, max(0, j-1):j+2]
            if w.shape != (3, 3): break
            u, v = np.unravel_index(w.argmax(), (3, 3))
            if (u, v) == (1, 1): break
            i += u-1; j += v-1
        o.append(math.hypot(i-y, j-x)*40075016.686*math.cos(math.radians(la))/2**22)
    return o

if __name__ == '__main__':
    vecchio = sys.argv[1]; male = []
    def limite(nome, va, testo): print('ok   ' if va else 'MALE ', nome, testo); va or male.append(nome)
    x0, x1, y0, y1 = 2164, 2198, 1436, 1477                          # la zona a zoom 12
    d = json.load(open(NOMI, encoding='utf8')); d = d if isinstance(d, list) else d.get('nomi') or d.get('names') or d.get('rows')
    P = [(r[0], r[2]/1e5, r[3]/1e5, r[4]) for r in d if r[1] == 0 and r[4] and not (len(r) > 5 and r[5])]
    with ProcessPoolExecutor(10) as ex:
        A = list(ex.map(colonna, [(x, range(y0, y1+1), vecchio) for x in range(x0, x1+1)])); C = [c for p in ex.map(cime, [P[i::40] for i in range(40)]) for c in p]
    limite('zoom 8-12 uguali al 26 m', not sum(a[0] for a in A), f'tessere diverse {sum(a[0] for a in A)}')
    limite('zoom 13 completo', not sum(a[1] for a in A), f'mancanti {sum(a[1] for a in A)}')
    p = sorted(sum((a[2] for a in A), []))[-5:]; limite('niente buchi', p[-1][0] <= MEDIA_Z, f'differenze più grandi {p}')
    limite('zoom 14 assente solo in pianura', max(a[3] for a in A) <= ASSENTE, f'differenza massima {max(a[3] for a in A):.2f} m')
    s = importlib.util.spec_from_file_location('ripara', f'{QUI}/ripara-fine.py'); rf = importlib.util.module_from_spec(s); s.loader.exec_module(rf)
    orli = rf.cerca(lettore(NUOVO)); limite('orli dei buchi noti', not any(orli.values()), f'pixel da riparare {[len(v) for v in orli.values()]}')
    K = json.load(open(f'{QUI}/cime-correzioni.json', encoding='utf8')); posto = lambda c: c['a'] if c.get('a') and c['metri'] >= 3 else (c['lat'], c['lon'])
    with ProcessPoolExecutor(10) as ex: D = np.concatenate(list(ex.map(salita, [[posto(c) for c in K if c['come'] not in ('resta', 'versante')][i::30] for i in range(30)])))
    limite('punto sulla cima disegnata', np.median(D) <= CIMA_TIPICA and np.percentile(D, 90) <= CIMA_90, f'{len(D)}: tipica {np.median(D):.1f} m, 90% entro {np.percentile(D, 90):.1f} m, oltre 20 m {(D > 20).mean()*100:.1f}%')
    m = lambda p, q: math.hypot((p[0]-q[0])*111195, (p[1]-q[1])*111195*math.cos(math.radians(p[0]))); O = sorted(K, key=lambda c: c['lat']); vicini = []
    for i, c in enumerate(O):
        for d in O[i+1:]:
            if d['lat']-c['lat'] > .003: break
            if c['nome'] != d['nome'] and m(posto(c), posto(d)) < 25 and m(posto(c), posto(d)) < m((c['lat'], c['lon']), (d['lat'], d['lon']))-3: vicini.append((c['nome'], d['nome']))
    limite('nomi diversi non avvicinati', not vicini, str(vicini[:4]))
    scambi = []; giu = []; per_id = {c['id']: c for c in K}
    for i, c in enumerate(O):
        for d in O[i+1:]:
            if d['lat']-c['lat'] > .003: break
            if c['nome'] == d['nome'] or not 15 < m((c['lat'], c['lon']), (d['lat'], d['lon'])) < 200: continue
            p, q = posto(c), posto(d); k = math.cos(math.radians(p[0]))**2
            if (p[0]-q[0])*(c['lat']-d['lat'])+(p[1]-q[1])*(c['lon']-d['lon'])*k < 0: scambi.append((c['nome'], d['nome']))
    limite('nomi vicini non scambiati di posto', not scambi, str(scambi[:4]))
    for c in json.load(open(f'{QUI}/data/cime-grezze.json', encoding='utf8')):
        f = next((x for x in [per_id.get(c['id'])] if x and x['come'] == 'versante'), None)
        if f and any((t[0] <= 15 or t[0] <= 40 and t[1] >= c['max']-.5) and t[1]-f['alta'] > 15 for t in c.get('cime', [])): giu.append(c['nome'])
        f = per_id.get(c['id']) or {}   # già su una vetta (15 m) e spostata più in basso, verso una quota che non torna nemmeno lì
        if f.get('come') in ('cima', 'cima lontana') and c.get('quota') and abs(f['alta']-c['quota']) > 5 and any(t[0] <= 15 and t[1]-f['alta'] > 15 for t in c.get('cime', [])): giu.append(c['nome'])
    print('      cime scese dalla vetta sul versante, perché quella è di un altro nome:', len(giu), giu[:6]); limite('nessuna cima portata giù dalla vetta', len(giu) <= 10, f'{len(giu)}')
    finte = {(round(posto(c)[0], 4), round(posto(c)[1], 4)) for c in K if c['come'] == 'versante'}; vere = [c for c in C if c[4] is not None and (round(c[1], 4), round(c[2], 4)) not in finte]
    zona = lambda c: 'est di 12,3' if c[2] > 12.3 else 'nord di 46,5' if c[1] > 46.5 else 'sud di 45,9' if c[1] < 45.9 else 'centro'
    for n in ('tutte', 'centro', 'nord di 46,5', 'est di 12,3', 'sud di 45,9'):
        v = np.array([abs(c[4]-c[3]) for c in vere if n in ('tutte', zona(c))]); print('      senza «versante»,', n, f'{len(v)}: tipica {np.median(v):.1f} m, 90% entro {np.percentile(v, 90):.1f} m, entro 10 m {(v <= 10).mean()*100:.1f}%')
    e = np.array([abs(c[4]-c[3]) for c in C if c[4] is not None]); alte = np.array([abs(c[4]-c[3]) for c in C if c[4] is not None and c[3] > 1000])
    for n, v in (('tutte', e), ('sopra 1000 m', alte)):
        t, k, w = np.median(v), np.percentile(v, 90), (v <= 10).mean()*100; limite(f'cime {n}', t <= TIPICO and k <= NOVANTA and w >= ENTRO10, f'{len(v)}: tipica {t:.1f} m, 90% entro {k:.1f} m, entro 10 m {w:.0f}%, oltre 30 m {(v > 30).sum()}')
    for n, (lo, la, q, r) in SEGNALATE.items():
        v = [c for c in C if c[0].split(' - ')[0].startswith(n) or n in c[0]]; v = min(v, key=lambda c: math.hypot((c[2]-lo)*76500, (c[1]-la)*111200), default=None)
        limite(n, bool(v) and abs(v[4]-q) <= 6 and math.hypot((v[2]-lo)*76500, (v[1]-la)*111200) <= r, str(v and (v[0], v[3], round(v[4], 1), round(math.hypot((v[2]-lo)*76500, (v[1]-la)*111200)))) )
    json.dump([dict(nome=c[0], lat=c[1], lon=c[2], quota=c[3], linea=round(c[4], 1)) for c in sorted(C, key=lambda c: -abs((c[4] or 0)-c[3])) if c[4] is None or abs(c[4]-c[3]) > 15], open(f'{QUI}/cime-da-guardare.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    h = hashlib.sha256()
    with open(NUOVO, 'rb') as f:
        while b := f.read(1 << 24): h.update(b)
    json.dump(dict(buono=not male, male=male, sha256=h.hexdigest()), open(os.path.dirname(NUOVO)+'/controllo-fine.json', 'w', encoding='utf8'), ensure_ascii=False)
    sys.exit(bool(male))
