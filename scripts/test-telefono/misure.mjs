// Misure su «Pro Explorer Test»: fluidità della mappa e memoria. Uso: node misure.mjs [minuti d'uso, 0 = solo fluidità]
import { Page, adb, inFront, launch, PKG, sleep } from './telefono.mjs';

const minutes = Number(process.argv[2] ?? 0);
if (!inFront()) await launch();
const p = await Page.open();
await p.reload();
const mem = () => Math.round(Number(/TOTAL PSS:\s+(\d+)/.exec(adb('shell', 'dumpsys', 'meminfo', PKG))?.[1]) / 1024);
const go = (lng, lat, zoom) => p.js(`__mlMap.jumpTo({center:[${lng},${lat}],zoom:${zoom},pitch:0,bearing:0})`);
const drag = (dx, dy) => p.send('Input.synthesizeScrollGesture', { x: 160, y: 400, xDistance: dx, yDistance: dy, speed: 900, gestureSourceType: 'touch', preventFling: false });

async function smooth(name, zoom) {
  await go(11.7706, 46.4769, zoom); await p.until('__mlMap.areTilesLoaded()', 15000); await sleep(500);
  await p.js('window.__f=[]; let l=performance.now(); window.__on=true; (function t(){const n=performance.now(); __f.push(n-l); l=n; if(window.__on) requestAnimationFrame(t)})()');
  for (const [x, y] of [[150, 0], [0, 200], [-150, 0], [0, -200], [140, 160], [-140, -160]]) await drag(x, y);
  const f = await p.js('window.__on=false; return __f.slice(1)');
  const s = [...f].sort((a, b) => a - b), tot = f.reduce((a, b) => a + b, 0);
  console.log(`fluidità ${name}: ${(f.length / tot * 1000).toFixed(0)} fps medi, 95% dei fotogrammi entro ${s[Math.floor(s.length * 0.95)].toFixed(0)} ms, peggiore ${s.at(-1).toFixed(0)} ms, sopra 50 ms: ${(f.filter(x => x > 50).length / f.length * 100).toFixed(1)}% (${f.length} fotogrammi)`);
}
await smooth('zoom app 13', 12);
await smooth('zoom app 15', 14);

if (minutes) {
  console.log(`memoria all'inizio: ${mem()} MB`);
  const t0 = Date.now(), spots = [[11.7706, 46.4769], [11.812, 46.488], [11.85, 46.434], [12.13, 46.54], [11.34, 46.5], [10.9, 46.17]];
  let i = 0, next = 1;
  while (Date.now() - t0 < minutes * 60000) {
    if (!inFront()) { console.log('interrotto: app non più in primo piano'); break; }
    const [lng, lat] = spots[i % spots.length];
    await go(lng, lat, 11 + (i % 5)); await drag(140, 120); await drag(-140, -120); await sleep(600);
    if (i % 4 === 0) { await p.tap('[data-tour="layers"]'); await sleep(400); await p.tap('[data-tour="layers"]'); }
    i++;
    if (Date.now() - t0 > next * 60000) { console.log(`memoria dopo ${next} min: ${mem()} MB`); next++; }
  }
  console.log(`memoria alla fine (${((Date.now() - t0) / 60000).toFixed(1)} min, ${i} spostamenti): ${mem()} MB; errori: ${p.errors.length ? p.errors.slice(0, 3).join(' | ') : 'nessuno'}`);
  await smooth('dopo l\'uso, zoom app 13', 12);
}
p.close();
