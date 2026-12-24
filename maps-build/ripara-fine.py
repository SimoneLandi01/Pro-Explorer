"""Orli dei buchi della fonte a zoom 13 e 14. Le correzioni di zoom 12 (rilievo-correzioni.json) riempiono pixel da 26 m: a 13 e 6,6 m
restava l'orlo, conche di 87-116 m. Qui si cercano solo entro 80 m da un pixel già corretto; le altre conche strette sono forre
vere (in fila lungo i torrenti) e non si toccano. Scrive rilievo-correzioni-fini.json, che build-terrain.mjs applica.
  python maps-build/ripara-fine.py     dopo un build-terrain.mjs; poi rifare build-terrain.mjs"""
import importlib.util, json, os
import numpy as np
from scipy.ndimage import binary_dilation, distance_transform_edt, grey_closing, label
QUI = os.path.dirname(os.path.abspath(__file__))
s = importlib.util.spec_from_file_location('cf', f'{QUI}/controlla-fine.py'); cf = importlib.util.module_from_spec(s); s.loader.exec_module(cf)

def ritaglio(r, z, x0, y0, n):
    M = np.full((n, n), np.nan)
    for X in range(x0 >> 8, ((x0+n-1) >> 8)+1):
        for Y in range(y0 >> 8, ((y0+n-1) >> 8)+1):
            b = r.get(z, X, Y)
            if not b: continue
            q = cf.quote(b); a, c = max(x0, X*256), max(y0, Y*256); d, e = min(x0+n, X*256+256), min(y0+n, Y*256+256)
            M[c-y0:e-y0, a-x0:d-x0] = q[c-Y*256:e-Y*256, a-X*256:d-X*256]
    return M

def riempi(m, buco):
    """superficie liscia tesa dall'orlo buono"""
    o = m.copy(); i = distance_transform_edt(buco, return_distances=False, return_indices=True); o[buco] = m[tuple(i)][buco]
    for _ in range(1500):
        v = (np.roll(o, 1, 0)+np.roll(o, -1, 0)+np.roll(o, 1, 1)+np.roll(o, -1, 1))/4; o[buco] = v[buco]
    return o

def cerca(r):
    """per zoom: pixel da cambiare, solo nei gruppi con un buco oltre 25 m (sotto sono canaloni veri)"""
    P = np.array([p[:2] for p in json.load(open(f'{QUI}/rilievo-correzioni.json', encoding='utf8'))['pixel']]); fuori = {}
    x0, y0 = P.min(0)-4; g = np.zeros((P[:, 1].max()-y0+5, P[:, 0].max()-x0+5), bool) if np.ptp(P, 0).prod() < 4e8 else None
    g[P[:, 1]-y0, P[:, 0]-x0] = True; L, n = label(binary_dilation(g, iterations=3)) if g is not None else (None, 0)
    for z in (13, 14):
        k = 2**(z-12); fuori[z] = []
        for l in range(1, n+1):
            v, u = np.nonzero(g & (L == l)); u, v = u+x0, v+y0; w = 24*k; n2 = (max(np.ptp(u), np.ptp(v))+1)*k+2*w; a, b = u.min()*k-w, v.min()*k-w
            m = ritaglio(r, z, a, b, n2)
            if np.isnan(m).any(): print(z, l, 'tessera assente, salto'); continue
            f = np.zeros_like(m, bool)
            for x, y in zip(u, v): f[y*k-b:(y+1)*k-b, x*k-a:(x+1)*k-a] = True
            vicino = distance_transform_edt(~f) <= 3*k; lato = 6*k+1
            buco = vicino & (grey_closing(m, size=(lato, lato))-m > 15); buco = binary_dilation(buco) & vicino
            if not buco.any(): continue
            o = riempi(m, buco)
            if (o-m).max() < 25: continue
            c = buco & (abs(o-m) > .5); salto = lambda q: max(abs(np.diff(q, axis=0))[vicino[1:]].max(), abs(np.diff(q, axis=1))[vicino[:, 1:]].max())
            print(z, 'gruppo', l, 'pixel', int(c.sum()), 'alzati al massimo', round(float((o-m).max())), 'salto massimo', round(float(salto(m))), '->', round(float(salto(o))))
            fuori[z] += [[int(x+a), int(y+b), round(float(o[y, x]), 2)] for y, x in zip(*np.nonzero(c))]
    return fuori

if __name__ == '__main__':
    fuori = cerca(cf.lettore(cf.NUOVO))
    if not any(fuori.values()): raise SystemExit('nessun orlo da riparare: file già a posto, correzioni lasciate come sono')
    json.dump(dict(nota='orli dei buchi a zoom 13 e 14: [x, y, quota] in pixel di quello zoom (maps-build/ripara-fine.py)', **{str(z): v for z, v in fuori.items()}), open(f'{QUI}/rilievo-correzioni-fini.json', 'w', encoding='utf8'), ensure_ascii=False)
