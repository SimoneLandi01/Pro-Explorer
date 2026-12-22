"""Meteo orario della stagione su una griglia che copre tutta la zona (Open-Meteo, CC BY 4.0, uso non commerciale)."""
import datetime as dt, json, sys, time, urllib.request
import numpy as np
from comune import DATI, OGGI
FILE = f'{DATI}/meteo.npz'
LON = np.round(np.arange(10.3, 13.21, .2), 2); LAT = np.round(np.arange(45.5, 47.2, .15), 3)
VAR = ['temperature_2m', 'precipitation', 'shortwave_radiation', 'direct_radiation']

def chiedi(u):
    for i in range(8):
        try: return json.load(urllib.request.urlopen(u, timeout=90))
        except Exception as e:
            if i == 7: raise
            print('attendo', e, flush=True); time.sleep(65 if '429' in str(e) else 20)    # 429: troppe richieste in un minuto

def main():
    P = [(a, o) for a in LAT for o in LON]; H = {v: [] for v in VAR}; Z = []; giorni = None
    inizio = dt.date(OGGI.year-(OGGI.month < 9), 9, 15); inizio = min(inizio, OGGI-dt.timedelta(20))
    for i in range(0, len(P), 30):
        b = P[i:i+30]; c = 'latitude='+','.join(str(p[0]) for p in b)+'&longitude='+','.join(str(p[1]) for p in b)+f"&hourly={','.join(VAR)}&timezone=UTC"
        A = chiedi(f'https://archive-api.open-meteo.com/v1/archive?{c}&start_date={inizio}&end_date={OGGI-dt.timedelta(8)}')
        F = chiedi(f"https://api.open-meteo.com/v1/forecast?{c}&elevation={','.join(str(x['elevation']) for x in A)}&start_date={OGGI-dt.timedelta(7)}&end_date={OGGI}")
        for a, q in zip(A, F):
            ore = a['hourly']['time']+q['hourly']['time']; g = [x[:10] for x in ore[::24]]; giorni = giorni or g
            if g != giorni or len(ore) != 24*len(g): sys.exit('meteo: giorni diversi tra i punti')
            Z.append(a['elevation'])
            for v in VAR: H[v].append(np.array([np.nan if x is None else x for x in a['hourly'][v]+q['hourly'][v]], 'f4'))
        print(i+len(b), 'di', len(P), flush=True); time.sleep(8)
    attesi = [str(inizio+dt.timedelta(k)) for k in range((OGGI-inizio).days+1)]
    if giorni != attesi: sys.exit(f'meteo: giorni mancanti, {giorni[0]}..{giorni[-1]}')
    for v in VAR:
        a = np.array(H[v]); b = np.isnan(a)                                       # punti x ore
        if b.any():
            if b.reshape(len(P), -1, 24).sum(2).max() > 6: sys.exit(f'meteo: {v}, più di 6 ore mancanti nello stesso giorno e punto')
            ore = np.arange(a.shape[1])
            for i in np.where(b.any(1))[0]: a[i, b[i]] = np.interp(ore[b[i]], ore[~b[i]], a[i, ~b[i]])
            print(v, 'ore mancanti riempite:', int(b.sum()))
        H[v] = a
    print('completo', giorni[0], giorni[-1])
    np.savez_compressed(FILE, lon=LON, lat=LAT, z=np.array(Z).reshape(len(LAT), len(LON)), giorni=np.array(giorni), **{v: H[v].reshape(len(LAT), len(LON), -1) for v in VAR})
if __name__ == '__main__': main()
