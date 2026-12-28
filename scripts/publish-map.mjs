// Pubblica file di mappa (pmtiles, bin.gz) su una release GitHub a parte, NON «latest»:
// la release «latest» deve restare quella dell'app, da cui i telefoni leggono update.json.
// Uso: node scripts/publish-map.mjs <tag, es. mappe-2026-12-21> <file...> [--note "testo"]
// Il token si legge con `git credential fill` e non viene mai stampato.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO = 'SimoneLandi01/Pro-Explorer';
const args = process.argv.slice(2);
const noteIdx = args.indexOf('--note');
const note = noteIdx >= 0 ? args.splice(noteIdx, 2)[1] : '';
const [tag, ...files] = args;
const fail = (m) => { console.error('ERRORE: ' + m); process.exit(1); };
if (!tag || !/^mappe-/.test(tag) || files.length === 0) fail('uso: node scripts/publish-map.mjs mappe-AAAA-MM-GG <file...>');
for (const f of files) if (!fs.existsSync(f)) fail(`manca ${f}`);
// Il rilievo si pubblica solo dopo un controllo riuscito su questo stesso file (docs/rilievo-quote.md)
for (const f of files.filter(f => path.basename(f).startsWith('rilievo-'))) {
  const report = path.join(path.dirname(f), 'controllo.json');
  const r = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null;
  const sha = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  if (!r?.buono || r.sha256 !== sha) fail(`${f} non ha superato il controllo: python maps-build/controlla-rilievo.py`);
  // Rilievo fine (zoom oltre 12): serve anche il controllo severo su tutte le cime, il primo da solo era troppo largo
  const head = Buffer.alloc(127), fd = fs.openSync(f, 'r');
  fs.readSync(fd, head, 0, 127, 0); fs.closeSync(fd);
  const fine = path.join(path.dirname(f), 'controllo-fine.json');
  const r2 = fs.existsSync(fine) ? JSON.parse(fs.readFileSync(fine, 'utf8')) : null;
  if (head[101] > 12 && (!r2?.buono || r2.sha256 !== sha)) fail(`${f} non ha superato il controllo severo: python maps-build/controlla-fine.py`);
}

const cred = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
const token = /password=(.*)/.exec(cred)?.[1]?.trim();
if (!token) fail('nessuna credenziale GitHub in git');
const H = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'pro-explorer-publish' };

const existing = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, { headers: H });
if (existing.status === 200) fail(`la release ${tag} esiste già`);
const relRes = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
  method: 'POST',
  headers: H,
  body: JSON.stringify({
    tag_name: tag,
    target_commitish: 'main',
    name: `Mappe ${tag.replace(/^mappe-/, '')}`,
    make_latest: 'false',
    body: (note ? note + '\n\n' : '') + 'File delle mappe offline di Pro Explorer. ' + (files.every(f => path.basename(f).startsWith('satellite-'))
      ? 'satellite-nordest: contiene dati Copernicus Sentinel modificati 2026. satellite-dettaglio: ortofoto della Provincia autonoma di Bolzano 2023 e della Provincia autonoma di Trento 2015, licenza CC BY 4.0, ridotte a 1,6 m e ricomposte.'
      : 'Dati © OpenStreetMap contributors (ODbL).'),
  }),
});
const rel = await relRes.json();
if (!rel.upload_url) fail(`creazione release: ${relRes.status} ${rel.message}`);
for (const f of files) {
  const name = path.basename(f);
  const size = fs.statSync(f).size;
  const up = await fetch(`${rel.upload_url.replace(/\{.*\}$/, '')}?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
    body: fs.createReadStream(f),
    duplex: 'half',
  });
  const j = await up.json();
  if (!up.ok) fail(`upload ${name}: ${up.status} ${j.message}`);
  console.log(`caricato ${name} (${size} byte)`);
}
console.log(`Pubblicato: ${rel.html_url}`);
