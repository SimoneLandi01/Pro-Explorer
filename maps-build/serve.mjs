// Piccolo server per provare i file mappa generati (maps-build/out) nell'app:
// risponde con CORS aperto e supporta le richieste a intervalli (Range).
// Uso: node maps-build/serve.mjs [porta]   (default 8090)
// Sul telefono collegato via USB: adb reverse tcp:8090 tcp:8090, poi http://localhost:8090/<file>

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
const PORT = Number(process.argv[2] || 8090);

http
  .createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();

    const name = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
    if (!/^[\w.-]+\.pmtiles$/.test(name)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(fs.readdirSync(ROOT).filter((f) => f.endsWith('.pmtiles')).join('\n'));
    }
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    const size = fs.statSync(file).size;
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : size - 1;
      res.writeHead(206, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${size}`,
      });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size });
      fs.createReadStream(file).pipe(res);
    }
  })
  .listen(PORT, () => console.log(`File mappa su http://localhost:${PORT}/`));
