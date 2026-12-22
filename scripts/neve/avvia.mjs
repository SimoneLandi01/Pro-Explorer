// Fa partire subito un lavoro di GitHub (oltre a quello di ogni notte): node scripts/neve/avvia.mjs [neve|webcam]
// Come scripts/publish-map.mjs, il token si legge con `git credential fill` e non viene mai stampato.
import { execFileSync } from 'node:child_process';
const lavoro = process.argv[2] === 'webcam' ? 'webcam' : 'neve';
const cred = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
const token = /password=(.*)/.exec(cred)?.[1]?.trim();
if (!token) { console.error('ERRORE: nessuna credenziale GitHub in git'); process.exit(1); }
const res = await fetch(`https://api.github.com/repos/SimoneLandi01/Pro-Explorer/actions/workflows/${lavoro}.yml/dispatches`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'pro-explorer-publish' },
  body: JSON.stringify({ ref: 'main' }),
});
console.log(res.ok ? `Avviato: https://github.com/SimoneLandi01/Pro-Explorer/actions/workflows/${lavoro}.yml` : `ERRORE ${res.status}: ${(await res.json().catch(() => ({}))).message ?? ''}`);
