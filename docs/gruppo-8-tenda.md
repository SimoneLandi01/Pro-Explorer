# Gruppo 8: giri in tenda (richiesta 48)

Scheda scritta il 30/12/2026. Viene dopo la richiesta 32 (`docs/gruppo-6-pianificatore.md`). Niente è ancora stato misurato o deciso.

## Cosa vuole il proprietario

«Servirà una cosa complessa e da fare con calma: si potranno pianificare giri in tenda, quindi osservare bene la mappa per capire gli spot tenda.»

**Aggiunta del 30/12/2026:** «dovrebbero già esserci servizi o app che segnalano posti tenda, quindi poi sarà da aggiungere anche nei filtri».

## Da studiare prima di scrivere codice

1. **Che cosa rende buono un posto:** terreno quasi piano, abbastanza largo, erba o terra, acqua non lontana, riparo dal vento, sentiero vicino, quota, sole al mattino.
2. **Che cosa lo rende pericoloso o sbagliato:** valanghe, caduta sassi, letti di torrenti e conche che si allagano, creste esposte ai fulmini, pascoli con animali.
3. **Che cosa è permesso:** le regole cambiano tra province, comuni e parchi. Vanno cercate nelle fonti ufficiali e citate con la data. Senza una fonte sicura l'app scrive che non lo sa, mai «qui si può».
4. **Servizi e app che segnalano già posti tenda:** cercarli e provarli davvero. Da cui partire, tutti da verificare: park4night, iOverlander, Welcome To My Garden, Campspace, e in OpenStreetMap i campeggi con `backcountry=yes` o `tents=yes`. Per ognuno: quanti posti ha nella nostra zona, quanto sono precisi e recenti, se la licenza permette di usarli dentro l'app e anche senza rete. Senza permesso non si copiano: al massimo si apre il loro sito o la loro app.
5. **Che cosa dicono i dati veri:** misurare quanti posti escono in alcune zone di prova pubbliche (Canazei, Pordoi, Civetta, Asiago) e controllarli sul satellite. Un metodo che sbaglia spesso non si mostra.

## Dati da cui partire

- Pendenza ed esposizione: rilievo fine già sul telefono (`docs/rilievo-quote.md`). Da verificare se basta a riconoscere uno spiazzo di pochi metri.
- Bosco: `public/data/bosco.dat`, fatto per la stima del segnale; da verificare se è abbastanza preciso.
- Acqua, rifugi, bivacchi e campeggi: archivio dei punti dell'app; campeggi misurati in `docs/info-disponibili.md`.
- Terreno (prato, roccia, palude) e aree protette: OpenStreetMap del Nord-Est, `maps-build/data/nord-est-latest.osm.pbf`. Da misurare quanto sono completi.
- Satellite: per guardare il posto a occhio.

## Nei Filtri

- Un tipo di punto nuovo per i posti tenda, con la stessa icona, scheda e lista degli altri punti, uguale su tutte le mappe.
- Tenere distinti i posti **segnalati** (campeggi, aree attrezzate, segnalazioni di altri servizi) da quelli **stimati** dall'app con pendenza e terreno: la scheda dice sempre da dove viene il dato.
- I Filtri ci sono anche nel pianificatore: un posto tenda si potrà scegliere come notte del giro.

## Legami con il resto

- La divisione in giorni del passo 3 della richiesta 32 deve accettare come notte anche un punto qualunque, non solo un rifugio.
- Riusare schede, icone e filtri che ci sono già (regola di coerenza in `CLAUDE.md`).

## Ordine

1. Studio delle regole, dei servizi esistenti e dei dati, con misure.
2. Tre misure (Essenziale, Completa, Tutto) proposte al proprietario: sceglie lui.
3. Codice, prove sul telefono anche senza rete, pubblicazione.
