"""Foto dal satellite per la mappa Satellite senza rete: Sentinel-2 estiva, 10 m, stessa zona di Montagna, PMTiles WebP zoom 7-14.
Usa il mosaico della neve (scripts/neve/mosaico.py), ma con le foto d'estate più serene invece delle più recenti.
Uso: python maps-build/satellite.py [anno] [--elenco | --prova]   (librerie: scripts/neve/requirements.in)
Esce in maps-build/out/satellite/satellite-nordest.pmtiles. Poi aggiornare OUTDOOR_LATEST_SIZES in services/appShared.ts."""
import collections, concurrent.futures as cf, json, os, sys, time, urllib.request
QUI = os.path.dirname(os.path.abspath(__file__)); FUORI = f'{QUI}/out/satellite'
os.environ['NEVE_DATI'] = f'{FUORI}/dati'                  # cartella a parte: non tocca i dati della neve
sys.path.insert(0, f'{QUI}/../scripts/neve')
import comune
comune.BOX = (10.25, 44.75, 13.25, 47.25)                 # come montagna-nordest.pmtiles; prima degli altri import, che la copiano
import numpy as np
import foto, mosaico
from scipy import ndimage as nd
from comune import BOX, FOTO, NUBE, tx, ty
NOME = 'Satellite Nord-Est'                               # l'app riconosce il file da qui (SATELLITE_FILE_NAME)
PER_TASSELLO = 4                                          # foto serene per tassello: le prime coprono, le altre chiudono i buchi

def cerca(anno):
    """foto da luglio a metà settembre: poca neve e sole ancora alto"""
    corpo = {'collections': ['sentinel-2-l2a'], 'bbox': list(BOX), 'datetime': f'{anno}-07-01T00:00:00Z/{anno}-09-20T23:59:59Z', 'query': {'eo:cloud_cover': {'lt': 15}}, 'limit': 250}
    url, fs = 'https://earth-search.aws.element84.com/v1/search', []
    while True:
        r = json.load(urllib.request.urlopen(urllib.request.Request(url, json.dumps(corpo).encode(), {'Content-Type': 'application/json'}), timeout=60)); fs += r['features']
        avanti = next((l for l in r.get('links', []) if l['rel'] == 'next'), None)
        if not avanti or not r['features']: break
        corpo = avanti.get('body') or corpo
    T = collections.defaultdict(dict)
    for f in fs:
        p = f['properties']; t = p['grid:code'][5:]; vuoto = p.get('s2:nodata_pixel_percentage') or 0; g = p['datetime'][:10]; a = f['assets']['green']
        if vuoto > 90 or 'proj:transform' not in a: continue
        m = a['proj:transform']; crs = p.get('proj:code') or f"EPSG:{p['proj:epsg']}"
        v = dict(tassello=t, giorno=g, url=a['href'].rsplit('/', 1)[0], vuoto=vuoto, nuvole=p['eo:cloud_cover'], angolo=(m[2], m[5]), crs=crs)
        if g not in T[t] or vuoto < T[t][g]['vuoto']: T[t][g] = v
    # prima le foto quasi intere e senza nuvole; poi le altre orbite, che coprono solo una parte
    return [f for t in sorted(T) for f in sorted(T[t].values(), key=lambda f: f['nuvole'] + f['vuoto']*.3)[:PER_TASSELLO]]

def nuvole(f):
    p = f"{FOTO}/{f['tassello']}-{f['giorno']}.npy"
    if os.path.exists(p): return
    scl = foto.leggi(f"{f['url']}/SCL.tif")
    c = np.zeros(scl.shape, 'u1'); c[nd.binary_dilation(np.isin(scl, (3, 8, 9, 10)) & nd.binary_dilation(np.isin(scl, (8, 9)), iterations=60), iterations=5) | (scl == 0)] = NUBE
    np.save(p+'.tmp.npy', c); os.replace(p+'.tmp.npy', p)

def colore(r):
    """riflettanza -> immagine: quella della neve (mosaico.colore) d'estate lascia i boschi quasi neri"""
    v = np.clip(r*2.2, 0, None)**(1/2.1); v = v/(1+np.maximum(v-.75, 0)*.55); m = v.mean(0, keepdims=True); v = np.clip(m+(v-m)*1.2, 0, 1)
    return np.clip(v+.35*(v-nd.gaussian_filter(v, (0, 1.1, 1.1))), 0, 1)
prepara = mosaico.prepara
def prepara_estate(f): return dict(prepara(f), velo=[.004, .008, .012])          # uguale per tutte: i colori delle foto vicine combaciano meglio

def scrivi(L):
    def fai(percorso, tasselli, minzoom, maxzoom, *_):
        from pmtiles.tile import Compression, TileType, zxy_to_tileid
        from pmtiles.writer import Writer
        o, s, e, n = (round(v*1e7) for v in BOX)
        with open(percorso, 'wb') as f:
            w = Writer(f)
            for i, b in sorted((zxy_to_tileid(z, x, y), b) for z, x, y, b in tasselli): w.write_tile(i, b)
            w.finalize(dict(tile_type=TileType.WEBP, tile_compression=Compression.NONE, min_zoom=minzoom, max_zoom=maxzoom, min_lon_e7=o, min_lat_e7=s, max_lon_e7=e, max_lat_e7=n, center_zoom=9, center_lon_e7=(o+e)//2, center_lat_e7=(s+n)//2),
                       dict(name=NOME, attribution='Contiene dati Copernicus Sentinel modificati', format='webp', bounds=','.join(map(str, BOX)), builtAt=max(f['giorno'] for f in L)))
        return os.path.getsize(percorso)
    return fai

if __name__ == '__main__':
    anno = next((a for a in sys.argv[1:] if a.isdigit()), '2026'); L = cerca(anno)
    for f in L: print(f['tassello'], f['giorno'], 'nuvole %.1f%% vuoto %.0f%%' % (f['nuvole'], f['vuoto']), f['crs'], flush=True)
    if '--elenco' in sys.argv: sys.exit()
    os.makedirs(FOTO, exist_ok=True); t0 = time.time()
    if '--prova' in sys.argv: L = [f for f in L if f['tassello'] in ('32TPS', '32TQS')]
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(nuvole, L))
    print('nuvole lette', round(time.time()-t0), 's', flush=True)
    mosaico.foto_usabili = lambda: (sorted(L, key=lambda f: f['nuvole'] + f['vuoto']*.3), [])
    mosaico.scrivi_pmtiles, mosaico.colore, mosaico.prepara = scrivi(L), colore, prepara_estate
    print(mosaico.main([(tx(11.77, mosaico.ZB), ty(46.477, mosaico.ZB))] if '--prova' in sys.argv else None))
    os.replace(f'{comune.USCITA}/foto.pmtiles', f"{FUORI}/{'prova' if '--prova' in sys.argv else 'satellite-nordest'}.pmtiles")
