# Gruppo 8: giri in tenda (richiesta 48)

Scheda scritta il 30/12/2026. Viene dopo la richiesta 32 (`docs/gruppo-6-pianificatore.md`). Niente è ancora stato misurato o deciso.

## Cosa vuole il proprietario

«Servirà una cosa complessa e da fare con calma: si potranno pianificare giri in tenda, quindi osservare bene la mappa per capire gli spot tenda.»

## Da studiare prima di scrivere codice

1. **Che cosa rende buono un posto:** terreno quasi piano, abbastanza largo, erba o terra, acqua non lontana, riparo dal vento, sentiero vicino, quota, sole al mattino.
2. **Che cosa lo rende pericoloso o sbagliato:** valanghe, caduta sassi, letti di torrenti e conche che si allagano, creste esposte ai fulmini, pascoli con animali.
3. **Che cosa è permesso:** le regole cambiano tra province, comuni e parchi. Vanno cercate nelle fonti ufficiali e citate con la data. Senza una fonte sicura l'app scrive che non lo sa, mai «qui si può».
4. **Che cosa dicono i dati veri:** misurare quanti posti escono in alcune zone di prova pubbliche (Canazei, Pordoi, Civetta, Asiago) e controllarli sul satellite. Un metodo che sbaglia spesso non si mostra.

## Dati da cui partire

- Pendenza ed esposizione: rilievo fine già sul telefono (`docs/rilievo-quote.md`). Da verificare se basta a riconoscere uno spiazzo di pochi metri.
- Bosco: `public/data/bosco.dat`, fatto per la stima del segnale; da verificare se è abbastanza preciso.
- Acqua, rifugi, bivacchi e campeggi: archivio dei punti dell'app; campeggi misurati in `docs/info-disponibili.md`.
- Terreno (prato, roccia, palude) e aree protette: OpenStreetMap del Nord-Est, `maps-build/data/nord-est-latest.osm.pbf`. Da misurare quanto sono completi.
- Satellite: per guardare il posto a occhio.

## Legami con il resto

- La divisione in giorni del passo 3 della richiesta 32 deve accettare come notte anche un punto qualunque, non solo un rifugio.
- Riusare schede, icone e filtri che ci sono già (regola di coerenza in `CLAUDE.md`).

## Ordine

1. Studio delle regole e dei dati, con misure.
2. Tre misure (Essenziale, Completa, Tutto) proposte al proprietario: sceglie lui.
3. Codice, prove sul telefono anche senza rete, pubblicazione.
