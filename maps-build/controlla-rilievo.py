"""Controllo del rilievo prima di pubblicarlo: confronta il file nuovo con Copernicus GLO-30 (radar satellitare),
con il rilievo di AWS usato fino al 24/12/2026 e con le quote scritte a mano in OpenStreetMap.

  python maps-build/controlla-rilievo.py              controlla e si ferma con errore se un limite non è rispettato
  python maps-build/controlla-rilievo.py --ripara     cerca i buchi e scrive rilievo-correzioni.json; poi rifare
                                                      build-terrain.mjs e rilanciare il controllo

Servono: numpy pillow pmtiles rasterio scipy scikit-image. Motivi e risultati in docs/rilievo-quote.md.
"""
import io, json, math, os, sys, time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np

QUI = os.path.dirname(os.path.abspath(__file__))
NUOVO = f'{QUI}/out/rilievo/rilievo-nordest.pmtiles'
VECCHIO = f'{QUI}/out/rilievo-nordest.pmtiles'
CORREZIONI = f'{QUI}/rilievo-correzioni.json'
COP = f'{QUI}/data/copernicus/cop12.npy'
NOMI = f'{QUI}/../public/data/nomi-nordest.json'
BBOX = (10.25, 44.75, 13.25, 47.25)
Z = 12
N = 2 ** Z
xt = lambda lo: int((lo + 180) / 360 * N)
yt = lambda la: int((1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N)
X0, X1, Y0, Y1 = xt(BBOX[0]), xt(BBOX[2]), yt(BBOX[3]), yt(BBOX[1])
S, P = 1024, 96          # riquadri di lavoro e margine per le conche
SOGLIA = 25              # metri: conca da guardare a zoom 12
BUCO = 150               # metri a dettaglio pieno: i 6 buchi trovati il 24/12/2026 erano 209-750 m, forre, laghi e cave tutti sotto 100


def mosaico(p):
    from PIL import Image
    from pmtiles.reader import Reader, MmapSource
    rd = Reader(MmapSource(open(p, 'rb')))
    m = np.full(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256), np.nan, np.float32)

    def una(t):
        x, y = t
        b = rd.get(Z, x, y)
        if b:
            a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)
            m[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(una, [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]))
    return m


def copernicus(forma):
    """Copernicus sulla stessa griglia; scaricato una volta sola (circa un minuto)."""
    if os.path.exists(COP):
        c = np.load(COP)
        # Una copia incompleta non vale: il 24/12/2026 mancava il 18,7% della zona e il controllo la saltava zitto
        if c.shape == forma and np.isfinite(c).all():
            return c
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    os.environ.update(AWS_NO_SIGN_REQUEST='YES', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR')
    w = 20037508.342789244
    px = 2 * w / (N * 256)
    c = np.full(forma, np.nan, np.float32)

    def riga(q):
        return (1 - math.log(math.tan(math.radians(q)) + 1 / math.cos(math.radians(q))) / math.pi) / 2 * N * 256 - Y0 * 256

    def una(a):
        la, lo = a
        n = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'
        with rasterio.open(f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif') as d, \
             WarpedVRT(d, crs='EPSG:3857', transform=from_origin(-w + X0 * 256 * px, w - Y0 * 256 * px, px, px), width=forma[1],
                       height=forma[0], resampling=rasterio.enums.Resampling.bilinear, nodata=-9999) as v:
            c0, c1 = max(0, int((lo / 360 + .5) * N * 256) - X0 * 256 - 3), min(forma[1], int(((lo + 1) / 360 + .5) * N * 256) - X0 * 256 + 3)
            r0, r1 = max(0, int(riga(la + 1)) - 3), min(forma[0], int(riga(la)) + 3)
            if r1 <= r0 or c1 <= c0:
                return
            z = v.read(1, window=((r0, r1), (c0, c1)))
            k = z > -500
            c[r0:r1, c0:c1][k] = z[k]
    with ThreadPoolExecutor(5) as ex:
        list(ex.map(una, [(la, lo) for la in (44, 45, 46, 47) for lo in (10, 11, 12, 13)]))
    os.makedirs(os.path.dirname(COP), exist_ok=True)
    np.save(COP, c)
    return c


def conche(a):
    """Pixel nelle conche chiuse più profonde di SOGLIA dentro un riquadro (r, c = angolo; w = quote con il margine)."""
    r, c, r0, c0, w = a
    from scipy import ndimage as nd
    from skimage.morphology import reconstruction
    sd = np.full_like(w, w.max())
    sd[0], sd[-1], sd[:, 0], sd[:, -1] = w[0], w[-1], w[:, 0], w[:, -1]
    dep = reconstruction(sd, w, 'erosion') - w
    lab, _ = nd.label(dep > 5)
    out = []
    for i, o in enumerate(nd.find_objects(lab)):
        q = lab[o] == i + 1
        prof = float(dep[o][q].max())
        if prof < SOGLIA:
            continue
        y, x = nd.center_of_mass(q)
        y, x = y + o[0].start + r0, x + o[1].start + c0
        if r <= y < r + S and c <= x < c + S:
            yy, xx = np.nonzero(q)
            out.append((prof, yy + o[0].start + r0, xx + o[1].start + c0))
    return out


def buchi(nuovo, vecchio, cop):
    """Conche che le altre due fonti non vedono: lì tutte e due stanno più in alto di metà della profondità."""
    lavori = [(r, c, max(0, r - P), max(0, c - P), nuovo[max(0, r - P):r + S + P, max(0, c - P):c + S + P])
              for r in range(0, nuovo.shape[0], S) for c in range(0, nuovo.shape[1], S)]
    with ProcessPoolExecutor(4) as ex:
        tutte = [z for g in ex.map(conche, lavori) for z in g]
    finte = []
    for prof, y, x in tutte:
        n, o, c = nuovo[y, x], vecchio[y, x], cop[y, x]
        if not np.isfinite(c).all():
            continue
        if np.median(o - n) > prof / 4 and np.median(c - n) > prof / 4 and abs(np.median(o - c)) < 40 and (np.minimum(o, c) - n).max() > prof / 2:
            finte.append((prof, y, x))
    with ThreadPoolExecutor(8) as ex:
        fini = list(ex.map(lambda z: profondita_fine(z[1], z[2]) if z[0] >= SOGLIA else None, finte))
    # Forre, laghi e cave a 26 m sembrano conche: sono vere e non si toccano. I buchi della fonte sono molto più profondi
    return [z for z, p in zip(finte, fini) if p is not None and p >= BUCO], len(tutte)


def tessera_fine(z, x, y):
    """Tessera Mapterhorn da 512, tenuta in data/mapterhorn-fine; None se la fonte non ce l'ha."""
    import urllib.error
    import urllib.request
    from PIL import Image
    f = f'{QUI}/data/mapterhorn-fine/{z}-{x}-{y}.webp'
    if not os.path.exists(f):
        for prova in range(3):
            try:
                b = urllib.request.urlopen(urllib.request.Request(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', headers={'User-Agent': 'MountPro-data-build/1.0'}), timeout=20).read()
                break
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    return None
            except OSError:
                pass
        else:
            raise RuntimeError(f'tessera {z}/{x}/{y} non scaricata')
        os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'wb') as h:
            h.write(b)
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def profondita_fine(y, x):
    """Profondità della conca nei dati a dettaglio pieno (zoom 14, circa 7 m; zoom 13 se manca)."""
    from skimage.morphology import reconstruction
    for z in (14, 13):
        k = 2 ** (z - Z)
        cx, cy = (X0 + x.mean() / 256) * k, (Y0 + y.mean() / 256) * k
        tx, ty = int(cx - .5), int(cy - .5)       # le 2x2 tessere attorno al centro
        t = [[tessera_fine(z, tx + i, ty + j) for i in (0, 1)] for j in (0, 1)]
        if any(q is None for g in t for q in g):
            continue
        w = np.block(t)
        sd = np.full_like(w, w.max())
        sd[0], sd[-1], sd[:, 0], sd[:, -1] = w[0], w[-1], w[:, 0], w[:, -1]
        dep = reconstruction(sd, w, 'erosion') - w
        # Tutti i pixel fini sotto ogni pixel della conca, non solo quello al centro
        lato = k * 2
        q = np.arange(lato)
        yy = (((Y0 + y / 256) * k - ty) * 512).round().astype(int)[:, None, None] + q[None, :, None]
        xx = (((X0 + x / 256) * k - tx) * 512).round().astype(int)[:, None, None] + q[None, None, :]
        return float(dep[yy.clip(0, 1023), xx.clip(0, 1023)].max())
    return None


def dove(y, x):
    yy, xx = (Y0 * 256 + y + .5) / (N * 256), (X0 * 256 + x + .5) / (N * 256)
    return round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * yy)))), 4), round(float(xx * 360 - 180), 4)


def ripara(nuovo, vecchio, finte):
    """Dentro il buco: forma del rilievo vecchio, raccordata al bordo nuovo (differenza interpolata dai bordi)."""
    from scipy import ndimage as nd
    from scipy.interpolate import griddata
    out = []
    for prof, y, x in finte:
        r0, r1, c0, c1 = max(0, y.min() - 6), y.max() + 7, max(0, x.min() - 6), x.max() + 7
        q = np.zeros((r1 - r0, c1 - c0), bool)
        q[y - r0, x - c0] = True
        # allarga di 2 pixel: il bordo del buco è già rovinato dalla media
        q = nd.binary_dilation(q, iterations=2)[:nuovo[r0:r1, c0:c1].shape[0], :nuovo[r0:r1, c0:c1].shape[1]]
        d = nuovo[r0:r1, c0:c1] - vecchio[r0:r1, c0:c1]
        bordo = nd.binary_dilation(q, iterations=3) & ~q
        yy, xx = np.nonzero(q)
        by, bx = np.nonzero(bordo)
        diff = griddata((by, bx), d[bordo], (yy, xx), method='linear', fill_value=float(np.median(d[bordo])))
        for a, b, v in zip(yy, xx, vecchio[r0:r1, c0:c1][q] + np.clip(diff, -60, 60)):
            out.append([int(X0 * 256 + c0 + b), int(Y0 * 256 + r0 + a), round(float(v) * 8) / 8])
    return out


def osm(nuovo, vecchio):
    """Cime e passi con la quota scritta in OSM (si saltano quelle riempite dal vecchio rilievo)."""
    j = json.load(open(NOMI, encoding='utf8'))
    out = {}
    for tipo in ('peak', 'saddle'):
        k = j['kinds'].index(tipo)
        p = [r for r in j['names'] if r[1] == k and len(r) > 4 and (len(r) < 6 or not r[5])]
        la, lo, e = (np.array([r[i] for r in p], float) for i in (2, 3, 4))
        la, lo = np.radians(la / 1e5), lo / 1e5
        x = (lo + 180) / 360 * N * 256 - X0 * 256 - .5
        y = (1 - np.log(np.tan(la) + 1 / np.cos(la)) / np.pi) / 2 * N * 256 - Y0 * 256 - .5
        from scipy.ndimage import map_coordinates
        f = lambda m: map_coordinates(m, [y, x], order=1)
        o, n = f(vecchio), f(nuovo)
        q = abs(o - e) > 1.01
        out[tipo] = {nome: (int(q.sum()), float(np.median(abs(v - e)[q])), float((abs(v - e)[q] > 100).mean() * 100)) for nome, v in (('vecchio', o), ('nuovo', n))}
    return out


def main():
    t0 = time.time()
    nuovo, vecchio = mosaico(NUOVO), mosaico(VECCHIO)
    cop = copernicus(nuovo.shape)
    finte, tutte = buchi(nuovo, vecchio, cop)
    print(f'Conche: {tutte}, finte: {len(finte)} ({time.time() - t0:.0f} s)')
    for prof, y, x in sorted(finte, key=lambda z: -z[0])[:20]:
        i = int(np.argmin(nuovo[y, x]))
        print(f'  {prof:.0f} m, {len(y)} pixel, {dove(y[i], x[i])}: nuovo {nuovo[y[i], x[i]]:.0f}, vecchio {vecchio[y[i], x[i]]:.0f}, Copernicus {cop[y[i], x[i]]:.0f}')
    if '--ripara' in sys.argv:
        gia = json.load(open(CORREZIONI))['pixel'] if os.path.exists(CORREZIONI) else []
        tutti = {(a, b): v for a, b, v in gia}
        tutti.update({(a, b): v for a, b, v in ripara(nuovo, vecchio, finte)})
        with open(CORREZIONI, 'w') as f:
            json.dump({'nota': 'Buchi della fonte riempiti: [x, y, quota] in pixel dello zoom 12. Creato da controlla-rilievo.py --ripara',
                       'pixel': [[a, b, v] for (a, b), v in sorted(tutti.items())]}, f, separators=(',', ':'))
        print(f'Scritti {len(tutti)} pixel in {CORREZIONI}: rifare build-terrain.mjs')
        return 0
    esiti = []

    def limite(ok, testo):
        esiti.append(ok)
        print('OK    ' if ok else 'ERRORE', testo)
    limite(not np.isnan(nuovo).any(), 'nessun punto vuoto')
    limite(nuovo.min() > -20 and nuovo.max() < 3910, f'quote tra {nuovo.min():.0f} e {nuovo.max():.0f} m (Ortles 3905)')
    peggio = max((z[0] for z in finte), default=0)
    limite(not finte, f'nessun buco della fonte (trovati {len(finte)}, il peggiore {peggio:.0f} m)')
    v = np.isfinite(cop)
    limite(v.all() and np.isfinite(vecchio).all(), f'confronto su tutta la zona (Copernicus {v.mean() * 100:.1f}%, rilievo vecchio {np.isfinite(vecchio).mean() * 100:.1f}%)')
    d = np.abs(nuovo - cop)[v]
    limite(np.median(d) < 8 and np.percentile(d, 99) < 70 and d.max() < 800, f'contro Copernicus: mediana {np.median(d):.1f} m, 99% entro {np.percentile(d, 99):.0f} m, massimo {d.max():.0f} m')
    for tipo, r in osm(nuovo, vecchio).items():
        n, med, oltre = r['nuovo']
        limite(med < (15 if tipo == 'peak' else 6) and oltre < 2, f'{n} {"cime" if tipo == "peak" else "passi"} OSM: scarto tipico {med:.0f} m, oltre 100 m {oltre:.1f}% (vecchio: {r["vecchio"][1]:.0f} m, {r["vecchio"][2]:.1f}%)')
    # publish-map.mjs pubblica un rilievo solo se questo esito è buono e riguarda proprio quel file
    import hashlib
    with open(NUOVO, 'rb') as f, open(f'{os.path.dirname(NUOVO)}/controllo.json', 'w') as g:
        json.dump({'sha256': hashlib.sha256(f.read()).hexdigest(), 'buono': all(esiti)}, g)
    print(f'{"Rilievo buono" if all(esiti) else "Rilievo NON pubblicabile"} ({time.time() - t0:.0f} s)')
    return 0 if all(esiti) else 1


if __name__ == '__main__':
    sys.exit(main())
