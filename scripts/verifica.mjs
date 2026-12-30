// npm run verifica: tipi, test, prove Java e build insieme. Da lanciare prima di ogni pubblicazione.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

// Gradle non parte se il percorso della cartella temporanea ha uno spazio: gliene serve una nel progetto
fs.mkdirSync('android/.gtmp', { recursive: true });
const env = { ...process.env, JAVA_TOOL_OPTIONS: `-Djdk.net.unixdomain.tmpdir=${path.resolve('android/.gtmp')}` };
const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
const steps = {
  tipi: 'npx tsc --noEmit', test: 'npx vitest run', build: 'npx vite build',
  android: `cd android && ${gradlew} :app:testDebugUnitTest --tests "it.mountpro.explorer.*" -q`,
};
const run = ([name, cmd]) => new Promise(done => {
  const t = Date.now();
  let out = '';
  const p = spawn(cmd, { shell: true, env });
  p.stdout.on('data', d => { out += d; });
  p.stderr.on('data', d => { out += d; });
  p.on('close', code => {
    console.log(`${code === 0 ? 'OK    ' : 'ERRORE'} ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    if (code !== 0) console.log(out);
    done(code === 0);
  });
});
const ok = (await Promise.all(Object.entries(steps).map(run))).every(Boolean);
console.log(ok ? 'Verifica passata.' : 'Verifica NON passata.');
process.exit(ok ? 0 : 1);
