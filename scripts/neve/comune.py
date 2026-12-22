"""Neve stimata di ogni giorno: cartelle, zona e funzioni usate da tutti i passi (vedi README.md)."""
import datetime as dt, math, os, time, urllib.request
import numpy as np

QUI = os.path.dirname(os.path.abspath(__file__))
DATI = os.environ.get('NEVE_DATI', f'{QUI}/dati')        # fuori da git
USCITA = f'{DATI}/uscita'
OGGI = dt.datetime.now(dt.timezone.utc).date()
os.makedirs(USCITA, exist_ok=True)

REPO = 'https://github.com/SimoneLandi01/Pro-Explorer/releases/download'
URL_RILIEVO = f'{REPO}/mappe-2026-12-16/rilievo-nordest.pmtiles'
URL_STATICI = f'{REPO}/mappe-neve-statici-2/neve-statici-2.npz'
# Nomi locali con la versione: la cache di GitHub viene ripresa ogni notte e un file nuovo con lo stesso nome non verrebbe letto
def _locale(url): return f"{DATI}/fissi/{'-'.join(url.split('/')[-2:])}"
RILIEVO, STATICI = _locale(URL_RILIEVO), _locale(URL_STATICI)
FOTO = f'{DATI}/foto-1'                                   # aumentare il numero se cambiano le regole di foto.classi

BOX = (10.32, 45.56, 12.88, 47.1)                         # ovest, sud, est, nord: tutta dentro la griglia
CRS = 'EPSG:32632'
X0, X1, Y0, Y1 = 600000, 809600, 5040000, 5222000         # griglia di calcolo, celle da 20 m
N = 256
NX, NY = (X1-X0)//20, (Y1-Y0)//20
RT = 6378137*math.pi
# Tasselli Sentinel-2 e loro angolo in alto a sinistra (metri, UTM 32)
TASS = ['32TPS', '32TQS', '32TPT', '32TQT', '32TPR', '32TQR']
_EST, _NORD = {'P': 600000, 'Q': 699960}, {'R': 5100000, 'S': 5200020, 'T': 5300040}
def angolo(t): return _EST[t[3]], _NORD[t[4]]

# Classi delle foto: 0 senza neve, 1 neve, poi i punti che non si usano
ACQUA, NUBE = 254, 255                                    # acqua o troppo scuro; nuvola o fuori dalla foto

def tx(lon, z): return int((lon+180)/360*2**z)
def ty(lat, z): return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)

def scarica(url, dove, prove=6):
    """scarica un file intero, con ripresa dall'inizio se la rete cade"""
    if os.path.exists(dove): return dove
    os.makedirs(os.path.dirname(dove), exist_ok=True)
    for i in range(prove):
        try:
            with urllib.request.urlopen(url, timeout=120) as r, open(dove+'.tmp', 'wb') as f:
                n = int(r.headers.get('content-length') or 0); tot = 0
                while b := r.read(1 << 20): f.write(b); tot += len(b)
            if n and tot != n: raise OSError(f'file tagliato: {tot} di {n}')
            os.replace(dove+'.tmp', dove); return dove
        except Exception as e:
            if i == prove-1: raise
            print('riprovo', os.path.basename(dove), e, flush=True); time.sleep(10*(i+1))

def scrivi_pmtiles(percorso, tasselli, minzoom, maxzoom, nome, crediti):
    """tasselli: lista di (z, x, y, byte webp)"""
    from pmtiles.tile import Compression, TileType, zxy_to_tileid
    from pmtiles.writer import Writer
    with open(percorso, 'wb') as f:
        w = Writer(f)
        for i, b in sorted((zxy_to_tileid(z, x, y), b) for z, x, y, b in tasselli): w.write_tile(i, b)
        o, s, e, n = (round(v*1e7) for v in BOX)
        w.finalize(dict(tile_type=TileType.WEBP, tile_compression=Compression.NONE, min_zoom=minzoom, max_zoom=maxzoom, min_lon_e7=o, min_lat_e7=s, max_lon_e7=e, max_lat_e7=n,
                        center_zoom=9, center_lon_e7=(o+e)//2, center_lat_e7=(s+n)//2), dict(name=nome, attribution=crediti, format='webp', bounds=','.join(map(str, BOX))))
    return os.path.getsize(percorso)
