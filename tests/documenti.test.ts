import { describe, expect, it } from 'vitest';
import { controllaDocumenti } from '../scripts/controlla-documenti.mjs';

const STATO = 'docs/stato-lavori.md', RICHIESTE = 'docs/richieste-27-12-2026.md', SCHEDA = 'docs/scheda-a.md';
const buoni: Record<string, string> = {
  'package.json': '{"version":"2.1.0"}',
  'services/changelog.json': '[{"version":"2.1.0","date":"2027-01-05","changes":[]}]',
  'android/app/build.gradle': 'versionCode 9\nversionName "1.1.7"',
  [STATO]: `# Stato
Aggiornato: 5 gennaio 2027. Leggere questo file.
   - **2 bis:** fatta la prima parte; **prossimo: punti (34), poi dati (35)** (\`${SCHEDA}\`). Dopo, punto 3.
- **Versione pubblicata: web 2.1.0** (05/01/2027), APK 1.1.7 (versionCode 9). «Pro Explorer Test» ha la stessa 2.1.0.
- **Prossimo lavoro: richieste 34 e 35** in \`${SCHEDA}\`; poi \`docs/scheda-b.md\`.
| \`${SCHEDA}\`, poi \`docs/scheda-b.md\` | Schede dei prossimi lavori, in ordine |
`,
  [RICHIESTE]: '| 33 | Uno | 2 | fatto |\n| 34 | Due | 2 bis | da fare |\n| 35 | Tre | 2 bis | da fare |\n',
  [SCHEDA]: '# A\n## 34. Punti\n## 35. Dati\n',
  'docs/scheda-b.md': '# B\nRichiesta 1.\n',
  'docs/storia-lavori.md': 'Tolto `services/vecchio.ts`.',
  'docs/problemi-minori.md': '## Aperti\n`services/vero.ts`\n## Risolti\n`services/vecchio.ts`\n',
};
const check = (cambi: Record<string, string> = {}, today = '2027-01-05'): string[] => {
  const files = { ...buoni, ...cambi };
  return controllaDocumenti({ files, exists: (f: string) => f in files || f === 'services/vero.ts', today });
};
/** Cambia un pezzo di un documento buono: il pezzo deve esserci davvero */
const con = (file: string, da: string, a: string) => { expect(buoni[file]).toContain(da); return check({ [file]: buoni[file].replace(da, a) }); };

describe('controllo dei documenti prima di pubblicare', () => {
  it('documenti giusti: nessun problema, anche con i file tolti nominati nello storico', () => expect(check()).toEqual([]));
  it('dopo mezzanotte basta aggiornare la data in cima', () => {
    expect(check({ [STATO]: buoni[STATO].replace('5 gennaio 2027', '6 gennaio 2027') }, '2027-01-06')).toEqual([]);
  });

  it.each([
    ['versione pubblicata vecchia', STATO, 'web 2.1.0', 'web 2.0.9', 'versione pubblicata 2.0.9'],
    ['app di prova con la versione vecchia', STATO, 'stessa 2.1.0', 'stessa 2.0.9', '«Pro Explorer Test»'],
    ['riga della versione sparita', STATO, 'Versione pubblicata', 'Versione', 'manca la riga'],
    ['APK diverso', STATO, 'versionCode 9', 'versionCode 8', 'APK 1.1.7 (versionCode 8)'],
    ['novità senza la versione nuova', 'package.json', '2.1.0', '2.2.0', 'ha in cima la 2.1.0'],
    ['data della versione vecchia', STATO, '05/01/2027', '04/01/2027', 'è del 04/01/2027'],
    ['«Aggiornato» vecchio', STATO, '5 gennaio', '4 gennaio', 'dice 04/01/2027'],
    ['«Aggiornato» illeggibile', STATO, 'Aggiornato: 5', 'Aggiornato il 5', 'non si legge'],
    ['novità con data vecchia', 'services/changelog.json', '2027-01-05', '2027-01-03', 'ha la data 03/01/2027'],
    ['file citato che non esiste', SCHEDA, '# A', '# A `services/sparito.ts`', 'cita services/sparito.ts'],
    ['file sparito tra i difetti aperti', 'docs/problemi-minori.md', 'vero.ts', 'sparito.ts', 'cita services/sparito.ts'],
    ['riga del prossimo lavoro assente', STATO, '- **Prossimo lavoro', '- **Poi', 'ce ne sono 0'],
    ['scheda diversa tra stato e piano', STATO, `(35)** (\`${SCHEDA}\`)`, '(35)** (`docs/scheda-b.md`)', 'il piano, dove dice'],
    ['richieste diverse tra stato e piano', STATO, 'punti (34), poi dati (35)', 'dati (35)', 'il piano 35'],
    ['piano senza «prossimo»', STATO, '**prossimo: ', '**poi ', 'un solo punto'],
    ['tabella con un\'altra scheda per prima', STATO, `| \`${SCHEDA}\`, poi`, '| `docs/scheda-b.md`, poi', 'è docs/scheda-b.md'],
    ['richiesta già fatta', RICHIESTE, '34 | Due | 2 bis | da fare', '34 | Due | 2 bis | fatto (2.1.0)', 'richiesta 34 è il prossimo lavoro ma non è'],
    ['richiesta che non c\'è', RICHIESTE, '| 35 |', '| 36 |', 'manca la richiesta 35'],
    ['scheda senza la richiesta', SCHEDA, '## 35. Dati', '', 'non parla della richiesta 35'],
  ])('blocca: %s', (_, file, da, a, atteso) => {
    const problemi = con(file, da, a);
    expect(problemi.some(p => p.includes(atteso)), JSON.stringify(problemi)).toBe(true);
  });

  it('blocca: scheda del prossimo lavoro mancante', () => {
    const { [SCHEDA]: _, ...senza } = buoni;
    const problemi: string[] = controllaDocumenti({ files: senza, exists: (f: string) => f in senza || f === 'services/vero.ts', today: '2027-01-05' });
    expect(problemi).toContain(`manca la scheda del prossimo lavoro: ${SCHEDA}`);
  });
});
