"""Dai blocchi al file della neve per l'app: PMTiles con tasselli WebP senza perdite, zoom 7-13.
Rosso = neve (8 livelli da 0 a 252), verde = bosco (4 livelli da 0 a 255). Colori e ombre li mette l'app (services/snowPaint.ts)."""
import glob, io, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage as nd
from comune import BOX, CRS, DATI, N, NX, NY, RT, STATICI, USCITA, X0, Y1, scrivi_pmtiles, tx, ty
ZM, ZMIN = 13, 7
x0, x1 = tx(BOX[0], ZM)//64*64, tx(BOX[2], ZM)//64*64+63; y0, y1 = ty(BOX[3], ZM)//64*64, ty(BOX[1], ZM)//64*64+63   # allineati allo zoom 7

def in_mercatore(a):
    W, H, px = (x1-x0+1)*256, (y1-y0+1)*256, 2*RT/2**ZM/256; o = np.zeros((H, W), 'u1')
    reproject(a, o, src_transform=from_origin(X0, Y1, 20, 20), src_crs=CRS, dst_transform=from_origin(-RT+x0*256*px, RT-y0*256*px, px, px), dst_crs='EPSG:3857', resampling=Resampling.bilinear, num_threads=os.cpu_count() or 4)
    return o
def main(blocchi=f'{DATI}/blocchi', uscita=f'{USCITA}/neve.pmtiles'):
    t0 = time.time(); ny, nx = NY//N*N, NX//N*N; a = np.zeros((ny, nx), 'u1'); dem = np.zeros((ny, nx), 'i2'); visto = []; n = 0
    for f in glob.glob(f'{blocchi}/*.npz'):
        r, c = map(int, os.path.basename(f)[:-4].split('-')); q = np.load(f); s = np.s_[r*N:(r+1)*N, c*N:(c+1)*N]; a[s] = q['sn']; dem[s] = q['dem']; n += 1
        if str(q['visto']): visto.append(str(q['visto']))
    quote = {q: round(100*float((a[k] > 100).mean()), 1) for q in range(0, 3500, 500) if (k := (dem >= q) & (dem < q+500)).any()}; del dem
    neve = in_mercatore((nd.gaussian_filter(np.clip(a.astype('f4')/100-.5, 0, 1), .6)*255).astype('u1')); del a
    bosco = in_mercatore((np.load(STATICI)['bosco'][:ny, :nx].astype('f4')*2.55).astype('u1')); T = []
    for z in range(ZM, ZMIN-1, -1):
        k = 2**(ZM-z)
        def uno(q):
            x, y = q; r, c = (y-y0//k)*256, (x-x0//k)*256; s = np.s_[r:r+256, c:c+256]; im = np.zeros((256, 256, 3), 'u1')
            im[..., 0] = np.rint(neve[s]/255*7)*36; im[..., 1] = np.rint(bosco[s]/255*3)*85
            b = io.BytesIO(); Image.fromarray(im).save(b, 'WEBP', lossless=True, quality=60, method=4); return z, x, y, b.getvalue()
        with ThreadPoolExecutor(os.cpu_count() or 4) as ex: t = list(ex.map(uno, [(x, y) for x in range(tx(BOX[0], z), tx(BOX[2], z)+1) for y in range(ty(BOX[3], z), ty(BOX[1], z)+1)]))
        T += t; print('zoom', z, len(t), 'tasselli', round(sum(len(q[3]) for q in t)/1e6, 1), 'MB', flush=True)
        neve, bosco = (m.reshape(m.shape[0]//2, 2, m.shape[1]//2, 2).mean((1, 3)).astype('u1') for m in (neve, bosco))
    byte = scrivi_pmtiles(uscita, T, ZMIN, ZM, 'Neve stimata', 'Neve stimata: Copernicus Sentinel-2, Open-Meteo, ESA WorldCover 2021')
    d = dict(blocchi=n, stima=str(np.load(f'{DATI}/meteo.npz')['giorni'][-1]), fotoDa=min(visto, default=''), fotoA=max(visto, default=''), quote=quote, byte=byte, minzoom=ZMIN, maxzoom=ZM)
    json.dump(d, open(f'{DATI}/neve-info.json', 'w')); print(d, round(time.time()-t0), 's'); return d
if __name__ == '__main__': main(*sys.argv[1:])
