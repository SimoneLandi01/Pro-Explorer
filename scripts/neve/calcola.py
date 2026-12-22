"""Neve stimata di oggi: blocchi da 5 km con celle da 20 m. Accumulo e fusione giorno per giorno, corretti dalle foto."""
import datetime as dt, glob, io, json, math, os, shutil, sys, time
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import numpy as np
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform
from comune import CRS, DATI, FOTO, N, NX, NY, QUI, RILIEVO, RT, STATICI, URL_RILIEVO, URL_STATICI, X0, Y1, angolo, scarica
BLOCCHI = f'{DATI}/blocchi'
P = json.load(open(f'{QUI}/parametri.json'))['p']                 # tarati a Canazei su inverni passati (docs/prova-neve.md)
QB = np.arange(0, 3951, 50); Z = 12; PX = 2*RT/2**Z/256
DIST = np.unique(np.round(np.geomspace(1, 398, 55)).astype(int))   # distanze per l'orizzonte, fino a 8 km

@lru_cache(1)
def _rilievo():
    from pmtiles.reader import MmapSource, Reader
    return Reader(MmapSource(open(RILIEVO, 'rb')))
@lru_cache(160)
def tassello(x, y):
    b = _rilievo().get(Z, x, y)
    if not b: return np.full((256, 256), np.nan, 'f4')
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype('f4'); return a[..., 0]*256+a[..., 1]+a[..., 2]/256-32768
def quota(xs, ys, m):
    """quota su N+2m celle da 20 m"""
    L = N+2*m; e = [xs-m*20, xs+(N+m)*20]; n = [ys+m*20, ys-(N+m)*20]
    X, Y = transform(CRS, 'EPSG:3857', [e[0], e[1], e[0], e[1]], [n[0], n[0], n[1], n[1]])
    a, b = int((min(X)+RT)/PX//256), int((max(X)+RT)/PX//256); c, d = int((RT-max(Y))/PX//256), int((RT-min(Y))/PX//256)
    mo = np.block([[tassello(x, y) for x in range(a, b+1)] for y in range(c, d+1)]); o = np.full((L, L), np.nan, 'f4')
    reproject(mo, o, src_transform=from_origin(-RT+a*256*PX, RT-c*256*PX, PX, PX), src_crs='EPSG:3857', dst_transform=from_origin(e[0], n[0], 20, 20), dst_crs=CRS, resampling=Resampling.cubic_spline, src_nodata=np.nan, dst_nodata=np.nan)
    return o
def sole(xs, ys, decadi):
    """pendenza, cielo visibile e sole ricevuto rispetto al piano (con le ombre dei monti), per ogni decade da ottobre"""
    M = 400; big = quota(xs, ys, M); dem = big[M:-M, M:-M]
    gy, gx = np.gradient(big[M-1:-M+1, M-1:-M+1], 20); gx, gy = gx[1:-1, 1:-1], -gy[1:-1, 1:-1]; sl = np.arctan(np.hypot(gx, gy)); asp = np.arctan2(-gx, -gy) % (2*np.pi)
    b0 = np.nan_to_num(big, nan=0); hor = np.zeros((36, N, N), 'f4')
    for i in range(36):
        az = math.radians(i*10)
        for d in DIST:
            dx, dy = int(round(d*math.sin(az))), int(round(-d*math.cos(az)))
            np.maximum(hor[i], (b0[M+dy:M+dy+N, M+dx:M+dx+N]-dem)/(20*math.hypot(dx, dy)), out=hor[i])
    hor = np.arctan(hor); svf = np.mean(np.cos(hor)**2, 0); lat = math.radians(46.4); K = []
    for k in range(decadi):
        n = (274+k*10-1) % 365+1; dec = math.radians(23.45)*math.sin(2*math.pi*(284+n)/365); num = np.zeros((N, N), 'f4'); den = 0
        for h in np.arange(4.25, 20, .5):
            H = math.radians(15*(h-12)); se = math.sin(lat)*math.sin(dec)+math.cos(lat)*math.cos(dec)*math.cos(H)
            if se <= .03: continue
            el = math.asin(se); az = math.atan2(-math.cos(dec)*math.sin(H), math.sin(dec)*math.cos(lat)-math.cos(dec)*math.sin(lat)*math.cos(H)) % (2*math.pi); I = .75**((1/se)**.678)
            num += I*np.clip(se*np.cos(sl)+math.cos(el)*np.sin(sl)*np.cos(az-asp), 0, None)*(hor[int(round(math.degrees(az)/10)) % 36] < el); den += I*se
        K.append(num/den)
    return dem, np.degrees(sl), svf, K
_g = {}
def carica():
    if not _g:
        m = np.load(f'{DATI}/meteo.npz'); _g['meteo'] = {k: m[k] for k in m.files}; s = np.load(STATICI); _g['bosco'], _g['pista'], _g['acqua'] = s['bosco'], s['pista'], s['acqua']
        _g['foto'] = [(os.path.basename(f)[:5], os.path.basename(f)[6:16], np.load(f, mmap_mode='r')) for f in sorted(glob.glob(f'{FOTO}/*.npy'), key=lambda f: f[-14:])]
    return _g
def meteo_qui(xs, ys):
    """tempo al centro del blocco: media dei 4 punti vicini, temperatura riportata alla stessa quota"""
    m = carica()['meteo']; lo, la = transform(CRS, 'EPSG:4326', [xs+N*10], [ys-N*10]); fx = np.clip((lo[0]-m['lon'][0])/.2, 0, len(m['lon'])-1.001); fy = np.clip((la[0]-m['lat'][0])/.15, 0, len(m['lat'])-1.001)
    i, j = int(fy), int(fx); u, v = fy-i, fx-j; w = [(i, j, (1-u)*(1-v)), (i, j+1, (1-u)*v), (i+1, j, u*(1-v)), (i+1, j+1, u*v)]; z = sum(q*m['z'][a, b] for a, b, q in w); o = {'z': z}
    for k in ('temperature_2m', 'precipitation', 'shortwave_radiation', 'direct_radiation'):
        o[k] = np.nan_to_num(sum(q*(m[k][a, b]+(P['grad']*(m['z'][a, b]-z) if k[0] == 't' else 0)) for a, b, q in w)).reshape(-1, 24)
    return o
def blocco(a):
    r, c = a; g = carica(); xs, ys = X0+c*N*20, Y1-r*N*20; s = np.s_[r*N:(r+1)*N, c*N:(c+1)*N]; giorni = [str(d) for d in g['meteo']['giorni']]; anno = int(giorni[-1][:4])-(int(giorni[-1][5:7]) < 9)
    dec = lambda d: int(np.clip(round((dt.date.fromisoformat(d)-dt.date(anno, 10, 1)).days/10), 0, 35)); dem, gr, svf, K = sole(xs, ys, dec(giorni[-1])+1)
    if np.isnan(dem).all(): return 0
    z = np.nan_to_num(dem).ravel(); b = np.asarray(g['bosco'][s], 'f4').ravel()/100; pi = np.asarray(g['pista'][s], 'f4').ravel()/16; m = meteo_qui(xs, ys)
    # per fasce di quota: neve caduta S (e S2, dalle 11 UTC: dopo il passaggio del satellite), calore H, sole diretto D e diffuso F
    T = m['temperature_2m'][:, None]-P['grad']*(QB[None, :, None]-m['z']); PR = m['precipitation'][:, None]*np.clip(1+P['pgrad']*(QB[None, :, None]-m['z']), .3, 2); D0 = m['direct_radiation'][:, None]; F0 = np.clip(m['shortwave_radiation'][:, None]-D0, 0, None)
    w = np.clip((T-P['tt']+1)/2, 0, 1); So = PR*np.clip((P['tneve']+1-T)/2, 0, 1)*P['corr']; S, S2 = So.sum(2), So[..., 11:].sum(2); H = np.clip(T-P['tt'], 0, None).sum(2); D = (D0*w).sum(2)/24; F = (F0*w).sum(2)/24
    oss = {}
    for t, d, A in g['foto']:
        ox, oy = angolo(t); x, y = (xs-ox)//20, (oy-ys)//20; x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x+N, A.shape[1]), min(y+N, A.shape[0])
        if x1 <= x0 or y1 <= y0: continue
        q = np.full((N, N), 255, 'u1'); q[y0-y:y1-y, x0-x:x1-x] = A[y0:y1, x0:x1]; q = q.ravel(); q[b > .5] = 255                # sotto il bosco fitto la foto non vede
        oss[d] = np.where(q < 2, q, oss[d]) if d in oss else q
    ten = np.clip(1-(gr.ravel()-P['ripido'])/20, .05, 1)*(1-(1-P['bosco_neve'])*b); so = 1-(1-P['bosco_sole'])*b; sv = svf.ravel(); KK = [k.ravel() for k in K]; swe = np.zeros(N*N, 'f4'); I = lambda a: np.interp(z, QB, a)
    acqua = g['acqua'][s].ravel(); innevato = np.zeros(N*N, bool)                                                              # ultima foto valida: neve sì o no
    for i, d in enumerate(giorni):
        swe = swe+I(S[i])*ten
        if '-12-01' <= d[4:] or d[4:] < '-02-15': swe = swe+P['pista_mm']/76*pi                                                    # neve programmata sulle piste
        swe = np.maximum(swe-P['tf']*I(H[i])-P['srf']*(1-P['alb'])*(I(D[i])*KK[dec(d)]+I(F[i])*sv)*so, 0)
        if d in oss:                                                                                                                 # la foto corregge il calcolo
            o = oss[d]; swe = np.where(o == 0, np.minimum(swe, I(S2[i])*ten), np.where(o == 1, np.maximum(swe, 2*P['soglia']), swe)); innevato = np.where(o < 2, o == 1, innevato)
    swe = np.where(acqua & ~innevato, 0, swe)                                                                                        # laghi: neve solo se vista (ghiaccio)
    np.savez_compressed(f'{BLOCCHI}/{r}-{c}.npz', sn=(np.clip(swe/P['soglia'], 0, 2)*100).astype('u1').reshape(N, N), dem=np.nan_to_num(dem).astype('i2'), visto=np.array(max([d for d in oss if (oss[d] < 2).mean() > .2], default='')))
    return 1
def main():
    t0 = time.time(); scarica(URL_RILIEVO, RILIEVO); scarica(URL_STATICI, STATICI); shutil.rmtree(BLOCCHI, ignore_errors=True); os.makedirs(BLOCCHI)
    L = [(r, c) for r in range(NY//N) for c in range(NX//N)]; L = L[600:616] if '--prova' in sys.argv else L; n = 0
    with ProcessPoolExecutor(int(os.environ.get('PROCESSI', os.cpu_count() or 4))) as ex:
        for i, k in enumerate(ex.map(blocco, L, chunksize=4)):
            n += k
            if i % 200 == 0: print(i, 'di', len(L), round(time.time()-t0), 's', flush=True)
    print('blocchi', n, 'di', len(L), round(time.time()-t0), 's')
if __name__ == '__main__': main()
