"""Aggiornamento di oggi, dall'inizio alla fine. Se un controllo non torna si ferma: in rete resta la stima di ieri.
Uso: python oggi.py [file con il neve-oggi.json pubblicato]   (serve a non rifare la foto quando non è cambiata)"""
import datetime as dt, json, os, subprocess, sys
import numpy as np
from comune import BOX, DATI, N, NX, NY, OGGI, QUI, USCITA

def passo(nome, minuti=60): print(f'\n== {nome}', flush=True); subprocess.run([sys.executable, f'{QUI}/{nome}.py'], check=True, timeout=minuti*60, env=dict(os.environ, OMP_NUM_THREADS='1'))
def esige(ok, perche):
    if not ok: sys.exit(f'CONTROLLO NON SUPERATO: {perche}')

def main():
    ieri = {}
    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        try: ieri = json.load(open(sys.argv[1]))
        except ValueError: print('neve-oggi.json pubblicato non leggibile: si rifà tutto')
    # foto e tempo vengono da siti diversi: insieme si aspetta meno
    p = subprocess.Popen([sys.executable, f'{QUI}/meteo.py']); passo('foto'); esige(p.wait() == 0, 'meteo non scaricato')
    giorno = dt.date.fromisoformat(str(np.load(f'{DATI}/meteo.npz')['giorni'][-1])); esige(0 <= (OGGI-giorno).days <= 1, f'il meteo si ferma al {giorno}')
    passo('calcola'); passo('tasselli')
    i = json.load(open(f'{DATI}/neve-info.json')); q = {int(k): v for k, v in i['quote'].items()}; esige(i['blocchi'] == (NX//N)*(NY//N), f"blocchi {i['blocchi']}")
    esige(5e6 < i['byte'] < 80e6, f"file della neve di {i['byte']} byte"); esige(i['fotoA'], 'nessuna foto usata')
    # in alto ci deve essere almeno tanta neve quanto in basso, e d'inverno le cime sono bianche
    esige(q[2500] >= q[500], f'neve per quota non credibile: {q}'); esige(OGGI.month not in (12, 1, 2, 3, 4) or q[3000] > 60, f'cime senza neve: {q}')
    import mosaico
    f, ora = ieri.get('foto') or {}, dt.datetime.now(dt.timezone.utc); nome = ora.strftime('%Y%m%d-%H%M')
    if f.get('chiave') and f['chiave'] == mosaico.chiave(sum(mosaico.foto_usabili(), [])): print('\n== foto non cambiata:', f['file'])
    else:
        try:
            passo('mosaico'); f = json.load(open(f'{DATI}/foto-info.json')); esige(10e6 < f['byte'] < 400e6, f"file della foto di {f['byte']} byte")
            f['file'] = f'foto-{nome}.pmtiles'; os.replace(f'{USCITA}/foto.pmtiles', f"{USCITA}/{f['file']}")
        except (subprocess.SubprocessError, SystemExit) as e:
            # la neve è già calcolata: si pubblica con la foto di prima, che verrà rifatta domani (la chiave resta quella vecchia)
            f = ieri.get('foto') or {}; esige(f.get('file'), f'mosaico non riuscito e nessuna foto pubblicata: {e}'); print(f'::warning::mosaico non riuscito, resta la foto di prima: {e}')
            if os.path.exists(f'{USCITA}/foto.pmtiles'): os.remove(f'{USCITA}/foto.pmtiles')
    os.replace(f'{USCITA}/neve.pmtiles', f'{USCITA}/neve-{nome}.pmtiles')
    m = dict(versione=1, creato=ora.isoformat(timespec='seconds'), stima=i['stima'], fotoDa=i['fotoDa'], fotoA=i['fotoA'], quote=i['quote'], bounds=BOX,
             neve=dict(file=f'neve-{nome}.pmtiles', byte=i['byte'], minzoom=i['minzoom'], maxzoom=i['maxzoom']), foto=f)
    json.dump(m, open(f'{USCITA}/neve-oggi.json', 'w'), indent=1); print('\n', json.dumps(m, indent=1))
if __name__ == '__main__': main()
