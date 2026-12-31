// Fluidità quando si tiene premuta una traccia sulla mappa e quando se ne allarga la scheda. Uso: node scripts/test-telefono/scatto-traccia.mjs file.gpx
// Stampa solo tempi e funzioni, mai nomi o luoghi. Alla fine toglie la traccia di prova.
import fs from 'node:fs';
import { Page, inFront, launch, sleep } from './telefono.mjs';
const xml = fs.readFileSync(process.argv[2], 'utf8'), profila = process.argv.includes('--profilo');
if (!inFront()) await launch();
const p = await Page.open(); await p.reload();
const db = body => `const db=await new Promise((s,n)=>{const r=indexedDB.open('MountProDB');r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)});const st=m=>db.transaction(['offline_state'],m).objectStore('offline_state'),q=r=>new Promise((s,n)=>{r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)});${body}`;
const misura = async (nome, fai, ms = 1500) => {
  await p.js(`window.__f=[];window.__lt=[];window.__po?.disconnect();window.__po=new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(Math.round(e.duration))));__po.observe({entryTypes:['longtask']});let l=performance.now();window.__on=true;window.__t=null;window.__vis=[];window.__b=[];addEventListener('pointerdown',()=>{window.__t??=performance.now()},{capture:true,once:true});(function v(){const c=document.querySelector('[data-track-sheet]'),r=c.getBoundingClientRect(),k=c.querySelector('[data-track-stats]')?.parentElement;if(__t!==null)__b.push([Math.round(performance.now()-__t),...['sos','layers'].map(x=>Math.round(document.querySelector('[data-tour="'+x+'"]')?.getBoundingClientRect().top??-1))]);if(__t!==null)__vis.push([Math.round(performance.now()-__t),Math.round(innerHeight-r.top),Math.round(__mlMap.getCenter().lat*1e6),c.offsetHeight,k?.offsetHeight??0,k?.style.height??'']);if(window.__on)requestAnimationFrame(v)})();(function t(){const n=performance.now();__f.push(n-l);l=n;if(window.__on)requestAnimationFrame(t)})()`);
  if (profila) { await p.send('Profiler.enable'); await p.send('Profiler.setSamplingInterval', { interval: 500 }); await p.send('Profiler.start'); }
  await fai(); await sleep(ms);
  const prof = profila && (await p.send('Profiler.stop')).profile;
  const { f, lt, v, b } = await p.js('window.__on=false; return {f:__f.slice(1),lt:__lt,v:__vis,b:__b}'), s = [...f].sort((a, b) => b - a);
  console.log(`${nome}: fotogrammi peggiori ${s.slice(0, 4).map(Math.round).join(', ')} ms; sopra 50 ms ${f.filter(x => x > 50).length} su ${f.length}; blocchi ${lt.join(', ') || 'nessuno'} ms`);
  { const prima = v.find(x => x[1] > 0), alta = v.at(-1)?.[1], ferma = v.find(x => Math.abs(x[1] - alta) < 2), c = v.at(-1)?.[2], mappa = v.findLast(x => x[2] !== c); console.log(`  dal tocco: scheda visibile dopo ${prima?.[0]} ms, ferma dopo ${ferma?.[0]} ms (alta ${alta}); mappa ferma dopo ${mappa?.[0] ?? 0} ms`); if (process.argv.includes('--passi')) console.log('  ' + v.filter((x, i) => !i || x[1] !== v[i - 1][1] || x[4] !== v[i - 1][4]).map(x => `${x[0]}:${x[1]}(${x[4]}|${x[5].replace('var(--sheet-mid, 100vh)','…')})`).join(' ')); }
  // Pulsanti: strada fatta contro spostamento vero, e il salto più grande tra due fotogrammi in rapporto al tempo passato
  for (const [i, x] of [[1, 'SOS'], [2, 'Mappe']]) { const y = b.map(r => r[i]), via = y.reduce((s, v, k) => (k ? s + Math.abs(v - y[k - 1]) : 0), 0), salto = Math.max(0, ...b.map((r, k) => (k ? Math.abs(y[k] - y[k - 1]) / Math.max(16, r[0] - b[k - 1][0]) * 16 : 0))); console.log(`  ${x}: spostato di ${y.at(-1) - y[0]} px, strada ${via} px, salto più grande ${Math.round(salto)} px a fotogramma`); }
  if (prof) {
    const self = new Map(), by = new Map(prof.nodes.map(n => [n.id, n])), parent = new Map(); prof.nodes.forEach(n => n.children?.forEach(c => parent.set(c, n.id)));
    const tot = new Map(); prof.samples.forEach((id, i) => { const d = prof.timeDeltas[i] / 1000, k = n => `${n.callFrame.functionName || '(anonima)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber + 1}`; const n = by.get(id); self.set(k(n), (self.get(k(n)) ?? 0) + d); const seen = new Set(); for (let x = id; x; x = parent.get(x)) { const q = k(by.get(x)); if (!seen.has(q)) { seen.add(q); tot.set(q, (tot.get(q) ?? 0) + d); } } });
    const top = m => [...m].filter(([k]) => !/^\((idle|program|root)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `   ${v.toFixed(0).padStart(5)} ms ${k}`).join('\n');
    console.log('  propri:\n' + top(self) + '\n  con chi chiamano:\n' + top(tot));
  }
};
try {
  await p.file('input[accept=".gpx"]', 'prova.gpx', `()=>${JSON.stringify(xml)}`); await p.until('document.querySelector("[data-track-stats]")', 12000, 'scheda della traccia'); await sleep(5000);
  const punti = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value?.at(-1)?.points?.length`));
  console.log(`${punti} punti`);
  await p.tap('[aria-label="Chiudi traccia"]'); await sleep(1500);
  const premi = async ([x, y]) => { await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(650); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const sul = () => p.js(db(`const t=(await q(st('readonly').get('active_gpx_tracks_v1'))).value.at(-1).points,b=document.querySelector('.maplibregl-canvas').getBoundingClientRect();for(let i=Math.floor(t.length/3);i<t.length;i+=7){const q=__mlMap.project([t[i].lng,t[i].lat]);if(q.x>90&&q.x<innerWidth-90&&q.y>220&&q.y<innerHeight-330)return [Math.round(q.x+b.x),Math.round(q.y+b.y)]}return null`));
  for (const giro of [1, 2]) {
    const q = await sul(); if (!q) throw new Error('la traccia non passa in un punto libero');
    await misura(`traccia tenuta premuta, ${giro}ª volta`, () => premi(q)); if (!await p.js('return !!document.querySelector("[data-track-stats]")')) console.log('  la scheda non si è aperta');
    if (giro === 1) { await misura('scheda allargata', async () => p.tapXY(...await p.js('const r=document.querySelector("[data-track-sheet] .sheet-grip").getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+10)]'))); }
    await misura('scheda chiusa', () => p.tap('[aria-label="Chiudi traccia"]')); await sleep(500);
  }
} finally { await p.js(db(`const v=(await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[];await q(st('readwrite').put({key:'active_gpx_tracks_v1',value:v.slice(0,-1),updatedAt:Date.now()}))`)); await p.reload(); p.close(); }
