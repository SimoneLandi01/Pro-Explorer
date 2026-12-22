"""Elenco delle webcam di montagna funzionanti per Pro Explorer: legge gli elenchi pubblici, prova ogni immagine
e scrive uscita/webcam.json (per l'app) e uscita/stato.json (impronte delle immagini, per riconoscere quelle ferme).
Le immagini non vengono mai salvate né ripubblicate: l'app le legge dal sito di origine. Fonti e regole: README.md"""
import hashlib, html, io, json, math, os, re, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
import numpy as np
from PIL import Image

QUI = os.path.dirname(os.path.abspath(__file__)); USCITA = f'{QUI}/uscita'
SUD, OVEST, NORD, EST = 45.56, 10.32, 47.10, 12.88
VECCHIA_ORE = 48          # immagine più vecchia di così: non entra nell'elenco
AGENTE = {'User-Agent': 'Mozilla/5.0 (compatible; elenco-webcam/1.0)', 'Accept-Encoding': 'gzip'}
# Siti che vietano di riusare le immagini: si apre solo la loro pagina
SOLO_PAGINA = ('feratel.com', 'panomax.com', 'skylinewebcams.com', 'asiago.it', 'arsie.net', 'windy.com', 'youtube.com', 'youtu.be',
               'fassaweb.net')  # fassaweb: certificato che Android 13 non riconosce
# Meteotrentino: immagini con nome fisso. Ore scritte nella foto; quattro risultavano ferme il 22/12/2026
METEOTRENTINO = [('T094', 'Passo Costalunga', 46.404528, 11.613615, 1750), ('T374', 'Malga Zugna (Rovereto)', 45.807557, 11.058163, 1620),
                 ('T406', 'Malga Terlago (Paganella)', 46.143008, 11.021504, 1790), ('T407', 'Barricata (Grigno)', 45.979906, 11.590219, 1345),
                 ('T384', 'Passo Manghen', 46.174924, 11.439944, 2035), ('T429', 'Lago di Calaita', 46.200619, 11.793483, 1605),
                 ('T450', 'San Martino di Castrozza', 46.261622, 11.796306, 1470)]
FERME = {'mt-T384', 'mt-T429', 'mt-T450'}
FERMA_ORE = 20            # stessa identica immagine da più di così: webcam ferma
# Qui la data del file è quella della copia, non dello scatto: vale l'ora scritta nella foto
DATA_DELLA_COPIA = ('kronplatz.com', 'meteo.fvg.it', 'montagnaitalia.it')


def leggi(url, massimo=12_000_000, attesa=20, volte=2):
    """-> (contenuto, intestazioni)"""
    for i in range(volte):
        try:
            with urlopen(Request(quote(url, safe=":/?&=%#+,;@()!~*'"), headers=AGENTE), timeout=attesa) as r:
                b = r.read(massimo)
                if r.headers.get('Content-Encoding') == 'gzip':
                    import gzip; b = gzip.decompress(b)
                return b, r.headers
        except Exception:
            if i == volte - 1: raise
            time.sleep(2)


def testo(url): return leggi(url, 40_000_000, 60, 3)[0].decode('utf8', 'replace')
def ospite(url): return (urlsplit(url).hostname or '').removeprefix('www.')
def solo_pagina(url): return any(ospite(url) == s or ospite(url).endswith('.' + s) for s in SOLO_PAGINA)
def numero(v):
    try: return float(str(v).replace(',', '.'))
    except ValueError: return None


def voce(id, nome, la, lo, credito, quota=None, img='', pagina='', **altro):
    la, lo, quota = numero(la), numero(lo), numero(quota)
    if la is None or lo is None or not (SUD <= la <= NORD and OVEST <= lo <= EST): return None
    nome = re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', str(nome or '')))).strip(' -–')
    if not quota:
        m = re.search(r'\b(\d{3,4}|\d\.\d{3})\s*m\b|\bm\.?\s*(\d{3,4})\b', nome); quota = numero((m[1] or m[2]).replace('.', '')) if m else None
    return dict(id=id, nome=nome[:80] or 'Webcam', la=round(la, 5), lo=round(lo, 5), quota=round(quota) if quota else None, credito=credito, img=(img or '').strip(), pagina=(pagina or '').strip(), **altro)


# --- Fonti, dalla più affidabile: a parità di immagine resta la prima ---
def meteotrentino():
    for c, n, la, lo, q in METEOTRENTINO:
        yield voce(f'mt-{c}', n, la, lo, 'Meteotrentino – Provincia autonoma di Trento, CC BY 4.0', q, f'https://contenuti.meteotrentino.it/dati-meteo/webcam/{c}_last.jpg', 'https://www.meteotrentino.it/dati/meteo/webcam/', ora_in_foto=True)


def arpav():
    t = testo('https://meteo.arpa.veneto.it/?page=webcam')
    campo = lambda k, v: dict(re.findall(k + r"\[(\d+)\]\s*=\s*" + v, t))
    nomi, img, icone = campo('names', r"'((?:[^'\\]|\\.)*)'"), campo('imageUrl', r"'((?:[^'\\]|\\.)*)'"), campo('icons', r'(\w+)')
    punti = {k: (a, b) for k, a, b in re.findall(r'points\[(\d+)\]\s*=\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]', t)}
    for k in sorted(punti, key=lambda k: (icone.get(k) != 'redIcon', int(k))):
        if icone.get(k) == 'blueIcon' or k not in img or 'foto-webcam.eu' in img[k]: continue     # strade; foto-webcam ha il suo elenco
        u = re.sub(r'\?v=\d*%27$', '', img[k].replace("\\'", "'")); proprio = icone.get(k) == 'redIcon'
        foto = re.search(r'\.(jpe?g|png|webp)(\?|$)', u, re.I)
        credito = 'ARPAV, CC BY 4.0' if proprio else f'{ospite(u)} (elenco ARPAV)'
        nome = nomi.get(k, '').replace("\\'", "'")
        yield voce('av-' + hashlib.sha1(u.encode()).hexdigest()[:8], nome, *punti[k], credito, None, u if foto else '', '' if foto else u) if not foto or proprio else \
            voce('av-' + hashlib.sha1(u.encode()).hexdigest()[:8], nome, *punti[k], credito, None, u, f'https://{urlsplit(u).hostname}/')


def foto_webcam():
    for c in json.loads(testo('https://www.foto-webcam.eu/webcam/include/metadata.php'))['cams']:
        if c.get('offline') or c.get('hidden') or time.time() - (c.get('modtime') or 0) > VECCHIA_ORE * 3600: continue
        u = c.get('imgurl') or ''
        if 'foto-webcam.eu/webcam/' in u: u = f"https://www.foto-webcam.eu/webcam/{c['id']}/current/720.jpg"        # misura offerta per l'incorporamento
        yield voce('fw-' + c['id'], c.get('name') or c.get('title'), c.get('latitude'), c.get('longitude'), 'foto-webcam.eu', c.get('elevation'), u, c.get('link'))


def alto_adige():
    pag, tot = 1, 1
    while pag <= tot:
        d = json.loads(testo(f'https://tourism.opendatahub.com/v1/WebcamInfo?pagenumber={pag}&pagesize=1000')); tot = min(d.get('TotalPages') or 1, 6); pag += 1
        for w in d['Items']:
            p, fonte = (w.get('GpsInfo') or [{}])[0] or {}, w.get('Source')
            if fonte == 'a22' or w.get('Active') is False: continue
            k = w.get('WebCamProperties') or {}; u, s = k.get('WebcamUrl') or '', k.get('StreamUrl') or ''
            nomi = w.get('Webcamname') or {}; nome = nomi.get('it') or w.get('Shortname') or nomi.get('de')
            m = re.search(r'[?&]cam=(\d+)', u + '&' + s)
            if 'feratel.com' in u and m: u, s = '', f'https://webtv.feratel.com/webtv/?design=v5&cam={m[1]}'
            if s == u: s = ''
            credito = {'dss': 'Dolomiti Superski', 'idm': 'IDM Alto Adige', 'feratel': 'feratel'}.get(fonte, fonte or 'Open Data Hub')
            if ospite(u or s) not in ('', 'webtv.feratel.com'): credito += f' · {ospite(u or s)}'
            yield voce(f"oh-{w.get('Id') or w.get('WebcamId')}", nome, p.get('Latitude'), p.get('Longitude'), credito, p.get('Altitude'), u, s if s.startswith('http') else '')


def strade_trentino():
    d = json.loads(testo('https://vit.trilogis.it/json/webcam'))['webcams']['webcam']
    for w in d:
        u = w.get('Url_Immagine') or ''
        if 'outdated' in u: continue
        yield voce(f"tn-{w.get('Nome')}", f"{w.get('Localita')} – {w.get('Direzione') or w.get('Strada') or ''}", w.get('Lat'), w.get('Lng'), 'Provincia autonoma di Trento, Servizio Gestione Strade / Trilogis', None, u, 'https://vit.trilogis.it/webcam/')


def friuli():
    for w in json.loads(testo('https://www.meteo.fvg.it/ajax/webcamList.php')):
        n, d = w.get('nome') or '', re.sub('<[^>]+>', ' ', w.get('descrizione') or '')
        if 'A28' in n + d or not w.get('local_url'): continue
        yield voce('fv-' + hashlib.sha1((w['local_url']).encode()).hexdigest()[:8], n, w.get('lat'), w.get('lon'), 'elenco ARPA FVG – OSMER', None, 'https://www.meteo.fvg.it/' + w['local_url'].lstrip('/'), 'https://www.meteo.fvg.it/webcam.php')


def panomax():
    for w in json.loads(testo('https://api.panomax.com/1.0/instances/lists/public')):
        im = next((i['url'] for i in w.get('images') or [] if 'thumb' not in i.get('url', '') and 'small' not in i.get('url', '')), '')
        yield voce(f"px-{w.get('camId') or w['id']}", w.get('name'), w.get('latitude'), w.get('longitude'), 'panomax.com', w.get('elevation'), '', w.get('webcamUrl'), prova=im)


# Queste due non rispondono ai computer di GitHub (dall'Italia sì): lì si usa riserva.json, provata da casa con --riserva
RISERVA = f'{QUI}/riserva.json'
PREFISSI = {'meteotrentino': 'mt-', 'arpav': 'av-', 'foto_webcam': 'fw-', 'alto_adige': 'oh-', 'strade_trentino': 'tn-', 'friuli': 'fv-', 'panomax': 'px-'}
def da_file(p, **altro):
    if not os.path.exists(p): return []
    d = json.load(open(p, encoding='utf8'))
    return [dict(quota=None, img='', pagina='') | w | altro for w in (d['webcam'] if isinstance(d, dict) else d)]


FONTI = [meteotrentino, arpav, foto_webcam, alto_adige, strade_trentino, friuli, panomax]


# --- Quote e pianura, dal rilievo pubblico Terrarium ---
def rilievo(la, lo, cache={}):
    z = 11; n = 2 ** z; X = (lo + 180) / 360 * n; Y = (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n; k = (int(X), int(Y))
    if k not in cache:
        a = np.array(Image.open(io.BytesIO(leggi(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{k[0]}/{k[1]}.png', volte=4)[0])).convert('RGB')).astype('f4')
        cache[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return float(cache[k][int((Y % 1) * 256), int((X % 1) * 256)]), float(cache[k].max())


def prova(w, stato, oggi):
    """tiene la webcam solo se risponde adesso; -> (webcam o None, motivo)"""
    try: q, cima = rilievo(w['la'], w['lo'])
    except Exception: q, cima = w['quota'] or 0, 9999
    if cima < 500: return None, 'pianura'
    if not w['quota'] or abs(w['quota'] - q) > 400: w['quota'] = round(q)
    link, riserva = w.pop('prova', ''), w.pop('riserva', False)
    for k in ('img', 'pagina'):
        if w[k].startswith('http://'): w[k] = 'https://' + w[k][7:]                        # Android blocca http semplice
        if not re.match(r'https://[\w.-]+(:\d+)?(/|\?|$)', w[k]): w[k] = ''                    # l'app accetta solo https
    if w['img'] and solo_pagina(w['img']): link, w['img'] = w['img'], ''; w['pagina'] = w['pagina'] or ''
    if not w['img'] and not w['pagina']: return None, 'senza pagina ufficiale'
    ora = None
    if w['img'] or link:
        try: b, h = leggi(w['img'] or link)
        except Exception as e: return (w, 'di riserva, non provata') if riserva and getattr(e, 'code', 0) not in (404, 410) else (None, 'non risponde')
        try: i = Image.open(io.BytesIO(b)); i.load()
        except Exception: return None, 'non è una foto'
        if min(i.size) < 100: return None, 'troppo piccola'
        if np.asarray(i.convert('L').resize((64, 64)), 'f4').std() < 1: return None, 'immagine vuota'
        try: ora = parsedate_to_datetime(h.get('Last-Modified')) if h.get('Last-Modified') else None
        except Exception: ora = None
        if ora and not w.get('ora_in_foto') and time.time() - ora.timestamp() > VECCHIA_ORE * 3600: return None, 'foto vecchia'
        # Stessa immagine da giorni: webcam ferma, anche se il sito dice che è nuova
        k = hashlib.sha1(b).hexdigest()[:12]; s = stato.get(w['id']) or [k, '2026-12-01T00:00+00:00' if w['id'] in FERME else oggi]
        if s[0] != k: s = [k, oggi]
        stato[w['id']] = [*s[:2], oggi]; w['_k'] = k
        if (datetime.fromisoformat(oggi) - datetime.fromisoformat(s[1])).total_seconds() > FERMA_ORE * 3600: return None, 'ferma da giorni'
        if w['img'] and any(ospite(w['img']).endswith(s) for s in DATA_DELLA_COPIA): w['ora_in_foto'] = True
    else:
        try: b, h = leggi(w['pagina'], 400_000)
        except Exception as e: return (w, 'di riserva, non provata') if riserva and getattr(e, 'code', 0) not in (404, 410) else (None, 'pagina non risponde')
        if 'Kamera nicht verf' in b.decode('utf8', 'replace') or 'Camera not available' in b.decode('utf8', 'replace'): return None, 'pagina senza webcam'
    return w, 'ok'


def chiave(u):
    """indirizzo senza differenze che non contano: due elenchi danno la stessa webcam con o senza / finale, o con altri parametri feratel"""
    m = re.search(r'webtv\.feratel\.com/.*[?&]cam=(\d+)', u)
    return f'feratel-{m[1]}' if m else re.sub(r'^https?://(www\.)?|\?(v|t|ts|time|rand)=.*$|/+$', '', u)


def controlla():
    """i doppioni già capitati (Porta Vescovo, 22/12/2026) devono restare riconosciuti; webcam diverse restano diverse"""
    F = 'https://webtv.feratel.com/webtv/'
    for a, b, uguali in [('https://portavescovo.panomax.com/', 'https://portavescovo.panomax.com', True),
                         (F + '?cam=6209&design=v3&c0=0&lg=it&s=0', F + '?design=v5&cam=6209', True),
                         (F + '?design=v5&cam=6209', F + '?design=v5&cam=6204', False),
                         ('https://cortina.panomax.com/faloria', 'https://cortina.panomax.com/pomedes', False)]:
        if (chiave(a) == chiave(b)) != uguali: sys.exit(f'controllo doppioni fallito: {a} {b}')


def main():
    controlla()
    if '--controlla' in sys.argv: print('controllo doppioni passato'); return
    os.makedirs(USCITA, exist_ok=True); oggi = datetime.now(timezone.utc).isoformat(timespec='minutes'); t0 = time.time()
    try: stato = json.load(open(f'{USCITA}/stato.json', encoding='utf8'))
    except Exception: stato = {}
    tutte, viste, conta = [], set(), Counter()
    casa = '--riserva' in sys.argv
    riserva = [] if casa else da_file(RISERVA, riserva=True); ids = {w['id'] for w in riserva}
    prima = [] if casa else da_file(f'{USCITA}/prima.json')                                 # elenco pubblicato ieri
    def fonte(f):
        n = f.__name__; scorta = [w for w in riserva if w['id'].startswith(PREFISSI[n])] or [w for w in prima if w['id'].startswith(PREFISSI[n])]
        try:
            L = [w for w in f() if w]
            if not L: raise ValueError('elenco vuoto, forse la pagina è cambiata')
            for w in L:
                if w['id'] in ids: w['riserva'] = True
            # Meteotrentino non ha un elenco da leggere: se una sua foto non arriva, sono irraggiungibili tutte
            if n == 'meteotrentino' and scorta: leggi(L[0]['img'], volte=1)
            return L
        except Exception as e: print(f"::warning::webcam, fonte {n} non letta: {str(e)[:150]}{f' (riprovo le {len(scorta)} già note)' if scorta else ''}", flush=True); return scorta
    with ThreadPoolExecutor(len(FONTI)) as ex:
        for f, L in zip(FONTI, ex.map(fonte, FONTI)):
            print(f.__name__, len(L)); conta['fonti lette'] += bool(L)
            for w in L:
                u = w['img'] or w['pagina']; m = re.search(r'panomax\.com/cams/(\d+)', u + w.get('prova', ''))
                k = f"px-{m[1]}-{'' if 'recent' in u or w['id'].startswith('px') else u}" if m else chiave(u)
                if k in viste: conta['doppie'] += 1; continue
                viste.add(k); tutte.append(w)
    with ThreadPoolExecutor(16) as ex: esiti = list(ex.map(lambda w: prova(w, stato, oggi), tutte))
    buone, impronte = [], set()
    for w, motivo in esiti:
        conta[motivo] += 1
        if not w: continue
        k = w.pop('_k', None)
        if k and k in impronte: conta['stessa immagine'] += 1; continue
        impronte.add(k); buone.append({a: b for a, b in w.items() if b not in (None, '')})
    print(dict(conta), 'buone', len(buone), 'con foto', sum('img' in w for w in buone), round(time.time() - t0), 's')
    print(Counter(w['id'][:2] for w in buone))
    if casa:
        L = [w for w in buone if w['id'][:3] in ('mt-', 'av-')]
        if len(L) < 100: sys.exit('riserva troppo corta: non si salva')
        with open(RISERVA, 'w', encoding='utf8', newline='\n') as f: f.write('[\n' + ',\n'.join(json.dumps(w, ensure_ascii=False) for w in L) + '\n]\n')
        print('riserva', len(L)); return
    # Un crollo improvviso è quasi sempre un problema di rete: resta l'elenco di ieri e GitHub segnala l'errore
    if len(buone) < max(150, .6 * len(prima)): sys.exit(f'elenco troppo corto ({len(buone)}, ieri {len(prima)}): non si pubblica')
    json.dump(dict(versione=1, creato=datetime.now(timezone.utc).isoformat(timespec='seconds'), webcam=buone), open(f'{USCITA}/webcam.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    # Le impronte delle webcam oggi assenti si tengono un mese, così una fonte caduta non le azzera
    vive = {k: v for k, v in stato.items() if (datetime.fromisoformat(oggi) - datetime.fromisoformat((v + [oggi])[2])).days < 30}
    json.dump(vive, open(f'{USCITA}/stato.json', 'w', encoding='utf8'), separators=(',', ':'))


if __name__ == '__main__': main()
