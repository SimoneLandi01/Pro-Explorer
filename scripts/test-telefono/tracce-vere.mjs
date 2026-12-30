// Prova con le tracce GPX vere del telefono (Download/GPX), modalità aereo vera e due dita che passano da Android, non dalla
// pagina: touchscreen virtuale creato con `uinput`, lo strumento di Android per le prove; sparisce da solo alla fine. Uso: node scripts/test-telefono/tracce-vere.mjs. Alla fine rimette tracce, impostazioni e rete com'erano.
// Non stampa nomi né luoghi: il repo è pubblico e le tracce sono del proprietario.
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { Page, adb, inFront, launch, PKG, sleep } from './telefono.mjs';

const DIR = '/sdcard/Download/GPX';
const ADB = `${process.env.LOCALAPPDATA}/Android/Sdk/platform-tools/adb.exe`;
const sh = (cmd, opt = {}) => execFileSync(ADB, ['-d', 'shell', cmd], { encoding: 'utf8', maxBuffer: 1e8, ...opt }).trim();
const db = body => `const db=await new Promise((s,n)=>{const r=indexedDB.open('MountProDB');r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)});const st=m=>db.transaction(['offline_state'],m).objectStore('offline_state');const q=r=>new Promise((s,n)=>{r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)});${body}`;
const setTracks = v => db(`await q(st('readwrite').put({key:'active_gpx_tracks_v1',value:${JSON.stringify(v)},updatedAt:Date.now()}))`);
const km = (a, b) => { const r = Math.PI / 180, s = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };

const plane = sh('cmd connectivity airplane-mode'), [w, h] = sh('wm size').split('\n').pop().match(/(\d+)x(\d+)/).slice(1).map(Number);
const touch = spawn(ADB, ['-d', 'shell', 'uinput -'], { stdio: ['pipe', 'inherit', 'inherit'] });
touch.stdin.write(`{"id":1,"command":"register","name":"Prova touch","vid":6353,"pid":11970,"bus":"usb","configuration":[{"type":100,"data":[1,3]},{"type":101,"data":[330,325]},{"type":103,"data":[47,48,53,54,57]},{"type":110,"data":[1]}],"abs_info":[{"code":47,"info":{"value":0,"minimum":0,"maximum":9,"fuzz":0,"flat":0,"resolution":0}},{"code":48,"info":{"value":0,"minimum":0,"maximum":255,"fuzz":0,"flat":0,"resolution":0}},{"code":53,"info":{"value":0,"minimum":0,"maximum":4095,"fuzz":0,"flat":0,"resolution":0}},{"code":54,"info":{"value":0,"minimum":0,"maximum":4095,"fuzz":0,"flat":0,"resolution":0}},{"code":57,"info":{"value":0,"minimum":0,"maximum":65535,"fuzz":0,"flat":0,"resolution":0}}]}\n`);
/** Dita vere: percorsi [[x0,y0],[x1,y1]] in pixel dello schermo */
const fingers = async (...paths) => {
  if (!inFront()) throw new Error('app non in primo piano: nessun tocco');
  const send = (events, ms) => touch.stdin.write(`${JSON.stringify({ id: 1, command: 'inject', events })}\n${JSON.stringify({ id: 1, command: 'delay', duration: ms })}\n`);
  const at = (i, [x, y]) => [3, 47, i, 3, 53, Math.round(x / w * 4095), 3, 54, Math.round(y / h * 4095)];
  paths.forEach(([a], i) => send([3, 47, i, 3, 57, 900 + i, ...(i ? [] : [1, 330, 1, 1, 325, 1]), 3, 48, 6, ...at(i, a), 0, 0, 0], 40));
  for (let k = 1; k <= 8; k++) send([...paths.flatMap(([a, b], i) => at(i, [a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8])), 0, 0, 0], 20);
  send([...paths.flatMap((_, i) => [3, 47, i, 3, 57, -1]), 1, 330, 0, 1, 325, 0, 0, 0, 0], 20);
  await sleep(paths.length * 40 + 8 * 20 + 250);
};

const steps = [...fs.readFileSync(new URL('../../components/AppTour.tsx', import.meta.url), 'utf8').matchAll(/\bid: '([\w.-]+)'/g)].map(m => m[1]);
let p, tracks, saved, bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('  FALLITO:', what); } };
if (!inFront()) await launch();
p = await Page.open(); saved = await p.js('return JSON.stringify(localStorage)');
tracks = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
try {
  await p.js(setTracks([])); await p.js(`localStorage.setItem('proexplorer_profile_places_v1','1');localStorage.setItem('proexplorer_news_seen_v1','99.0.0');localStorage.setItem('proexplorer_tour_seen_v1',${JSON.stringify(JSON.stringify(steps))})`); // la guida di una novità coprirebbe la scheda
  sh('cmd connectivity airplane-mode enable'); await sleep(1500);
  p.close(); adb('shell', 'am', 'force-stop', PKG); await launch(); p = await Page.open(); await p.ready();
  check(await p.js(`return !navigator.onLine && await fetch('https://github.com',{mode:'no-cors'}).then(()=>false,()=>true)`), 'la rete c\'è ancora');
  console.log('modalità aereo vera, app riaperta senza rete: mappa pronta,', await p.js('return __mlMap.queryRenderedFeatures().length'), 'elementi disegnati');
  const files = sh(`ls ${DIR}`).split('\n').map(f => f.trim()).filter(f => /\.gpx$/i.test(f));
  let places = 0, slow = 0;
  for (const [n, f] of files.entries()) {
    const xml = sh(`cat "${DIR}/${f.replace(/(["$`\\])/g, '\\$1')}"`);
    const pts = [...xml.matchAll(/<trkpt\b([^>]*)>/g)].map(m => [+m[1].match(/lat="([^"]+)/)[1], +m[1].match(/lon="([^"]+)/)[1]]);
    const real = pts.reduce((s, a, i) => (i ? s + km(pts[i - 1], a) : 0), 0);
    if (n % 7 === 0) { await p.js(setTracks([])); await p.reload(); }
    p.errors.length = 0;
    const t0 = Date.now(); await p.file('input[accept=".gpx"]', `prova${n}.gpx`, `()=>${JSON.stringify(xml)}`);
    await p.until(`document.querySelector('[data-track-stats]')&&[...document.querySelectorAll('[aria-label="Chiudi traccia"]')].length&&document.querySelector('[aria-label="Chiudi traccia"]').closest('.fixed').innerText.includes('prova${n}')`, 15000, 'scheda');
    slow = Math.max(slow, Date.now() - t0); await sleep(900);
    const read = () => p.js(`const s=document.querySelector('[aria-label="Chiudi traccia"]').closest('.fixed'),c=s.lastElementChild,g=document.querySelector('[data-profile] svg').getBoundingClientRect(),d=document.querySelector('[data-profile-span]');
      return{alto:s.getBoundingClientRect().height/innerHeight,taglio:c.scrollHeight-c.clientHeight,dati:document.querySelector('[data-track-stats]').innerText.replace(/\\s+/g,' '),g:{x:g.x,y:g.y+g.height/2,w:g.width},punti:document.querySelectorAll('[data-profile-place]').length,
      diff:d?.innerText.replace(/\\s+/g,' '),largo:d?d.scrollWidth-d.clientWidth:0,sopra:(window.outerHeight||0)}`);
    let s = await read();
    const it = v => +v.replace(',', '.'), card = s.dati.match(/Distanza ([\d.,]+) ?km Salita (?:\+(\d+)|–)/);
    check(card && Math.abs(it(card[1]) - real) <= Math.max(0.06, real * 0.01), `traccia ${n + 1}: scheda ${card?.[1]} km, dal file ${real.toFixed(2)}`);
    check(s.alto < 0.36 && s.taglio <= 0, `traccia ${n + 1}: scheda alta ${Math.round(s.alto * 100)}%, tagliata di ${s.taglio}`);
    // Due dita sullo schermo, dal centro ai bordi. Lo spostamento tra pagina e schermo si misura una volta con un tocco
    if (!fingers.dy) {
      await p.js(`window.__y=null;addEventListener('pointerdown',e=>{window.__y=e.clientY;window.__x=e.clientX},{capture:true,once:true})`);
      const dpr = await p.js('return devicePixelRatio'); fingers.dpr = dpr; const Y = s.g.y * dpr;
      await fingers([[w / 2, Y], [w / 2, Y]]); await sleep(300); const y = await p.js('return window.__y'); check(y != null, 'il tocco vero non arriva alla pagina'); fingers.dy = Y - y * dpr;
    }
    const X = f2 => (s.g.x + s.g.w * f2) * fingers.dpr, Yv = s.g.y * fingers.dpr + fingers.dy;
    await fingers([[X(0.4), Yv], [X(0.002), Yv]], [[X(0.6), Yv], [X(0.998), Yv]]); s = await read();
    const d = s.diff?.match(/^([\d.,]+) (km|m) (?:\+(\d+) m|–) (?:-(\d+) m|–)/);
    check(d, `traccia ${n + 1}: due dita vere senza confronto (${s.diff})`);
    if (d) {
      check(Math.abs(it(d[1]) / (d[2] === 'm' ? 1000 : 1) - real) <= Math.max(0.15, real * 0.02), `traccia ${n + 1}: tra i due punti ${d[1]} ${d[2]}, dal file ${real.toFixed(2)} km`);
      if (card?.[2] && d[3]) check(Math.abs(+d[3] - +card[2]) <= Math.max(6, +card[2] * 0.02) + Math.max(0, it(card[1]) - it(d[1])) * 300 /* il dito può fermarsi poco prima della fine: lì fino al 30% */, `traccia ${n + 1}: salita ${d[3]} tra i due punti, ${card[2]} nella scheda`);
      check(s.largo <= 0, `traccia ${n + 1}: riga della differenza più larga dello schermo di ${s.largo} px`);
    }
    check(!p.errors.length, `traccia ${n + 1}: ${p.errors[0]}`); places += s.punti;
    console.log(`traccia ${n + 1}: ${pts.length} punti, ${real.toFixed(1)} km, salita ${card?.[2] ?? '–'} m, differenza da inizio a fine ${s.diff}, ${s.punti} punti sul profilo`);
  }
  console.log(`${files.length} tracce, ${places} punti sul profilo, apertura più lenta ${slow} ms`);
} catch (e) { bad++; console.log('INTERROTTA:', e.message.slice(0, 200)); } finally {
  touch.stdin.end();
  sh(`cmd connectivity airplane-mode ${/enabled/.test(plane) ? 'enable' : 'disable'}`);
  if (!inFront()) await launch(); p.close(); p = await Page.open();
  await p.js(setTracks(tracks));
  await p.reload(`if(!sessionStorage.__rimesso){sessionStorage.__rimesso=1;localStorage.clear();for(const [k,v] of Object.entries(${saved}))localStorage.setItem(k,v)}`);
  await p.js('sessionStorage.removeItem("__rimesso")'); p.close();
  console.log('rimesso tutto; modalità aereo:', sh('cmd connectivity airplane-mode'));
}
console.log(bad ? `${bad} controlli FALLITI` : 'tutto PASSATO'); process.exit(bad ? 1 : 0);
