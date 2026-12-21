// npm run verifica: tipi, test e build insieme. Da lanciare prima di ogni pubblicazione.
import { spawn } from 'node:child_process';

const steps = { tipi: 'npx tsc --noEmit', test: 'npx vitest run', build: 'npx vite build' };
const run = ([name, cmd]) => new Promise(done => {
  const t = Date.now();
  let out = '';
  const p = spawn(cmd, { shell: true });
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
