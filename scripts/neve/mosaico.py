"""Foto satellitare Sentinel-2 più recente senza nuvole, a 10 m (il massimo del satellite): PMTiles WebP, zoom 7-14.
In ogni punto vince la foto serena più nuova. Si rifà solo quando arriva una foto nuova (chiave)."""
import hashlib, io, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage as nd
from comune import BOX, CRS, DATI, FOTO, NUBE, RT, USCITA, angolo, scrivi_pmtiles, tx, ty
ZM, ZMIN, ZB = 14, 7, 10; K = 2**(ZM-ZB); LATO = K*256; PX = 2*RT/2**ZM/256
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES', GDAL_HTTP_TIMEOUT='90', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='3', VSI_CACHE='TRUE', GDAL_CACHEMAX='1024', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
BANDE = ('B04', 'B03', 'B02')

def foto_usabili():
    """dalla più nuova; prima le serene, poi le altre solo per riempire i buchi"""
    L = [f for f in json.load(open(f'{DATI}/foto.json')) if os.path.exists(f"{FOTO}/{f['tassello']}-{f['giorno']}.npy")]
    return sorted((f for f in L if f['nuvole'] <= 20), key=lambda f: f['giorno'], reverse=True), sorted((f for f in L if f['nuvole'] > 20), key=lambda f: f['nuvole'])
def chiave(L): return hashlib.sha256(('v3 '+' '.join(sorted(f"{f['tassello']}-{f['giorno']}" for f in L))).encode()).hexdigest()[:12]

def riprova(leggi, volte=8):
    for i in range(volte):
        try: return leggi()
        except Exception as e:
            if i == volte-1: raise
            print('riprovo', str(e)[:100], flush=True); time.sleep(5*(i+1))
def prepara(f):
    """scarto dei valori (cambia con la versione dei dati) e velo d'aria da togliere, dalle anteprime"""
    s, velo, dentro = 0, [], np.zeros((686, 686), bool)
    for b in BANDE:
        def anteprima():
            with rasterio.open(f"{f['url']}/{b}.tif") as d: return d.read(1, out_shape=(686, 686))
        a = riprova(anteprima)
        v = a[a > 0]; dentro |= a > 0
        if b == 'B04': s = 1000 if np.percentile(v, .5) > 900 else 0
        velo.append(float(np.clip((np.percentile(v, 1)-s)/1e4, 0, .04)))
    n = np.load(f"{FOTO}/{f['tassello']}-{f['giorno']}.npy") == NUBE
    n = nd.binary_dilation(nd.binary_opening(np.pad(n, 16, 'edge'), iterations=4), iterations=6)[16:-16, 16:-16]         # via le nuvole minuscole (rocce chiare), margine sulle vere
    # i boschi in ombra possono valere zero come il fuori foto: conta la sagoma intera, senza buchi, ristretta di 3 punti (480 m) perché
    # nelle anteprime il bordo sporge. Sul margine del tassello gli zeri restano fuori: lì c'è anche il tassello vicino
    zeri = ~dentro; zeri[8:-8, 8:-8] = False
    dentro = nd.binary_erosion(nd.binary_fill_holes(nd.binary_closing(np.pad(dentro, 8, 'edge'), iterations=3)), iterations=3)[8:-8, 8:-8]
    dentro &= ~nd.binary_dilation(zeri, iterations=2)
    return dict(f, dentro=dentro.astype('u1')*255, scarto=s, velo=velo, libero=(~n).astype('u1')*255)             # un byte per punto: 30 MB a foto
def colore(r):
    """riflettanza -> immagine: apre le ombre senza bruciare la neve al sole"""
    v = np.clip(r, 0, None); v = v*1.8/(1.5*(v+.3)); g = v.mean(0, keepdims=True)
    k = np.where(v[2:] > v[:1], 1.15-.7*np.clip((v[2:]-v[:1])/.12, 0, 1), 1.15)           # la neve in ombra è azzurra: meno, per leggerla meglio
    v = np.clip(g+(v-g)*k, 0, 1); return np.clip(v+.4*(v-nd.gaussian_filter(v, (0, 1.1, 1.1))), 0, 1)
def blocco(q, buone, altre):
    bx, by = q; T = from_origin(-RT+bx*LATO*PX, RT-by*LATO*PX, PX, PX); C = np.zeros((3, LATO, LATO), 'f4'); W = np.zeros((LATO, LATO), 'f4'); usate = []
    for serena, L in ((True, buone), (False, altre)):
        for f in L:
            if W.min() > .98: break
            ox, oy = f.get('angolo') or angolo(f['tassello'])                 # angolo e crs li dà maps-build/satellite.py, per i tasselli fuori dal fuso 32
            def maschera(a):
                m = np.zeros((LATO, LATO), 'f4'); c = 109800/a.shape[0]
                reproject(a, m, src_transform=from_origin(ox, oy, c, c), src_crs=f.get('crs', CRS), dst_transform=T, dst_crs='EPSG:3857', resampling=Resampling.bilinear); return m/255
            v = maschera(f['dentro']); w = np.minimum(v, maschera(f['libero'])) if serena else v
            if not (w*(1-W)).max() > .02: continue
            o = np.zeros((3, LATO, LATO), 'f4')
            for i, b in enumerate(BANDE):
                def banda():
                    with rasterio.open(f"{f['url']}/{b}.tif") as d: reproject(rasterio.band(d, 1), o[i], dst_transform=T, dst_crs='EPSG:3857', resampling=Resampling.cubic)
                riprova(banda)
            w = np.where(v > .5, np.clip(nd.gaussian_filter(w, 6)*2-1, 0, 1), 0) if serena else (v > .5).astype('f4')          # bordi sfumati
            w *= 1-W; r = colore(np.stack([(np.maximum(o[i], 0)-f['scarto'])/1e4-f['velo'][i] for i in range(3)]))
            C += r*w; W += w
            if w.mean() > .002: usate.append(f['giorno'])
    a = W > .5; im = np.where(a, C/np.maximum(W, .01)*255, 0).astype('u1'); a = a.astype('u1')*255; out = []
    for z in range(ZM, ZB-1, -1):
        k = 2**(z-ZB)
        for y in range(k):
            for x in range(k):
                s = np.s_[y*256:(y+1)*256, x*256:(x+1)*256]
                if a[s].any():
                    t = im[(slice(None), *s)].transpose(1, 2, 0); b = io.BytesIO(); Image.fromarray(t if a[s].all() else np.dstack([t, a[s]])).save(b, 'WEBP', quality=74, method=4); out.append((z, bx*k+x, by*k+y, b.getvalue()))
        im = im.reshape(3, im.shape[1]//2, 2, im.shape[2]//2, 2).mean((2, 4)).astype('u1'); a = a.reshape(a.shape[0]//2, 2, a.shape[1]//2, 2).min((1, 3))
    return bx, by, im, a, out, usate                                                         # im: 128x128, per gli zoom più bassi
def main(solo=None):
    t0 = time.time(); buone, altre = foto_usabili(); k = chiave(buone+altre); info = f'{DATI}/foto-info.json'
    with ThreadPoolExecutor(6) as ex: buone, altre = list(ex.map(prepara, buone)), list(ex.map(prepara, altre))
    X, Y = range(tx(BOX[0], ZB), tx(BOX[2], ZB)+1), range(ty(BOX[3], ZB), ty(BOX[1], ZB)+1); Q = solo or [(x, y) for x in X for y in Y]; T, usate = [], set()
    x0, y0 = X[0]//8*8, Y[0]//8*8; H, L = (Y[-1]//8*8+8-y0)*128, (X[-1]//8*8+8-x0)*128; M, A = np.zeros((3, H, L), 'u1'), np.zeros((H, L), 'u1')
    with ThreadPoolExecutor(int(os.environ.get('PROCESSI', 4))) as ex:
        for bx, by, im, a, out, us in ex.map(lambda q: blocco(q, buone, altre), Q):
            s = np.s_[(by-y0)*128:(by-y0+1)*128, (bx-x0)*128:(bx-x0+1)*128]; M[(slice(None), *s)] = im; A[s] = a; T += out; usate.update(us); print(bx, by, sorted(set(us)), round(time.time()-t0), 's', flush=True)
    for z in range(ZB-1, ZMIN-1, -1):
        d = 2**(ZB-z)
        for y in range(H//256):
            for x in range(L//256):
                s = np.s_[y*256:(y+1)*256, x*256:(x+1)*256]
                if A[s].any(): b = io.BytesIO(); Image.fromarray(np.dstack([M[(slice(None), *s)].transpose(1, 2, 0), A[s]])).save(b, 'WEBP', quality=74, method=4); T.append((z, x0//d+x, y0//d+y, b.getvalue()))
        if z > ZMIN: M = M.reshape(3, M.shape[1]//2, 2, M.shape[2]//2, 2).mean((2, 4)).astype('u1'); A = A.reshape(A.shape[0]//2, 2, A.shape[1]//2, 2).min((1, 3)); H //= 2; L //= 2
    byte = scrivi_pmtiles(f'{USCITA}/foto.pmtiles', T, ZMIN, ZM, 'Foto Sentinel-2', 'Contiene dati Copernicus Sentinel modificati')
    d = dict(da=min(usate), a=max(usate), chiave=k, byte=byte, minzoom=ZMIN, maxzoom=ZM); json.dump(d, open(info, 'w')); print(d, round(time.time()-t0), 's'); return d
if __name__ == '__main__': main([(tx(11.77, ZB), ty(46.477, ZB))] if '--prova' in sys.argv else None)
