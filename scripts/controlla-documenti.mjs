// Controlla che i documenti dicano la verità su versione, data, file citati e prossimo lavoro.
//
// Uso: npm run documenti   (prima di pubblicare e prima di passare a una chat nuova)
// Lo chiama anche scripts/publish-update.mjs: se qualcosa non torna, non pubblica.
// Non capisce se manca una spiegazione: i documenti vanno comunque riletti.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const STATO = 'docs/stato-lavori.md';
const RICHIESTE = 'docs/richieste-27-12-2026.md';
/** Raccontano il passato: possono nominare file che non ci sono più */
const STORICI = ['docs/storia-lavori.md', 'docs/studio-app.md'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
/** `cartella/file`: solo cartelle del progetto, niente nomi abbreviati con «...» o «*» */
const CITATO = /`((?:docs|scripts|services|components|utils|hooks|tests|public|android|maps-build|keys|release|\.github)\/[\w./@-]*)`/g;

const due = n => String(n).padStart(2, '0');
const italiana = iso => iso.split('-').reverse().join('/');
const numeri = testo => testo.match(/\d+/g) ?? [];

/**
 * Elenco dei problemi, vuoto se è tutto a posto.
 * @param {{ files: Record<string, string>, exists: (file: string) => boolean, today: string }} progetto
 *   files: testo dei file letti, col percorso dalla cartella del progetto; today: AAAA-MM-GG
 */
export function controllaDocumenti({ files, exists, today }) {
  const problemi = [];
  const no = testo => problemi.push(testo);
  const stato = files[STATO];
  const righe = stato.split(/\r?\n/);
  const { version } = JSON.parse(files['package.json']);
  const [novita] = JSON.parse(files['services/changelog.json']);
  const gradle = files['android/app/build.gradle'];
  const apk = `${/versionName\s+"([^"]+)"/.exec(gradle)?.[1]} (versionCode ${/versionCode\s+(\d+)/.exec(gradle)?.[1]})`;

  // Versione
  if (novita.version !== version) no(`services/changelog.json ha in cima la ${novita.version}, package.json la ${version}`);
  const pubblicata = /\*\*Versione pubblicata: web ([\d.]+)\*\* \(([\d/]+)\), APK ([\d.]+ \(versionCode \d+\))/.exec(stato);
  if (!pubblicata) no(`${STATO}: manca la riga «**Versione pubblicata: web X** (GG/MM/AAAA), APK Y (versionCode Z)»`);
  else {
    if (pubblicata[1] !== version) no(`${STATO}: versione pubblicata ${pubblicata[1]}, ma si pubblica la ${version}`);
    if (pubblicata[2] !== italiana(novita.date)) no(`${STATO}: la ${pubblicata[1]} è del ${pubblicata[2]}, in services/changelog.json del ${italiana(novita.date)}`);
    if (pubblicata[3] !== apk) no(`${STATO}: APK ${pubblicata[3]}, in android/app/build.gradle ${apk}`);
  }
  const prova = /«Pro Explorer Test» ha la stessa ([\d.]*\d)/.exec(stato)?.[1];
  if (prova !== version) no(`${STATO}: «Pro Explorer Test» ha la stessa ${prova ?? '?'}, ma si pubblica la ${version}`);

  // Data. La voce delle novità può essere di ieri: si lavora anche a cavallo della mezzanotte
  const agg = /^Aggiornato: (\d{1,2}) ([a-z]+) (\d{4})\./m.exec(stato);
  const aggiornato = agg && `${agg[3]}-${due(MESI.indexOf(agg[2]) + 1)}-${due(agg[1])}`;
  if (aggiornato !== today) no(`${STATO}: in cima «Aggiornato» dice ${agg ? italiana(aggiornato) : 'una data che non si legge'}, oggi è il ${italiana(today)}`);
  const giorni = (Date.parse(today) - Date.parse(novita.date)) / 86400000;
  if (!(giorni === 0 || giorni === 1)) no(`services/changelog.json: la ${novita.version} ha la data ${italiana(novita.date)}, oggi è il ${italiana(today)}`);

  // File citati
  for (const [file, testo] of Object.entries(files)) {
    if (!file.endsWith('.md') || STORICI.includes(file)) continue;
    const attuale = testo.split(/^## Risolti/m)[0]; // i difetti già risolti sono storia
    for (const nome of new Set([...attuale.matchAll(CITATO)].map(m => m[1]))) if (!nome.includes('..') && !exists(nome)) no(`${file}: cita ${nome}, che non esiste`);
  }

  // Prossimo lavoro: stessa scheda e stesse richieste in tutti i punti
  const prossimi = [...stato.matchAll(/^- \*\*Prossimo lavoro: ([^*]+)\*\* in `(docs\/[^`]+\.md)`/gm)];
  if (prossimi.length !== 1) return [...problemi, `${STATO}: serve una riga sola «- **Prossimo lavoro: richieste N e N** in \`docs/scheda.md\`», ce ne sono ${prossimi.length}`];
  const [, lavoro, scheda] = prossimi[0];
  const richieste = numeri(lavoro);
  if (!richieste.length) no(`${STATO}: «Prossimo lavoro» senza i numeri delle richieste`);
  const piano = righe.filter(r => /\bprossimo: /.test(r));
  if (piano.length !== 1) no(`${STATO}: nel piano serve un solo punto con «prossimo: », ce ne sono ${piano.length}`);
  else {
    if (!piano[0].includes(`\`${scheda}\``)) no(`${STATO}: il piano, dove dice «prossimo: », non indica ${scheda}`);
    const nelPiano = numeri(piano[0].split('prossimo: ')[1].split('**')[0]);
    if (nelPiano.join() !== richieste.join()) no(`${STATO}: «Prossimo lavoro» dice ${richieste.join(', ')}, il piano ${nelPiano.join(', ') || 'nessun numero'}`);
  }
  const tabella = righe.find(r => r.includes('| Schede dei prossimi lavori'));
  const prima = tabella && /`([^`]+)`/.exec(tabella)?.[1];
  if (prima !== scheda) no(`${STATO}: nella tabella dei file la prima delle «Schede dei prossimi lavori» è ${prima ?? 'assente'}, non ${scheda}`);
  const testoScheda = files[scheda];
  if (testoScheda === undefined) no(`manca la scheda del prossimo lavoro: ${scheda}`);
  for (const n of richieste) {
    if (testoScheda !== undefined && !numeri(testoScheda).includes(n)) no(`${scheda}: non parla della richiesta ${n}`);
    const riga = files[RICHIESTE].split(/\r?\n/).find(r => r.startsWith(`| ${n} |`));
    if (!riga) no(`${RICHIESTE}: manca la richiesta ${n}, che è il prossimo lavoro`);
    else if (!riga.includes('da fare')) no(`${RICHIESTE}: la richiesta ${n} è il prossimo lavoro ma non è «da fare»`);
  }
  return problemi;
}

/** Lo stesso controllo sui file veri del progetto */
export function controllaProgetto(root) {
  const docs = fs.readdirSync(path.join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`);
  const nomi = ['package.json', 'services/changelog.json', 'android/app/build.gradle', 'CLAUDE.md', 'maps-build/README.md', 'scripts/test-telefono/README.md', ...docs];
  const oggi = new Date();
  return controllaDocumenti({
    files: Object.fromEntries(nomi.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')])),
    exists: f => fs.existsSync(path.join(root, f)),
    today: `${oggi.getFullYear()}-${due(oggi.getMonth() + 1)}-${due(oggi.getDate())}`,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problemi = controllaProgetto(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(problemi.length ? `Documenti da correggere:\n- ${problemi.join('\n- ')}` : 'Documenti a posto: versione, date, file citati e prossimo lavoro.');
  process.exit(problemi.length ? 1 : 0);
}
