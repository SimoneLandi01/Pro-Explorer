"""Foto Sentinel-2 recenti: per ogni tassello classi neve / senza neve / nuvola, a 20 m."""
import concurrent.futures as cf, datetime as dt, glob, json, os, sys, time, urllib.request
os.environ.update(AWS_NO_SIGN_REQUEST='YES', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='6', GDAL_HTTP_RETRY_DELAY='3',
                  GDAL_HTTP_TIMEOUT='90', GDAL_HTTP_MULTIPLEX='YES', GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES')
import numpy as np, rasterio
from scipy import ndimage as nd
from comune import ACQUA, DATI, FOTO as CART, NUBE, OGGI, TASS
ELENCO = f'{DATI}/foto.json'
POOL = cf.ThreadPoolExecutor(24)

def scegli(t):
    """Il satellite ripassa sulla stessa orbita ogni 5 giorni e ogni orbita copre solo una parte del tassello:
    per ogni orbita prende le due foto più recenti quasi serene, più l'ultima se è in parte serena."""
    b = json.dumps({'collections': ['sentinel-2-l2a'], 'datetime': f'{OGGI-dt.timedelta(75)}T00:00:00Z/{OGGI}T23:59:59Z', 'query': {'eo:cloud_cover': {'lt': 62}, 'grid:code': {'eq': 'MGRS-'+t}}, 'limit': 200}).encode()
    for i in range(5):
        try: fs = json.load(urllib.request.urlopen(urllib.request.Request('https://earth-search.aws.element84.com/v1/search', b, {'Content-Type': 'application/json'}), timeout=60))['features']; break
        except Exception:
            if i == 4: raise
            time.sleep(10*(i+1))
    orbite = {}
    for f in fs:
        p = f['properties']; d = p['datetime'][:10]; vuoto = p.get('s2:nodata_pixel_percentage') or 0
        if vuoto >= 95: continue
        o = orbite.setdefault(dt.date.fromisoformat(d).toordinal() % 5, {})
        if d not in o or vuoto < o[d]['vuoto']: o[d] = dict(tassello=t, giorno=d, url=f['assets']['green']['href'].rsplit('/', 1)[0], vuoto=vuoto, nuvole=p['eo:cloud_cover'])
    scelte = []
    for o in orbite.values():
        g = sorted(o, reverse=True); serene = [d for d in g if o[d]['nuvole'] <= 20][:2]
        if not serene or g[0] > serene[0]: serene.append(g[0])
        scelte += [o[d] for d in serene]
    return scelte

def leggi(u, livello=None):
    """legge a pezzi con molte connessioni: una sola è lenta (server in America)"""
    k = {} if livello is None else dict(overview_level=livello)
    for i in range(12):
        try:
            with rasterio.open(u, **k) as s: H, L, tipo = s.height, s.width, s.dtypes[0]
            break
        except Exception:
            if i == 11: raise
            time.sleep(min(3*(i+1), 15))
    o = np.zeros((H, L), tipo)
    def pezzo(w):
        r, c = w
        for i in range(12):
            try:
                with rasterio.open(u, **k) as s: o[r:r+1024, c:c+1024] = s.read(1, window=((r, min(H, r+1024)), (c, min(L, c+1024))))
                return
            except Exception:
                if i == 11: raise
                time.sleep(min(3*(i+1), 15))
    list(POOL.map(pezzo, [(r, c) for r in range(0, H, 1024) for c in range(0, L, 1024)]))
    return o

def scarto(b):
    """Dal 2022 le foto hanno 1000 aggiunto a ogni valore, ma il catalogo non lo dice sempre bene: si guarda il punto più scuro."""
    x = b[::7, ::7]; ok = x > 0
    return 1000 if ok.any() and np.percentile(x[ok], .5) > 900 else 0

def classi(f):
    p = f"{CART}/{f['tassello']}-{f['giorno']}.npy"
    if os.path.exists(p): return 'già fatta'
    t0 = time.time(); u = f['url']
    with cf.ThreadPoolExecutor(4) as ex: scl, r, v, n = ex.map(lambda q: leggi(*q), [(u+'/SCL.tif',), (u+'/B04.tif', 0), (u+'/B03.tif', 0), (u+'/B11.tif',)])
    off = min(scarto(r), scarto(n)); fuori = (scl <= 1) | (v == 0)
    r, v, n = [np.maximum(k.astype('f4')-off, 1)/1e4 for k in (r, v, n)]
    nube = nd.binary_dilation(np.isin(scl, (8, 9)), iterations=5) | (scl == 10)
    # ombre di nuvole: solo con nuvole nei dintorni (4 km), altrimenti sono ombre delle montagne
    vicine = nd.zoom(nd.uniform_filter(np.isin(scl, (8, 9, 10))[::10, ::10].astype('f4'), 21), 10, order=0)[:scl.shape[0], :scl.shape[1]] > .02
    nube |= (scl == 3) & vicine
    c = np.where((v-n)/(v+n) > .4, r > .04, 0).astype('u1'); c[(scl == 6) | (v < .03)] = ACQUA; c[fuori | nube] = NUBE
    np.save(p+'.tmp.npy', c); os.replace(p+'.tmp.npy', p)
    return 'usabile %.0f%%, %.0f s' % (100*(c < 2).mean(), time.time()-t0)

def main():
    os.makedirs(CART, exist_ok=True); L = [f for t in TASS for f in scegli(t)]; L.sort(key=lambda f: f['giorno'], reverse=True); fatte, rifare = [], []
    for f in L:
        try: esito = classi(f); fatte.append(f)
        except Exception as e: esito = f'ERRORE {str(e)[:120]}'; rifare.append(f)
        print(f['tassello'], f['giorno'], 'nuvole %.0f%%' % f['nuvole'], esito, flush=True)
    for f in rifare:                                                             # secondo giro; se fallisce ancora si va avanti con le altre
        try: classi(f); fatte.append(f)
        except Exception as e: print(f"::warning::foto {f['tassello']} {f['giorno']} non scaricata: {str(e)[:120]}", flush=True)
    if len(fatte) < len(L)*.7: sys.exit(f'troppe foto non scaricate: {len(L)-len(fatte)} di {len(L)}')
    json.dump(fatte, open(ELENCO, 'w')); tieni = {f"{f['tassello']}-{f['giorno']}.npy" for f in fatte}
    for p in glob.glob(f'{CART}/*.npy'):
        if os.path.basename(p) not in tieni: os.remove(p)
if __name__ == '__main__': main()
