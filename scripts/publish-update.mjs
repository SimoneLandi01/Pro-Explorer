// Pubblica un aggiornamento di Pro Explorer come release GitHub "latest".
//
// La release contiene:
// - web-<versione>.zip: la cartella dist cifrata (AES-128-CBC) con chiave di sessione firmata RSA;
// - update.json: versione, impronte firmate e link (lo legge services/appUpdater.ts);
// - ProExplorer.apk: l'APK attuale, così il link fisso .../releases/latest/download/ProExplorer.apk
//   resta valido.
// Formato di cifratura e firma: quello di @capgo/capacitor-updater 9 (CryptoCipher.java):
//   sessionKey = base64(iv) + ":" + base64(RSA_privato(chiave AES))
//   checksum   = hex(RSA_privato(sha256(zip) || sha256(zip cifrato)))
//
// Uso (dopo npm run build, e per un nuovo APK anche dopo ./gradlew assembleRelease):
//   node scripts/publish-update.mjs            -> pubblica
//   node scripts/publish-update.mjs --dry-run  -> prepara i file senza pubblicare
// Le note vengono dalla voce della versione in services/changelog.json (la stessa che si legge nell'app).
// Richiede: keys/live-update-private.pem, release/ProExplorer.apk, JDK (comando jar) e git con
// accesso a GitHub. Aumenta "version" in package.json prima di ogni pubblicazione.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { controllaProgetto } from './controlla-documenti.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const REPO = 'SimoneLandi01/Pro-Explorer';
const dryRun = process.argv.includes('--dry-run');
const fail = msg => {
  console.error(`Errore: ${msg}`);
  process.exit(1);
};

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
const privateKey = fs.readFileSync(path.join(ROOT, 'keys/live-update-private.pem'), 'utf8');
const distDir = path.join(ROOT, 'dist');
const changelogPath = path.join(ROOT, 'services/changelog.json');
const [latest] = JSON.parse(fs.readFileSync(changelogPath, 'utf8'));
if (latest.version !== version) fail(`services/changelog.json non ha in cima la versione ${version}: scrivi cosa cambia`);
const docProblems = controllaProgetto(ROOT);
if (docProblems.length) fail(`documenti da correggere prima di pubblicare:\n- ${docProblems.join('\n- ')}`);
const notes = latest.changes.map(([, text]) => text).join(' ');
const apkPath = path.join(ROOT, 'release/ProExplorer.apk');
if (!fs.existsSync(path.join(distDir, 'index.html'))) fail('manca dist/index.html: esegui npm run build');
// Il registro contiene i numeri di tutte le versioni: una build vecchia si riconosce dall'ora dei file
const builtAt = fs.statSync(path.join(distDir, 'index.html')).mtimeMs;
for (const f of ['package.json', 'services/changelog.json']) if (fs.statSync(path.join(ROOT, f)).mtimeMs > builtAt) fail(`${f} è più nuovo di dist: rifai npm run build`);
if (!fs.existsSync(apkPath)) fail('manca release/ProExplorer.apk');
// Dalla 1.3.0 il menu Mappe nuovo e gli itinerari ci devono essere
for (const part of ['MapsSheet', 'scialp']) if (!fs.readdirSync(path.join(distDir, 'assets')).some(f => f.startsWith(part))) fail(`dist senza ${part}: build incompleta? Rifai npm run build`);
const builtVersion = fs.readdirSync(path.join(distDir, 'assets')).some(f => {
  if (!f.endsWith('.js')) return false;
  return fs.readFileSync(path.join(distDir, 'assets', f), 'utf8').includes(`"${version}"`);
});
if (!builtVersion) fail(`dist non contiene la versione ${version}: rifai npm run build`);

// Versione dell'APK (versionCode/versionName) da build.gradle
const gradle = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
const apkVersionCode = Number(/versionCode\s+(\d+)/.exec(gradle)?.[1]);
const apkVersionName = /versionName\s+"([^"]+)"/.exec(gradle)?.[1];
if (!apkVersionCode || !apkVersionName) fail('versionCode/versionName non trovati in build.gradle');

// 1. Zip della cartella dist (index.html alla radice)
const outDir = path.join(ROOT, 'release', `update-${version}`);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const plainZip = path.join(outDir, 'plain.zip');
execFileSync('jar', ['--create', '--no-manifest', '--file', plainZip, '-C', distDir, '.']);
const zip = fs.readFileSync(plainZip);
fs.rmSync(plainZip);

// 2. Cifratura e firma
// AES-128: il plugin accetta solo chiavi di sessione da 16 byte. L'integrità non dipende da
// questo: impronte di zip e zip cifrato sono firmate RSA e controllate prima di decifrare.
const aesKey = crypto.randomBytes(16);
const iv = crypto.randomBytes(16);
const cipher = crypto.createCipheriv('aes-128-cbc', aesKey, iv);
const encrypted = Buffer.concat([cipher.update(zip), cipher.final()]);
const signWithPrivate = buf => crypto.privateEncrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING }, buf);
const sha256 = buf => crypto.createHash('sha256').update(buf).digest();
const sessionKey = `${iv.toString('base64')}:${signWithPrivate(aesKey).toString('base64')}`;
const checksum = signWithPrivate(Buffer.concat([sha256(zip), sha256(encrypted)])).toString('hex');

// Controllo con la chiave pubblica, come farà il telefono
const publicKey = crypto.createPublicKey(privateKey);
const openWithPublic = buf => crypto.publicDecrypt({ key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING }, buf);
const recovered = openWithPublic(Buffer.from(checksum, 'hex'));
if (!recovered.equals(Buffer.concat([sha256(zip), sha256(encrypted)]))) fail('verifica della firma non riuscita');
const decipher = crypto.createDecipheriv('aes-128-cbc', openWithPublic(Buffer.from(sessionKey.split(':')[1], 'base64')), iv);
if (!Buffer.concat([decipher.update(encrypted), decipher.final()]).equals(zip)) fail('verifica della cifratura non riuscita');

const zipName = `web-${version}.zip`;
const tag = `v${version}`;
const base = `https://github.com/${REPO}/releases/download/${tag}`;
fs.writeFileSync(path.join(outDir, zipName), encrypted);
const manifest = {
  version,
  url: `${base}/${zipName}`,
  checksum,
  sessionKey,
  apkVersionCode,
  apkVersionName,
  apkUrl: `${base}/ProExplorer.apk`,
  // APK minimo per questo pacchetto web: alzarlo in package.json (proExplorer.minApkVersionCode) solo
  // quando il codice web usa un plugin Android nuovo; chi ha un APK più vecchio aggiorna prima quello
  minApkVersionCode: Number(pkg.proExplorer?.minApkVersionCode || 1),
  notes,
  publishedAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(outDir, 'update.json'), JSON.stringify(manifest, null, 2));
fs.copyFileSync(apkPath, path.join(outDir, 'ProExplorer.apk'));
console.log(`Pronti in ${outDir}: web ${version}, APK ${apkVersionName} (${apkVersionCode}), zip ${(encrypted.length / 1e6).toFixed(1)} MB`);
if (dryRun) process.exit(0);

// 3. Release GitHub (credenziali di git, mai stampate)
const cred = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
const token = /password=(.*)/.exec(cred)?.[1]?.trim();
if (!token) fail('nessuna credenziale GitHub in git');
const H = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'pro-explorer-publish' };
const existing = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, { headers: H });
if (existing.status === 200) fail(`la release ${tag} esiste già: aumenta "version" in package.json`);
// Il tag va sull'ultimo commit del ramo su GitHub: fai commit e push prima di pubblicare
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
// In una copia di lavoro senza ramo il nome è «HEAD», che GitHub rifiuta: si dà il commit
const branch = git('rev-parse', '--abbrev-ref', 'HEAD'), target = branch === 'HEAD' ? git('rev-parse', 'HEAD') : branch;
const relRes = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
  method: 'POST',
  headers: H,
  body: JSON.stringify({
    tag_name: tag,
    target_commitish: target,
    name: `Pro Explorer ${version}`,
    make_latest: 'true',
    body:
      `${notes ? notes + '\n\n' : ''}**Scarica l'app:** \`ProExplorer.apk\` qui sotto, oppure il link fisso ` +
      `https://github.com/${REPO}/releases/latest/download/ProExplorer.apk\n\n` +
      `Chi ha già l'app riceve l'aggiornamento da solo. \`update.json\` e \`${zipName}\` servono all'aggiornamento automatico.`,
  }),
});
const rel = await relRes.json();
if (!rel.upload_url) fail(`creazione release: ${relRes.status} ${rel.message}`);
for (const [name, type] of [
  [zipName, 'application/octet-stream'],
  ['ProExplorer.apk', 'application/vnd.android.package-archive'],
  ['update.json', 'application/json'], // per ultimo: finché manca, i telefoni non vedono la release
]) {
  const file = path.join(outDir, name);
  const up = await fetch(`${rel.upload_url.replace(/\{.*\}$/, '')}?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': type, 'Content-Length': String(fs.statSync(file).size) },
    body: fs.createReadStream(file),
    duplex: 'half',
  });
  const j = await up.json();
  if (!up.ok) fail(`upload ${name}: ${up.status} ${j.message}`);
  console.log(`caricato ${name}`);
}
console.log(`Pubblicato: ${rel.html_url}`);
