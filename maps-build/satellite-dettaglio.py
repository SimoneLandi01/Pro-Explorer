"""Foto aerea a 1,6 m per la mappa Satellite senza rete: Alto Adige 2023 e Trentino 2015, PMTiles WebP zoom 13-16, trasparente fuori dalle due Province.
Fonti (licenza CC BY, WMS senza costi né vincoli dichiarati): Provincia di Bolzano, Provincia di Trento. Indirizzi e verifica: docs/gruppo-3-menu-profilo.md, punto 3.
Uso: python maps-build/satellite-dettaglio.py [--prova]     (librerie: scripts/neve/requirements.in)
Si può interrompere: i blocchi già scaricati restano in maps-build/out/satellite/blocchi. Poi aggiornare OUTDOOR_LATEST_SIZES in services/appShared.ts."""
import concurrent.futures as cf, functools, io, json, math, os, sys, time, urllib.request
import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import transform_geom
from scipy import ndimage as nd
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
FUORI = f'{os.path.dirname(os.path.abspath(__file__))}/out/satellite'; BLOCCHI = f'{FUORI}/blocchi'
NOME = 'Satellite dettagliato'                            # l'app riconosce il file da qui (DETAIL_FILE_NAME)
BOX = (10.38, 45.67, 12.48, 47.10)                        # come DETAIL_ZONE in services/mainMap.ts
Z, LATO, MINZ = 16, 4, 13                                 # un blocco = 4x4 tasselli di zoom 16 = 1 tassello di zoom 14
ZB = Z-2; MEZZO = 6378137*math.pi; QUALITA = 72
ENTI = {'bz': ('https://geoservices.buergernetz.bz.it/mapproxy/service/ows', 'p_bz-Orthoimagery:Aerial-2023-RGB'),
        'tn': ('https://siat.provincia.tn.it/geoserver/stem/ecw-rgb-2015/wms', 'ecw-rgb-2015')}   # la prima copre, la seconda riempie
def tx(lon, z): return int((lon+180)/360*2**z)
def ty(lat, z): return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)

def chiedi(ente, x, y, nx=1, ny=1, px=256*LATO):
    """foto di nx per ny blocchi a partire da x, y; px = pixel per blocco"""
    url, livello = ENTI[ente]; d = 2*MEZZO/2**ZB; o, n = -MEZZO+x*d, MEZZO-y*d
    q = f'{url}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={livello}&STYLES=&CRS=EPSG:3857&BBOX={o:.3f},{n-ny*d:.3f},{o+nx*d:.3f},{n:.3f}&WIDTH={px*nx}&HEIGHT={px*ny}&FORMAT=image/jpeg'
    for prova in range(5):
        try:
            r = urllib.request.urlopen(urllib.request.Request(q, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90); b = r.read()
            if not r.headers['content-type'].startswith('image'): raise OSError(b[:200])
            return np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
        except Exception as e:
            if prova == 4: raise RuntimeError(f'{ente} {x} {y}: {e}')
            time.sleep(5*2**prova)

def fuori(a):
    """fuori Provincia il servizio dà bianco: si toglie solo il bianco grande e liscio, non neve e ghiaioni"""
    g = a.min(2).astype('f4'); m = nd.uniform_filter(g, 15); liscio = nd.uniform_filter(g*g, 15)-m*m < 40
    b = nd.binary_opening((m >= 243) & liscio, iterations=3); l, n = nd.label(b)
    if not n: return np.zeros(b.shape, bool)
    grandi = np.isin(l, 1+np.flatnonzero(nd.sum(b, l, range(1, n+1)) > 8000))
    # via anche il bordo, sporcato dal JPEG
    return nd.binary_dilation(grandi, iterations=11) & (nd.minimum_filter(g, 3) >= 215) | nd.binary_dilation(grandi, iterations=6)

@functools.cache
def province():
    j = json.load(open(f'{os.path.dirname(os.path.abspath(__file__))}/province.json', encoding='utf8'))
    return {e: transform_geom('EPSG:4326', 'EPSG:3857', j[e]) for e in ENTI}
def dentro(ente, x, y):
    """pixel ben dentro la Provincia: lì il bianco è neve, non mancanza di foto"""
    d = 2*MEZZO/2**ZB; n = 256*LATO
    return rasterize([province()[ente]], (n, n), transform=from_origin(-MEZZO+x*d, MEZZO-y*d, d/n, d/n)).astype(bool)

def coperti(ente, x0, y0, nx, ny):
    """blocchi in cui la Provincia ha la foto, da una veduta d'insieme: evita migliaia di richieste a vuoto"""
    a = chiedi(ente, x0, y0, nx, ny, 12); m = (a < 243).any(2).reshape(ny, 12, nx, 12).any((1, 3))
    return nd.binary_dilation(nd.binary_fill_holes(m), np.ones((3, 3)))   # un blocco in più tutto attorno, per sicurezza

def blocco(a):
    (x, y), enti = a; p = f'{BLOCCHI}/{x}-{y}.webp'
    if os.path.exists(p):                                  # già fatto, se non ha buchi dentro una Provincia
        manca = np.asarray(Image.open(p).convert('RGBA'))[..., 3] == 0 if os.path.getsize(p) else np.ones((256*LATO, 256*LATO), bool)
        if not manca.any() or not any((manca & dentro(e, x, y)).any() for e in ENTI): return p if os.path.getsize(p) else None
    tot = np.zeros((256*LATO, 256*LATO, 4), 'u1')
    for ente in enti:
        vuoti = tot[..., 3] == 0
        if not vuoti.any(): break
        a = chiedi(ente, x, y); usa = vuoti & (~fuori(a) | dentro(ente, x, y)); tot[usa, :3] = a[usa]; tot[usa, 3] = 255
    with open(p+'.tmp', 'wb') as f:
        if tot[..., 3].any(): Image.fromarray(tot).save(f, 'WEBP', quality=92, method=2)
    os.replace(p+'.tmp', p); return p if os.path.getsize(p) else None

def tassello(im): b = io.BytesIO(); im.save(b, 'WEBP', quality=QUALITA, method=4); return b.getvalue()
def pieno(im): return im.getchannel('A').getextrema()[1] > 0
def rgb(im): return im.convert('RGB') if im.getchannel('A').getextrema()[0] == 255 else im
def taglia(a):
    (x, y), p = a; im = Image.open(p).convert('RGBA'); out = []
    for z in (Z, Z-1, ZB):
        k = 2**(z-ZB); v = im if z == Z else im.resize((256*k, 256*k), Image.BOX)
        for i in range(k):
            for j in range(k):
                t = v.crop((i*256, j*256, i*256+256, j*256+256))
                if pieno(t): out.append((z, x*k+i, y*k+j, tassello(rgb(t))))
    return out, (x, y), im.resize((128, 128), Image.BOX)

if __name__ == '__main__':
    os.makedirs(BLOCCHI, exist_ok=True); t0 = time.time(); prova = '--prova' in sys.argv
    b = (11.70, 46.44, 11.82, 46.54) if prova else BOX     # prova: confine tra le due Province, vicino a Canazei
    province(); x0, y0 = tx(b[0], ZB), ty(b[3], ZB); nx, ny = tx(b[2], ZB)-x0+1, ty(b[1], ZB)-y0+1; C = {e: coperti(e, x0, y0, nx, ny) for e in ENTI}
    E = {(x0+i, y0+j): [e for e in ENTI if C[e][j, i]] for j in range(ny) for i in range(nx)}; J = [k for k, v in E.items() if v]
    print(len(J), 'blocchi su', nx*ny, {e: int(c.sum()) for e, c in C.items()}, flush=True)
    P = {}
    with cf.ThreadPoolExecutor(4) as ex:                   # poche richieste insieme: sono server pubblici
        for i, (j, p) in enumerate(zip(J, ex.map(blocco, [(k, E[k]) for k in J]))):
            if p: P[j] = p
            if i % 200 == 0: print(i, len(P), round(time.time()-t0), 's', flush=True)
    T, sopra = [], {}
    with cf.ProcessPoolExecutor(6) as ex:
        for out, (x, y), im in ex.map(taglia, P.items(), chunksize=4):
            T += out; sopra.setdefault((x//2, y//2), Image.new('RGBA', (256, 256))).paste(im, (x % 2*128, y % 2*128))
    T += [(MINZ, x, y, tassello(rgb(im))) for (x, y), im in sopra.items()]
    nome = f"{FUORI}/{'prova-dettaglio' if prova else 'satellite-dettaglio'}.pmtiles"; o, s, e, n = (round(v*1e7) for v in b)
    with open(nome, 'wb') as f:
        w = Writer(f)
        for i, d in sorted((zxy_to_tileid(z, x, y), d) for z, x, y, d in T): w.write_tile(i, d)
        w.finalize(dict(tile_type=TileType.WEBP, tile_compression=Compression.NONE, min_zoom=MINZ, max_zoom=Z, min_lon_e7=o, min_lat_e7=s, max_lon_e7=e, max_lat_e7=n, center_zoom=MINZ, center_lon_e7=(o+e)//2, center_lat_e7=(s+n)//2),
                   dict(name=NOME, attribution='Ortofoto: Provincia di Bolzano 2023, Provincia di Trento 2015 (CC BY)', format='webp', bounds=','.join(map(str, b))))
    print(len(T), 'tasselli', os.path.getsize(nome), 'byte', round(time.time()-t0), 's')
