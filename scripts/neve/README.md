# Neve stimata di ogni giorno

Ogni notte da ottobre a maggio (3:10 UTC) GitHub (`.github/workflows/neve.yml`) calcola dove c'è neve nella zona della mappa Montagna (per ora la usa solo «Pro Explorer Test») e pubblica i file
nella release `neve`. L'app li legge a pezzi (`services/snowData.ts`) e disegna la neve sul telefono (`services/snowPaint.ts`).
Nessun account e nessuna chiave: tutti i dati sono pubblici.

| Passo | File | Cosa fa |
|---|---|---|
| 1 | `foto.py` | Sceglie le ultime foto Sentinel-2 serene, orbita per orbita, e segna neve, senza neve, nuvole (20 m) |
| 2 | `meteo.py` | Temperatura, precipitazioni e sole ora per ora da metà settembre (Open-Meteo) |
| 3 | `calcola.py` | Accumulo e fusione giorno per giorno in ogni cella da 20 m, corretti dalle foto |
| 4 | `tasselli.py` | File PMTiles della neve: rosso = neve, verde = bosco |
| 5 | `mosaico.py` | File PMTiles della foto più recente a 10 m; si rifà solo con foto nuove |
| – | `oggi.py` | Esegue tutto, controlla i risultati e scrive `neve-oggi.json` |

Se fallisce un controllo sulla neve non si pubblica niente e l'app continua con la stima precedente, avvisando quando ha più di due giorni. Se fallisce solo la foto (`mosaico.py`), si pubblica la neve nuova con la foto di prima.

Dati fissi: `rilievo-nordest.pmtiles` (release `mappe-2026-12-24`) e `neve-statici-2.npz` (bosco, laghi e piste, release
`mappe-neve-statici-2`, creato con `statici.py`). Valori del calcolo in `parametri.json`, tarati sugli inverni passati a Canazei
(`docs/prova-neve.md`).

Per farla partire subito su GitHub: `node scripts/neve/avvia.mjs`.

Sul computer: `pip install -r requirements.in`, poi `python oggi.py`. I dati finiscono in `scripts/neve/dati` (fuori da git).

Librerie: `requirements.in` ha le versioni scelte, `requirements.txt` le stesse più le dipendenze con le impronte (si rifà con
`uv pip compile requirements.in --generate-hashes --python-platform x86_64-manylinux_2_28 --python-version 3.14 --only-binary :all: -o requirements.txt`).

Limiti: è una stima, sbaglia soprattutto nel bosco, e **non dice nulla sulle valanghe**. Open-Meteo è gratuito solo per uso non
commerciale. GitHub sospende i lavori programmati dopo 60 giorni senza attività nel repository: si riattivano dalla pagina Actions.
