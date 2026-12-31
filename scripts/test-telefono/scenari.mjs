// Prove ripetibili su «Pro Explorer Test» (app vera mai toccata). Uso: node scenari.mjs [nome ...]
// Senza nomi le fa tutte. Alla fine rimette filtri, impostazioni e tracce com'erano. Vedi README.md.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Page, adb, back, inFront, launch, PKG, sleep, cableLost, waitPhone } from './telefono.mjs';

/** Quanti punti dice il pulsante in fondo ai Filtri */
const SHOWN = `return +document.querySelector('[data-show-points]').dataset.showPoints`;
/** Quanto prende davvero il dito, in pixel: dal centro del pulsante verso fuori finché risponde lui (bassi da vedere, 29/12/2026) */
const FINGER = `const finger=e=>{const at=(x,y)=>document.elementFromPoint(x,y)?.closest('button,a,[role=link]')===e;let r=e.getBoundingClientRect();const back=[];if(r.top<80||r.bottom>innerHeight-80){for(let q=e.parentElement;q;q=q.parentElement)back.push([q,q.scrollTop,q.scrollLeft]);e.scrollIntoView({block:'center'});r=e.getBoundingClientRect()}const done=v=>{for(const[q,a,b]of back){q.scrollTop=a;q.scrollLeft=b}return v};const x=r.left+r.width/2,y=r.top+r.height/2;if(!at(x,y))return done({h:0,w:0});let u=0,d=0,l=0,k=0;while(u<80&&at(x,y-u-1))u++;while(d<80&&at(x,y+d+1))d++;while(l<80&&at(x-l-1,y))l++;while(k<80&&at(x+k+1,y))k++;return done({h:u+d+1,w:l+k+1})};`;
const CANAZEI = [11.7706, 46.4769], PORDOI = [11.8117, 46.4878];
/** Scheda ridotta di un punto (proprietario, 30/12/2026): larga come la barra in alto, nessun pulsante della mappa coperto o sotto la barra */
async function wideCard(p) {
  await sleep(500);
  const r = await p.js(`const b=e=>e.getBoundingClientRect(),c=b(document.querySelector('[data-point-card]')),h=b(document.querySelector('header'));
    const bad=[...document.querySelectorAll('[data-map-side] button,[data-map-left] button')].filter(e=>{const r=b(e);if(!r.width)return false;const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.bottom>c.top||r.top<h.bottom||!t||!e.contains(t)}).map(e=>e.title||e.ariaLabel||e.innerText);
    return{side:[c.left,innerWidth-c.right,h.left],bad,sos:!!b(document.querySelector('[data-tour="sos"]')).width}`);
  ok(Math.abs(r.side[0] - r.side[2]) < 2 && Math.abs(r.side[1] - r.side[2]) < 2, `scheda non larga come lo schermo: ${r.side}`);
  ok(!r.bad.length && r.sos, `pulsanti coperti con la scheda aperta: ${r.bad}`);
}
/** Schermata, solo se FOTO dice in quale cartella */
const foto = process.env.FOTO;
const scatta = n => { if (foto) execFileSync('bash', ['-c', `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d exec-out screencap -p > "${foto}/${n}.png"`]); };
/** Comandi sotto il profilo, uguali ovunque: nomi in ordine se stanno sotto il grafico, bassi da vedere e comodi per il dito */
const PULSANTINI = p => p.js(`${FINGER}const g=[...document.querySelectorAll('[data-profile]')].find(e=>e.getBoundingClientRect().width),b=g.querySelector('svg').getBoundingClientRect().bottom;return [...document.querySelectorAll('[data-profile-pills] button')].filter(e=>e.getBoundingClientRect().width).map(e=>{const r=e.getBoundingClientRect(),h=finger(e).h;return e.dataset.tour+(r.top>=b&&r.height<=26&&h>=40?'':' MALE '+[Math.round(r.top-b),r.height,h])}).join(' ')`);
const SENZA_RETE = `Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true});
  window.__bloccate=[]; { const f=window.fetch; window.fetch=(u,o)=>{ const s=String(u?.url??u);
  if(/^https?:/.test(s)&&new URL(s).hostname!=='localhost'){ window.__bloccate.push(s); return Promise.reject(new TypeError('Failed to fetch')); } return f.call(window,u,o); }; }`;
/** Rete finta, a pagina aperta: come perderla e ritrovarla davvero */
const fintaRete = (p, on) => p.js(`Object.defineProperty(navigator,'onLine',{get:()=>${on},configurable:true});dispatchEvent(new Event('${on ? 'online' : 'offline'}'))`);
const ok = (cond, what) => { if (!cond) throw new Error(what); };
const db = body => `const db=await new Promise((s,n)=>{const r=indexedDB.open('MountProDB');r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)}); const st=m=>db.transaction(['offline_state'],m).objectStore('offline_state'); const q=r=>new Promise((s,n)=>{r.onsuccess=()=>s(r.result);r.onerror=()=>n(r.error)}); ${body}`;
/** Riga dell'elenco delle Impostazioni: le ultime stanno sotto il bordo dello schermo */
/** Preme un pulsante della notifica dei download senza aprire la tendina: lì l'elenco si sposta e si rischia di toccare altre app.
 *  Si controlla che la nostra notifica abbia il pulsante, poi si manda al servizio lo stesso comando (serve la build di debug). */
const notificationTap = async (label, action) => {
  let mine = '';
  for (let i = 0; i < 10 && !mine.includes(`"${label}"`); i++) {
    await sleep(500);
    mine = adb('shell', `dumpsys notification --noredact | awk '/NotificationRecord\\(/{m=index($0,"pkg=${PKG} ")>0} m' | head -c 60000`); // solo le nostre
  }
  if (!mine.includes(`"${label}"`)) throw new Error(`pulsante «${label}» non trovato nella notifica`);
  adb('shell', 'run-as', PKG, 'am', 'start-foreground-service', '--user', '0', '-n', `${PKG}/it.mountpro.explorer.DownloadService`, '-a', `it.mountpro.explorer.${action}`);
  await sleep(400);
};
const tapRow = async (p, name) => { await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith(${JSON.stringify(name)}))?.scrollIntoView({block:'center'})`); await sleep(200); await p.tap(name); };
const getTracks = db(`const r=await q(st('readonly').get('active_gpx_tracks_v1')); return (r?.value||[]).map(t=>({name:t.name,n:t.latlngs.length,bad:t.latlngs.filter(p=>!p[0]||!p[1]).length,stats:t.stats}))`);
const setTracks = v => db(`await q(st('readwrite').put({key:'active_gpx_tracks_v1',value:${JSON.stringify(v)},updatedAt:Date.now()}))`);
const GPX = '.gpx';
/** GPX di n punti a nord-est di Canazei, scritto dentro la pagina */
const gpx = (n, extra = '') => `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<${n};i++)s+='<trkpt lat="'+(46.4769+Math.sin(i/500)*0.02+i*1e-7).toFixed(6)+'" lon="'+(11.7706+i*2e-6).toFixed(6)+'"><ele>'+(1465+Math.round(200*Math.sin(i/900)))+'</ele></trkpt>';return s+${JSON.stringify(extra)}+'</trkseg></trk></gpx>'}`;
/** Dalla mappa: omino, poi «Impostazioni» in fondo al suo menu */
// Dalla 1.9.18 si aprono solo dalla Lista
const openSettings = async p => {
  if (!await p.js(`return !!document.querySelector('[data-tour="settings"]')`)) { await p.tap('[data-tour="list"]'); await sleep(700); }
  await p.tap('[data-tour="settings"]'); await sleep(500);
};
const openOffline = async p => { await openSettings(p); await tapRow(p, 'Mappe offline'); await sleep(600); };
const load = (p, name, make) => p.file(`input[accept="${GPX}"]`, name, make);
const go = (p, [lng, lat], zoom = 13) => p.js(`__mlMap.jumpTo({center:[${lng},${lat}],zoom:${zoom},pitch:0,bearing:0})`);
/** Conta in window.__vib le vibrazioni accettate dal telefono */
const watchVibration = p => p.js(`if(!window.__vib){window.__vib=0;const v=navigator.vibrate.bind(navigator);navigator.vibrate=x=>{const r=v(x);if(r)window.__vib++;return r}}`);
const drawn = p => p.js('return __mlMap.queryRenderedFeatures().length');
const press = async (p, x, y) => { await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(900); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const opfs = body => `const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('offline-maps'); ${body}`;

/** Il primo rifugio da solo sulla mappa (i gruppi hanno un numero), portato al centro: dove toccarlo. Serve il filtro «Rifugio» */
const PINS = '[...document.querySelectorAll(".maplibregl-marker")].filter(e=>e.querySelector("svg")&&!/\\d/.test(e.innerText)&&!e.closest("[data-home-marker]")&&!e.querySelector("[data-home-marker]"))';
const hut = async p => {
  await go(p, [11.812, 46.488], 13.5); await p.until(`${PINS}.length`, 6000, 'segnaposto di un rifugio');
  await p.js(`const r=${PINS}[0].getBoundingClientRect(), m=__mlMap.getContainer().getBoundingClientRect(); __mlMap.jumpTo({center:__mlMap.unproject([r.x+r.width/2-m.x,r.y+r.height/2-m.y]),zoom:15})`); await sleep(1500);
  const at = await p.js(`const m=[innerWidth/2,innerHeight/2]; return ${PINS}.map(e=>e.getBoundingClientRect()).map(r=>[r.x+r.width/2,r.y+r.height/2]).sort((a,b)=>Math.hypot(a[0]-m[0],a[1]-m[1])-Math.hypot(b[0]-m[0],b[1]-m[1]))[0]`);
  ok(at && Math.hypot(at[0] - 180, at[1] - 400) < 120, `segnaposto lontano dal centro: ${at}`); return at;
};
/** Un pulsante solo: «Nessuno» se c'è qualche tipo scelto, altrimenti «Tutti» */
const nessunTipo = async p => { if (await p.js(`return [...document.querySelectorAll('aside button')].some(e=>e.innerText.trim()==='Nessuno')`)) await p.tap('Nessuno'); };
const onlyHuts = async p => { await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(200); await p.tap('Rifugio'); await sleep(400); await p.tap('[data-show-points]'); await sleep(900); };

/** Le funzioni con il pulsante «i», lette dall'elenco dei testi */
const ALL_INFO = [...fs.readFileSync(new URL('../../services/infoTexts.ts', import.meta.url), 'utf8').matchAll(/^  (\w+): \{$/gm)].map(m => m[1]);

const TOP_IDS = ['search', 'sport', 'view3d', 'filters', 'trails'], TOUR = { sport: 'profile' }, IMPOSTAZIONI = 'mountpro_user_settings_v1';
/** Scelte di Impostazioni › Aspetto; undefined: quelle di partenza */
const setLayout = (p, v) => p.js(`const s=JSON.parse(localStorage.getItem('${IMPOSTAZIONI}')||'{}');s.layout=${JSON.stringify(v)};localStorage.setItem('${IMPOSTAZIONI}',JSON.stringify(s))`);
/** Aspetta che pulsanti e schede siano fermi (tre misure uguali), invece di una pausa fissa */
const fermo = p => p.js(`const m=()=>[...document.querySelectorAll('[data-tour],[data-zoom],[data-point-card],[data-track-stats],[data-cross-bar],header')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)+getComputedStyle(e).visibility}).join('|');
  let old='',n=0;for(let i=0;i<30&&n<3;i++){await new Promise(s=>setTimeout(s,90));const v=m();n=v===old?n+1:0;old=v}`);
/** Movimento di pulsanti e schede mentre si apre o si chiude qualcosa, fotogramma per fotogramma (proprietario, 31/12/2026: «sale e
 *  scende un pochino»). Boccia chi torna indietro (strada più lunga dello spostamento) e chi salta (quasi tutto in un fotogramma) */
const movimento = async (p, nome, fai, ms = 900) => {
  await fermo(p);
  await p.js(`const S={SOS:'[data-tour="sos"]',Mappe:'[data-tour="layers"]',Posizione:'[data-tour="locate"]',zoom:'[data-zoom]',Lista:'[data-tour="list"]',Cerca:'[data-tour="search"]',Percorsi:'[data-tour="trails"]',Filtri:'[data-tour="filters"]',Meteo:'[data-tour="weather-chip"]',scala:'[aria-label^="Scala:"]',Valanghe:'[data-tour="avalanche"]','scheda traccia':'[data-track-sheet]','scheda punto':'[data-point-card]','foglio Mappe':'[data-maps-sheet]',pianificatore:'[data-tour="draw-bar"]'};
    window.__mov=[];window.__reg=true;(function t(){const r={t:performance.now()};for(const k in S){const e=document.querySelector(S[k]);if(e?.checkVisibility({visibilityProperty:true,opacityProperty:true})){const b=e.getBoundingClientRect();if(b.height)r[k]=[b.x,b.y]}}__mov.push(r);if(window.__reg)requestAnimationFrame(t)})()`);
  await fai(); await sleep(ms);
  const m = await p.js('window.__reg=false;return __mov'), guai = [];
  for (const k of new Set(m.flatMap(Object.keys))) if (k !== 't') for (const asse of [0, 1]) {
    // Chi sparisce e ricompare altrove non si è mosso: ogni tratto in cui si vede si guarda da solo
    for (const tratto of m.reduce((a, r) => { r[k] ? a.at(-1).push([r.t, r[k][asse]]) : a.at(-1).length && a.push([]); return a; }, [[]])) {
      let strada = 0, salto = 0, scatto = false; const tutto = tratto.length ? Math.abs(tratto.at(-1)[1] - tratto[0][1]) : 0;
      // Tutto lo spostamento in un fotogramma solo è uno scatto anche a telefono lento (difetto 257: passava una volta su due)
      for (let i = 1; i < tratto.length; i++) { const d = Math.abs(tratto[i][1] - tratto[i - 1][1]); strada += d; if (d > tutto * 0.95 && tratto[i][0] - tratto[i - 1][0] < 200) scatto = true; salto = Math.max(salto, d / Math.max(1, (tratto[i][0] - tratto[i - 1][0]) / 16.7)); }
      const netto = tratto.length ? Math.abs(tratto.at(-1)[1] - tratto[0][1]) : 0;
      if (strada - netto > 8) guai.push(`${k} va avanti e indietro di ${Math.round((strada - netto) / 2)} px`); else if (netto > 24 && (salto > netto * 0.6 || scatto)) guai.push(`${k} salta di ${Math.round(salto)} px su ${Math.round(netto)}`);
    }
  }
  return guai.map(g => `${nome}: ${g}`);
};
/** Schermate da sistemare (Impostazioni › Aspetto), col dito come sul telefono */
const gesti = p => {
  const apri = async id => { await openSettings(p); await tapRow(p, 'Aspetto'); await p.until(`document.querySelector('[data-arrange-open]')`, 3000, 'pagina Aspetto'); await sleep(300); if (id === 'map') scatta('aspetto-schermate'); await p.tap(`[data-arrange-open="${id}"]`); await p.until(`document.querySelectorAll('[data-arranger] [data-arrange]').length>=9`, 4000, `${id} da sistemare`); await sleep(400); };
  const pos = id => p.js(`const e=document.querySelector('[data-arranger] [data-arrange="${id}"]');if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2].map(Math.round)`), tocca = async id => { await p.tapXY(...await pos(id)); await sleep(350); }, tolta = id => p.js(`return !!document.querySelector('[data-arranger-away] [data-arrange="${id}"]')`);
  const trascina = async (id, a, nome) => { const da = await pos(id); if (!da) { scatta('manca-' + id); throw new Error(`${id} non si trova: ${await p.js(`return JSON.stringify([...document.querySelectorAll('[data-arrange]')].map(e=>e.dataset.arrange))+' tolti '+JSON.stringify(JSON.parse(localStorage.getItem('mountpro_settings')||'{}').layout?.top)`)}`); } const dito = (type, x, y) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await dito('touchStart', ...da); for (let n = 1; n <= 10; n++) { await dito('touchMove', da[0] + (a[0] - da[0]) * n / 10, da[1] + (a[1] - da[1]) * n / 10); await sleep(30); } if (nome) scatta(nome); await dito('touchEnd'); await sleep(400); };
  const coperti = dove => p.js(`const q=document.querySelector('[data-arranger-panel]').getBoundingClientRect();return [...document.querySelectorAll('[data-arranger] [data-arrange]')].filter(e=>!e.closest('[data-arranger-panel]')).filter(e=>{const r=e.getBoundingClientRect();return r.left<q.right&&r.right>q.left&&r.top<q.bottom&&r.bottom>q.top||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight}).map(e=>e.dataset.arrange)`).then(v => ok(!v.length, `${dove}: sotto il riquadro o fuori ${v}`));
  return { apri, pos, tocca, tolta, trascina, coperti };
};
/** Dove stanno i pulsanti e le schede sulla mappa: ognuno dentro lo schermo, mai uno sopra l'altro */
const MAPPA = ['list', 'search', 'view3d', 'filters', 'profile', 'trails', 'layers', 'locate', 'sos', 'weather-chip', 'avalanche'];
const posti = p => p.js(`const o={},add=(k,e)=>{if(!e||!e.checkVisibility({visibilityProperty:true,opacityProperty:true}))return;const r=e.getBoundingClientRect();if(r.width)o[k]=[r.x,r.y,r.width,r.height].map(Math.round)};
  for(const k of ${JSON.stringify(MAPPA)})add(k,document.querySelector('[data-tour="'+k+'"]'));add('zoom',document.querySelector('[data-zoom]'));add('bussola',document.querySelector('[title^="Riporta la mappa con il Nord"]'));add('scala',document.querySelector('[aria-label^="Scala:"]'));add('rete',document.querySelector('[data-offline-tag]'));
  add('scheda',document.querySelector('[data-point-card]')||document.querySelector('[data-track-stats]')?.closest('.fixed,.absolute'));[...document.querySelectorAll('[data-map-state] button[title*="tocca per rimuovere"]')].forEach((e,i)=>add('filtro'+i,e));return {o,w:innerWidth,h:innerHeight}`);
const nienteSovrapposti = async (p, dove, attesi) => {
  const { o, w, h } = await posti(p), k = Object.keys(o);
  for (const x of attesi) ok(o[x], `${dove}: manca ${x}`);
  for (const x of k) { const [a, b, c, d] = o[x]; ok(a >= 0 && b >= 0 && a + c <= w && b + d <= h, `${dove}: ${x} fuori dallo schermo (${o[x]} su ${w}×${h})`); }
  for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const [a, b] = [o[k[i]], o[k[j]]], g = Math.max(a[0] - b[0] - b[2], b[0] - a[0] - a[2], a[1] - b[1] - b[3], b[1] - a[1] - a[3]); ok(g >= 0, `${dove}: ${k[i]} e ${k[j]} si coprono di ${-g}`); }
  scatta(dove.replace(/\W+/g, '-')); return o;
};
const S = {
  async avvio(p, ctx) {
    const t = [];
    for (let i = 0; i < 3; i++) {
      p.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(500);
      const t0 = Date.now(); await launch(); ctx.p = p = await Page.open(); await p.ready(); t.push(Date.now() - t0);
    }
    t.sort((a, b) => a - b);
    ok(t[1] < 8000, `avvio lento: ${t} ms`);
    return `mappa pronta in ${(t[1] / 1000).toFixed(1)} s (mediana di 3: ${t.join(', ')} ms)`;
  },
  async ricerca(p) {
    await go(p, CANAZEI); await p.tap('[data-tour="search"]');
    await p.until('document.activeElement?.tagName==="INPUT"', 4000, 'casella attiva');
    // Una lettera alla volta, come un utente: scritta tutta insieme il blocco della 1.2.41 non si vedeva
    const type = async word => { let max = 0; for (const c of word) { const t = Date.now(); await p.send('Input.insertText', { text: c }); await p.js('await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)))'); max = Math.max(max, Date.now() - t); } return max; };
    const slow = await type('fontana'); ok(slow < 1000, `scrivendo «fontana» una lettera ferma la pagina ${slow} ms`);
    await p.until('document.querySelector(\'[title="Cancella testo"]\')', 8000, 'X per cancellare');
    await p.tap('[title="Cancella testo"]'); await sleep(300); await type('marmolada');
    const ms = await p.until('/Punta Penia/i.test(document.body.innerText)', 8000, 'risultato Marmolada');
    // Difetto 111: chiusa la tastiera la mappa restava bassa per 0,2 s e sotto si vedeva nero. Si misura in
    // millisecondi, non in fotogrammi: in quel momento la pagina ne disegna solo un paio
    ok(await p.js('return innerHeight < screen.height * 0.75'), 'tastiera non aperta: prova del nero non valida');
    await p.js(`window.__nero={ms:0,da:0,visti:0,scoperta:0};const t0=performance.now(),f=()=>{const c=document.querySelector('.maplibregl-canvas'),o=c.closest('.maplibregl-map').parentElement;
      const ora=performance.now(),basso=c.clientHeight<o.clientHeight-20;const r=document.querySelector('[data-search-screen]');if(innerHeight<screen.height*0.75&&!(r&&getComputedStyle(r.parentElement).zIndex==='7000'))__nero.scoperta++;__nero.visti++;if(__nero.da)__nero.ms=Math.max(__nero.ms,Math.round(ora-__nero.da));__nero.da=basso?(__nero.da||ora):0;if(ora-t0<2300)requestAnimationFrame(f)};f()`);
    await p.tap('Marmolada - Punta Penia'); await sleep(2500);
    const nero = await p.js('return __nero');
    ok(await p.js('return innerHeight > screen.height * 0.75'), 'la tastiera non si è chiusa');
    ok(nero.scoperta === 0, 'la mappa si vede prima che la tastiera sia chiusa: sotto resta nero');
    ok(nero.visti > 30, `solo ${nero.visti} fotogrammi disegnati dopo la scelta: telefono lento, misura non valida, ripetere`);
    ok(nero.ms <= 40, `mappa più bassa dello schermo per ${nero.ms} ms dopo la scelta (mezzo schermo nero)`);
    const c = await p.js('const c=__mlMap.getCenter();return [c.lat,c.lng]');
    ok(Math.abs(c[0] - 46.434) < 0.03 && Math.abs(c[1] - 11.85) < 0.03, `mappa non portata sulla Marmolada (${c})`);
    // Chiusa la scheda, il segnaposto del punto cercato deve sparire (restava e sembrava un filtro acceso)
    const pins = '[...document.querySelectorAll(".maplibregl-marker")].filter(e=>+getComputedStyle(e).zIndex>=100000).length';
    ok(await p.js(`return ${pins}`) === 1, 'segnaposto del punto cercato assente');
    // Difetto 112: una cima cercata aveva la goccia viola dei punti panoramici
    ok(await p.js(`return document.querySelector('[data-selected-poi]')?.dataset.kind`) === 'peak', 'la cima cercata non ha il simbolo della cima');
    const at = await p.js('const e=[...document.querySelectorAll(".maplibregl-marker")].find(e=>+getComputedStyle(e).zIndex>=100000).getBoundingClientRect(),q=__mlMap.unproject([e.x+e.width/2,e.y+e.height/2]);return [q.lng,q.lat]');
    back(); await sleep(1200);
    const left = await p.js(`const t=__mlMap.project(${JSON.stringify(at)});return [...document.querySelectorAll('.maplibregl-marker')].filter(e=>{const r=e.getBoundingClientRect();return Math.hypot(r.x+r.width/2-t.x,r.y+r.height/2-t.y)<12}).length`);
    ok(left === 0, 'chiusa la scheda resta il segnaposto del punto cercato');
    return `lettera più lenta ${slow} ms, primo risultato in ${ms} ms, mappa sul punto e mai a metà schermo, segnaposto tolto chiudendo la scheda`;
  },
  async filtri(p) {
    await p.tap('[data-tour="filters"]'); await sleep(400);
    // Stesse icone della mappa: tavolo e binocolo, non foglia e bussola (difetto 119)
    const kinds = await p.js(`return [...document.querySelectorAll('[data-kind-icon]')].map(e=>e.dataset.kindIcon)`);
    ok(kinds.includes('app-picnic') && kinds.includes('app-viewpoint'), `icone dei Filtri: ${kinds}`);
    await nessunTipo(p); await sleep(200); await p.tap('Rifugio'); await sleep(500);
    const count = () => p.js(SHOWN);
    const n = await count(); ok(n > 100, `solo ${n} rifugi; filtri ${n > 100 ? '' : await p.js(`return localStorage.getItem('mountpro_startup_filters_v1')`)}`);
    await p.tap('[data-show-points]'); await sleep(500); await p.reload(); await sleep(800);
    ok(await count() === n, 'il filtro non è rimasto dopo il riavvio');
    // Difetti 152 e 153: il versante nascondeva tutto, l'acqua guardava solo il dato del rifugio
    await p.tap('[data-tour="filters"]'); await sleep(400);
    const press = async t => { await p.js(`const b=[...document.querySelectorAll('button')].filter(e=>e.offsetParent&&e.innerText.trim().startsWith('${t}')).at(-1);if(!b)throw new Error('manca ${t}');b.scrollIntoView({block:'center'});b.click()`); await sleep(500); };
    const open = async (title, inside) => { if (!await p.js(`return [...document.querySelectorAll('button')].some(e=>e.offsetParent&&e.innerText.trim().startsWith('${inside}'))`)) await press(title); };
    await open('Esposizione del versante', 'Nord'); const sides = [];
    for (const v of ['Nord', 'Sud', 'Est', 'Ovest']) { await press(v); sides.push(await count()); await press(v); }
    ok(sides.every(x => x > 20) && sides.reduce((a, b) => a + b) <= n, `rifugi per versante: ${sides} su ${n}`);
    await open('Dotazioni e posti letto', 'Acqua potabile'); await press('Acqua potabile entro 300 m'); const water = await count(); await press('Acqua potabile entro 300 m');
    ok(water > 60 && water < n && await count() === n, `rifugi con acqua vicina: ${water} su ${n}`);
    await press('Nessuno');
    ok(await count() === 0, '«Nessuno» lascia dei punti');
    // Bassi da vedere, comodi da toccare: il dito li prende anche 3 px fuori dal bordo (proprietario, 29/12/2026)
    const look = await p.js(`const A=document.querySelector('[data-show-points]').closest('aside'),v=[...A.querySelectorAll('button')].filter(e=>e.offsetParent),r=e=>e.getBoundingClientRect(),pick=t=>v.find(e=>e.innerText.trim().startsWith(t));
      const hit=e=>(r(e).height<43.5?[r(e).top-3,r(e).bottom+3]:[r(e).top+1,r(e).bottom-1]).every(y=>document.elementFromPoint(r(e).left+r(e).width/2,y)?.closest('button')===e);
      return{alti:['Rifugio','Fontana'].map(t=>Math.round(r(pick(t)).height)),presi:['Tutti','Rifugio','Fontana','Mostra','Torna','Scarica'].map(pick).filter(Boolean).every(hit),piccoli:[...A.querySelectorAll('*')].filter(e=>e.offsetParent&&!e.children.length&&e.innerText?.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length}`);
    ok(look.presi && !look.piccoli && Math.max(...look.alti) <= 42, `pulsanti dei Filtri: ${JSON.stringify(look)}`);
    // Difetto 187: il punto cercato, fuori dai filtri, non conta e non finisce nel file
    await p.tap('[data-show-points]'); await sleep(400); await p.tap('[data-tour="search"]'); await sleep(600);
    await p.js(`const i=document.querySelector('form input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(document.activeElement.tagName==='INPUT'?document.activeElement:i,'passo pordoi'); (document.activeElement.tagName==='INPUT'?document.activeElement:i).dispatchEvent(new Event('input',{bubbles:true}))`);
    await p.until(`document.querySelector('[data-poi-row]')`, 8000, 'risultati di «passo pordoi»'); await sleep(500);
    // Difetto 189: scegliere un luogo salva solo quello; riscriveva tutti i punti e l'avvio dopo aspettava 2 secondi in più
    await p.js(`const o=IDBObjectStore.prototype.put; window.__scritti=0; IDBObjectStore.prototype.put=function(...a){ if(this.name==='pois') window.__scritti++; return o.apply(this,a) }; document.querySelector('[data-poi-row]').click()`); await sleep(1500);
    const written = await p.js('return window.__scritti'); ok(written < 50, `scelto un luogo, riscritti ${written} punti`);
    ok(await count() === 0, `il punto cercato conta nei Filtri: ${await count()}`);
    // Difetto 186: dalla Lista senza tipi si scaricano gli stessi punti che si vedono, non 0
    await p.reload(); await sleep(600); await p.tap('[data-tour="list"]'); await sleep(900); await p.tap('[data-tour="filters"]'); await sleep(500); const all = await count(); ok(all > 20000, `dalla Lista: ${all}`);
    // Il menu «Condividi» si chiude senza mandare nulla
    await p.tap('[aria-label^="Scarica GPX"]'); await sleep(3000); if (!inFront()) adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1000);
    const FILE = `{path:'export/proexplorer_waypoints_filtered_'+new Date().toISOString().slice(0,10)+'.gpx',directory:'CACHE'}`;
    const inFile = await p.js(`const d=(await Capacitor.nativePromise('Filesystem','readFile',{...${FILE},encoding:'utf8'})).data; await Capacitor.nativePromise('Filesystem','deleteFile',${FILE}); return d.split('<wpt ').length-1`);
    ok(inFile === all, `nel file ${inFile} punti, in Lista ${all}`);
    if (await count() !== undefined && await p.js(`return document.querySelector('[data-show-points]').getBoundingClientRect().left>=0`)) await p.tap('[data-show-points]'); await sleep(400); await p.tap('[data-tour="list"]'); await sleep(400);
    return `${n} rifugi, scelta ricordata, versanti ${sides}, acqua vicina ${water}, «Nessuno» = 0; dalla Lista ${inFile} punti nel file`;
  },
  async disegno(p) {
    // Tappe rimaste da una prova interrotta: si riparte da zero
    await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`)); await p.reload();
    await go(p, CANAZEI, 14); await p.tap('[data-tour="trails"]'); await sleep(400); await p.tap('Pianifica sulla mappa');
    await p.until('document.querySelector(\'[data-tour="draw-done"]\')', 4000, 'barra di disegno'); await sleep(800);
    await p.tapXY(180, 330); await sleep(800); await p.tapXY(230, 450);
    const ms = await p.until('/\\d+ (min|h)\\b/.test(document.querySelector("[data-planner-stats]").innerText)', 15000, 'percorso calcolato');
    await p.tap('[aria-label="Chiudi il pianificatore"]'); await sleep(500);
    const wps = await p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).length`));
    ok(wps === 2, `tappe salvate: ${wps}`);
    await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
    return `2 tappe, percorso in ${ms} ms, tappe salvate`;
  },
  /** Pianificatore nuovo, difetti 205-210: barra ferma, linea vicina a un nome, tappa toccata, ordine con la maniglia, salva e riapri */
  async pianificatore(p) {
    const T = k => `[data-tour="${k}"]`, wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[])`));
    const vuoto = () => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
    const pronto = m => p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')&&!document.querySelector('${T('draw-bar')} .animate-spin')`, 20000, m);
    const box = k => p.js(`const r=document.querySelector('${k}').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2,r.height,r.y]`);
    const cross = () => p.js('const e=[...document.querySelectorAll(".pointer-events-none.fixed")].find(e=>e.className.includes("z-[3550]")), r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2].join()');
    const visto = k => p.js(`const e=document.querySelector('${k}'); return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible'`);
    const tracce = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
    try {
      await vuoto(); await p.js(setTracks([])); await p.reload(); await go(p, CANAZEI, 14); await sleep(800);
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'pianificatore'); await sleep(900);
      for (const k of ['sos', 'trails', 'list', 'profile', 'weather-chip']) ok(!await visto(T(k)), `nel pianificatore c'è ancora «${k}»`);
      for (const k of ['search', 'filters', 'layers', 'locate']) ok(await visto(T(k)), `nel pianificatore manca «${k}»`);
      const alta = (await box(T('draw-bar')))[2], mira = await cross();
      await p.tapXY(170, 260); await sleep(700); await p.tapXY(120, 420); await pronto('due tappe'); await sleep(900);
      ok((await box(T('draw-bar')))[2] === alta, `la barra cambia altezza: ${alta} e ${(await box(T('draw-bar')))[2]}`); ok(await cross() === mira, `il mirino si è spostato: ${mira} e ${await cross()}`);
      // Tocco sulla linea: la tappa va in mezzo e il percorso non si allunga
      const km = () => p.js('return parseFloat(document.querySelector("[data-planner-stats]").innerText.replace(",","."))'), prima = await km();
      const mezzo = await p.js(`const f=__mlMap.queryRenderedFeatures({layers:['ov-tour-line']}).flatMap(f=>f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates).sort((a,b)=>b.length-a.length)[0], q=__mlMap.project(f[Math.floor(f.length/2)]), r=__mlMap.getContainer().getBoundingClientRect(); return [q.x+r.x,q.y+r.y]`);
      await p.tapXY(...mezzo); await sleep(700); await pronto('tappa in mezzo'); let w = await wps();
      ok(w.length === 3 && /Arrivo|^[A-Z]/.test(w[2].name), `tappe dopo il tocco sulla linea: ${w.map(x => x.name)}`); ok(Math.abs(await km() - prima) <= 0.2, `la tappa in mezzo allunga: ${prima} e ${await km()} km`);
      // Tocco su un numero: chiede, non toglie
      const numero = i => p.js(`const r=[...document.querySelectorAll('.tour-waypoint-marker .rounded-full')][${i}].getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]`);
      await p.tapXY(...await numero(1)); await sleep(600); ok((await wps()).length === 3, 'il tocco ha tolto la tappa'); ok(await visto('[data-picked-stop]'), 'la tappa toccata non si può togliere');
      await p.tapXY(200, 200); await sleep(600); ok((await wps()).length === 3 && !await visto('[data-picked-stop]'), 'il tocco fuori ha messo una tappa');
      // Elenco: la maniglia porta la prima tappa in fondo
      await p.tap('[data-planner-head]'); await p.until('document.querySelectorAll("[data-stop]").length===3', 4000, 'elenco delle tappe'); await sleep(500);
      ok(!await visto('[data-map-side]'), 'pulsanti della mappa sotto il pannello aperto');
      const presa = i => p.js(`const r=document.querySelectorAll('[data-stop-grip]')[${i}].getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]`), ids = w.map(x => x.id), da = await presa(0), a = await presa(2);
      const dito = (type, x, y) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await dito('touchStart', ...da); for (let k = 1; k <= 8; k++) { await dito('touchMove', da[0], da[1] + (a[1] + 6 - da[1]) * k / 8); await sleep(40); } await dito('touchEnd'); await sleep(800);
      w = await wps(); ok(w.map(x => x.id).join() === [ids[1], ids[2], ids[0]].join(), `ordine dopo il trascinamento: ${w.map(x => x.name)}`);
      back(); await sleep(500); ok(!await visto('[data-planner-sheet]') && await visto(T('draw-bar')), 'Indietro non chiude solo il pannello');
      // Svuota il percorso: «Annulla» nel messaggio lo riporta com'era
      await p.tap(T('draw-menu')); await sleep(400); await p.tap('Svuota il percorso'); await sleep(600); ok(!(await wps()).length, 'percorso non svuotato'); await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Annulla').click()`); await sleep(700);
      ok((await wps()).map(x => x.id).join() === w.map(x => x.id).join(), '«Annulla» non riporta le tappe svuotate');
      // Salva: diventa un percorso, e riaprendolo tornano le stesse tappe
      await pronto('percorso riordinato'); await p.tap(T('draw-done')); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda del percorso'); await sleep(900);
      const [t] = await p.js(getTracks); ok(t, 'percorso non salvato'); ok(!(await wps()).length, 'tappe rimaste in sospeso dopo «Salva»');
      await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(800); await p.tap('Punti'); await p.until(`document.querySelector('${T('draw-done')}')`, 5000, 'percorso riaperto'); await sleep(800);
      ok((await wps()).map(x => x.id).join() === w.map(x => x.id).join(), `riaperto con altre tappe: ${(await wps()).map(x => x.name)}`);
      ok(!p.errors.length, p.errors[0]);
      return `barra alta ${Math.round(alta)}, mirino fermo, tappa in mezzo a parità di km (${prima}), ordine cambiato con la maniglia, salvato`;
    } finally { await vuoto(); await p.js(setTracks(tracce)); await p.reload(); }
  },
  /** Disposizione dei pulsanti scelta dal proprietario il 30/12/2026: ognuno al suo posto, mai uno sopra l'altro, dritto e girato */
  async disposizione(p) {
    const controlla = (dove, attesi) => nienteSovrapposti(p, dove, attesi);
    const rete = on => p.js(`Object.defineProperty(navigator,'onLine',{get:()=>${on},configurable:true});dispatchEvent(new Event('${on ? 'online' : 'offline'}'))`);
    const sos = () => p.js('const e=document.querySelector("[data-tour=\\"sos\\"]"),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.y>=0&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(x,y))');
    const base = ['list', 'search', 'view3d', 'filters', 'profile', 'trails', 'layers', 'locate', 'sos', 'zoom', 'scala'];
    try {
      await p.js(setTracks([])); await p.reload(); await go(p, CANAZEI, 13); await p.until(`document.querySelector('[data-tour="weather-chip"]')`, 12000, 'meteo'); await sleep(900);
      const o = await controlla('dritto', [...base, 'weather-chip']), sotto = (a, b) => o[a][1] >= o[b][1] + o[b][3] && Math.abs(o[a][0] - o[b][0]) <= 4, accanto = (a, b) => o[a][0] >= o[b][0] + o[b][2] && Math.abs(o[a][1] - o[b][1]) <= 2;
      ok(accanto('search', 'list') && sotto('profile', 'list'), `Lista, Cerca e Sport: ${o.list} ${o.search} ${o.profile}`); ok(accanto('filters', 'view3d') && sotto('trails', 'filters'), `3D, Filtri e Percorsi: ${o.view3d} ${o.filters} ${o.trails}`);
      ok(sotto('locate', 'layers') && sotto('zoom', 'locate'), 'colonna a destra'); ok(sotto('sos', 'avalanche') && sotto('weather-chip', 'sos') && o.scala[1] >= o['weather-chip'][1] + o['weather-chip'][3] && o.scala[0] < 20, 'valanghe, SOS, meteo e scala nell\'angolo');
      // I due menu si aprono dentro lo schermo
      const menu = async dove => { for (const [k, m] of [['profile', '[data-sport-menu]'], ['trails', '[data-record-start]']]) { await p.tap(`[data-tour="${k}"]`); await sleep(600); const r = await p.js(`const e=document.querySelector('${m}')?.closest('.absolute');if(!e)return null;const r=e.getBoundingClientRect(),q=document.getElementById('root').getBoundingClientRect();return [r.left-q.left,r.top-q.top,q.right-r.right,q.bottom-r.bottom].map(Math.round)`); ok(r && r.every(x => x >= 0), `${dove}: menu ${k} fuori dallo schermo: ${r}`); scatta(dove + '-menu-' + k); await p.tap(`[data-tour="${k}"]`); await sleep(400); } };
      await menu('dritto');
      await p.js(`__mlMap.jumpTo({bearing:40})`); await rete(false); await sleep(900); await controlla('girata senza rete', [...base, 'bussola', 'rete']);
      await rete(true); await p.js(`__mlMap.jumpTo({bearing:0})`); await sleep(500);
      await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true });
      try { await p.js(`__mlMap.jumpTo({bearing:40})`); await sleep(1300); await controlla('orizzontale', [...base, 'bussola']); await menu('orizzontale');
        // Con la scheda di un punto, ridotta e allargata, SOS resta premibile
        const at = await p.js('return [Math.round(innerWidth*.6),Math.round(innerHeight*.5)]');
        await press(p, ...at);
        await p.until('document.querySelector("[data-point-card]")||document.querySelector("[data-tap-choices]")', 5000, 'scheda in orizzontale'); if (await p.js('return !!document.querySelector("[data-tap-choices]")')) { await p.js('document.querySelector("[data-tap-choices] button").click()'); await p.until('document.querySelector("[data-point-card]")', 4000, 'scheda dalla lista'); }
        await sleep(1200); scatta('orizzontale-scheda'); ok(await sos(), 'orizzontale: SOS coperto dalla scheda');
        await p.js('document.querySelector("[title=\\"Espandi dettagli\\"]").click()'); await sleep(900); scatta('orizzontale-allargata'); ok(await sos(), `orizzontale: SOS coperto dalla scheda allargata ${await p.js('const r=document.querySelector("[data-tour=sos]").getBoundingClientRect(),c=document.querySelector("[data-point-card]")?.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return JSON.stringify([r.x,r.y,r.bottom,c&&[c.x,c.right,c.y],t?.tagName,String(t?.className).slice(0,80),innerWidth,innerHeight])')}`);
        await p.js('document.querySelector("[title=\\"Riduci scheda\\"]").click()'); await sleep(500); await p.js('document.querySelector("[data-point-card] [aria-label^=\\"Chiudi\\"],[data-point-card] [title^=\\"Chiudi\\"]").click()'); await sleep(500); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await p.js(`__mlMap.jumpTo({bearing:0})`); await sleep(900); }
      await load(p, 'posti.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(1200); await controlla('traccia', ['list', 'search', 'view3d', 'filters', 'profile', 'trails', 'layers', 'locate', 'sos']);
      await p.tap('[data-tour="trails"]'); await sleep(600); const sotto2 = await p.js('const b=[...document.querySelector("[data-record-start]").closest(".absolute").querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height);return b.filter(e=>{e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !(e.contains(t)||t?.contains(e))}).map(e=>e.innerText||e.title)'); scatta('traccia-menu'); ok(!sotto2.length, `menu Percorsi sotto la scheda della traccia: ${sotto2}`); await p.tap('[data-tour="trails"]'); await sleep(400);
      await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true }); try { await sleep(1300); await controlla('traccia orizzontale', ['trails', 'layers', 'locate', 'sos']); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(900); }
      ok(!p.errors.length, p.errors[0]);
      return `lista ${o.list}, sport ${o.profile}, 3D ${o.view3d}, percorsi ${o.trails}, SOS ${o.sos}, meteo ${o['weather-chip']}`;
    } finally { await rete(true); await p.js(setTracks([])); await p.reload(); }
  },
  /** Con QUALI=0,2 solo le prime due disposizioni. Richieste 62 e 66: pulsanti tolti, spostati e a sinistra; in ogni combinazione niente si copre, SOS si preme e ogni menu si apre ancora */
  async disposizioni(p) {
    const TOP = TOP_IDS, layout = v => setLayout(p, v);
    const girato = async su => { if (su) await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true }); else await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(250); await fermo(p); };
    const premibili = async (dove, ids) => { const male = await p.js(`return ${JSON.stringify(ids)}.filter(k=>{const e=document.querySelector('[data-tour="'+k+'"]');if(!e)return true;const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !e.contains(t)})`); ok(!male.length, `${dove}: non si premono ${male}`); };
    const scheda = async () => {
      await press(p, ...await p.js('return [Math.round(innerWidth*.6),Math.round(innerHeight*.5)]')); await p.until('document.querySelector("[data-point-card]")||document.querySelector("[data-tap-choices]")', 5000, 'scheda del punto');
      if (await p.js('return !!document.querySelector("[data-tap-choices]")')) { await p.js('document.querySelector("[data-tap-choices] button").click()'); await p.until('document.querySelector("[data-point-card]")', 4000, 'scheda dalla lista'); } await fermo(p);
    };
    const chiudi = async () => { await p.js('document.querySelector("[data-point-card] [aria-label^=\\"Chiudi\\"],[data-point-card] [title^=\\"Chiudi\\"]")?.click()'); await p.until('!document.querySelector("[data-point-card]")', 3000, 'scheda chiusa'); };
    const prove = [
      ['tutti', {}, 'right'], ['tutti a sinistra', {}, 'left'],
      ['nessuno', { top: { off: TOP }, side: { off: ['zoom'] }, corner: { off: ['avalanche', 'weather', 'scale'] } }, 'right'],
      ['nessuno a sinistra', { top: { off: TOP }, side: { off: ['zoom'] }, corner: { off: ['avalanche', 'weather', 'scale'] } }, 'left'],
      ['rovesciati a sinistra', { scale: 'across', top: { order: [...TOP].reverse(), off: [] }, side: { order: ['zoom', 'locate', 'layers'], off: [] } }, 'left'],
      ['senza 3D e Sport', { top: { off: ['view3d', 'sport'] }, corner: { off: ['scale'] } }, 'right'],
      ['scala sotto Mappe', { scale: 'across' }, 'right'], ['scala accanto al meteo', { scale: 'beside' }, 'right'],
    ];
    const scelte = prove.slice(...(process.env.QUALI ?? '0,99').split(',').map(Number));
    try {
      for (const [nome, scelta, hand] of scelte) {
        await p.js(setTracks([])); await layout({ ...scelta, hand }); await p.reload(); await go(p, CANAZEI, 13); await fermo(p);
        const tolti = scelta.top?.off ?? [], angolo = scelta.corner?.off ?? [], visti = TOP.filter(x => !tolti.includes(x)).map(x => TOUR[x] ?? x), fissi = ['list', 'layers', 'locate', 'sos'];
        if (!angolo.includes('weather')) await p.until(`document.querySelector('[data-tour="weather-chip"]')`, 12000, 'meteo');
        const base = [...fissi, ...visti, ...(scelta.side?.off.length ? [] : ['zoom']), ...(angolo.includes('scale') ? [] : ['scala'])];
        const o = await nienteSovrapposti(p, `${nome}, dritto`, base), via = [...tolti.map(x => TOUR[x] ?? x), ...(scelta.side?.off.length ? ['zoom'] : []), ...angolo.map(x => ({ weather: 'weather-chip', scale: 'scala' })[x])].filter(x => o[x]);
        ok(!via.length, `${nome}: tolti ma visibili ${via}`); const w = await p.js('return innerWidth');
        ok((o.layers[0] < w / 2) === (hand === 'left') && (o.sos[0] > w / 2) === (hand === 'left'), `${nome}: lato sbagliato, Mappe ${o.layers} SOS ${o.sos}`);
        await p.js(`__mlMap.jumpTo({bearing:40})`); await fintaRete(p, false); await p.until(`document.querySelector('[data-offline-tag]')`, 4000, 'targhetta senza rete'); await fermo(p); await nienteSovrapposti(p, `${nome}, girata senza rete`, [...base, 'bussola', 'rete']);
        await fintaRete(p, true); await fermo(p);
        await scheda(); await nienteSovrapposti(p, `${nome}, scheda`, [...fissi, 'scheda']); await premibili(`${nome}, scheda`, fissi); await chiudi();
        await girato(true);
        try {
          await nienteSovrapposti(p, `${nome}, orizzontale`, [...base, 'bussola']); await scheda(); await nienteSovrapposti(p, `${nome}, orizzontale con scheda`, [...fissi, 'scheda']); await premibili(`${nome}, orizzontale con scheda`, fissi);
          await p.js('document.querySelector("[title=\\"Espandi dettagli\\"]").click()'); await fermo(p); await premibili(`${nome}, orizzontale con scheda allargata`, ['layers', 'locate', 'sos']); /* aperta sta sopra la barra in alto, da sempre */ await chiudi();
        } finally { await girato(false); await p.js(`__mlMap.jumpTo({bearing:0})`); }
        await load(p, 'lato.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await fermo(p); await nienteSovrapposti(p, `${nome}, traccia`, fissi); await premibili(`${nome}, traccia`, fissi);
        await girato(true); try { await nienteSovrapposti(p, `${nome}, traccia orizzontale`, ['layers', 'locate', 'sos']); await premibili(`${nome}, traccia orizzontale`, ['layers', 'locate', 'sos']); } finally { await girato(false); }
        await p.js(setTracks([])); await p.reload(); await go(p, CANAZEI, 13); await fermo(p);
        // Pianificatore: Cerca c'è sempre, la barra non copre le due colonne
        if (tolti.includes('trails')) { await p.tap('[data-tour="list"]'); await p.until(`document.querySelector('[data-removed="trails"]')`, 4000, 'Percorsi nella Lista'); await fermo(p); await p.tap('[data-removed="trails"]'); } else await p.tap('[data-tour="trails"]');
        await p.until(`document.querySelector('[data-record-start]')`, 4000, 'menu Percorsi'); await fermo(p); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('[data-tour="draw-bar"]')`, 4000, 'pianificatore'); await fermo(p);
        await nienteSovrapposti(p, `${nome}, pianificatore`, ['search', 'layers', 'locate']); await premibili(`${nome}, pianificatore`, ['search', 'layers', 'locate']);
        await girato(true); try { await nienteSovrapposti(p, `${nome}, pianificatore orizzontale`, ['search', 'layers', 'locate']); await premibili(`${nome}, pianificatore orizzontale`, ['search', 'layers', 'locate']); } finally { await girato(false); }
      }
      ok(!p.errors.length, p.errors[0]); return `${scelte.map(x => x[0]).join(', ')}: ognuna in 9 situazioni: niente coperto`;
    } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await fintaRete(p, true); await layout(undefined); await p.js(setTracks([])); await p.js(db(`await q(st('readwrite').delete('tour_waypoints_v1'))`)); await p.reload(); }
  },
  /** Animazioni di menu e pagine: aprire e chiudere non fa saltare né tornare indietro nulla */
  async animazioni(p) {
    const guai = [], apri = async (nome, sel, pronto, chiudi = () => back()) => {
      guai.push(...await movimento(p, `apre ${nome}`, () => p.tap(sel))); await p.until(pronto, 6000, nome); guai.push(...await movimento(p, `chiude ${nome}`, chiudi));
    };
    await p.reload(); await go(p, CANAZEI, 13); await p.until(`document.querySelector('[data-tour="weather-chip"]')&&document.querySelector('[data-tour="avalanche"]')`, 15000, 'meteo e valanghe');
    await apri('Mappe', '[data-tour="layers"]', `document.querySelector('[data-maps-sheet]')`);
    await apri('Percorsi', '[data-tour="trails"]', `document.querySelector('[data-record-start]')`);
    await apri('Sport', '[data-tour="profile"]', `document.querySelector('[data-sport-menu]')`);
    await apri('Meteo', '[data-tour="weather-chip"]', `document.querySelector('[data-weather-page]')`);
    await apri('bollettino', '[data-tour="avalanche"]', `document.querySelector('[data-danger].h-8')||document.body.innerText.includes('Bollettino')`);
    await apri('SOS', '[data-tour="sos"]', `document.querySelector('[role="dialog"]')`);
    await apri('Lista', '[data-tour="list"]', `document.querySelector('[data-tour="settings"]')`, () => p.tap('[data-tour="list"]'));
    await p.tap('[data-tour="trails"]'); await p.until(`document.querySelector('[data-record-start]')`, 4000, 'menu Percorsi');
    guai.push(...await movimento(p, 'apre pianificatore', () => p.tap('Pianifica sulla mappa'))); await p.until(`document.querySelector('[data-tour="draw-bar"]')`, 4000, 'pianificatore'); guai.push(...await movimento(p, 'chiude pianificatore', () => back()));
    ok(!guai.length, guai.join('; ')); ok(!p.errors.length, p.errors[0]); return 'otto schermate aperte e chiuse: nessun salto, nessun avanti e indietro';
  },
  /** Animazioni delle schede in basso, con i pulsanti che le salgono sopra (difetti 240 e 241) */
  async 'animazioni-schede'(p) {
    const guai = [], prova = async (nome, fai, ms) => guai.push(...await movimento(p, nome, fai, ms)), maniglia = async () => p.tapXY(...await p.js('const r=document.querySelector("[data-track-sheet] .sheet-grip").getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+10)]'));
    try {
      await p.js(setTracks([])); await p.reload(); await go(p, CANAZEI, 13); await p.until(`document.querySelector('[data-tour="weather-chip"]')&&document.querySelector('[data-tour="avalanche"]')`, 15000, 'meteo e valanghe');
      await prova('apre punto', async () => press(p, ...await p.js('return [Math.round(innerWidth*.6),Math.round(innerHeight*.4)]')), 1500);
      if (await p.js('return !!document.querySelector("[data-tap-choices]")')) await prova('sceglie punto', () => p.js('document.querySelector("[data-tap-choices] button").click()'), 1500);
      await p.until('document.querySelector("[data-point-card]")', 5000, 'scheda del punto');
      await prova('allarga punto', () => p.js('document.querySelector("[title=\\"Espandi dettagli\\"]").click()')); await prova('chiude punto', () => p.js('document.querySelector("[data-point-card] [aria-label^=\\"Chiudi\\"],[data-point-card] [title^=\\"Chiudi\\"]").click()'));
      await prova('carica traccia', () => load(p, 'moto.gpx', gpx(300)), 2500); await prova('allarga traccia', maniglia); await prova('chiude traccia allargata', () => p.tap('[aria-label="Chiudi traccia"]'));
      const sopra = await p.js(db(`const t=(await q(st('readonly').get('active_gpx_tracks_v1'))).value.at(-1).points;for(const a of t){const q=__mlMap.project([a.lng,a.lat]);if(q.x>70&&q.x<innerWidth-70&&q.y>180&&q.y<innerHeight-330){const r=__mlMap.getContainer().getBoundingClientRect();return [Math.round(q.x+r.x),Math.round(q.y+r.y)]}}return null`)); ok(sopra, 'la traccia non passa in un punto libero');
      await prova('riapre traccia dalla linea', () => press(p, ...sopra), 1200); await p.until(`document.querySelector('[data-track-sheet]').checkVisibility({visibilityProperty:true})`, 3000, 'scheda della traccia'); await prova('chiude traccia', () => p.tap('[aria-label="Chiudi traccia"]'));
      // Ridotta al nome e poi chiusa: scende e basta (difetto 252)
      await press(p, ...sopra); await p.until(`document.querySelector('[data-track-sheet]').checkVisibility({visibilityProperty:true})`, 3000, 'scheda della traccia'); await fermo(p);
      { const [x, y] = await p.js('const r=document.querySelector("[data-track-sheet] .sheet-grip").getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+10)]'), dito = (type, dy) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] }); await dito('touchStart', 0); for (const dy of [30, 70, 110, 150]) { await dito('touchMove', dy); await sleep(40); } await dito('touchEnd'); await fermo(p); }
      ok(await p.js(`return document.querySelector('[data-track-sheet]').dataset.trackSheet==='low'`), 'la scheda non si riduce al nome'); await prova('chiude traccia ridotta al nome', () => p.tap('[aria-label="Chiudi traccia"]'));
      ok(!guai.length, guai.join('; ')); ok(!p.errors.length, p.errors[0]); return 'scheda del punto e della traccia aperte, allargate e chiuse: pulsanti e schede scivolano senza salti';
    } finally { await p.js(setTracks([])); await p.reload(); }
  },
  /** «Sistema» come la home del telefono (31/12/2026): si toglie e si sposta sulla schermata vera; mappa, scheda della traccia, uscita registrata */
  async sistema(p) {
    const TOP = TOP_IDS, layout = v => setLayout(p, v), salvato = () => p.js(`return JSON.parse(localStorage.getItem('${IMPOSTAZIONI}')).layout`);
    try {
      // Mappa da sistemare, col dito, sugli elementi veri: togliere, rimettere, scambiare, posto non buono, cambio di lato
      const { apri, pos, tocca, tolta, trascina, coperti } = gesti(p);
      await layout(undefined); await p.reload(); await go(p, CANAZEI, 13); await apri('map'); await coperti('mappa');
      { const v = await p.js(`return Object.entries({search:'[data-tour="search"]',trails:'[data-tour="trails"]',sos:'[data-tour="sos"]',zoom:'[data-zoom]',scale:'[aria-label^="Scala:"]'}).filter(([id,q])=>{const a=document.querySelector('[data-arranger] [data-arrange="'+id+'"]').getBoundingClientRect(),b=document.querySelector(q).getBoundingClientRect();return Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2)>3}).map(x=>x[0])`); ok(!v.length, `zona da toccare spostata rispetto al pulsante: ${v}`); } ok(!await p.js('return !!document.querySelector("[data-arranger-reset]")'), '«Rimetti come prima» senza scelte'); scatta('sistema-mappa');
      await tocca('view3d'); ok(await tolta('view3d') && (await salvato()).top.off.join() === 'view3d', '3D non tolto'); await tocca('scale'); await coperti('mappa con due tolti'); scatta('sistema-tolti'); await tocca('view3d'); ok(!(await salvato()).top.off.length, '3D non rimesso');
      const [cerca, percorsi] = [await pos('search'), await pos('trails')]; await trascina('trails', cerca, 'sistema-trascina'); ok((await salvato()).top.order.join() === 'trails,sport,view3d,filters,search', `scambio: ${(await salvato()).top.order}`);
      ok((await pos('trails')).join() === cerca.join() && (await pos('search')).join() === percorsi.join(), 'i pulsanti veri non si sono scambiati');
      const prima = JSON.stringify(await salvato()); await trascina('sport', await p.js('return [innerWidth/2,innerHeight*.3]')); ok(JSON.stringify(await salvato()) === prima, 'lasciato in mezzo alla mappa cambia qualcosa'); await tocca('sos'); await tocca('layers'); ok(JSON.stringify(await salvato()) === prima, 'SOS o Mappe si tolgono');
      // Scala: accanto al meteo, dall'altra parte, e da lì di nuovo nell'angolo
      const posto = async (id, chiave) => { const da = await pos(id); await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: da[0], y: da[1] }] }); for (const n of [10, 20, 30]) await p.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: da[0], y: da[1] - n }] }); await sleep(120); const v = await p.js(`const r=document.querySelector('[data-arrange-spot="${chiave}"]')?.getBoundingClientRect();return r?[r.x+r.width/2,r.y+r.height/2].map(Math.round):null`); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300); ok(v, `posto ${chiave} non mostrato, da ${da}`); return v; };
      for (const x of ['beside', 'across', 'under']) { const la = await posto('scale', x); await trascina('scale', la, 'sistema-scala-' + x); ok((await salvato()).scale === x, `scala non va in ${x}: ${(await salvato()).scale}`); const ora = await pos('scale'); ok(Math.hypot(ora[0] - la[0], ora[1] - la[1]) < 14, `scala in ${x}: mostrata a ${la}, finita a ${ora}`); await coperti(`scala ${x}`); }
      ok(!await p.js(`return !!document.querySelector('main:not([inert])')`), 'la mappa vera risponde mentre si sistema');
      await tocca('avalanche'); ok(await tolta('avalanche'), 'Valanghe non tolto'); await tocca('avalanche');
      await tocca('filters'); await trascina('filters', await pos('sport')); ok((await salvato()).top.order[1] === 'filters' && !(await salvato()).top.off.length, `da tolto al posto di Sport: ${(await salvato()).top.order}`);
      await trascina('locate', await pos('layers')); ok((await salvato()).side.order.join() === 'locate,layers,zoom', `colonna: ${(await salvato()).side.order}`); await trascina('layers', await pos('sos')); ok((await salvato()).hand === 'left', 'Mappe su SOS non cambia lato'); await trascina('sos', await pos('locate')); ok((await salvato()).hand === 'right', 'SOS su Posizione non cambia lato'); await coperti('mappa scambiata');
      await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true }); try { await sleep(900); await coperti('mappa orizzontale'); scatta('sistema-orizzontale'); await tocca('view3d'); ok(await tolta('view3d'), 'girato: 3D non tolto'); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(700); }
      await p.tap('[data-arranger-reset]'); await sleep(400); { const l = await salvato(); ok(l.top.order.join() === TOP.join() && !l.top.off.length && !l.corner.off.length && l.side.order[0] === 'layers', '«Rimetti come prima» non rimette tutto'); }
      // Senza dito: le frecce portano Cerca in ogni posto, e la tastiera resta su di lei (difetto 242)
      { const visti = []; await p.js(`document.querySelector('[data-arranger] [data-arrange="search"]').focus()`); for (let i = 0; i < 4; i++) { await p.js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`); await sleep(350); visti.push((await salvato()).top.order.indexOf('search')); ok(await p.js(`return document.activeElement?.dataset.arrange==='search'`), 'le frecce perdono il pulsante'); } ok(visti.join() === '1,2,3,4', `Cerca con le frecce: posti ${visti}`); await p.tap('[data-arranger-reset]'); await sleep(350); }
      await tocca('view3d'); await p.tap('[data-arranger-done]'); await p.until(`document.querySelector('[data-arrange-open="map"]')?.innerText.includes('1 tolto')`, 3000, '«Fatto» torna in Aspetto'); await sleep(400);
      ok(await p.js(`return !document.querySelector('.sistema-trema,.sistema-preso')`), 'i pulsanti tremano ancora');
      // Si era partiti dalla Lista: si torna lì (difetto 248)
      ok(await p.js(`return document.querySelector('[data-tour="list"]')?.title==='Passa alla Mappa'`), 'da Aspetto non si torna alla Lista'); await p.reload();
      // Scala sotto Mappe: accanto ai pulsanti si tocca la mappa (difetto 247)
      await layout({ scale: 'across' }); await p.reload(); await go(p, CANAZEI, 13); await sleep(600); ok(await p.js(`const a=document.querySelector('[data-tour="locate"]').getBoundingClientRect(),c=document.querySelector('[data-map-side]').getBoundingClientRect(),e=document.elementFromPoint(a.left-12,a.top+a.height/2);return c.width>a.width+20&&e.tagName==='CANVAS'`), 'accanto a Mappe la mappa non risponde');
      ok(!p.errors.length, p.errors[0]); return 'pulsanti sistemati col dito, dritto e girato; scala in tre posti; «Fatto» torna in Aspetto';
    } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await layout(undefined); await p.reload(); }
  },
  async 'sistema-numeri'(p) {
    const layout = v => setLayout(p, v), salvato = () => p.js(`return JSON.parse(localStorage.getItem('${IMPOSTAZIONI}')).layout`), { apri, pos, tocca, trascina, coperti } = gesti(p);
    try {
      await layout(undefined); await p.reload();
      // Numeri: stessi gesti sulla scheda della traccia e sull'uscita registrata; Indietro vale «Fatto»
      for (const [id, togli, sposta, su, attesi] of [['track', 'time', 'vam', 'distance', 'vam,up,max,min,slope,distance,down,speed'], ['record', 'steps', 'sunset', 'up', 'sunset,down,altitude,moving,vertical,slope,maxSpeed,pressure,up']]) {
        await apri(id); await coperti(id); await tocca(togli); await trascina(sposta, await pos(su), id === 'track' ? 'sistema-numeri-trascina' : undefined); await coperti(id); scatta(`sistema-${id}`);
        // Il segno «−» sta accanto al nome del numero, mai sopra le lettere (difetto 254)
        const sopra = await p.js(`return [...document.querySelectorAll('[data-arranger] [data-number]')].flatMap(c=>{const m=document.querySelector('[data-arrange="'+c.dataset.number+'"] > span'),t=document.createTreeWalker(c,NodeFilter.SHOW_TEXT).nextNode();if(!m||!t)return [];const r=document.createRange();r.selectNodeContents(t);const a=r.getBoundingClientRect(),q=m.getBoundingClientRect();return Math.min(a.right,q.right)-Math.max(a.left,q.left)>3&&Math.min(a.bottom,q.bottom)-Math.max(a.top,q.top)>3?[t.data]:[]})`); ok(!sopra.length, `${id}: il segno − copre ${sopra}`);
        const l = (await salvato())[id]; ok(l.order.filter(x => !l.off.includes(x)).join() === attesi, `${id}: ${l.order} tolti ${l.off}`);
        await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true }); try { await sleep(700); await coperti(`${id} orizzontale`); scatta(`sistema-${id}-orizzontale`); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(500); }
        back(); await p.until(`document.querySelector('[data-arrange-open="${id}"]')?.innerText.includes('1 tolto')`, 3000, `${id}: Indietro torna in Aspetto`); await p.reload();
      }
      // Riquadro dei tolti che scorre: quello trascinato resta sotto il dito (difetto 250)
      await layout({ record: { off: ['up', 'down', 'altitude', 'moving', 'vertical', 'slope', 'maxSpeed', 'steps', 'pressure'] } }); await p.reload(); await apri('record'); await p.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 260, deviceScaleFactor: 0, mobile: true });
      try {
        await sleep(700); ok(await p.js(`const e=document.querySelector('[data-arranger-panel]');e.scrollTop=9999;return e.scrollTop>20`), 'il riquadro dei tolti non scorre: prova da rifare');
        await sleep(300); const da = await pos('pressure'), dito = (type, x, y) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        await dito('touchStart', ...da); for (const n of [15, 30, 45, 60]) { await dito('touchMove', da[0] - n, da[1] - n); await sleep(40); }
        const q = await p.js(`const r=document.querySelector('[data-arrange-ghost]')?.getBoundingClientRect();return r&&[r.x+r.width/2,r.y+r.height/2]`); scatta('sistema-tolto-in-mano'); await dito('touchEnd'); ok(q && Math.hypot(q[0] - da[0] + 60, q[1] - da[1] + 60) < 5, `il tolto in mano è a ${q}, il dito a ${da.map(v => v - 60)}`);
      } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(500); }
      ok(!p.errors.length, p.errors[0]); return 'numeri della traccia e dell\'uscita sistemati col dito, dritto e girato; Indietro torna in Aspetto';
    } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await layout(undefined); await p.reload(); }
  },
  /** Pulsante del bollettino sulla mappa (31/12/2026): grado della zona al centro, un tocco apre la pagina, fuori zona non c'è */
  async valanghe(p) {
    await go(p, CANAZEI, 13); await p.until(`document.querySelector('[data-tour="avalanche"]')`, 15000, 'pulsante del bollettino'); await fermo(p); scatta('valanghe-pulsante');
    const nome = await p.js(`return document.querySelector('[data-tour="avalanche"]').getAttribute('aria-label')`); ok(/grado [1-5], /.test(nome), `grado: ${nome}`);
    await p.tap('[data-tour="avalanche"]'); await p.until(`document.querySelector('[data-danger]')&&document.body.innerText.includes('Bollettino')`, 5000, 'pagina del bollettino'); await sleep(500); scatta('valanghe-pagina'); back(); await p.until(`document.querySelector('[data-tour="avalanche"]')?.checkVisibility()`, 3000, 'Indietro torna alla mappa');
    await go(p, [44.5, 11.3], 11); await sleep(900); ok(!await p.js(`return !!document.querySelector('[data-tour="avalanche"]')`), 'fuori zona il pulsante resta'); await go(p, CANAZEI, 13);
    ok(!p.errors.length, p.errors[0]); return nome;
  },
  /** Richieste 62 e 66: i menu dei pulsanti tolti si aprono dalla Lista; schermate sistemate col dito da Aspetto, partenza dalla Lista, numeri scelti */
  async configurabile(p) {
    const TOP = TOP_IDS, layout = v => setLayout(p, v), salvato = () => p.js(`return JSON.parse(localStorage.getItem('${IMPOSTAZIONI}')).layout`);
    try {
      // Tutti tolti: dalla Lista si apre ogni menu, dentro lo schermo; Cerca e Filtri sono già lì in alto
      await layout({ top: { off: TOP }, corner: { off: ['weather'] } }); await p.reload(); await go(p, CANAZEI, 13); await sleep(600);
      const daLista = async (id, attesa) => { await p.tap('[data-tour="list"]'); await p.until(`document.querySelector('[data-removed-buttons]')`, 4000, 'pulsanti tolti in cima alla Lista'); await sleep(500); if (id === 'sport') scatta('tolti-in-lista'); await p.tap(`[data-removed="${id}"]`); await p.until(attesa, 6000, `${id} dalla Lista`); await sleep(700); };
      for (const [id, m] of [['sport', '[data-sport-menu]'], ['trails', '[data-record-start]']]) {
        await daLista(id, `document.querySelector('${m}')`); const q = await p.js(`const r=document.querySelector('${m}').closest('.absolute').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight`); ok(q, `menu ${id} fuori dallo schermo`); scatta(`tolto-${id}`);
        back(); await sleep(600); ok(!await p.js(`return !!document.querySelector('[data-tour="${TOUR[id] ?? id}"]')`), `${id}: chiuso il menu il pulsante resta`);
      }
      await daLista('weather', `document.querySelector('[data-weather-page]')`); await p.reload(); await go(p, CANAZEI, 13); await sleep(500);
      await p.tap('[data-tour="list"]'); await sleep(600); ok(await p.js(`return ['search','filters','settings'].every(k=>document.querySelector('[data-tour="'+k+'"]')?.getBoundingClientRect().width)`), 'nella Lista mancano Cerca, Filtri o Impostazioni');
      await onlyHuts(p); await p.tap('[data-tour="list"]'); await sleep(700); ok(await p.js(`return !!document.querySelector('[data-tour="filters"]')`), 'filtro acceso ma pulsante Filtri nascosto sulla mappa'); await clean(p);
      await openSettings(p); await tapRow(p, 'Aspetto'); await sleep(400); await p.tap('Lista'); await sleep(400); ok((await salvato()).start === 'list', 'partenza dalla Lista non salvata');
      // Parte dalla Lista, anche senza rete; la mappa dietro ha la sua misura e «Mappa» funziona
      for (const rete of [true, false]) { await p.reload(rete ? undefined : SENZA_RETE); await sleep(1200); ok(await p.js(`return document.querySelector('[data-tour="list"]').title==='Passa alla Mappa'&&document.querySelectorAll('[data-tour="settings"]').length===1`), `rete ${rete}: non parte dalla Lista`); if (rete) scatta('parte-dalla-lista'); await p.tap('[data-tour="list"]'); await sleep(1500); ok(await p.js(`const c=__mlMap.getCanvas().getBoundingClientRect();return c.width>=innerWidth-2&&c.height>innerHeight*.8`) && await drawn(p) > 0, `rete ${rete}: mappa vuota dopo la Lista`); }
      // Numeri: quelli scelti, nel loro ordine, ridotta e aperta
      await layout({ track: { order: ['down', 'slope', 'distance'], off: ['max', 'vam', 'speed'] } }); await p.reload(); await go(p, CANAZEI, 13); await load(p, 'numeri.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
      const numeri = () => p.js('return [...document.querySelectorAll("[data-number]")].map(e=>e.dataset.number).join()'); ok(await numeri() === 'down,slope,distance,up,time', `scheda ridotta: ${await numeri()}`); scatta('numeri-scelti');
      ok(!p.errors.length, p.errors[0]); return 'menu dei pulsanti tolti aperti dalla Lista; partenza dalla Lista';
    } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await fintaRete(p, true); await layout(undefined); await p.js(setTracks([])); await p.js(db(`await q(st('readwrite').delete('tour_waypoints_v1'))`)); await p.reload(); }
  },
  /** «Proponi un giro»: tre giri dal Pordoi senza rete, visti sulla mappa; quello scelto diventa tappe con gli stessi km */
  async giri(p) {
    const T = k => `[data-tour="${k}"]`, wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[])`)), foto = process.env.FOTO;
    const vuoto = () => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
    try {
      await vuoto(); await p.js(`localStorage.removeItem('proexplorer_loop_form_v1')`); await p.reload(); await go(p, [11.8122, 46.4878], 14); await sleep(800);
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'pianificatore'); await sleep(900);
      await p.tapXY(...await p.js('const q=__mlMap.project([11.8122,46.4878]),r=__mlMap.getContainer().getBoundingClientRect();return [q.x+r.x,q.y+r.y]')); await sleep(900); ok((await wps()).length === 1, 'partenza non messa');
      await p.tap(T('draw-menu')); await sleep(400); await p.tap(T('draw-loop')); await p.until('document.querySelector("[data-loop-form]")', 4000, 'richiesta del giro'); await sleep(500); scatta('giri-richiesta');
      await p.js('document.querySelector("[data-loop-search]").scrollIntoView({block:"center"})'); await sleep(300);
      const ms = await (async () => { await p.tap('[data-loop-search]'); return p.until('document.querySelector("[data-loop-results]")||document.querySelector("[data-loop-why]")', 20000, 'giri proposti'); })();
      const giri = await p.js('return [...document.querySelectorAll("[data-loop]")].map(e=>e.innerText.replace(/\\s+/g," "))'); ok(giri.length === 3, `giri: ${giri.length ? giri : await p.js('return document.querySelector("[data-loop-why]")?.innerText')}`);
      await sleep(1200); scatta('giri-tre'); const linee = await p.js('return ["ov-tour-line","ov-tour-old"].map(l=>__mlMap.queryRenderedFeatures({layers:[l]}).length)'); ok(linee.every(n => n > 0), `giri non disegnati sulla mappa: ${linee}`); await p.tap('[data-loop="2"]'); await sleep(600); ok(await p.js('return document.querySelector("[data-loop=\\"2\\"]").getAttribute("aria-checked")') === 'true', 'secondo giro non scelto');
      const km = parseFloat(giri[1].replace(',', '.')); ok(Math.abs(km - 10) <= 1.6, `chiesti 10 km, il secondo è di ${km}`);
      await p.tap('[data-loop-use]'); await p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')&&!document.querySelector('${T('draw-bar')} .animate-spin')`, 20000, 'giro nel pianificatore'); await sleep(1200); scatta('giri-usato');
      const vista = await p.js('const c=__mlMap.getContainer().getBoundingClientRect(),top=document.querySelector("[data-cross-bar]").getBoundingClientRect().top;const y=__mlMap.queryRenderedFeatures({layers:["ov-tour-line"]}).flatMap(f=>f.geometry.type==="LineString"?f.geometry.coordinates:f.geometry.coordinates.flat()).map(q=>__mlMap.project(q).y+c.y);return {min:Math.min(...y),max:Math.max(...y),top}');
      ok(vista.min > 150 && vista.max < vista.top && vista.max - vista.min > 100, `il giro scelto non sta tra l'avviso e la barra: ${JSON.stringify(vista)}`);
      const poi = await p.js('return parseFloat(document.querySelector("[data-planner-stats]").innerText.replace(",","."))'), w = await wps(); ok(Math.abs(poi - km) <= 0.05, `proposto ${km} km, nel pianificatore ${poi}`);
      const su = x => +x.match(/↑ ?([\d.]+)/)[1].replace('.', ''), sale = su(await p.js('return document.querySelector("[data-planner-stats]").innerText.replace(/\\s+/g," ")')); ok(Math.abs(su(giri[1]) - sale) <= 1, `proposta salita ${su(giri[1])}, nel pianificatore ${sale}`); ok(w.length >= 2, 'nessuna tappa');
      await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Annulla')?.click()`); await sleep(800); ok((await wps()).length === 1, '«Annulla» non riporta la sola partenza');
      // La freccia riporta anche i sentieri da usare (difetto 214)
      const prof = () => p.js(`return localStorage.getItem('proexplorer_tour_profile_v1')`), prima = await prof(), altro = prima === 'alpine' ? 'Escursionismo' : 'Alpinismo';
      await p.tap(T('draw-menu')); await sleep(500); await p.js(`[...document.querySelectorAll('${T('draw-bar')} [role]')].find(b=>b.innerText.trim()==='${altro}').click()`); await sleep(400); ok(await prof() !== prima, 'profilo non cambiato');
      await p.js(`document.querySelector('${T('draw-undo')}').click()`); await sleep(400); ok(await prof() === prima, 'la freccia non riporta i sentieri da usare');
      // Il giro non salvato si ritrova chiuso ad anello anche se l'app viene chiusa
      await p.tap(T('draw-undo')); await sleep(900); ok((await wps()).length === w.length, 'la freccia non riporta il giro'); await p.reload(); await p.until('/Anello da/.test(document.body.innerText)', 8000, 'anello dopo il riavvio');
      ok(!p.errors.length, p.errors[0]);
      return `${giri.join(' | ')}; in ${ms} ms, ${w.length} tappe, stessi km (${poi})`;
    } finally { await vuoto(); await p.js(`localStorage.removeItem('proexplorer_loop_form_v1')`); await p.reload(); }
  },
  /** Giro di tre giorni con quota massima, chiesto e usato senza rete: notti in rifugi diversi, stessi numeri nel pianificatore, notti che si tolgono, limite rispettato nel percorso salvato */
  async trekking(p) {
    const T = k => `[data-tour="${k}"]`, FORM = 'proexplorer_loop_form_v1', MAX = 2600;
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[])`)), vuoto = () => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}));await q(st('readwrite').put({key:'tour_loop_v1',value:false,updatedAt:Date.now()}))`));
    const testo = k => p.js(`return document.querySelector('${k}')?.innerText.replace(/\\s+/g,' ')||''`), pronto = m => p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')&&!document.querySelector('${T('draw-bar')} .animate-spin')`, 30000, m);
    const scheda = n => p.js(`[...document.querySelectorAll('[data-planner-sheet] [role="tablist"] button')].find(b=>b.innerText.startsWith('${n}')).click()`), giorni = () => p.js('return document.querySelectorAll("[data-trip-day]").length');
    const prima = await p.js(`return localStorage.getItem('${FORM}')`), tracce = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
    try {
      await p.js(setTracks([])); await vuoto(); await p.js(`localStorage.setItem('${FORM}','{"maxEle":${MAX}}')`); await p.reload(SENZA_RETE); await go(p, [11.8122, 46.4878], 13); await sleep(800);
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'pianificatore'); await sleep(900);
      await p.tapXY(...await p.js('const q=__mlMap.project([11.8122,46.4878]),r=__mlMap.getContainer().getBoundingClientRect();return [q.x+r.x,q.y+r.y]')); await sleep(900); ok((await wps()).length === 1, 'partenza non messa');
      await p.tap(T('draw-menu')); await sleep(400); await p.tap(T('draw-loop')); await p.until('document.querySelector("[data-loop-form]")', 4000, 'richiesta del giro'); await sleep(500);
      ok(!await p.js('return !!document.querySelector("[data-loop-sleep]")'), 'si chiede dove dormire anche per un giorno solo');
      await p.tap('[data-loop-days] button:nth-child(3)'); await sleep(300); ok(await p.js('return !!document.querySelector("[data-loop-sleep]")'), 'con tre giorni manca «Dove si dorme»');
      ok(await testo('[data-loop-sleep]') === 'Rifugi Bivacchi', `scelte per dormire: ${await testo('[data-loop-sleep]')}`);
      // Si accendono insieme, e uno resta sempre acceso
      const accesi = () => p.js(`return [...document.querySelectorAll('[data-loop-sleep] [aria-checked="true"]')].map(e=>e.innerText).join()`), dorme = async k => { await p.tap(`[data-loop-sleep] button:nth-child(${k})`); await sleep(200); return accesi(); };
      const passi = [await dorme(2), await dorme(1), await dorme(2), await dorme(1)]; ok(passi.join('|') === 'Rifugi,Bivacchi|Bivacchi|Bivacchi|Rifugi,Bivacchi', `rifugi e bivacchi: ${passi.join('|')}`); scatta('trekking-richiesta');
      ok(!await p.js('return !!document.querySelector("[data-loop-ele]")'), 'le scelte rare sono già aperte'); await p.tap('Altre scelte'); await sleep(400); await p.js('document.querySelector("[data-loop-ele]").scrollIntoView({block:"center"})'); await sleep(300); await p.tap('[data-loop-ele] button'); await sleep(300); ok(/2600 m/.test(await testo('[data-loop-form]')) && await testo('[data-loop-extra]') === '1', 'quota massima non mostrata'); scatta('trekking-quota');
      await p.tap('[data-loop-search]'); const ms = await p.until('document.querySelector("[data-loop-results]")||document.querySelector("[data-loop-why]")', 40000, 'giri proposti');
      const giri = await p.js('return [...document.querySelectorAll("[data-loop]")].map(e=>({giorni:e.querySelectorAll("[data-loop-day]").length,notti:[...e.querySelectorAll("[data-loop-day] .truncate")].map(x=>x.innerText),testo:e.innerText.replace(/\\s+/g," ")}))');
      ok(giri.length > 0, `nessun giro: ${await testo('[data-loop-why]')}`); for (const g of giri) ok(g.giorni === 3 && g.notti.length === 2 && g.notti[0] !== g.notti[1], `giro senza tre giorni o due notti diverse: ${JSON.stringify(g)}`);
      ok(/chiama i rifugi.*bivacchi non si prenotano/.test(await testo('[data-loop-beds]')), 'manca l\'avviso su rifugi e bivacchi'); await sleep(1200); scatta('trekking-giri');
      await p.tap('[data-loop-use]'); await pronto('giro nel pianificatore'); await sleep(1200); scatta('trekking-usato');
      const w = await wps(), notti = w.filter(x => x.night); ok(notti.map(x => x.name).join() === giri[0].notti.join(), `notti nel pianificatore: ${notti.map(x => x.name)}; proposte: ${giri[0].notti}`);
      const num = t => ({ km: parseFloat(t.replace(',', '.')), sale: +t.match(/↑ ?([\d.]+)/)[1].replace('.', '') }), a = num(giri[0].testo), b = num(await testo('[data-planner-stats]')); ok(Math.abs(a.km - b.km) <= 0.1 && Math.abs(a.sale - b.sale) <= 5, `proposto ${JSON.stringify(a)}, nel pianificatore ${JSON.stringify(b)}`);
      await p.tap('[data-planner-head]'); await sleep(500); await scheda('Dettagli'); await p.until('document.querySelector("[data-trip-day=\\"3\\"]")', 8000, 'terzo giorno'); await sleep(500); scatta('trekking-dettagli');
      const perGiorno = await p.js('return [...document.querySelectorAll("[data-trip-day]")].map(e=>e.innerText.replace(/\\s+/g," "))'), detti = giri[0].testo.match(/Giorno \d · ([\d,]+) km/g).map(x => x.match(/([\d,]+) km/)[1]); perGiorno.forEach((t, i) => ok(t.includes(`${detti[i]} km`), `giorno ${i + 1}: proposti ${detti[i]} km, nei Dettagli «${t}»`));
      // Tolta la prima notte ne restano due di giorni, e il percorso non si rifà; la freccia la riporta
      await p.tap('[data-night="1"] [data-night-off]'); await sleep(500); ok(await giorni() === 2, `tolta una notte: ${await giorni()} giorni`); ok(!await p.js(`return !!document.querySelector('${T('draw-bar')} .animate-spin')`), 'togliere una notte ricalcola il percorso');
      await scheda('Tappe'); await sleep(400); await p.js(`const e=[...document.querySelectorAll('[data-stop-night]')].find(x=>x.getAttribute('aria-pressed')==='false'&&(x.closest('li')||x.parentElement.parentElement).innerText.includes(${JSON.stringify(notti[0].name)}));e.click()`); await sleep(500); ok((await wps()).filter(x => x.night).length === 2, 'notte non rimessa dall\'elenco'); scatta('trekking-tappe');
      await p.tap(T('draw-done')); await p.until(`document.querySelector('[data-track-stats]')`, 10000, 'scheda del percorso'); await sleep(900); const [t] = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
      ok(t?.plan?.stops?.filter(x => x.night).length === 2, 'notti perse nel percorso salvato'); const top = Math.max(...t.points.map(x=>x.ele).filter(Number.isFinite)); ok(top <= MAX, `quota massima ${MAX} m, il percorso arriva a ${Math.round(top)}`); ok(t.points.length / b.km > 25, `pochi punti: ${t.points.length} su ${b.km} km`);
      await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await p.until('/Arrivo, giorno 3/.test(document.querySelector("[data-track-facts]")?.innerText||"")', 10000, 'tre arrivi nel percorso salvato'); await sleep(500); scatta('trekking-salvato');
      ok(!p.errors.length, p.errors[0]);
      return `${giri.map(g => g.testo).join(' | ')}; in ${ms} ms; punto più alto ${Math.round(top)} m, ${t.points.length} punti`;
    } finally { await vuoto(); await p.js(prima === null ? `localStorage.removeItem('${FORM}')` : `localStorage.setItem('${FORM}',${JSON.stringify(prima)})`); await p.js(setTracks(tracce)); await p.reload(); }
  },
  /** «Dettagli» del pianificatore: acqua e rifugi con l'ora, notte in un rifugio trovato lungo il percorso, meteo, fondo; la notte resta dopo «Salva» */
  async giornata(p) {
    const T = k => `[data-tour="${k}"]`;
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[])`)), metti = w => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:${JSON.stringify(w)},updatedAt:Date.now()}));await q(st('readwrite').put({key:'tour_loop_v1',value:false,updatedAt:Date.now()}))`));
    const tracce = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`)), testo = k => p.js(`return document.querySelector('${k}')?.innerText.replace(/\\s+/g,' ')||''`);
    const pronto = m => p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')&&!document.querySelector('${T('draw-bar')} .animate-spin')`, 20000, m);
    const scheda = n => p.js(`[...document.querySelectorAll('[data-planner-sheet] [role="tablist"] button')].find(b=>b.innerText.startsWith('${n}')).click()`);
    try {
      await p.js(setTracks([])); await p.js(`localStorage.removeItem('proexplorer_profile_colors_v1')`);
      await metti([{ id: 'g1', name: 'Partenza', lat: 46.4878, lng: 11.8122, altitude: null }, { id: 'g2', name: 'Arrivo', lat: 46.4590, lng: 11.8625, altitude: null }]);
      await p.reload(); await go(p, [11.835, 46.475], 13); await p.until(`document.querySelector('${T('tour-header')} button')`, 8000, 'percorso in sospeso'); await sleep(1500); await p.tap(`${T('tour-header')} button.flex-1`); await sleep(900); scatta('giornata-apri'); await p.until(`document.querySelector('${T('draw-done')}')`, 5000, 'pianificatore'); await pronto('percorso');
      const km = await testo('[data-planner-stats]');
      await p.tap('[data-planner-head]'); await sleep(500); await scheda('Profilo'); await p.until('document.querySelector("[data-planner-sheet] [data-profile-place]")', 6000, 'punti sul profilo'); await sleep(400); scatta('giornata-profilo');
      // Stessi comandi della scheda traccia (31/12/2026): il confronto lascia due punti sulla mappa e si spegne
      ok(await PULSANTINI(p) === 'track-places track-compare profile-colors', `pulsantini del profilo: ${await PULSANTINI(p)}`);
      const dueSegni = () => p.js(`return{riga:!!document.querySelector('[data-profile-span]'),mappa:new Set(__mlMap.queryRenderedFeatures({layers:['ov-highlight-point']}).map(f=>JSON.stringify(f.properties))).size,punti:document.querySelectorAll('[data-planner-sheet] [data-profile-place]').length}`);
      await p.tap('[data-tour="track-compare"]'); await sleep(600); let conf = await dueSegni(); ok(conf.riga && conf.mappa === 2, `confronto nel pianificatore: ${JSON.stringify(conf)}`); scatta('giornata-confronto');
      await p.tap('[data-tour="track-compare"]'); await p.tap('[data-tour="track-places"]'); await sleep(500); conf = await dueSegni(); ok(!conf.riga && !conf.mappa && !conf.punti, `spento resta qualcosa: ${JSON.stringify(conf)}`); await p.tap('[data-tour="track-places"]'); await sleep(300);
      const colori = () => p.js(`return [...new Set([...document.querySelectorAll('[data-planner-sheet] [data-profile] svg path[stroke]')].map(e=>e.getAttribute('stroke')).filter(c=>c.startsWith('#')))].join()`), pend = await colori();
      await p.js(`const b=()=>document.querySelector('[data-tour="profile-colors"]');if(/terreno/.test(b().getAttribute('aria-label')))b().click()`); await sleep(300); await p.js(`document.querySelector('[data-tour="profile-colors"]').click()`); await sleep(400); ok(await p.js('return !!document.querySelector("[data-floor-legend]")') && await colori() !== pend, 'il profilo non cambia colori per terreno'); scatta('giornata-fondo');
      await scheda('Dettagli'); await p.until('document.querySelector("[data-planner-details] [data-sleep]")', 8000, 'rifugi lungo il percorso'); await sleep(500); scatta('giornata-uno');
      ok(/Arrivo circa alle \d\d:\d\d/.test(await testo('[data-trip-day="1"]')), `arrivo: ${await testo('[data-trip-day="1"]')}`); ok(/%/.test(await testo('[data-floor]')), 'terreno assente');
      await p.until('document.querySelectorAll("[data-planner-weather] [data-weather-day] button, [data-planner-weather] .grid button").length===3', 20000, 'meteo in tre punti');
      const hut = await p.js('return document.querySelector("[data-sleep]").dataset.sleep'); await p.js('const b=document.querySelector("[data-sleep]");b.scrollIntoView({block:"center"})'); await sleep(300); scatta('giornata-acqua');
      // Difetto 232: finché il percorso si ricalcola i Dettagli sono quelli di prima, e un secondo «Dormi qui» finiva nel tratto sbagliato
      const fermi = await p.js('const b=document.querySelector("[data-sleep]");b.click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const q=b.getBoundingClientRect();return {vecchi:!!document.querySelector("[data-planner-old]"),toccabile:b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))}'); ok(fermi.vecchi && !fermi.toccabile, `Dettagli toccabili durante il ricalcolo: ${JSON.stringify(fermi)}`);
      await p.until('document.querySelector("[data-trip-day=\\"2\\"]")', 15000, 'due giorni'); await pronto('percorso con la notte'); let w = await wps(); ok(w.length === 3 && w[1].name === hut && w[1].night, `tappe: ${w.map(x => x.name + (x.night ? ' notte' : ''))}`);
      await p.until('document.querySelectorAll("[data-planner-weather] [data-weather-day]").length===2', 20000, 'meteo dei due giorni'); await p.js('document.querySelector("[data-planner-scroll]").scrollTop=0'); await sleep(500); scatta('giornata-due'); const due = await testo('[data-trip-day="2"]');
      await scheda('Tappe'); await sleep(500); scatta('giornata-tappe'); ok(await p.js('return document.querySelectorAll("[data-day-start]").length') === 2, 'l\'elenco non divide i giorni'); ok(await p.js('return document.querySelector("[data-stop-night]")?.getAttribute("aria-pressed")') === 'true', 'luna spenta nell\'elenco');
      // La notte si toglie e si rimette dall'elenco, senza rifare il percorso
      await p.tap('[data-stop-night]'); await sleep(500); ok(!(await wps()).some(x => x.night), 'notte non tolta'); ok(!await p.js(`return !!document.querySelector('${T('draw-bar')} .animate-spin')`), 'togliere la notte ricalcola il percorso'); await p.tap('[data-stop-night]'); await sleep(500); ok((await wps())[1].night, 'notte non rimessa');
      await p.tap(T('draw-done')); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda del percorso'); await sleep(900); const [t] = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`)); ok(t?.plan?.marks?.length === 3 && t.plan.stops[1].night, 'notte persa nel percorso salvato');
      await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(900); scatta('giornata-salvata');
      await p.until('/Arrivo, giorno 2/.test(document.querySelector("[data-track-facts]")?.innerText||"")', 8000, 'due arrivi nel percorso salvato');
      ok(!p.errors.length, p.errors[0]);
      // Senza rete: ore, rifugi, notte e fondo ci sono, il meteo dice che serve la rete
      await p.js(setTracks([])); await metti(w); await p.reload(SENZA_RETE); await go(p, [11.835, 46.475], 13); await p.until(`document.querySelector('${T('tour-header')} button')`, 8000, 'percorso in sospeso senza rete'); await sleep(1500); await p.tap(`${T('tour-header')} button.flex-1`); await p.until(`document.querySelector('${T('draw-done')}')`, 5000, 'pianificatore senza rete'); await pronto('percorso senza rete');
      await p.tap('[data-planner-head]'); await sleep(500); await scheda('Dettagli'); await p.until('document.querySelector("[data-planner-details] [data-sleep]")', 8000, 'rifugi senza rete'); await sleep(500); scatta('giornata-senza-rete');
      const solo = await testo('[data-planner-details]'); ok(/Due giorni/.test(solo) && /rete/i.test(await testo('[data-planner-weather]')) && /%/.test(await testo('[data-floor]')), `senza rete: ${solo.slice(0, 300)}`);
      return `${km}; notte a ${hut}; ${due}`;
    } finally { await metti([]); await p.js(`localStorage.removeItem('proexplorer_profile_colors_v1')`); await p.js(setTracks(tracce)); await p.reload(); }
  },
  /** Difetto 217: «Solo i miei preferiti» senza tipi scelti svuotava la mappa */
  async preferiti(p) {
    const F = 'mountpro_startup_filters_v1', V = 'mountpro_favorites', prima = await p.js(`return [localStorage.getItem('${F}'),localStorage.getItem('${V}')]`), base = JSON.parse(prima[0] || '{}');
    const con = async tipi => {
      await p.js(`localStorage.setItem('${V}','["osm-95420781","osm-26863949"]');localStorage.setItem('${F}',${JSON.stringify(JSON.stringify({ ...base, selectedTypes: tipi, selectedExposures: [], showFavoritesOnly: true, homeMaxKm: null }))})`);
      await p.reload(); await sleep(1500); await p.tap('[data-tour="filters"]'); await p.until(`document.querySelector('[data-show-points]')`, 8000, 'menu Filtri'); await sleep(500); return p.js(SHOWN);
    };
    try {
      const nessuno = await con([]), rifugi = await con(['Rifugio']);
      ok(nessuno === 2 && rifugi === 1, `un rifugio e un belvedere preferiti: ${nessuno} senza tipi, ${rifugi} con Rifugio`);
      return `${nessuno} preferiti su 2 sulla mappa`;
    } finally { await p.js(`const [f,v]=${JSON.stringify(prima)};f===null?localStorage.removeItem('${F}'):localStorage.setItem('${F}',f);v===null?localStorage.removeItem('${V}'):localStorage.setItem('${V}',v)`); await p.reload(); }
  },
  /** Finestre che si riducono e si riaprono, tocco tra Cerca e 3D, info tenendo premuto nel pianificatore (richieste 54, 55, 57) */
  async finestre(p) {
    const T = k => `[data-tour="${k}"]`;
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[])`)), metti = w => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:${JSON.stringify(w)},updatedAt:Date.now()}));await q(st('readwrite').put({key:'tour_loop_v1',value:false,updatedAt:Date.now()}))`));
    const dito = (type, x, y) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const trascina = async (x, y0, y1) => { await dito('touchStart', x, y0); for (let k = 1; k <= 8; k++) { await dito('touchMove', x, y0 + (y1 - y0) * k / 8); await sleep(25); } await dito('touchEnd'); await sleep(450); };
    const tieni = async (x, y) => { await dito('touchStart', x, y); await sleep(750); await dito('touchEnd'); await sleep(700); };
    const box = () => p.js(`const r=document.querySelector('${T('draw-bar')}').getBoundingClientRect(),h=document.querySelector('[data-planner-head]').getBoundingClientRect();return {alto:r.height/innerHeight,largo:r.width/innerWidth,y:h.y+12,x:h.x+60,h:innerHeight,top:r.top}`);
    // La richiesta del giro è quella salvata: qui serve quella di partenza, poi torna com'era
    const FORM = 'proexplorer_loop_form_v1', richiesta = await p.js(`return localStorage.getItem('${FORM}')`);
    try {
      await p.js(`localStorage.removeItem('${FORM}')`); await metti([]); await p.reload(); await go(p, [11.8122, 46.4878], 14); await sleep(800);
      // Tra Cerca e 3D sotto il dito c'è la mappa
      const sotto = await p.js(`const a=document.querySelector('${T('search')}').getBoundingClientRect(),b=document.querySelector('${T('view3d')}').getBoundingClientRect();const e=document.elementFromPoint((a.right+b.left)/2,a.y+a.height/2);return [b.left-a.right,!!e?.closest('.maplibregl-map')]`); ok(sotto[0] > 60 && sotto[1], `tra Cerca e 3D il dito non tocca la mappa: ${sotto}`);
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'pianificatore'); await sleep(900);
      const at = (lng, lat) => p.js(`const q=__mlMap.project([${lng},${lat}]),r=__mlMap.getContainer().getBoundingClientRect();return [q.x+r.x,q.y+r.y]`);
      await p.tapXY(...await at(11.8122, 46.4878)); await sleep(900); ok((await wps()).length === 1, 'partenza non messa');
      // Tenendo premuto si legge la scheda e non si aggiunge niente; il tocco dopo la chiude e basta
      const premi = await at(11.8165, 46.4895); await tieni(...premi); await p.until('document.querySelector("[data-point-card]")', 4000, 'scheda del punto tenuto premuto'); scatta('finestre-scheda');
      ok((await wps()).length === 1, 'tenendo premuto si aggiunge una tappa'); ok(await p.js(`return getComputedStyle(document.querySelector('${T('draw-bar')}')).visibility`) === 'hidden', 'la barra del pianificatore sta sotto la scheda');
      await p.tapXY(...await at(11.8080, 46.4900)); await sleep(600); ok(!await p.js('return !!document.querySelector("[data-point-card]")') && (await wps()).length === 1, 'il tocco che chiude la scheda mette una tappa');
      await tieni(...premi); await p.until('document.querySelector("[data-point-card]")', 4000, 'scheda riaperta'); await p.tap('Tappa'); await sleep(900); ok((await wps()).length === 2 && !await p.js('return !!document.querySelector("[data-point-card]")'), '«Tappa» non aggiunge e chiude');
      // Pannello: largo come lo schermo, due terzi, tutto schermo e ritorno, seguendo il dito
      let b = await box(); ok(b.largo > 0.99, `barra larga ${b.largo}`); await trascina(b.x, b.y, b.y - b.h * 0.35); b = await box(); scatta('finestre-mezzo'); ok(b.alto > 0.55 && b.alto < 0.75, `prima altezza: ${b.alto}`); const mezzo = b.alto;
      await trascina(b.x, b.y, 30); b = await box(); scatta('finestre-pieno'); ok(b.alto > 0.93 && b.top >= 0, `tutto schermo: ${b.alto}, ${b.top}`);
      await p.tap('[data-planner-full]'); await sleep(450); b = await box(); ok(Math.abs(b.alto - mezzo) < 0.02, 'il pulsante non riporta a due terzi'); await trascina(b.x, b.y, b.h - 40); b = await box(); ok(b.alto < 0.25, `pannello non chiuso: ${b.alto}`); ok((await wps()).length === 2, 'tappe cambiate trascinando');
      // Giri: richiesta a tutto schermo, giri ridotti e riaperti senza perderli, scelta con un tocco sulla mappa
      await metti([{ id: 'f1', name: 'Partenza', lat: 46.4878, lng: 11.8122, altitude: null }]); await p.reload(); await go(p, [11.8122, 46.4878], 13); await p.until(`document.querySelector('${T('tour-header')} button')`, 8000, 'percorso in sospeso'); await sleep(1200); await p.tap(`${T('tour-header')} button.flex-1`); await p.until(`document.querySelector('${T('draw-done')}')`, 5000, 'pianificatore'); await sleep(800);
      await p.tap(T('draw-menu')); await sleep(400); await p.tap(T('draw-loop')); await p.until('document.querySelector("[data-loop-form]")', 4000, 'richiesta del giro'); await sleep(500); b = await box(); scatta('finestre-richiesta'); ok(b.alto > 0.93, `richiesta del giro: ${b.alto}`);
      await p.tap('[data-loop-search]'); await p.until('document.querySelector("[data-loop-results]")||document.querySelector("[data-loop-why]")', 20000, 'giri'); ok(await p.js('return !!document.querySelector("[data-loop-results]")'), `nessun giro: ${await p.js('return document.querySelector("[data-loop-why]")?.innerText')} con ${await p.js("return localStorage.getItem('proexplorer_loop_form_v1')")}`); await sleep(900); b = await box(); scatta('finestre-giri'); ok(b.alto < 0.6, `giri proposti troppo alti: ${b.alto}`);
      const quanti = await p.js('return document.querySelectorAll("[data-loop]").length'); await trascina(b.x, b.y, b.h - 60); await sleep(500); b = await box(); scatta('finestre-ridotta'); ok(b.alto < 0.28 && await p.js('return !!document.querySelector("[data-loop-pager]")'), `giri non ridotti: ${b.alto}`);
      const scelto = () => p.js('return document.querySelector("[data-loop-pager]").innerText.trim()[0]'), uno = await scelto(); await p.tap('[aria-label="Giro dopo"]'); await sleep(500); ok(quanti < 2 || await scelto() !== uno, 'la freccia non cambia giro');
      const tocco = await p.js(`const top=document.querySelector('${T('draw-bar')}').getBoundingClientRect().top,c=__mlMap.getContainer().getBoundingClientRect(),v=__mlMap.queryRenderedFeatures({layers:["ov-tour-line"]}).flatMap(f=>f.geometry.type==="LineString"?f.geometry.coordinates:f.geometry.coordinates.flat()).map(q=>__mlMap.project(q)),g=__mlMap.queryRenderedFeatures({layers:["ov-tour-old"]}).flatMap(f=>f.geometry.type==="LineString"?f.geometry.coordinates:f.geometry.coordinates.flat()).map(q=>__mlMap.project(q)).filter(q=>q.y>90&&q.y+c.y<top-30&&q.x>60&&q.x<c.width-70);const d=q=>Math.min(...v.map(w=>Math.hypot(w.x-q.x,w.y-q.y)));const m=g.sort((a,b)=>d(b)-d(a))[0];return m&&[m.x+c.x,m.y+c.y,d(m)]`);
      if (tocco && tocco[2] > 40) { const era = await scelto(); await p.tapXY(tocco[0], tocco[1]); await sleep(600); ok(await scelto() !== era, 'il tocco su un giro grigio non lo sceglie'); }
      ok((await wps()).length === 1, 'un tocco sulla mappa coi giri ridotti mette una tappa');
      await p.tap('[data-planner-head]'); await sleep(450); ok(await p.js('return document.querySelectorAll("[data-loop]").length') === quanti, 'riaprendo i giri sono spariti'); execFileSync('bash', ['-c', '"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d shell input keyevent 4']); await sleep(600); ok(await p.js('return !!document.querySelector("[data-loop-pager]")'), 'Indietro chiude i giri invece di ridurli');
      await p.tap('[aria-label="Chiudi i giri"]'); await sleep(500); ok(!await p.js('return !!document.querySelector("[data-loop-results]")') && await p.js(`return !!document.querySelector('${T('draw-done')}')`), 'la X dei giri chiude anche il pianificatore');
      ok(!p.errors.length, p.errors[0]);
      return `pannello ${Math.round(mezzo * 100)}% e tutto schermo; ${quanti} giri ridotti e riaperti; scheda tenendo premuto`;
    } finally { await p.js(richiesta === null ? `localStorage.removeItem('${FORM}')` : `localStorage.setItem('${FORM}',${JSON.stringify(richiesta)})`); await metti([]); await p.reload(); }
  },
  /** Difetto 162: senza la rete dei sentieri nel telefono il percorso viene da un servizio in rete, che ignora «Escursionismo» */
  async 'disegno-avviso'(p) {
    const F = 'sentieri-nordest.bin.gz', avviso = () => p.js(`return document.querySelector('[data-profile-ignored]')?.innerText||''`);
    // Servizi in rete finti: una linea spezzata tra le tappe chieste
    const FINTI = `const f0=window.fetch.bind(window);window.fetch=(u,o)=>{const s=String(u?.url??u),m=s.match(/lonlats=([^&]+)/);if(!/brouter\\.de|routed-foot/.test(s))return f0(u,o);if(!m)return Promise.resolve(new Response('{}',{status:503}));const t=decodeURIComponent(m[1]).split('|').map(x=>x.split(',').map(Number)),a=t[0],b=t[t.length-1];return Promise.resolve(new Response(JSON.stringify({features:[{geometry:{coordinates:Array.from({length:30},(_,i)=>[a[0]+(b[0]-a[0])*i/29,a[1]+(b[1]-a[1])*i/29,1500])}}]})))}`;
    const disegna = async () => {
      await go(p, CANAZEI, 14); await p.tap('[data-tour="trails"]'); await sleep(400); await p.tap('Pianifica sulla mappa');
      await p.until('document.querySelector(\'[data-tour="draw-done"]\')', 4000, 'barra di disegno'); await sleep(800); await p.tapXY(180, 330); await sleep(800); await p.tapXY(230, 450);
      await p.until('/\\d+ (min|h)\\b/.test(document.querySelector("[data-tour=draw-bar]").innerText)&&!document.querySelector("[data-tour=draw-bar] .animate-spin")', 15000, 'percorso calcolato'); await sleep(300);
    };
    const via = async () => { await p.tap('[aria-label="Chiudi il pianificatore"]'); await sleep(500); await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`)); };
    const altro = async nome => { await p.tap('[data-tour="draw-menu"]'); await sleep(400); await p.tap(nome); await sleep(300); await p.tap('[data-tour="draw-menu"]'); await p.until(`!document.querySelector("[data-tour=draw-bar] .animate-spin")`, 15000, nome); await sleep(500); };
    await p.reload(FINTI); await disegna(); ok(!await avviso(), `avviso anche con la mappa Montagna: ${await avviso()}`); await via();
    await p.js(opfs(`await (await d.getFileHandle('${F}')).move(d,'${F}.buona')`));
    try {
      await p.reload(FINTI); await disegna();
      ok(/non evita ferrate.*scarica la mappa Montagna/.test(await avviso()), `senza mappa Montagna nessun avviso: ${await avviso()}`);
      ok(await p.js(`const r=document.querySelector('[data-tour="draw-bar"]').getBoundingClientRect();return r.top>innerHeight*.35&&r.bottom<=innerHeight`), 'la barra copre troppa mappa');
      await altro('Alpinismo'); ok(!await avviso(), 'avviso anche con «Alpinismo»'); await altro('Escursionismo'); ok(await avviso(), 'avviso non tornato');
      await via();
    } finally { await p.js(opfs(`await d.removeEntry('${F}').catch(()=>{}); await (await d.getFileHandle('${F}.buona')).move(d,'${F}')`)); await p.reload(); }
    return 'avviso solo con «Escursionismo» e senza la mappa Montagna';
  },
  async 'gpx-valido'(p) {
    await load(p, 'valida.gpx', gpx(3000)); await p.until('/valida/i.test(document.body.innerText)', 8000, 'traccia in elenco'); await sleep(600);
    const [t] = (await p.js(getTracks)).filter(t => t.name === 'valida');
    ok(t?.n === 3000 && Object.values(t.stats).every(v => typeof v !== 'number' || Number.isFinite(v)), JSON.stringify(t));
    // Scheda a metà: solo dati e profilo; i pulsanti di modifica arrivano a scheda aperta del tutto (25/12/2026)
    const edit = () => p.js(`return [...document.querySelectorAll('[data-tour="track-edit"] button')].map(b=>b.innerText.trim()).filter(Boolean)`); // senza le «i»
    const toggle = async () => { await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(600); };
    await p.until(`document.querySelector('[aria-label="Chiudi traccia"]')?.getBoundingClientRect().top<innerHeight`, 5000, 'scheda della traccia');
    let b = await edit(); ok(!b.length, `scheda a metà con i pulsanti ${b}`);
    await toggle(); b = await edit(); ok(b.includes('Inverti') && b.includes('Taglia') && b.length === 6, `scheda intera senza pulsanti: ${b}`);
    await toggle(); b = await edit(); ok(!b.length, 'richiusa a metà restano i pulsanti');
    await p.reload(); ok((await p.js(getTracks)).some(t => t.name === 'valida'), 'persa dopo il riavvio');
    return `3000 punti, ${t.stats.totalDistance.toFixed(1)} km, resta dopo il riavvio`;
  },
  /** Richieste 3, 9 e 10 del 27/12/2026: scheda a un terzo di schermo, due punti a confronto, punti sul profilo; tutto senza rete */
  /** Scheda della traccia a più altezze (richiesta 55): si trascina, in fondo resta il nome, il tocco la riapre */
  // Difetto 227: con dita vere (adb), da tutta la testata e poco sopra il bordo. I tocchi simulati della pagina non vedono i gesti annullati da Android
  async maniglie(p) {
    const d = await p.js('return devicePixelRatio'), told = [];
    const swipe = async (x, y, dy) => { adb('shell', 'input', 'swipe', ...[x, y, x, y + dy].map(v => String(Math.round(v * d))), '180'); await sleep(500); };
    const box = k => p.js(`const r=document.querySelector('${k}')?.getBoundingClientRect();return r?{y:Math.round(r.top),h:Math.round(r.height)}:null`);
    /** Difetto 229: barretta al centro della scheda, anche accanto a una X */
    const centro = async (nome, k) => { const v = await p.js(`const s=document.querySelector('${k}'),h=s.querySelector('[data-sheet-handle]'),a=s.getBoundingClientRect(),b=h.getBoundingClientRect();return Math.round((b.left+b.right-a.left-a.right)/2)`); ok(Math.abs(v) <= 1, `${nome}: barretta a ${v} px dal centro`); };
    /** Su da ogni punto della testata, poi giù dalla barretta: deve cambiare altezza ogni volta */
    const tira = async (nome, k, ys, xs = [180, 70], giu = 180) => {
      await centro(nome, k);
      for (const x of xs) for (const dy of ys) {
        if (dy < 0 && x !== 180) continue; // sopra il bordo solo in mezzo: ai lati ci sono i pulsanti della mappa
        const a = await box(k); await swipe(x, a.y + dy, -170); const b = await box(k); ok(b.h > a.h + 40, `${nome}: da x ${x}, ${dy} px dal bordo non si alza (${a.h} → ${b.h})`);
        for (let i = 0; i < 3 && (await box(k)).h > a.h + 20; i++) await swipe(180, (await box(k)).y + 10, giu); const c = await box(k); ok(Math.abs(c.h - a.h) < 20, `${nome}: non torna bassa (${a.h} → ${c.h})`);
      }
      told.push(nome);
    };
    await go(p, [11.8155, 46.4985], 15); await load(p, 'maniglie.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=200;i++)s+='<trkpt lat="'+(46.4785+i*0.00009).toFixed(7)+'" lon="11.8130"><ele>'+(2100+i)+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
    await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    await tira('traccia', '[data-track-sheet]', [-10, 6, 26, 38]);
    await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(600);
    await go(p, [11.8155, 46.4985], 15); await sleep(500); await press(p, 180, 300); await p.until(`document.querySelector('[data-point-card]')`, 5000, 'scheda del punto'); await sleep(900);
    await tira('punto', '[data-point-card]', [-10, 6, 30]);
    const prima = (await box('[data-point-card]')).h; await p.tapXY(180, (await box('[data-point-card]')).y + 10); await sleep(500); ok((await box('[data-point-card]')).h > prima + 40, 'il tocco sulla barretta non allarga la scheda del punto');
    // Mappe e pianificatore
    await p.js(`document.querySelector('[data-point-card] [aria-label^="Chiudi"]').click()`); await sleep(400); await p.tap('[data-tour="layers"]'); await p.until(`document.querySelector('[data-maps-sheet]')`, 4000, 'menu Mappe'); await sleep(500); await centro('Mappe', '[data-maps-sheet]'); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(400);
    await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[{id:'m1',name:'Partenza',lat:46.4878,lng:11.8122,altitude:null},{id:'m2',name:'Arrivo',lat:46.4830,lng:11.8225,altitude:null}],updatedAt:Date.now()}))`));
    await p.reload(); await p.until(`document.querySelector('[data-tour="tour-header"] button')`, 8000, 'percorso in sospeso'); await sleep(1500); await p.tap('[data-tour="tour-header"] button.flex-1'); await p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')`, 20000, 'percorso calcolato'); await sleep(600);
    if (await p.js(`return !!document.querySelector('[data-planner-sheet]')`)) { await p.tap('[data-planner-head]'); await sleep(500); }
    await tira('pianificatore', '[data-sheet-box][data-tour="draw-bar"]', [-10, 10, 36]);
    // A tutto schermo arriva fin sotto il bordo, anche se la parte che cambia sta dentro un altro riquadro (difetto 249)
    { const k = '[data-sheet-box][data-tour="draw-bar"]'; for (let i = 0; i < 3; i++) await swipe(180, (await box(k)).y + 10, -400); const alta = (await box(k)).h, tutto = await p.js(`return document.getElementById('root').clientHeight`); ok(tutto - alta < 16, `pianificatore a tutto schermo alto ${alta} su ${tutto}`); }
    ok(!p.errors.length, p.errors[0]); return `${told.join(', ')}: si alzano da tutta la testata e da 10 px sopra il bordo`;
  },
  /** Richieste 65 e 66: grandezza dei testi dalle Impostazioni; coi piccoli e coi grandi (i medi stanno in mezzo) nessuna scritta tagliata o fuori dallo schermo */
  async aspetto(p) {
    const male = [];
    const guai = async nome => {
      const v = await p.js(`const W=innerWidth,out=[];for(const e of document.querySelectorAll('button,h1,h2,h3,p,span,b,label,a')){
        if(e.closest('[aria-hidden=true],.maplibregl-marker,svg')||e.checkVisibility&&!e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
        const t=[...e.childNodes].filter(n=>n.nodeType===3&&n.data.trim());if(!t.length)continue;
        const g=document.createRange();g.selectNodeContents(t[0]);const r=g.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight||r.left>=W||r.right<=0)continue;
        let row=false,clip=null;for(let q=e;q&&q!==document.body;q=q.parentElement){const s=getComputedStyle(q);if(/auto|scroll/.test(s.overflowX)&&q.scrollWidth>q.clientWidth+1)row=true;if(s.textOverflow==='ellipsis'||s.webkitLineClamp!=='none')row=true;const b=q.closest('button');if(b)clip=b}
        if(row)continue;const c=clip?.getBoundingClientRect();
        if(r.left<-1||r.right>W+1)out.push('fuori: '+t[0].data.trim().slice(0,30));else if(c&&(r.right>c.right+1||r.left<c.left-1||r.bottom>c.bottom+3||r.top<c.top-3))out.push('esce dal pulsante: '+t[0].data.trim().slice(0,30))}
        return [...new Set(out)]`);
      if (v.length) male.push(`${nome}: ${v.slice(0, 4).join('; ')}`);
    };
    const set = v => p.js(`const k='mountpro_user_settings_v1',s=JSON.parse(localStorage.getItem(k)||'{}');s.textSize='${v}';localStorage.setItem(k,JSON.stringify(s))`);
    const px = () => p.js(`return getComputedStyle(document.documentElement).getPropertyValue('--testo-2').trim()`);
    // La scelta con un dito vero: cambia subito e resta dopo il riavvio
    await openSettings(p); await tapRow(p, 'Aspetto'); await p.until(`document.querySelector('[data-look-settings]')`, 3000, 'pagina Aspetto'); await sleep(400); ok(await px() === '12px', 'non parte dai testi piccoli');
    scatta('aspetto-impostazioni'); await p.tap('Grandi'); await sleep(300); ok(await px() === '14px', 'Grandi non cambia i testi'); scatta('aspetto-impostazioni-grandi'); await guai('Aspetto, grandi'); for (const v of ['map', 'track', 'record']) { await p.js(`document.querySelector('[data-arrange-open="${v}"]').click()`); await p.until(`document.querySelector('[data-arranger] [data-arrange]')`, 3000, `${v} da sistemare`); await sleep(400); scatta('sistema-grandi-' + v); await guai(`sistema ${v}, grandi`); await p.tap('[data-arranger-done]'); await sleep(400); } await p.reload(); ok(await px() === '14px', 'dopo il riavvio la scelta è persa');
    const viste = [];
    for (const [v, nome] of [['small', 'piccoli'], ['large', 'grandi']]) {
      await p.js(db(`await q(st('readwrite').delete('tour_waypoints_v1'))`)); await p.js(setTracks([])); await set(v); await p.reload(); await go(p, CANAZEI, 14); await sleep(700);
      const passo = async k => { await sleep(500); scatta(`aspetto-${k}-${nome}`); await guai(`${k}, ${nome}`); viste.push(k); };
      await passo('mappa');
      await press(p, 180, 400); await p.until(`document.querySelector('[data-point-card]')`, 5000, 'scheda del punto'); await sleep(900); await passo('punto');
      await p.js(`document.querySelector('[data-point-card] [aria-label^="Chiudi"]').click()`); await sleep(400);
      await p.tap('[data-tour="layers"]'); await p.until(`document.querySelector('[data-maps-sheet]')`, 4000, 'menu Mappe'); await passo('Mappe'); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(500);
      await p.tap('[data-tour="list"]'); await sleep(700); await passo('Lista'); await p.reload();
      await p.tap('[data-tour="weather-chip"]'); await p.until(`document.querySelector('[data-weather-page]')`, 5000, 'meteo'); await sleep(1500); await passo('meteo'); await p.reload();
      await openSettings(p); await passo('Impostazioni'); await p.reload();
      await go(p, [11.8155, 46.4985], 15); await load(p, 'aspetto.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=200;i++)s+='<trkpt lat="'+(46.4785+i*0.00009).toFixed(7)+'" lon="11.8130"><ele>'+(2100+i)+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
      await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(700); await passo('traccia'); await p.js(setTracks([]));
      await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[{id:'m1',name:'Partenza',lat:46.4878,lng:11.8122,altitude:null},{id:'m2',name:'Arrivo',lat:46.4830,lng:11.8225,altitude:null}],updatedAt:Date.now()}))`));
      await p.reload(); await p.until(`document.querySelector('[data-tour="tour-header"] button')`, 8000, 'percorso in sospeso'); await sleep(1200); await p.tap('[data-tour="tour-header"] button.flex-1'); await p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')`, 20000, 'percorso calcolato');
      if (!await p.js(`return !!document.querySelector('[data-planner-sheet]')`)) { await p.tap('[data-planner-head]'); await sleep(500); } await passo('pianificatore');
    }
    ok(!male.length, male.join(' | ')); ok(!p.errors.length, p.errors[0]); return `piccoli e grandi: ${viste.length / 2} schermate ciascuna, niente tagliato`;
  },
  async 'traccia-altezze'(p) {
    await p.reload(SENZA_RETE); p.errors.length = 0; await go(p, CANAZEI, 13);
    const box = `document.querySelector('[data-track-sheet]')`;
    await load(p, 'altezze.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=200;i++)s+='<trkpt lat="'+(46.4785+i*0.00009).toFixed(7)+'" lon="11.8130"><ele>'+(2100+i)+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    const at = () => p.js(`const b=${box},r=b.getBoundingClientRect();return{size:b.dataset.trackSheet,h:+((innerHeight-r.top)/innerHeight).toFixed(2),y:r.top+10,sos:Math.round(r.top-document.querySelector('[data-map-side]').getBoundingClientRect().bottom)}`);
    const swipe = async to => {
      const { y } = await at(), end = to * await p.js('return innerHeight'), send = (type, v) => p.send('Input.dispatchTouchEvent', { type, touchPoints: v == null ? [] : [{ x: 190, y: v }] });
      await send('touchStart', y); for (let i = 1; i <= 8; i++) { await send('touchMove', y + (end - y) * i / 8); await sleep(16); } await send('touchEnd'); await sleep(700);
    };
    const told = [];
    let s = await at(); ok(s.size === 'third' && Math.abs(s.h - 0.33) < 0.03, `all'inizio: ${JSON.stringify(s)}`);
    for (const [to, size, min, max] of [[0.98, 'low', 0.04, 0.12], [0.67, 'third', 0.3, 0.37], [0.33, 'mid', 0.6, 0.72], [0.02, 'full', 0.93, 1.01], [0.97, 'low', 0.04, 0.12]]) {
      await swipe(to); s = await at(); ok(s.size === size && s.h >= min && s.h <= max, `trascinata a ${to}: ${JSON.stringify(s)}`); told.push(`${size} ${Math.round(s.h * 100)}%`);
      if (size === 'low') { ok(s.sos >= 4 && s.sos < 40, `pulsanti a ${s.sos} px dalla scheda ridotta`); scatta('traccia-ridotta'); }
    }
    await p.tapXY(190, (await at()).y); await sleep(500); ok((await at()).size === 'third', 'il tocco non riapre la scheda');
    await swipe(0.98); await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(700); ok(await p.js(`return getComputedStyle(${box}).visibility==='hidden'`), 'la X non chiude la scheda');
    await p.tap('[data-tour="trails"]'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>b.title==='Statistiche').click()`); await sleep(1000);
    s = await at(); ok(s.size === 'third' && Math.abs(s.h - 0.33) < 0.03, `riaperta resta ridotta al nome: ${JSON.stringify(s)}`);
    ok(!p.errors.length, p.errors[0]); return told.join(', ');
  },
  async 'scheda-traccia'(p) {
    await p.js(`localStorage.setItem('proexplorer_profile_places_v2','0')`); await p.reload(SENZA_RETE);
    // Verso nord sopra il Passo Pordoi, 6 km: su 300 m fino al km 3, poi giù 300
    await load(p, 'scheda.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=600;i++)s+='<trkpt lat="'+(46.4875+(i-300)*0.0000899322).toFixed(7)+'" lon="11.8130"><ele>'+(2239-Math.abs(300-i))+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
    const sheet = `document.querySelector('[aria-label="Chiudi traccia"]').closest('.fixed')`;
    await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    const s = await p.js(`const e=${sheet},r=e.getBoundingClientRect(),c=e.lastElementChild;return{parte:r.height/innerHeight,testo:e.innerText,taglio:c.scrollHeight-c.clientHeight,largo:c.scrollWidth-c.clientWidth}`);
    ok(s.parte > 0.28 && s.parte < 0.36, `scheda alta ${Math.round(s.parte * 100)}% dello schermo`);
    for (const t of ['scheda', 'Distanza', 'Salita', 'Tempo', 'Quota max', 'Quota min', '1939']) ok(s.testo.includes(t), `manca ${t}`);
    ok(!/Profilo altimetrico|Analisi|OSM|<10%|Colori/.test(s.testo), `di troppo: ${s.testo.replace(/\s+/g, ' ')}`);
    ok(s.taglio <= 0 && s.largo <= 0, `contenuto tagliato di ${s.taglio} px`);
    ok(!await p.js(`return document.querySelector('[data-tour="track-compare"],[data-tour="track-places"]')`), 'pulsanti nella scheda ridotta');
    const area = await p.js(`return document.querySelector('[data-profile] svg').getBoundingClientRect().width/innerWidth`); ok(area > 0.9, `profilo largo solo ${Math.round(area * 100)}%`);
    const span = () => p.js(`return document.querySelector('[data-profile-span]')?.innerText.replace(/\\s+/g,' ')`);
    const marks = () => p.js(`return document.querySelectorAll('.hover-marker,.pair-marker').length`);
    /** Trascina una o due dita: coppie [da, a] in frazione della larghezza del profilo */
    const drag = async (...f) => {
      const box = await p.js(`const r=document.querySelector('[data-profile] svg').getBoundingClientRect();return{x:r.x,y:r.y+r.height/2,w:r.width}`);
      const at = (n, k) => f.slice(0, n).map(([a, b], id) => ({ id, x: box.x + box.w * (a + (b - a) * k), y: box.y }));
      const send = (type, touchPoints) => p.send('Input.dispatchTouchEvent', { type, touchPoints });
      for (let n = 1; n <= f.length; n++) { await send('touchStart', at(n, 0)); await sleep(60); }
      for (let i = 1; i <= 8; i++) { await send('touchMove', at(f.length, i / 8)); await sleep(30); }
      await send('touchEnd', []); await sleep(300);
    };
    // Ridotta: due dita, e la differenza resta leggibile quando si alzano; un dito solo chiude il confronto
    await drag([0.4, 0.25], [0.6, 0.75]); let t = await span();
    ok(/^3,0 km \+1[45]\d m -1[45]\d m .*media 0%/.test(t), `due dita: ${t}`); ok(await marks() === 2, 'sulla mappa non ci sono due punti');
    const fit = await p.js(`const c=${sheet}.lastElementChild;return c.scrollHeight-c.clientHeight`); ok(fit <= 0, `con la differenza la scheda è tagliata di ${fit} px`);
    await drag([0.5, 0.5]); ok(!await span() && await marks() === 1, 'con un dito solo resta il confronto');
    // Intera: pulsanti sotto il profilo, un dito sposta il punto più vicino
    await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(700); scatta('traccia-mezza');
    // A due terzi il profilo e i suoi comandi si vedono senza scorrere
    ok(await PULSANTINI(p) === 'track-places track-compare profile-colors', `pulsantini del profilo: ${await PULSANTINI(p)}`);
    // Tipo di profilo al posto di «Colori: sì/no» (30/12/2026): il fondo si trova anche in un GPX importato
    await p.js(`const b=()=>document.querySelector('[data-tour="profile-colors"]');if(/terreno/.test(b().getAttribute('aria-label')))b().click()`); await sleep(300); await p.js(`document.querySelector('[data-tour="profile-colors"]').click()`); await p.until(`document.querySelector('[data-floor-legend]')||/non ha sentieri/.test(document.querySelector('[data-floor-note]')?.innerText)`, 15000, 'fondo della traccia importata');
    await p.js(`document.querySelector('[data-tour="profile-colors"]').click()`); ok(await p.js(`return !!document.querySelector('[data-slope-legend]')`), 'tornando a Pendenza manca la legenda');
    await p.tap('[data-tour="track-compare"]'); await sleep(400); ok(await span(), 'il pulsante non apre il confronto');
    await drag([0.75, 0.999]); await drag([0.5, 0.001]); t = await span(); ok(/^6,0 km \+(29|30)\d m -(29|30)\d m .*media 0%/.test(t), `scheda intera: ${t}`);
    const over = await p.js(`return [...document.querySelector('[data-slope-legend]').children].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText)`); ok(!over.length, `legenda accavallata: ${over}`);
    // «Taglia» non deve prendere un punto messo dal confronto
    await p.tap('Taglia'); await sleep(500); ok(!await p.js(`return /Taglio a/.test(document.body.innerText)`) && !await span() && await marks() === 0, '«Taglia» usa il punto del confronto');
    await p.tap('Taglia'); await sleep(300);
    // Punti sul profilo: il passo sta al km 3, e restano nella scheda ridotta
    await p.tap('[data-tour="track-places"]'); await p.until(`document.querySelector('[data-profile-place="saddle"]')`, 15000, 'Passo Pordoi sul profilo');
    await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(600);
    const km = await p.js(`return [...document.querySelectorAll('[data-profile-place]')].map(e=>[e.dataset.profilePlace,+e.dataset.km])`);
    ok(km.some(([k, d]) => k === 'saddle' && Math.abs(d - 3) < 0.15), `punti: ${JSON.stringify(km)}`);
    // Difetto 132: nella Lista e nelle altre pagine la scheda non c'è; tornando sulla mappa è come prima
    const vista = () => p.js(`const r=${sheet}.getBoundingClientRect();return{su:getComputedStyle(${sheet}).visibility!=='hidden'&&r.top<innerHeight-1,basso:!!document.elementFromPoint(innerWidth/2,innerHeight-60)?.closest('.fixed')?.querySelector('[data-track-stats]'),alta:+(r.height/innerHeight).toFixed(2)}`);
    const suMappa = await vista(); ok(suMappa.su && suMappa.basso, 'scheda non visibile sulla mappa');
    await p.tap('[data-tour="list"]'); await sleep(700); let v = await vista(); ok(!v.su && !v.basso, `scheda della traccia sopra la Lista: ${JSON.stringify(v)}`);
    back(); await sleep(900); v = await vista(); ok(v.su && v.basso && v.alta === suMappa.alta, `tornando dalla Lista la scheda non è com'era: ${JSON.stringify(v)}`);
    for (const pagina of ['[data-tour="filters"]']) { await p.tap(pagina); await sleep(700); ok(!(await vista()).basso, `scheda della traccia sopra ${pagina}`); back(); await sleep(700); }
    ok((await vista()).basso, 'chiuse le altre pagine la scheda non c\'è più');
    // Gli stessi punti lungo la traccia sulla mappa: gocce come col filtro, anche a scheda chiusa, senza coprirsi; il tocco apre la scheda
    const onMap = () => p.js(`return [...document.querySelectorAll('[data-map-place]')].map(e=>{const r=e.firstElementChild.getBoundingClientRect();return{k:e.dataset.mapPlace,x:r.x+r.width/2,y:r.y+r.height*0.4,w:r.width,goccia:e.innerHTML.includes('M12 2C7.58')}}).filter(m=>m.w)`);
    await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(1200); const m = await onMap(), pass = m.find(x => x.k === 'saddle');
    ok(pass && m.every((a, i) => a.goccia && m.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) >= 27)), `punti sulla mappa: ${JSON.stringify(m)}`);
    // Col filtro acceso sullo stesso rifugio resta una goccia sola
    await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(200); await p.tap('Rifugio'); await sleep(300); await p.tap('[data-show-points]'); await sleep(1500);
    const twin = await p.js(`const at=e=>{const r=e.getBoundingClientRect();return[r.x+r.width/2,r.bottom]},v=e=>e.getBoundingClientRect().width,mine=[...document.querySelectorAll('[data-map-place="rifugio"] > .custom-poi-marker')].filter(v),all=[...document.querySelectorAll('.custom-poi-marker')].filter(v);return{rifugi:mine.length,doppi:mine.map(m=>all.filter(e=>e!==m&&Math.hypot(at(e)[0]-at(m)[0],at(e)[1]-at(m)[1])<4).length).reduce((a,b)=>a+b,0)}`);
    ok(twin.rifugi > 0 && !twin.doppi, `gocce doppie col filtro acceso: ${JSON.stringify(twin)}`);
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pass.x, y: pass.y }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.until(`document.querySelector('[data-selected-poi][data-kind="saddle"]')&&/Pordoi/.test(document.body.innerText)`, 5000, 'scheda del passo toccato'); await sleep(400);
    ok(!(await onMap()).some(x => x.k === 'saddle' && Math.hypot(x.x - pass.x, x.y - pass.y) < 5), 'goccia doppia sul punto scelto');
    // Difetto 126: riaperta la scheda GPX, il punto ancora scelto si riapre col tocco
    await p.tap('[data-tour="trails"]'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>b.title==='Statistiche').click()`); await sleep(1200); await p.until('!__mlMap.isMoving()', 5000, 'mappa ferma');
    const big = await p.js(`const r=document.querySelector('[data-selected-poi]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height*0.4,alta:document.querySelector('[data-track-stats]').getBoundingClientRect().top<innerHeight}`); ok(big.alta, 'scheda GPX non riaperta');
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: big.x, y: big.y }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.until(`document.querySelector('[data-track-stats]').getBoundingClientRect().top>=innerHeight&&/Preferito/.test(document.body.innerText)`, 5000, 'scheda del punto ritoccato');
    await p.js(setTracks([])); await p.reload(); ok(!(await onMap()).length, 'tolta la traccia restano i punti sulla mappa');
    ok(!p.errors.length, p.errors[0]);
    return `scheda al ${Math.round(s.parte * 100)}%, confronto con due dita e coi pulsanti, ${km.length} punti sul profilo e ${m.length} sulla mappa senza rete`;
  },
  /** Richiesta 37: sentiero vero del Passo Pordoi, sporcato come da un GPS (7 m), riportato al suo posto senza rete */
  async 'punti-gpx'(p) {
    // Richieste 34 e 35: punti del file sulla mappa, uno aggiunto dalla scheda, annullato, rimesso, ancora lì dopo il riavvio, esportato; dati ricavati
    const wpts = () => p.js(db(`return ((await q(st('readonly').get('active_gpx_tracks_v1'))).value.find(t=>t.name==='panca')?.waypoints||[]).map(w=>w.name)`));
    const linea = () => p.js(db(`return JSON.stringify((await q(st('readonly').get('active_gpx_tracks_v1'))).value.find(t=>t.name==='panca').latlngs)`));
    const visto = ([lng, lat]) => p.js(`const t=__mlMap.project([${lng},${lat}]),m=__mlMap.getContainer().getBoundingClientRect(); return [...document.querySelectorAll('.maplibregl-marker')].filter(e=>{const r=e.getBoundingClientRect();return Math.abs(r.x+r.width/2-m.x-t.x)<26&&Math.abs(r.y+r.height/2-m.y-t.y)<40}).length`);
    const PANCA = [11.7726, 46.4849], VUOTO = [11.7752, 46.4829];
    await p.reload(SENZA_RETE);
    await load(p, 'panca.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><metadata><link href="https://esempio.it/giri/1"/></metadata><wpt lat="${PANCA[1]}" lon="${PANCA[0]}"><ele>1600</ele><name>Panca di prova</name><desc>Vista bella</desc><type>Panchina</type></wpt><trk><name>x</name><desc>Giro di prova</desc><type>hikingTourTrail</type><trkseg>';for(let i=0;i<200;i++)s+='<trkpt lat="'+(46.4769+i*0.0001).toFixed(6)+'" lon="11.7706"><ele>'+(1465+(i<100?i:i*3-200))+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
    await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    ok((await wpts()).join() === 'Panca di prova', `punti letti dal file: ${await wpts()}`);
    const prima = await linea();
    const testa = `document.querySelector('[data-track-sheet] .sheet-grip')`;
    await p.js(`${testa}.click()`); await p.until(`document.querySelector('[data-track-facts]')`, 6000, 'percorso in breve');
    await p.until(`!/calcolo…/.test(document.querySelector('[data-track-facts]').innerText)`, 25000, 'segnale lungo il percorso');
    const breve = await p.js(`return document.querySelector('[data-track-facts]').innerText`);
    for (const re of [/Giro di prova/, /Escursionismo/, /Da un punto a un altro/, /2\d% in salita.*punta 27%/, /col tuo passo/, /Salita più lunga/, /Senza acqua/, /tramonto|alba/, /Km per quota/, /esempio\.it/]) ok(re.test(breve), `percorso in breve senza ${re}: ${breve}`);
    ok(await p.js(`const d=document.querySelector('[data-track-facts]');return d.scrollWidth<=d.clientWidth+1`), 'percorso in breve più largo dello schermo');
    // Un punto toccato sulla mappa entra nel GPX; la linea resta uguale
    await p.js(`${testa}.click()`); await sleep(600);
    await go(p, VUOTO, 15.5); await sleep(1500);
    ok(await visto(PANCA) >= 1, 'il punto del file non è sulla mappa');
    const at = await p.js(`const q=__mlMap.project([${VUOTO}]),m=__mlMap.getContainer().getBoundingClientRect();return [q.x+m.x,q.y+m.y]`);
    await press(p, ...at); await p.until(`document.querySelector('[data-gpx-point]')`, 6000, 'pulsante «Aggiungi al GPX»'); await sleep(700);
    const box = await p.js(`${FINGER}const e=document.querySelector('[data-gpx-point]'),h=finger(e).h,r=e.getBoundingClientRect();return{h,dentro:r.bottom<=innerHeight&&r.right<=innerWidth}`); ok(box.h >= 43 && box.dentro, `pulsante fuori posto: ${JSON.stringify(box)}`);
    await p.tap('[data-gpx-point]'); await sleep(900); ok((await wpts()).length === 2, 'punto non aggiunto');
    await p.tap('Annulla'); await sleep(900); ok((await wpts()).length === 1, '«Annulla» non toglie il punto');
    await p.tap('[data-gpx-point]'); await sleep(900); const nomi = await wpts(); ok(nomi.length === 2, 'punto non rimesso');
    ok(await linea() === prima, 'la linea della traccia è cambiata');
    await p.reload(SENZA_RETE); await sleep(1500); await go(p, VUOTO, 15.5); await sleep(1500);
    ok((await wpts()).length === 2 && await visto(PANCA) >= 1, 'dopo il riavvio i punti non ci sono più');
    // Esportazione: si legge il file preparato; il menu «Condividi» si chiude senza mandare nulla
    await p.tap('[data-tour="trails"]'); await sleep(600); await p.js(`[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim().startsWith('panca')).parentElement.querySelector('.lucide-chart-column,.lucide-bar-chart-3,.lucide-bar-chart3').closest('button').click()`); await sleep(1800);
    await p.js(`${testa}.click()`); await sleep(900);
    await p.js(`document.querySelector('[data-tour="track-export"]').scrollIntoView({block:'center'})`); await sleep(400); await p.tap('[data-tour="track-export"]'); await sleep(2500);
    if (!inFront()) adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1200);
    const file = await p.js(`return (await Capacitor.nativePromise('Filesystem','readFile',{path:'export/proexplorer_panca.gpx',directory:'CACHE',encoding:'utf8'})).data`);
    const x = await p.js(`const d=new DOMParser().parseFromString(${JSON.stringify(file)},'text/xml');return{err:!!d.querySelector('parsererror'),w:[...d.querySelectorAll('wpt > name')].map(e=>e.textContent),n:d.querySelectorAll('trkpt').length}`);
    ok(!x.err && x.n === 200 && x.w.join() === nomi.join(), `file esportato sbagliato: ${JSON.stringify(x)}`);
    return `punto del file e punto aggiunto sulla mappa, nel file esportato e dopo il riavvio; linea invariata`;
  },
  async partenza(p) {
    // Meteo sul percorso: si tocca e si apre il calendario o l'orologio di Android. Meteo finto: i gradi dicono giorno e ora presi
    const due = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`, giorno = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
    const METEO = `{const f=window.fetch;window.__guasto=false;window.fetch=(u,o)=>{const s=String(u?.url??u);if(!/freezing_level_height/.test(s))return f.call(window,u,o);
      if(window.__guasto)return Promise.resolve(new Response('{}',{status:200}));const t=[],g=[],d=new Date();d.setHours(0,0,0,0);const z=n=>String(n).padStart(2,'0');
      for(let i=0;i<384;i++){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate(),i);t.push(x.getFullYear()+'-'+z(x.getMonth()+1)+'-'+z(x.getDate())+'T'+z(x.getHours())+':00');g.push(Math.floor(i/24)*100+i%24);}
      const n=v=>t.map(()=>v);return Promise.resolve(new Response(JSON.stringify({elevation:1465,hourly:{time:t,temperature_2m:g,weather_code:n(0),wind_speed_10m:n(5),wind_gusts_10m:n(9),precipitation_probability:n(0),freezing_level_height:n(3000)}}),{status:200}));}}`;
    // La finestra di Android non è nella pagina: si conta tra quelle dell'app (`uiautomator` su questo telefono viene chiuso)
    const finestre = () => (adb('shell', 'dumpsys window windows').match(new RegExp(`^ *Window #\\d+ Window\\{[^}]*${PKG.replaceAll('.', '\\.')}/`, 'gm')) || []).length;
    const apreFinestra = async (n, cosa) => { const prima = await valori(), base = finestre(); await vai(n); ok(finestre() === base + 1, `${cosa} non aperto`); back(); await sleep(700); ok(finestre() === base && String(await valori()) === String(prima), `Indietro non chiude ${cosa} lasciando tutto com'era`); };
    const valori = () => p.js(`const v=n=>document.querySelector('[aria-label="'+n+' di partenza"]').value;return [v('Data'),v('Ora')]`);
    const gradi = () => p.until(`!/Calcolo meteo/.test(document.body.innerText)&&/ore \\d\\d:\\d\\d/.test(document.body.innerText)`, 8000, 'meteo sul percorso').then(() => p.js(`return +[...document.querySelectorAll('button')].find(b=>/^Partenza\\s/.test(b.innerText)&&/°C/.test(b.innerText)).innerText.match(/(-?\\d+)°C/)[1]`));
    const vai = n => p.js(`document.querySelector('[data-tour="track-departure"]').scrollIntoView({block:'center'})`).then(() => sleep(500)).then(() => p.tap(`[aria-label="${n} di partenza"]`)).then(() => sleep(900));
    await p.reload(METEO); await load(p, 'partenza.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(900);
    const box = await p.js(`return [...document.querySelectorAll('[data-tour="track-departure"] input,[data-tour="track-departure"] button')].map(e=>{const r=e.getBoundingClientRect();return{h:Math.round(r.height),fuori:r.right>innerWidth,taglia:e.scrollWidth>e.clientWidth+1}})`); ok(box.length === 3 && box.every(b => b.h >= 44 && !b.fuori && !b.taglia), `campi: ${JSON.stringify(box)}`);
    await apreFinestra('Data', 'calendario'); await apreFinestra('Ora', 'orologio');
    const imposta = (n, v) => p.js(`const e=document.querySelector('[aria-label="${n} di partenza"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${v}');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))`).then(() => sleep(900));
    await imposta('Data', iso(giorno(2))); await imposta('Ora', '08:10'); ok(await gradi() === 208, `meteo di un'altra ora: ${await gradi()} invece di 208`);
    await imposta('Data', iso(giorno(13))); ok(await gradi() === 1308, `ultimo giorno: ${await gradi()}`); ok(/solo indicativa/.test(await p.text()), 'manca l\'avviso oltre 7 giorni');
    // Andata e ritorno veloce: non resta «Calcolo meteo…»; servizio guasto: lo dice e non inventa gradi
    await p.js('window.__guasto=true'); await imposta('Ora', '09:00'); ok(await gradi() === 1309, `previsione già scaricata: ${await gradi()} invece di 1309`);
    // Dopo due ore la previsione è vecchia e si richiede: qui il servizio guasto si vede
    await p.js('window.__ora=Date.now;Date.now=()=>window.__ora.call(Date)+3*3600e3'); await imposta('Ora', '10:00'); await p.until(`document.querySelector('[data-weather-error]')`, 6000, 'avviso di meteo mancante'); ok(await p.js(`return /alle 09:00/.test(document.querySelector('[data-weather-saved]')?.innerText)`), 'la previsione vecchia non dice di quando è');
    // Difetto 158: con la stessa partenza una previsione vecchia si rifà riaprendo la traccia, una fresca no
    await p.js(`window.__guasto=false`); await imposta('Ora', '08:10'); await gradi(); ok(/scaricata/.test(await p.js(`return document.querySelector('[data-weather-age]')?.innerText`)), 'non dice quando è stata scaricata');
    await p.js(`window.__scarichi=0;const f=window.fetch;window.fetch=(u,o)=>{if(/freezing_level_height/.test(String(u?.url??u)))window.__scarichi++;return f.call(window,u,o)}`);
    const riapri = async () => { await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(600); await p.tap('[data-tour="trails"]'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>b.title==='Statistiche').click()`); await p.until(`document.querySelector('[aria-label="Chiudi traccia"]').getBoundingClientRect().top<innerHeight-100`, 5000, 'traccia riaperta'); await sleep(900); return p.js('return __scarichi'); };
    ok(await riapri() === 0, 'previsione fresca scaricata di nuovo');
    await p.js('const o=Date.now;Date.now=()=>o()+3*3600e3'); ok(await riapri() > 0, 'previsione di tre ore prima mai aggiornata');
    ok(!p.errors.length, p.errors[0]);
    return 'calendario e orologio di Android, ora giusta della previsione fino al quattordicesimo giorno, avviso se manca';
  },
  async ripara(p) {
    const VERO = [[46.487420,11.812963],[46.487330,11.812959],[46.487240,11.812955],[46.487150,11.812950],[46.487060,11.812946],[46.486971,11.812942],[46.486930,11.812940],[46.486927,11.812940],[46.486767,11.813046],[46.486610,11.813221],[46.486359,11.813539],[46.486356,11.813543],[46.486327,11.813551],[46.486279,11.813597],[46.486204,11.813668],[46.486129,11.813738],[46.486122,11.813745],[46.486041,11.813784],[46.486023,11.813792],[46.485966,11.813850],[46.485910,11.813906],[46.485897,11.813938],[46.485880,11.813982],[46.485840,11.814038],[46.485808,11.814084],[46.485766,11.814116],[46.485746,11.814131],[46.485680,11.814145],[46.485591,11.814164],[46.485587,11.814165],[46.485517,11.814109],[46.485509,11.814100],[46.485467,11.814047],[46.485437,11.814023],[46.485359,11.813958],[46.485281,11.813893],[46.485210,11.813834],[46.485009,11.813797],[46.484817,11.813692],[46.484539,11.813587],[46.484390,11.813554],[46.484389,11.813554],[46.484083,11.813544],[46.483925,11.813467],[46.483814,11.813473],[46.483811,11.813474],[46.483724,11.813506],[46.483636,11.813538],[46.483633,11.813539],[46.483550,11.813577],[46.483465,11.813617],[46.483464,11.813617],[46.483378,11.813615],[46.483375,11.813616],[46.483286,11.813630],[46.483269,11.813633],[46.483205,11.813624],[46.483200,11.813621],[46.483015,11.813499],[46.482936,11.813485],[46.482596,11.813306],[46.482496,11.813273],[46.482476,11.813235],[46.482475,11.813234],[46.482220,11.813139],[46.482124,11.813120],[46.482046,11.813080],[46.481879,11.813021],[46.481809,11.812965],[46.481722,11.812958],[46.481623,11.812907],[46.481577,11.812866],[46.481528,11.812858],[46.481482,11.812833],[46.481370,11.812803],[46.481368,11.812803],[46.481315,11.812749],[46.481172,11.812646],[46.481121,11.812580],[46.481067,11.812467],[46.481022,11.812415],[46.480982,11.812400],[46.480899,11.812309],[46.480710,11.812183],[46.480663,11.812089],[46.480274,11.812466],[46.480179,11.812620],[46.479850,11.813020],[46.479736,11.813123],[46.479573,11.813326],[46.479572,11.813331],[46.479551,11.813455],[46.479538,11.813527],[46.479519,11.813584],[46.479480,11.813702],[46.479462,11.813757],[46.479414,11.813803],[46.479408,11.813809],[46.479332,11.813847],[46.479247,11.813890],[46.479164,11.813932],[46.479159,11.813936],[46.479091,11.814000],[46.479090,11.814000],[46.479004,11.814013],[46.478936,11.813999],[46.478835,11.814032],[46.478730,11.813952],[46.478630,11.813947],[46.478543,11.813964],[46.478541,11.813965],[46.478476,11.814000],[46.478458,11.814016],[46.478381,11.814083],[46.478331,11.814126],[46.478303,11.814149],[46.478225,11.814213],[46.478147,11.814277],[46.478068,11.814341],[46.478020,11.814380],[46.478018,11.814382],[46.477878,11.814496],[46.477702,11.814679],[46.477555,11.814867],[46.477573,11.814930],[46.477573,11.814999],[46.477574,11.815129],[46.477574,11.815260],[46.477574,11.815300],[46.477574,11.815301],[46.477345,11.816018],[46.477345,11.816020],[46.477348,11.816150],[46.477350,11.816207],[46.477351,11.816210],[46.477395,11.816365],[46.477658,11.816873],[46.477875,11.817219],[46.477945,11.817381],[46.477988,11.817528],[46.478033,11.817607],[46.478114,11.817639],[46.478124,11.817643],[46.478212,11.817616],[46.478261,11.817601],[46.478288,11.817559],[46.478350,11.817465],[46.478368,11.817437],[46.478391,11.817235],[46.478381,11.816929],[46.478403,11.816493],[46.478451,11.816391],[46.478511,11.816322],[46.478526,11.816310],[46.478606,11.816250],[46.478619,11.816240],[46.478692,11.816207],[46.478709,11.816199],[46.478781,11.816193],[46.478871,11.816186],[46.478961,11.816179],[46.479050,11.816172],[46.479119,11.816167],[46.479138,11.816156],[46.479206,11.816117],[46.479221,11.816102],[46.479295,11.816028],[46.479348,11.815975],[46.479373,11.815961],[46.479413,11.815939],[46.479459,11.815926],[46.479547,11.815901],[46.479560,11.815897],[46.479634,11.815869],[46.479722,11.815836],[46.479809,11.815803],[46.479863,11.815783],[46.479892,11.815758],[46.479914,11.815739],[46.479951,11.815684],[46.479961,11.815662],[46.480005,11.815562],[46.480011,11.815555],[46.480051,11.815508],[46.480081,11.815516],[46.480092,11.815535],[46.480099,11.815547],[46.480110,11.815599],[46.480114,11.815662],[46.480115,11.815671],[46.480099,11.815726],[46.480092,11.815791],[46.480087,11.815835],[46.480085,11.815889],[46.480099,11.815921],[46.480102,11.815922],[46.480126,11.815928],[46.480144,11.815913],[46.480176,11.815854],[46.480190,11.815830],[46.480253,11.815822],[46.480262,11.815830],[46.480280,11.815845],[46.480298,11.815962],[46.480308,11.816027],[46.480337,11.816040],[46.480356,11.816023],[46.480360,11.816019],[46.480403,11.815934],[46.480423,11.815930],[46.480430,11.815928],[46.480462,11.815944],[46.480476,11.815993],[46.480479,11.816026],[46.480482,11.816050],[46.480507,11.816105],[46.480533,11.816131],[46.480541,11.816139],[46.480571,11.816139],[46.480619,11.816107],[46.480621,11.816105],[46.480660,11.816058],[46.480680,11.816012],[46.480721,11.815918],[46.480725,11.815902],[46.480737,11.815858],[46.480766,11.815832],[46.480792,11.815838],[46.480800,11.815840],[46.480821,11.815887],[46.480816,11.815962],[46.480814,11.815988],[46.480790,11.816035],[46.480783,11.816078],[46.480784,11.816083],[46.480800,11.816135],[46.480832,11.816153],[46.480852,11.816151],[46.480868,11.816149],[46.480896,11.816127],[46.480931,11.816072],[46.480939,11.816060],[46.480972,11.816037],[46.480992,11.816040],[46.481014,11.816064],[46.481022,11.816073],[46.481043,11.816126],[46.481069,11.816164],[46.481087,11.816190],[46.481147,11.816224],[46.481161,11.816227],[46.481204,11.816237],[46.481246,11.816232],[46.481254,11.816231],[46.481331,11.816192],[46.481388,11.816163],[46.481424,11.816162],[46.481471,11.816161],[46.481513,11.816169],[46.481553,11.816176],[46.481603,11.816153],[46.481633,11.816139],[46.481680,11.816135]];
    const M = 111195, COS = Math.cos(46.48 * Math.PI / 180), sporca = [];
    for (let i = 1, n = 0; i < VERO.length; i++) {
      const [a, b] = [VERO[i - 1], VERO[i]], s = Math.max(1, Math.round(Math.hypot(b[0] - a[0], (b[1] - a[1]) * COS) * M / 12));
      for (let k = 0; k < s; k++, n++) sporca.push([a[0] + (b[0] - a[0]) * k / s + 7 * Math.sin(n / 3) / M, a[1] + (b[1] - a[1]) * k / s + 7 * Math.cos(n / 4.3) / M / COS, 2239 - n]);
    }
    const lontano = line => { // distanza dal sentiero vero, il punto peggiore
      return Math.max(...line.map(q => Math.min(...VERO.slice(1).map((b, i) => { const a = VERO[i], dx = (b[1] - a[1]) * COS, dy = b[0] - a[0], l = dx * dx + dy * dy, f = l ? Math.max(0, Math.min(1, ((q[1] - a[1]) * COS * dx + (q[0] - a[0]) * dy) / l)) : 0; return Math.hypot((q[1] - a[1]) * COS - dx * f, q[0] - a[0] - dy * f) * M; }))));
    };
    const linea = () => p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1'))).value.find(t=>t.name==='storta').latlngs`));
    const testa = `document.querySelector('[data-track-sheet] .sheet-grip')`, intera = async () => { await p.js(`${testa}.click()`); await sleep(700); };
    const pronta = async () => { const ms = await p.until(`document.querySelector('[data-track-repair="ready"]')`, 20000, 'anteprima della riparazione'); await sleep(800); return ms; }; // la scheda si abbassa in 0,3 s
    await p.reload(SENZA_RETE);
    await load(p, 'storta.gpx', `()=>'<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>'+${JSON.stringify(sporca)}.map(q=>'<trkpt lat="'+q[0].toFixed(7)+'" lon="'+q[1].toFixed(7)+'"><ele>'+q[2]+'</ele></trkpt>').join('')+'</trkseg></trk></gpx>'`);
    await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    const prima = await linea(); ok(lontano(prima) > 5, 'traccia di prova già giusta: la prova non vale');
    // Anteprima: scheda bassa, linea verde sulla mappa, traccia ancora uguale; Indietro lascia tutto com'era
    await intera(); await p.tap('Ripara'); const ms = await pronta();
    const vista = () => p.js(`${FINGER}const c=document.querySelector('[data-track-repair]').closest('.fixed'),r=c.getBoundingClientRect(),b=[...document.querySelectorAll('[data-track-repair] button')].map(e=>({bottom:e.getBoundingClientRect().bottom,h:finger(e).h}));return{parte:r.height/innerHeight,dentro:b.length===2&&b.every(x=>x.bottom<=innerHeight&&x.h>=43),testo:c.innerText.replace(/\\s+/g,' '),verde:__mlMap.queryRenderedFeatures({layers:['ov-repair-line']}).length}`);
    await p.until(`__mlMap.queryRenderedFeatures({layers:['ov-repair-line']}).length`, 5000, 'linea verde sulla mappa');
    const v = await vista(); ok(v.parte < 0.36 && v.dentro, `anteprima fuori posto: ${JSON.stringify(v)}`); ok(/Verde: \d,\d km(, tutta)? sui sentieri\./.test(v.testo) && !/spostat|massimo/.test(v.testo), `testo: ${v.testo}`);
    ok(JSON.stringify(await linea()) === JSON.stringify(prima), 'traccia cambiata prima della conferma');
    // Quello che si vede: la verde sta sopra il sentiero disegnato, curve comprese (difetto 129: le tagliava fino a 4 m)
    await p.js(`__mlMap.jumpTo({center:[11.8155,46.4822],zoom:15.2})`); await sleep(1500);
    const storto = await p.js(`const M=111195,C=Math.cos(46.48*Math.PI/180),strade=__mlMap.getStyle().layers.filter(l=>l.type==='line'&&l['source-layer']==='roads').map(l=>l.id);
      const linee=__mlMap.queryRenderedFeatures({layers:strade}).flatMap(f=>f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[]);
      const d=(q,a,b)=>{const x=(b[0]-a[0])*C,y=b[1]-a[1],l=x*x+y*y,t=l?Math.max(0,Math.min(1,((q[0]-a[0])*C*x+(q[1]-a[1])*y)/l)):0;return Math.hypot((q[0]-a[0])*C-x*t,q[1]-a[1]-y*t)*M};
      const g=__mlMap.getSource('ov-repair')._data,verde=(g.geojson||g).features.filter(f=>f.properties.onTrail).flatMap(f=>f.geometry.coordinates.slice(1).flatMap((b,i)=>{const a=f.geometry.coordinates[i];return[0,.25,.5,.75].map(t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])})),v=__mlMap.getBounds();
      const dist=verde.filter(q=>v.contains(q)).map(q=>Math.min(...linee.flatMap(l=>l.slice(1).map((b,i)=>d(q,l[i],b)))));
      return{punti:dist.length,max:Math.max(...dist)}`);
    ok(storto.punti > 200 && storto.max < 1.5, `linea verde fino a ${storto.max?.toFixed(1)} m dal sentiero disegnato (${storto.punti} punti)`);
    back(); await sleep(700); ok(!await p.js(`return document.querySelector('[data-track-repair]')`) && !await p.js(`return __mlMap.queryRenderedFeatures({layers:['ov-repair-line']}).length`), 'Indietro non chiude l\'anteprima');
    // Conferma: sul sentiero, resta dopo il riavvio, e «Annulla» rimette l'originale anche allora
    await intera(); await p.tap('Ripara'); await pronta(); await p.tap('Usa quella verde'); await sleep(1500);
    const dopo = await linea(), max = lontano(dopo); ok(max < 1.5, `riparata ma lontana ${max.toFixed(1)} m dal sentiero vero`);
    await p.reload(SENZA_RETE); await p.tap('[data-tour="trails"]'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>b.title==='Statistiche').click()`); await sleep(1000);
    await intera(); await p.tap('Annulla'); await sleep(1500); ok(JSON.stringify(await linea()) === JSON.stringify(prima), 'dopo il riavvio «Annulla» non rimette l\'originale');
    // Solo tra due punti: l'inizio e la fine non si toccano
    await p.tap('[data-tour="track-compare"]'); await sleep(400); await p.tap('Ripara'); await pronta(); await p.tap('Usa quella verde'); await sleep(1500);
    const pezzo = await linea(), uguali = (a, b, n) => JSON.stringify(a.slice(0, n)) === JSON.stringify(b.slice(0, n));
    ok(uguali(pezzo, prima, 20) && uguali([...pezzo].reverse(), [...prima].reverse(), 20) && JSON.stringify(pezzo) !== JSON.stringify(prima), 'il tratto scelto non è rispettato');
    await p.js(setTracks([])); await p.reload(); ok(!p.errors.length, p.errors[0]);
    return `da ${lontano(prima).toFixed(0)} a ${max.toFixed(1)} m dal sentiero vero, al massimo ${storto.max.toFixed(1)} m da quello disegnato, anteprima in ${ms} ms senza rete, Annulla anche dopo il riavvio, solo un tratto`;
  },
  /** Difetti 120 e 123: quote con rumore di 2 m non gonfiano la salita, anche in una traccia già salvata; filtro senza tendina */
  async cima(p) {
    // Linea sopra il Sas de Pordoi (2950 m) con le quote del file 90 m troppo basse in cima
    await load(p, 'cima.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=200;i++)s+='<trkpt lat="'+(46.50053+(i-100)*0.0001).toFixed(6)+'" lon="11.80802"><ele>'+(2860-Math.abs(100-i)*3)+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
    await p.until('/cima/i.test(document.body.innerText)', 8000, 'traccia in elenco');
    const stats = async () => (await p.js(getTracks)).find(t => t.name === 'cima')?.stats;
    let s; for (let i = 0; i < 20 && !((s = await stats())?.maxElevation === 2950); i++) await sleep(500);
    ok(s?.maxElevation === 2950, `quota massima ${s?.maxElevation} m invece di 2950`);
    ok(s.elevationGain >= 380 && s.elevationGain < 480, `salita ${Math.round(s.elevationGain)} m, attesi circa 390`);
    await p.reload(); await sleep(1500); s = await stats();
    ok(s.maxElevation === 2950, `dopo il riavvio ${s.maxElevation} m`);
    return `quota massima 2950 m, salita ${Math.round(s.elevationGain)} m, uguale dopo il riavvio`;
  },
  async dislivello(p) {
    // 6 km, 1000 → 1300 → 1000 m: salita vera 300
    await load(p, 'salita.gpx', `()=>{let s='<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>';for(let i=0;i<=600;i++)s+='<trkpt lat="'+(46.45+i*0.00009).toFixed(6)+'" lon="11.77"><ele>'+(1300-Math.abs(300-i)+(i%600?(i%2?2:-2):0))+'</ele></trkpt>';return s+'</trkseg></trk></gpx>'}`);
    await p.until('/salita/i.test(document.body.innerText)', 8000, 'traccia in elenco'); await sleep(800);
    const gain = async () => (await p.js(getTracks)).find(t => t.name === 'salita').stats.elevationGain;
    const g = await gain(); ok(Math.abs(g - 300) < 10, `salita ${Math.round(g)} m invece di 300`);
    // Salvata da una versione vecchia, col valore gonfiato: alla riapertura si corregge
    const all = await p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
    all.find(t => t.name === 'salita').stats.elevationGain = 900; await p.js(setTracks(all)); await p.reload(); await sleep(1500);
    await p.tap('[data-tour="trails"]'); await sleep(500);
    const near = await p.js(`const e=document.querySelector('[data-near-track]'); return e&&{t:e.innerText,h:e.getBoundingClientRect().height}`);
    ok(near && /Filtra vicino al percorso/.test(near.t) && near.h > 30, 'filtro vicino al percorso non visibile subito');
    // Si guarda lo schermo: nell'archivio il valore nuovo arriva solo alla prima modifica
    await p.js(`[...document.querySelectorAll('button')].find(b=>b.title==='Statistiche').click()`); await sleep(900);
    const shown = Number((await p.text()).match(/Salita\s*\+(\d+)/)?.[1]); ok(Math.abs(shown - 300) < 10, `traccia già salvata: la scheda mostra ${shown} m`);
    return `salita ${Math.round(g)} m su 300 veri, traccia vecchia corretta, filtro visibile`;
  },
  /** Difetto 121: scrivendo il peso ogni cifra veniva corretta */
  async peso(p) {
    const val = () => p.js(`return document.querySelector('[aria-label="Peso Corporeo (kg)"]').value`);
    await openSettings(p); await tapRow(p, 'Il mio profilo'); await sleep(500);
    await p.js(`document.querySelector('[aria-label="Peso Corporeo (kg)"]').scrollIntoView({block:'center'})`); await sleep(400);
    ok(await p.js(`return document.querySelector('[aria-label="Peso Corporeo (kg)"]').inputMode`) === 'decimal', 'tastiera non numerica');
    await p.tap('[aria-label="Peso Corporeo (kg)"]'); await sleep(700);
    const seen = []; for (const c of '68') { await p.send('Input.insertText', { text: c }); await sleep(150); seen.push(await val()); }
    ok(seen.join() === '6,68', `si legge ${seen}`);
    await p.js('document.activeElement.blur()'); await sleep(300); ok(await val() === '68', `uscendo diventa ${await val()}`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Il mio profilo'); await sleep(500); ok(await val() === '68', 'peso perso dopo il riavvio');
    return 'si scrive 6, 68 e resta 68 dopo il riavvio';
  },
  /** Difetto 122: con la X l'avviso sparisce, resta il pallino e l'aggiornamento si ritrova in Informazioni */
  async aggiornamento(p) {
    const banner = '/Aggiornamento 99\\.0\\.0 pronto/.test(document.body.innerText)', dot = `!!document.querySelector('[data-update-dot]')`;
    await p.js(`localStorage.setItem('proexplorer_test_update','99.0.0');localStorage.removeItem('proexplorer_update_later_v1')`);
    try {
      await p.reload(); await p.until(banner, 9000, 'avviso di aggiornamento'); ok(!await p.js(`return ${dot}`), 'pallino prima della X');
      await p.tap('[aria-label="Più tardi"]'); await sleep(400); ok(!await p.js(`return ${banner}`) && await p.js(`return ${dot}`), 'dopo la X: avviso ancora lì o niente pallino');
      await p.reload(); await p.until(dot, 9000, 'pallino dopo la riapertura'); ok(!await p.js(`return ${banner}`), 'l\'avviso torna dopo la X');
      // Dalla mappa il pallino si vede sul pulsante della Lista, e nella Lista su quello delle Impostazioni
      ok(await p.js(`return !!document.querySelector('[data-tour="list"] [data-update-dot]')`), 'niente pallino sul pulsante della Lista');
      ok(await p.js(`return document.querySelectorAll('[data-update-dot]').length`) === 1, 'più di un pallino sulla mappa');
      await p.tap('[data-tour="list"]'); await sleep(700); ok(await p.js(`return !!document.querySelector('[data-tour="settings"] [data-update-dot]')`), 'nella Lista niente pallino sulle Impostazioni');
      await p.tap('[data-tour="settings"]'); await sleep(500); await tapRow(p, 'Informazioni'); await sleep(500);
      ok(await p.js('return /Versione 99\\.0\\.0 scaricata/.test(document.body.innerText)'), 'in Informazioni manca');
    } finally { await p.js(`localStorage.removeItem('proexplorer_test_update');localStorage.removeItem('proexplorer_update_later_v1')`); }
    return 'X, pallino anche dopo la riapertura, aggiornamento in Informazioni';
  },
  /** Richieste 1, 2 e 5 del 27/12/2026: Impostazioni dalla Lista e «I miei percorsi» */
  async impostazioni(p) {
    const page = `!!document.querySelector('[title="Torna alle Impostazioni"]')`, index = `/Sicurezza e SOS 112/.test(document.body.innerText)`;
    const list = `!!document.querySelector('[data-tour="settings"]')`, row = (name, title) => p.js(`const r=[...document.querySelectorAll('[data-track-list] > div')].find(e=>e.innerText.includes('${name}'));r.querySelector('[title*="${title}"]').click()`);
    const mine = async () => { await p.tap('[data-tour="settings"]'); await sleep(500); await p.tap('I miei percorsi'); await p.until(page, 4000, 'pagina dei percorsi'); };
    // Tutta la traccia nell'inquadratura e non lontanissima, con la mappa grande come lo schermo
    const framed = `(()=>{const m=window.__mlMap,b=m.getBounds();return m.getContainer().clientHeight>400&&m.getCanvas().clientHeight>400&&b.contains([11.7706,46.4769])&&m.getZoom()>9&&!m.isMoving()})()`;
    for (const n of ['uno', 'due']) { await load(p, `${n}.gpx`, gpx(400)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, `traccia ${n}`); }
    await p.tap('[aria-label="Chiudi traccia"]'); await sleep(900); await go(p, [12.6, 46.2], 12);
    await p.tap('[data-tour="list"]'); await p.until(list, 4000, 'pulsante Impostazioni nella Lista');
    ok(await p.js(`const x=k=>document.querySelector('[data-tour="'+k+'"]')?.getBoundingClientRect().x;return x('settings')<x('filters')&&x('profile')===undefined`), 'Impostazioni non è a sinistra dei Filtri');
    await mine(); const txt = await p.text(); for (const t of ['uno', 'due', ' km · ']) ok(txt.includes(t), `in «I miei percorsi» manca ${t}`);
    await row('uno', 'Nascondi'); await sleep(300); ok(await p.js(`return !!document.querySelector('[data-track-list] [title^="Mostra"]')`), 'traccia non nascosta');
    back(); await p.until(index, 4000, 'Indietro torna all\'elenco'); back(); await p.until(`!(${index})&&${list}`, 4000, 'Indietro torna alla Lista');
    await mine(); await row('due', 'Statistiche'); await p.until(`!(${page})&&document.querySelector('[data-track-stats]')&&${framed}`, 6000, 'dalla Lista alla traccia sulla mappa');
    await p.tap('[aria-label="Chiudi traccia"]'); await sleep(900); await go(p, [12.6, 46.2], 12);
    // Scheda di «tre» ancora aperta (nella Lista è solo nascosta): toccando un altro percorso deve mostrare quello
    await load(p, 'tre.gpx', gpx(400)); await p.until(`/tre/.test(document.querySelector('[aria-label="Chiudi traccia"]')?.closest('.fixed').innerText)`, 8000, 'traccia tre'); await sleep(700);
    await p.tap('[data-tour="list"]'); await p.until(list, 4000, 'Lista'); await mine(); await p.js(`[...document.querySelectorAll('[data-track-list] > div')].find(e=>e.innerText.includes('due')).querySelector('button').click()`);
    await p.until(`!(${page})&&${framed}`, 6000, 'percorso toccato, sulla mappa'); ok(await p.js(`return [...document.querySelector('[aria-label="Chiudi traccia"]').closest('.fixed').querySelectorAll('button')].find(b=>b.innerText.trim()==='due').className.includes('bg-zinc-800 ')`), 'la scheda mostra il percorso di prima');
    await p.tap('[aria-label="Chiudi traccia"]'); await sleep(900); await go(p, [12.6, 46.2], 12);
    // Togliere un percorso non sposta dalla Lista; caricarne uno porta sulla mappa
    await p.tap('[data-tour="list"]'); await p.until(list, 4000, 'Lista'); await mine(); // Difetto 143: il primo tocco chiede conferma; senza il secondo la traccia resta
    const left = () => p.js(`return document.querySelectorAll('[data-track-list] > div').length`), all = await left(), sure = 'Tocca di nuovo per rimuoverla';
    await row('uno', 'Rimuovi'); await sleep(300); ok(await left() === all && (await p.text()).includes(sure), 'tolta al primo tocco');
    await p.until(`!document.body.innerText.includes('${sure}')`, 6000, 'domanda che scade'); ok(await left() === all, 'tolta senza conferma');
    await row('uno', 'Rimuovi'); await sleep(200); await p.tap(sure); await sleep(400); ok(await left() === all - 1, 'non tolta dopo la conferma');
    ok(await p.js(`return ${page}&&${list}`), 'tolto un percorso, non si è più nella Lista');
    await load(p, 'quattro.gpx', gpx(400)); await p.until(`!(${page})&&${framed}`, 8000, 'traccia caricata dalla pagina, sulla mappa');
    await p.tap('[aria-label="Chiudi traccia"]'); await sleep(900);
    await p.tap('[data-tour="trails"]'); await sleep(500); await p.tap('I miei percorsi'); await p.until(page, 4000, 'pagina aperta dal menu Percorsi');
    for (const n of ['due', 'tre', 'quattro']) { await row(n, 'Rimuovi'); await sleep(200); await p.tap(sure); await sleep(300); }
    ok(/Nessuna traccia caricata/.test(await p.text()), 'elenco non vuoto');
    // La guida di questo menu, chiesta da dentro una sotto-pagina
    back(); await p.until(index, 4000, 'elenco'); await tapRow(p, "Guida dell'app"); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Impostazioni').click()`); await sleep(1600);
    ok(await p.js(`return ${index}&&!!document.querySelector('[data-app-tour]')`), 'la guida delle Impostazioni non parte'); await p.tap('Salta'); ok(!p.errors.length, p.errors[0]);
    return 'pulsante nella Lista, Indietro un passo alla volta, tracce aperte, nascoste, tolte e caricate dalla pagina';
  },
  /** Richiesta 14: l'omino sceglie lo sport; Explorer torna com'era. Difetto 144: il tempo segue il passo */
  async sport(p) {
    const KEYS = ['mountpro_startup_filters_v1', 'mountpro_prova_mappe_v2', 'mountpro_content_winter_v1', 'mountpro_content_satellite_v1', 'mountpro_contours_v1', 'mountpro_slopes_v1', 'mountpro_aspect_v1', 'mountpro_avalanche_layer_v1'];
    const read = () => p.js(`const g=k=>localStorage.getItem(k),u=JSON.parse(g('mountpro_user_settings_v1')||'{}');return JSON.stringify([${JSON.stringify(KEYS)}.map(g),JSON.parse(g('mountpro_startup_map_v1')||'{}').mapStyle,u.pacePreset,u.horizSpeedKmh,u.ascentSpeedMh,u.descentSpeedMh])`);
    const secs = () => p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1'))).value[0].stats.totalTimeSeconds`));
    const pick = async id => { await p.tap('[data-tour="profile"]'); await sleep(400); await p.tap(`[data-sport="${id}"]`); await sleep(1500); };
    await p.js(`localStorage.setItem('mountpro_sport_v1','{"practiced":["skitour"]}');const u=JSON.parse(localStorage.getItem('mountpro_user_settings_v1')||'{}');localStorage.setItem('mountpro_user_settings_v1',JSON.stringify({...u,pacePreset:'relaxed',horizSpeedKmh:3.2,ascentSpeedMh:280,descentSpeedMh:420,autoSaveFilters:true,autoSaveMapPosition:true}))`);
    await p.reload(); ok(!await p.js(`return !!document.querySelector('[data-tour="offline"]')`), 'c\'è ancora il pulsante delle mappe offline');
    await load(p, 'salita.gpx', '()=>{let s=\'<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>\';for(let i=0;i<200;i++)s+=`<trkpt lat="${46.47+i*1e-4}" lon="11.77"><ele>${1500+i*3}</ele></trkpt>`;return s+"</trkseg></trk></gpx>"}');
    await p.until(`document.querySelector('[aria-label="Chiudi traccia"]')?.getBoundingClientRect().top<innerHeight`, 8000, 'scheda della traccia'); await sleep(600); await p.tap('[aria-label="Chiudi traccia"]'); await sleep(1500);
    const before = await read(), slow = await secs();
    await p.tap('[data-tour="profile"]'); await sleep(500);
    // Richiesta del 28/12/2026: impostazioni e pallino solo nella Lista
    ok(await p.js(`return !/Impostazioni/.test(document.querySelector('[data-sport-menu]').innerText)`), 'le Impostazioni sono ancora nel menu dello sport');
    ok(await p.js(`const r=document.querySelector('[data-sport-menu]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<innerHeight&&!!document.elementFromPoint(r.left+30,r.bottom-30).closest('[data-sport-menu]')&&!!document.elementFromPoint(r.left+30,r.top+90).closest('[data-sport-menu]')`), 'menu dello sport tagliato o coperto');
    await p.tap('[data-sport="skitour"]'); await sleep(1500);
    const ski = JSON.parse(await read()); ok(ski[1] === 'winter' && ski[4] === 400 && ski[0][5] === '1' && /Rifugio.*Bivacco/.test(ski[0][0]), `Scialpinismo non applicato: ${JSON.stringify(ski)}`);
    ok(await p.js(`const m=window.__mlMap;return ['win-skitour'].every(l=>m.getLayer(l)||m.getLayer('ov-scialp-line'))`), 'niente itinerari di scialpinismo sulla mappa');
    const fast = await secs(); ok(fast < slow * 0.9, `tempo stimato fermo: ${slow} -> ${fast} s`);
    // Riavvio: lo sport resta acceso; la pagina «Preset sport» cambia quello che si vede
    await p.reload(); ok(await read() === JSON.stringify(ski), 'dopo il riavvio Scialpinismo è diverso');
    await openSettings(p); await tapRow(p, 'Preset sport'); await sleep(500); await p.tap('Satellite'); await sleep(500);
    ok(JSON.parse(await read())[1] === 'satellite', 'la mappa scelta nella pagina non si vede'); await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Rimetti i valori')).scrollIntoView({block:'center'})`); await sleep(400); await p.tap('Rimetti i valori'); await sleep(500); ok(JSON.parse(await read())[1] === 'winter', 'valori di partenza non rimessi');
    // Mappe offline sopra le Impostazioni: Indietro torna all'elenco, poi alla mappa
    back(); await sleep(600); await tapRow(p, 'Mappe offline'); const off = `!!document.querySelector('[data-offline-type]')`, index = `/Sicurezza e SOS 112/.test(document.body.innerText)`;
    await p.until(off, 4000, 'pagina mappe offline'); await sleep(300); back(); await p.until(`!${off}&&${index}`, 4000, 'Indietro torna alle Impostazioni'); await sleep(300); back(); await p.until(`!${index}`, 4000, 'Indietro torna alla Lista'); ok(inFront(), 'app chiusa');
    await sleep(500); await p.tap('[data-tour="list"]'); await sleep(700); await pick('explorer'); const after = await read(); ok(after === before, `Explorer non è tornato com'era:\n${before}\n${after}`);
    const again = await secs(); ok(Math.abs(again - slow) < 1, `tempo non tornato: ${slow} -> ${again}`); ok(!p.errors.length, p.errors[0]);
    return `Scialpinismo cambia mappa, livelli, filtri e passo (tempo ${Math.round(slow / 60)} -> ${Math.round(fast / 60)} min), resta dopo il riavvio; Explorer torna identico`;
  },
  /** Sport segnati nel profilo: compaiono dall'omino; preset personale con nome, scelte e filtri; toglierlo riporta a Explorer */
  async 'sport-profilo'(p) {
    const st = () => p.js(`return JSON.parse(localStorage.getItem('mountpro_sport_v1')||'{}')`);
    const map = () => p.js(`const g=k=>JSON.parse(localStorage.getItem(k)||'{}');return JSON.stringify([g('mountpro_startup_map_v1').mapStyle,g('mountpro_startup_filters_v1').selectedTypes,g('mountpro_startup_filters_v1').filterWater,g('mountpro_user_settings_v1').ascentSpeedMh,g('mountpro_prova_mappe_v2').webcams||false])`);
    const menu = () => p.js(`return [...document.querySelectorAll('[data-sport-menu] [data-sport]')].map(b=>b.dataset.sport).join()`);
    const omino = async () => { await p.tap('[data-tour="profile"]'); await sleep(500); };
    const show = async text => { await p.js(`[...document.querySelectorAll('button')].filter(b=>(b.getAttribute('aria-label')||b.innerText).includes(${JSON.stringify(text)})&&b.offsetParent).pop().scrollIntoView({block:'center'})`); await sleep(350); };
    const press1 = async text => { await show(text); await p.tap(text); await sleep(500); };
    const old = await p.js(`return JSON.stringify(localStorage)`);
    try {
      await p.js(`localStorage.removeItem('mountpro_sport_v1');const u=JSON.parse(localStorage.getItem('mountpro_user_settings_v1')||'{}');localStorage.setItem('mountpro_user_settings_v1',JSON.stringify({...u,autoSaveFilters:true,autoSaveMapPosition:true}))`); await p.reload();
      const before = await map(); await omino(); ok(await menu() === 'explorer,custom', `menu di partenza: ${await menu()}`);
      await p.tap('Scegli gli sport che pratichi'); await sleep(700); ok(await p.js(`return !!document.querySelector('[data-practiced]')`), 'il profilo non si è aperto');
      for (const n of ['Sci e snowboard', 'Trekking']) await press1(n);
      ok((await st()).practiced?.sort().join() === 'ski,trekking', `praticati: ${JSON.stringify((await st()).practiced)}`);
      back(); await sleep(500); back(); await sleep(700); await omino(); ok(await menu() === 'explorer,trekking,ski,custom', `menu: ${await menu()}`);
      ok(await p.js(`const m=document.querySelector('[data-sport-menu]'),r=m.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight`), 'menu tagliato');
      await p.tap('[data-sport="ski"]'); await sleep(1500); ok(/^\["winter",\["Rifugio"\]/.test(await map()), `sci: ${await map()}`);
      await omino(); await p.tap('[data-sport="custom"]'); await sleep(1500); ok(await map() === before, `il preset personale non parte da Explorer: ${before} ${await map()}`);
      // Nome, mappa, webcam e un filtro nascosto in un gruppo
      await openSettings(p); await tapRow(p, 'Preset sport'); await sleep(600);
      await p.js(`const i=document.querySelector('[data-sport-config="custom"] input[type=text]');i.scrollIntoView({block:'center'});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Ferrate');i.dispatchEvent(new Event('input',{bubbles:true}))`); await sleep(400);
      ok(await p.js(`return document.querySelector('[data-sport="custom"]').innerText.includes('Ferrate')`), 'il nome nuovo non si vede');
      await press1('Satellite'); await press1('Webcam'); await press1('Altri filtri'); await press1('Dotazioni e posti letto'); await press1('Acqua potabile entro 300 m');
      const mine = await map(); ok(/^\["satellite"/.test(mine) && JSON.parse(mine)[2] === true && JSON.parse(mine)[4] !== JSON.parse(before)[4], `scelte non applicate: ${mine}`);
      await p.reload(); ok(await map() === mine && (await st()).customName === 'Ferrate', `dopo il riavvio: ${await map()}`);
      await omino(); await p.tap('[data-sport="explorer"]'); await sleep(1500); ok(await map() === before, `Explorer diverso: ${before} ${await map()}`);
      // Togliere dal profilo lo sport acceso riporta a Explorer
      await omino(); await p.tap('[data-sport="ski"]'); await sleep(1200); await openSettings(p); await tapRow(p, 'Il mio profilo'); await sleep(600); await press1('Sci e snowboard'); await sleep(900);
      const end = await st(); ok(end.current === 'explorer' && end.practiced.join() === 'trekking' && await map() === before, `tolto lo sport acceso: ${end.current} ${end.practiced} ${await map()}`);
      ok(!p.errors.length, p.errors[0]); return 'sport dal profilo al menu; preset «Ferrate» con mappa, webcam e filtri suoi, resta dopo il riavvio; tolto lo sport acceso torna Explorer';
    } finally { await p.js(`const o=JSON.parse(${JSON.stringify(old)});localStorage.clear();for(const k in o)localStorage.setItem(k,o[k])`); await p.reload(); }
  },
  /** Backup e sport: un file vecchio riporta a Explorer, uno nuovo rimette lo sport salvato */
  async 'sport-backup'(p) {
    const now = () => p.js(`const g=k=>JSON.parse(localStorage.getItem(k)||'{}');return [g('mountpro_sport_v1').current??'explorer',g('mountpro_startup_map_v1').mapStyle,g('mountpro_user_settings_v1').ascentSpeedMh].join()`);
    const give = async data => { await p.file('input[accept*="json"]', 'backup.json', `()=>${JSON.stringify(JSON.stringify(data))}`); await sleep(1500); };
    await p.js(`localStorage.setItem('mountpro_sport_v1','{"practiced":["skitour"]}')`); await p.reload(); const before = (await now()).split(',');
    await p.tap('[data-tour="profile"]'); await sleep(400); await p.tap('[data-sport="skitour"]'); await sleep(1200); ok(await now() === 'skitour,winter,400', `Scialpinismo: ${await now()}`);
    await give({ userSettings: { ascentSpeedMh: 325 } }); ok(await now() === `explorer,${before[1]},325`, `file vecchio: ${await now()}`);
    await give({ sport: { current: 'skitour', saved: { skitour: { mapStyle: 'satellite', pace: { ascentSpeedMh: 450 } } } } }); ok(await now() === 'skitour,satellite,450', `file nuovo: ${await now()}`);
    await give({ sport: { current: 'explorer', saved: { explorer: { mapStyle: 'outdoor', pace: { ascentSpeedMh: Number(before[2]) || 350 } } } } }); ok((await now()).startsWith('explorer,outdoor'), `ritorno: ${await now()}`);
    ok(!p.errors.length, p.errors[0]); return 'file vecchio: torna Explorer col suo passo; file nuovo: torna lo sport salvato';
  },
  /** Difetto 104: col telefono pieno la WebView cancella l'archivio; tracce, tappe e punti salvati tornano dalla copia */
  async 'copia-personale'(p) {
    await p.js(setTracks([])); await p.reload();
    await load(p, 'copia.gpx', gpx(3000)); await p.until('/copia/i.test(document.body.innerText)', 8000, 'traccia in elenco'); await sleep(1500);
    const wipe = stores => p.js(`return await new Promise((si,no)=>{const r=indexedDB.open('MountProDB');r.onsuccess=()=>{const d=r.result,t=d.transaction(${JSON.stringify(stores)},'readwrite');${JSON.stringify(stores)}.forEach(n=>t.objectStore(n).clear());t.oncomplete=()=>{d.close();si(true)};t.onerror=()=>no(t.error)};r.onerror=()=>no(r.error)})`);
    await wipe(['pois', 'offline_state']); ok(!(await p.js(getTracks))?.length, 'archivio non cancellato: la prova non vale');
    await p.reload(); await p.until('/copia/i.test(document.body.innerText)||true', 3000, ''); await sleep(1500);
    const back = (await p.js(getTracks)) || []; ok(back.some(t => t.name === 'copia' && t.n === 3000), 'traccia non tornata dopo la cancellazione dell\'archivio');
    await p.js(setTracks([])); await p.reload(); await sleep(800); ok(!((await p.js(getTracks)) || []).length, 'una traccia tolta apposta è tornata');
    return 'archivio cancellato: traccia di 3000 punti tornata intera; tolta apposta non torna';
  },
  /** Richiesta 33: GPX aperto da un'altra app, con l'app chiusa e con un pannello aperto; le tracce salvate restano */
  async 'gpx-da-fuori'(p, ctx) {
    const write = (name, make) => p.js(`await Capacitor.nativePromise('Filesystem','writeFile',{path:'${name}',directory:'CACHE',encoding:'utf8',data:(${make})()})`);
    // Tipo generico, come lo danno molte app; il file sta nella cache dell'app di prova, che può leggerlo da sola
    const open = name => adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', `content://${PKG}.fileprovider/my_cache_images/${name}`, '-t', 'application/octet-stream', '-n', `${PKG}/it.mountpro.explorer.MainActivity`);
    const names = async () => ((await p.js(getTracks)) || []).map(t => `${t.name}:${t.n}`).join(' ');
    const sheet = name => `document.querySelector('[data-track-stats]')&&document.body.innerText.includes('${name}')`;
    await load(p, 'salvata.gpx', gpx(300)); await p.until(sheet('salvata'), 8000, 'traccia di partenza'); await sleep(600);
    await write('chiusa.gpx', gpx(500)); await write('aperta.gpx', gpx(700)); await write('finto.bin', `()=>'questo non e un percorso'`);
    p.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(500); open('chiusa.gpx'); await launch(); ctx.p = p = await Page.open(); await p.ready();
    await p.until(sheet('chiusa'), 12000, 'scheda del file che ha avviato l\'app'); await sleep(800);
    ok(await names() === 'salvata:300 chiusa:500', `app chiusa: ${await names()}`);
    await p.tap('[aria-label="Chiudi traccia"]'); await sleep(600); await openSettings(p); open('aperta.gpx');
    await p.until(`${sheet('aperta')}&&!/Sicurezza e SOS 112/.test(document.body.innerText)`, 8000, 'scheda al posto delle Impostazioni'); await sleep(800);
    ok(await names() === 'salvata:300 chiusa:500 aperta:700', `app aperta: ${await names()}`);
    open('finto.bin'); await p.until(`/non è un GPX/.test(document.body.innerText)`, 6000, 'avviso per un file che non è un GPX');
    await p.reload(); await sleep(1500); ok(await names() === 'salvata:300 chiusa:500 aperta:700', `dopo il riavvio: ${await names()}`);
    for (const f of ['chiusa.gpx', 'aperta.gpx', 'finto.bin']) await p.js(`await Capacitor.nativePromise('Filesystem','deleteFile',{path:'${f}',directory:'CACHE'}).catch(()=>{})`);
    return 'app chiusa, app aperta sulle Impostazioni, file sbagliato con avviso, nessun doppione dopo il riavvio';
  },
  /** Richieste 17, 25 e 26: uscita registrata con punti finti. Pausa, app chiusa a metà, percorso seguito, avviso, salvataggio. */
  async registrazione(p, ctx) {
    for (const g of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS', 'ACTIVITY_RECOGNITION']) adb('shell', 'pm', 'grant', PKG, `android.permission.${g}`);
    const rec = (method, args = {}) => p.js(`return await Capacitor.nativePromise('Recorder','${method}',${JSON.stringify(args)})`);
    const card = `(document.querySelector('[data-record-card]')?.innerText||'')`, notes = () => adb('shell', `dumpsys notification | grep -A 70 'NotificationRecord(.*pkg=${PKG} ' | grep -E 'NotificationRecord|channel=|\\[[0-9]\\] "'; true`).split('NotificationRecord(').filter(n => n.includes(`pkg=${PKG} `));
    const T0 = Date.now() - 3600000, M = 1 / 111195;
    // Verso nord da un punto vicino a Canazei: 6 m ogni 5 secondi, un metro di salita ogni punto
    const walk = (from, to, east = 0) => rec('feed', { fixes: Array.from({ length: to - from }, (_, k) => [T0 + (from + k) * 5000, 46.4769 + (from + k) * 6 * M, 11.7706 + east * M * 1.45, 5, 1400 + from + k, 1.2]) });
    if ((await rec('status')).state !== 'none') { await rec('command', { action: 'ferma' }); await sleep(800); await rec('discard'); }
    await p.js(setTracks([])); await p.reload();
    await rec('feed', { fixes: [] });
    await p.tap('[data-tour="trails"]'); await p.until(`document.querySelector('[data-record-start]')`, 4000, 'pulsante Registra'); await sleep(400); await p.tap('[data-record-start]');
    await p.until(`/In attesa del GPS|Posizione spenta/.test(${card})`, 6000, 'barra dell\'uscita'); // i punti li dà la prova: la posizione del telefono può restare spenta
    let s = await walk(0, 100);
    ok(Math.abs(s.meters - 594) < 12 && Math.abs(s.up - 99) < 4, `100 punti: ${Math.round(s.meters)} m, salita ${Math.round(s.up)}`);
    await p.until(`${card}.includes('0,6 km')`, 4000, 'distanza nella barra');
    ok(notes().some(n => /Pausa/.test(n) && /Ferma/.test(n)), 'notifica con Pausa e Ferma');
    // Pausa: i punti non contano
    await p.tap('[data-record-toggle]'); await p.until(`document.querySelector('[data-record-pause]')`, 3000, 'dati aperti'); await sleep(300);
    await p.tap('[data-record-pause]'); await p.until(`${card}.includes('In pausa')`, 4000, 'pausa'); await walk(100, 110);
    ok((await rec('status')).count === s.count, 'in pausa niente punti');
    await p.tap('[data-record-pause]'); await p.until(`document.querySelector('[data-record-pause]')?.innerText==='Pausa'`, 4000, 'ripresa');
    s = await walk(110, 160); const before = [s.count, Math.round(s.meters), Math.round(s.up)].join();
    // App chiusa con la forza: riaprendola l'uscita continua da sola
    p.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(700); await launch(); ctx.p = p = await Page.open(); await p.ready();
    await p.until(`${card}.includes('km')`, 10000, 'uscita ripresa'); await sleep(1200); s = await rec('status');
    ok(s.alive && s.state === 'recording' && [s.count, Math.round(s.meters), Math.round(s.up)].join() === before, `dopo la chiusura ${[s.count, Math.round(s.meters), Math.round(s.up)]} invece di ${before}`);
    // Percorso seguito: 40 secondi a 90 m avvisano, il ritorno pure
    const lat = Array.from({ length: 301 }, (_, i) => 46.4769 + i * 6 * M), m = lat.map((_, i) => i * 6);
    await rec('follow', { route: { id: 'finto', name: 'Percorso di prova', lat, lng: lat.map(() => 11.7706), m, upLeft: m.map(v => 300 - v / 6) } });
    s = await walk(160, 170); ok(!s.route.out && s.route.away < 3 && Math.abs(s.route.left - 786) < 15, `sul percorso: ${JSON.stringify(s.route)}`);
    // Richiesta 70: la misura accesa, ritoccata, spegne l'avviso; accesa di nuovo avvisa, tutto a uscita in corso
    const alarm = async on => {
      await p.tap('[data-tour="list"]'); await p.until(`document.querySelector('[data-tour="settings"]')`, 4000, 'Lista'); await sleep(400); await p.tap('[data-tour="settings"]'); await sleep(500); await p.tap('Registrazione');
      const lit = `[...document.querySelectorAll('[aria-label="Avviso fuori percorso"] [aria-checked="true"]')].map(e=>e.innerText.trim()).join()`;
      await p.until(`document.querySelector('[data-record-settings]')`, 4000, 'pagina Registrazione'); await sleep(400);
      if ((await p.js(`return ${lit}`) === '50 m') !== on) { await p.js(`document.querySelector('[aria-label="Avviso fuori percorso"]').scrollIntoView({block:'center'})`); await sleep(300); await p.tap('[aria-label="Avviso fuori percorso"] button:nth-child(2)'); await sleep(500); }
      ok(await p.js(`return ${lit}`) === (on ? '50 m' : ''), `avviso ${on ? 'acceso' : 'spento'}: ${await p.js(`return ${lit}`) || 'niente'}`);
      ok(await p.js(`return document.querySelector('[data-record-settings]').innerText.includes('Nessun avviso quando ti allontani')`) !== on, 'il testo non dice se l\'avviso è spento');
      back(); await sleep(500); back(); await sleep(500); await p.tap('[data-tour="list"]'); await p.until(`document.querySelector('[data-record-card]')`, 4000, 'ritorno alla mappa'); await sleep(400);
    };
    await alarm(false); s = await walk(170, 178, 90); ok(!s.route.out && s.route.away > 80 && !notes().some(n => /channel=fuori-percorso/.test(n)), `avviso spento, ma avvisa: ${JSON.stringify(s.route)}`);
    await walk(178, 186); await alarm(true);
    s = await walk(186, 194, 90); ok(s.route.out, 'fuori percorso non visto');
    await p.until(`${card}.includes('Fuori percorso')`, 4000, 'barra rossa'); ok(notes().some(n => /channel=fuori-percorso/.test(n)), 'notifica fuori percorso');
    s = await walk(194, 206); ok(!s.route.out, 'ritorno non visto');
    // Fine: si salva e l'originale si cancella solo dopo
    await p.tap('[data-record-toggle]'); await p.until(`document.querySelector('[data-record-stop]')`, 3000, 'pulsante Ferma'); await sleep(300); await p.tap('[data-record-stop]');
    await p.until(`document.querySelector('[data-record-save]')`, 4000, 'pulsante Salva'); await sleep(300); const count = (await rec('status')).count; await p.tap('[data-record-save]');
    await p.until(`!document.querySelector('[data-record-card]')&&document.querySelector('[data-track-stats]')`, 15000, 'traccia salvata al posto della barra'); await sleep(500);
    const saved = (await p.js(getTracks)) || [];
    ok(saved.length === 1 && saved[0].n === count && /^Uscita /.test(saved[0].name), `salvata: ${JSON.stringify(saved.map(t => [t.name, t.n]))}, punti ${count}`);
    ok((await rec('status')).state === 'none' && !notes().length, 'uscita e notifiche chiuse');
    return `${count} punti: pausa, chiusura forzata, percorso seguito, avviso fuori percorso spento e riacceso, salvataggio`;
  },
  /** Richiesta 18: posto con gli avvisi accesi, previsione finta con un temporale, notifica una volta sola, stato in Impostazioni */
  // Bollettino valanghe (richiesta 63): dati finti, uguali per tutte le zone, così la prova vale anche d'estate
  async bollettino(p) {
    const T = k => `[data-tour="${k}"]`, PAGE = '[data-avalanche-page]', H = 3600000, now = Date.now(), iso = t => new Date(t).toISOString();
    const ids = JSON.parse(fs.readFileSync(new URL('../../public/data/avalanche-regions.json', import.meta.url), 'utf8')).features.map(f => f.properties.id);
    const day = (id, from, to, top) => ({ regionId: id, regionName: `Zona ${id}`, provider: 'Prova', providerUrl: '', validFrom: iso(from), validTo: iso(to), publishedAt: iso(from), maxDanger: top, ratings: [{ level: top, period: 'all_day', lower: 1200 }, { level: 1, period: 'all_day', upper: 1200 }], problems: [{ type: 'wind_slab', aspects: [], size: 2, frequency: 'some', period: 'all_day', lower: 1200 }], highlights: 'Frase principale.', activity: 'Testo valanghe.', snowpack: 'Testo manto.', tendency: 'Testo tendenza.' });
    const set = JSON.stringify({ fetchedAt: iso(now), byRegion: Object.fromEntries(ids.map(id => [id, [day(id, now - 6 * H, now + 14 * H, 3), day(id, now + 14 * H, now + 38 * H, 2)]])) });
    const seed = () => p.js(`localStorage.setItem('mountpro_avalanche_bulletins_v1',${JSON.stringify(set)});localStorage.setItem('mountpro_avalanche_layer_v1','1')`);
    const text = k => p.js(`return document.querySelector(${JSON.stringify(k)})?.innerText.replace(/\\s+/g,' ')||''`), gone = m => p.until(`!document.querySelector('${PAGE}')`, 3000, m);
    try {
      // Dal meteo: riga, pagina, domani, altra zona, Indietro torna al meteo
      await seed(); await p.reload(); await go(p, [11.7706, 46.4769], 10); await p.tap(T('weather-chip')); await p.until(`document.querySelector('[data-weather-page] [data-avalanche-row]')`, 5000, 'riga nel meteo'); await sleep(500);
      ok(/3|Marcato sopra 1200 m/.test(await text('[data-weather-page] [data-avalanche-row]')), 'grado nella riga');
      await p.tap('[data-weather-page] [data-avalanche-row]'); await p.until(`document.querySelector('${PAGE}')`, 3000, 'pagina dal meteo'); await sleep(700); scatta('bollettino');
      const zone = await p.js(`return document.querySelector('${PAGE}').dataset.zone`); let page = await text(PAGE);
      for (const t of ['Vale fino a', '3 Marcato', 'Neve ventata', 'Frase principale', 'Testo manto']) ok(page.includes(t), `manca «${t}»`);
      const small = await p.js(`${FINGER}return [...document.querySelectorAll('${PAGE} button')].filter(e=>{const r=e.getBoundingClientRect();return r.top>60&&r.bottom<innerHeight-60&&!e.disabled&&(f=>f.h<43.5||f.w<43.5)(finger(e))}).map(e=>e.innerText||e.ariaLabel).join()`); ok(!small, `pulsanti piccoli: ${small}`);
      await p.tap('[data-bulletin-day="domani"]'); await sleep(300); ok((await text(PAGE)).includes('2 Moderato'), 'domani non cambia il grado');
      await p.js(`document.querySelector('[data-other-zone]').scrollIntoView({block:'center'})`); await sleep(300); await p.tap('[data-other-zone]'); await sleep(500);
      ok(await p.js(`return document.querySelector('${PAGE}').dataset.zone`) !== zone && await p.js(`return document.querySelector('[data-avalanche-scroll]').scrollTop`) === 0, 'l\'altra zona non si apre dall\'inizio');
      back(); await gone('Indietro non chiude la pagina'); ok(await p.js(`return !!document.querySelector('[data-weather-page]')`), 'Indietro ha chiuso anche il meteo'); back(); await sleep(600);
      // Dalla mappa: il tocco apre la zona da lontano, da vicino no
      const middle = await p.js(`const r=document.querySelector('.maplibregl-canvas').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
      await p.tapXY(...middle); await p.until(`document.querySelector('${PAGE}')`, 3000, 'pagina dal tocco sulla zona'); await sleep(400); ok(!await p.js(`return !!document.querySelector('[data-point-slope]')`), 'controllo di un punto che nessuno ha scelto');
      await p.tap('[aria-label="Chiudi bollettino"]'); await gone('la X non chiude la pagina');
      await go(p, [11.7706, 46.4769], 14); await p.tapXY(...middle); await sleep(800); ok(!await p.js(`return !!document.querySelector('${PAGE}')`), 'da vicino il tocco apre il bollettino');
      // Da un punto ripido sotto il Sass Pordoi: pendio nella scheda, giudizio nella pagina
      await go(p, [11.8155, 46.4985], 15); await press(p, ...middle); await p.until(`document.querySelector('[data-point-card]')`, 5000, 'scheda del punto'); await sleep(600);
      await p.js(`document.querySelector('[data-point-card] .lucide-chevron-up')?.closest('button').click()`); await p.until(`/\\d+°/.test(document.querySelector('[data-slope]')?.innerText||'')`, 8000, 'pendio nella scheda'); await sleep(300); scatta('bollettino-punto');
      const slope = await text('[data-slope]'); await p.js(`document.querySelector('[data-point-card] [data-avalanche-row]').click()`); await p.until(`document.querySelector('${PAGE} [data-verdict]')`, 8000, 'giudizio sul pendio');
      const verdict = await p.js(`return document.querySelector('[data-verdict]').dataset.verdict`), deg = parseInt(slope); ok(deg < 30 || verdict !== 'ok', `${slope}: ${verdict}`);
      back(); await gone('Indietro dalla scheda'); ok(await p.js(`return !!document.querySelector('[data-point-card]')`), 'Indietro ha chiuso anche la scheda');
      // Nel pianificatore: tratti critici
      await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[{id:'b1',name:'Partenza',lat:46.4878,lng:11.8122,altitude:null},{id:'b2',name:'Arrivo',lat:46.4590,lng:11.8625,altitude:null}],updatedAt:Date.now()}));await q(st('readwrite').put({key:'tour_loop_v1',value:false,updatedAt:Date.now()}))`));
      await p.reload(); await go(p, [11.835, 46.475], 13); await p.until(`document.querySelector('${T('tour-header')} button')`, 8000, 'percorso in sospeso'); await sleep(1500); await p.tap(`${T('tour-header')} button.flex-1`); await p.until(`/\\d+ (min|h)\\b/.test(document.querySelector('[data-planner-stats]')?.innerText||'')`, 20000, 'percorso calcolato');
      await sleep(600); if (!await p.js(`return !!document.querySelector('[data-planner-sheet]')`)) await p.tap('[data-planner-head]');
      await p.until(`document.querySelector('[data-planner-sheet] [role="tablist"]')`, 4000, 'scheda del pianificatore'); await p.js(`[...document.querySelectorAll('[data-planner-sheet] [role="tablist"] button')].find(b=>b.innerText.startsWith('Dettagli')).click()`);
      await p.until(`!['cerco',undefined].includes(document.querySelector('[data-avalanche-route]')?.dataset.avalancheRoute)`, 15000, 'tratti critici'); await p.js(`document.querySelector('[data-avalanche-route]').scrollIntoView({block:'center'})`); await sleep(400); scatta('bollettino-percorso');
      const route = await p.js(`return document.querySelector('[data-avalanche-route]').dataset.avalancheRoute`); ok(/^\d+$/.test(route), `percorso: ${route}`);
      return `riga, pagina, domani, altra zona, tocco sulla zona; ${slope}: ${verdict}; ${route} tratti critici sul percorso`;
    } finally { await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`)); }
  },
  async 'avvisi-meteo'(p) {
    adb('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS');
    const call = (method, args = {}) => p.js(`return await Capacitor.nativePromise('WeatherAlerts','${method}',${JSON.stringify(args)})`), KEY = 'mountpro_weather_places_v1';
    const notes = () => adb('shell', `dumpsys notification | grep -A 70 'NotificationRecord(.*pkg=${PKG} ' | grep -E 'NotificationRecord|channel=avvisi'; true`).split('NotificationRecord(').filter(n => n.includes(`pkg=${PKG} `)).length;
    const hour = Math.floor(Date.now() / 3600000) * 3600, n = 144, fill = v => Array(n).fill(v);
    const reply = storm => JSON.stringify({ timezone: 'Europe/Rome', hourly: { time: Array.from({ length: n }, (_, i) => hour + (i - 80) * 3600), temperature_2m: fill(8), apparent_temperature: fill(8), weather_code: Array.from({ length: n }, (_, i) => (storm && i >= 84 && i < 86 ? 95 : 1)), precipitation: fill(0), snowfall: fill(0), wind_gusts_10m: fill(10), visibility: fill(20000) } });
    const prima = await p.js(`return localStorage.getItem('${KEY}')`);
    try {
      await p.js(`localStorage.setItem('${KEY}',JSON.stringify([{name:'Canazei',lat:46.4769,lng:11.7706}]))`); await p.reload(); await call('feed', { forget: true, reply: reply(false) }).catch(() => {});
      await openSettings(p); await tapRow(p, 'Avvisi meteo'); await p.until(`document.querySelector('[data-alert-settings]')`, 4000, 'pagina degli avvisi'); await sleep(400);
      ok(await p.js(`return document.querySelectorAll('[data-alert-settings] [role=switch][aria-checked=true]').length`) === 9, 'gli otto pericoli e le valanghe non sono accesi');
      await p.tap('[data-alert-settings] [aria-label="Canazei"]'); await p.until(`document.querySelector('[data-alert-status]')`, 4000, 'stato del controllo'); await sleep(2500);
      ok(adb('shell', `dumpsys jobscheduler | grep 'JOB #' | grep '${PKG}/.*WeatherWatchJob'; true`), 'controllo ogni 3 ore non pianificato');
      await call('feed', { forget: true, reply: reply(false) }); await sleep(500); ok(notes() === 0, 'avviso senza pericoli');
      const s = await call('feed', { reply: reply(true) }); ok(s.dangers?.length === 1 && /^Temporali /.test(s.dangers[0].text), `pericoli: ${JSON.stringify(s)}`);
      await sleep(500); ok(notes() === 1, `notifiche: ${notes()}`);
      await p.until(`/Canazei: Temporali/.test(document.querySelector('[data-alert-status]')?.innerText)`, 7000, 'pericolo in Impostazioni');
      await p.tap('[data-alert-settings] [aria-label="Temporali"]'); await sleep(500);
      ok(!(await call('feed', { reply: reply(true) })).dangers.length, 'pericolo spento ma segnalato'); await p.tap('[data-alert-settings] [aria-label="Temporali"]'); await sleep(300);
      // Valanghe (richiesta 63): un avviso solo se il grado cambia rispetto a ieri
      const zone = await p.js(`const f=(await (await fetch('/data/avalanche-regions.json')).json()).features;const ins=(x,y,r)=>{let i=false;for(let a=0,b=r.length-1;a<r.length;b=a++){const [xi,yi]=r[a],[xj,yj]=r[b];if(yi>y!==yj>y&&x<((xj-xi)*(y-yi))/(yj-yi)+xi)i=!i}return i};return f.find(z=>z.geometry.coordinates.some(c=>ins(11.7706,46.4769,c[0]))).properties.id`);
      const danger = v => JSON.stringify({ bulletins: [{ regions: [{ regionID: zone }], dangerRatings: [{ mainValue: 'low', elevation: { upperBound: '2200' } }, { mainValue: v, elevation: { lowerBound: '2200' } }] }] });
      await call('feed', { forget: true, reply: reply(false) });
      await call('feed', { today: danger('moderate'), yesterday: danger('moderate') }); await sleep(500); ok(notes() === 0, 'avviso valanghe senza cambiamenti');
      const a = await call('feed', { today: danger('considerable'), yesterday: danger('moderate') }); ok(a.avalanche?.zones?.[0]?.level === 3, `valanghe: ${JSON.stringify(a.avalanche)}`);
      await sleep(500); ok(notes() === 1 && /in aumento: da 2 Moderato a 3 Marcato sopra 2200 m/.test(adb('shell', `dumpsys notification --noredact | grep -A 70 'pkg=${PKG} ' | grep 'android.text'; true`)), 'avviso valanghe in aumento');
      await call('feed', { today: danger('considerable'), yesterday: danger('moderate') }); await sleep(400); ok(notes() === 1, 'avviso valanghe ripetuto');
      await p.tap('[data-alert-settings] [aria-label="Canazei"]'); await sleep(600);
      ok(!adb('shell', `dumpsys jobscheduler | grep 'JOB #' | grep '${PKG}/.*WeatherWatchJob'; true`), 'senza posti il controllo resta pianificato');
      return `${s.dangers[0].text}: una notifica, poi pericolo spento; valanghe da 2 a 3: una notifica; posto spento`;
    } finally { await p.js(prima === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}',${JSON.stringify(prima)})`); await call('feed', { forget: true, reply: reply(false) }).catch(() => {}); await p.reload(); }
  },
  async 'gpx-rotto'(p) {
    const cases = {
      vuoto: `()=>''`, 'non xml': `()=>'\\x00\\x01ciao'`, 'html': `()=>'<html><body>404</body></html>'`,
      'tagliato a metà': `()=>(${gpx(400)})().slice(0,12000)`,
      'quota non numerica': `()=>(${gpx(50)})().replace(/<ele>\\d+/,'<ele>abc')`,
      'punto senza coordinate': `()=>(${gpx(50, '<trkpt><ele>1</ele></trkpt>')})()`,
    };
    const bad = [], fine = [];
    for (const [name, make] of Object.entries(cases)) {
      await p.js(setTracks([])); await p.reload(); p.errors.length = 0;
      await load(p, `${name}.gpx`, make); await sleep(500);
      const msg = await p.js('return (document.body.innerText.match(/Nessuna traccia valida trovata|Errore nel caricamento[^\\n]*|incomplet[^\\n]*|danneggiat[^\\n]*/i)||[])[0]||null');
      await sleep(400);
      const t = (await p.js(getTracks))[0];
      const nan = t && Object.entries(t.stats).filter(([k, v]) => ['totalDistance', 'elevationGain', 'elevationLoss', 'totalTimeSeconds'].includes(k) && !Number.isFinite(v)).map(([k]) => k);
      if (p.errors.length) bad.push(`${name}: ${p.errors[0]}`);
      else if (t && (nan.length || t.bad)) bad.push(`${name}: ${nan.length ? 'valori non validi ' + nan : t.bad + ' punti a 0,0'}`);
      else if (t && t.stats.minElevation < 1000) bad.push(`${name}: quota minima falsa ${t.stats.minElevation} m`);
      else if (!msg) bad.push(`${name}: ${t ? `caricati ${t.n} punti` : 'nessuna traccia'} senza avviso`);
      else fine.push(name);
    }
    ok(!bad.length, `${bad.join('; ')} (a posto: ${fine.join(', ')})`);
    return `messaggio chiaro in tutti i ${fine.length} casi`;
  },
  async 'gpx-enorme'(p) {
    const N = 150000;
    await p.js('window.__max=0; let l=performance.now(); (function f(){const n=performance.now(); __max=Math.max(__max,n-l); l=n; requestAnimationFrame(f)})()');
    const t0 = Date.now(); await load(p, 'enorme.gpx', gpx(N));
    await p.until('/enorme/i.test(document.body.innerText)', 60000, 'traccia enorme caricata');
    const ms = Date.now() - t0; await sleep(4000);
    const block = Math.round(await p.js('return __max'));
    const t = (await p.js(getTracks)).find(t => t.name === 'enorme'); ok(t?.n === N, 'non salvata intera');
    const r0 = Date.now(); await p.reload(); const re = Date.now() - r0;
    ok(ms < 15000, `caricamento in ${ms} ms, blocco massimo ${block} ms`);
    return `${N} punti in ${ms} ms, blocco più lungo ${block} ms, riapertura ${re} ms`;
  },
  async 'mappa-offline'(p) {
    await p.reload(SENZA_RETE);
    // La mappa scelta dal proprietario può avere poche voci accese: si conta su Montagna (alla fine le scelte tornano com'erano)
    await p.tap('[data-tour="layers"]'); await sleep(450); await p.tap('[aria-label="Mappa Montagna"]'); await sleep(350); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450);
    await go(p, CANAZEI, 13); await p.until('__mlMap.areTilesLoaded()', 15000, 'tessere caricate'); await sleep(500);
    // «Tessere caricate» può essere vero prima ancora che vengano chieste: si aspetta che il numero sia fermo
    let n = await drawn(p); for (let i = 0, fermo = 0; i < 25 && fermo < 3; i++) { await sleep(300); const m = await drawn(p); fermo = m === n && m > 200 ? fermo + 1 : 0; n = m; }
    ok(n > 200, `solo ${n} elementi disegnati`);
    // Le scritte compaiono poco dopo il disegno: con l'APK compresso, più veloce, la prova guardava troppo presto
    const ms = await p.until('__mlMap.queryRenderedFeatures().some(f=>/Canazei/.test(JSON.stringify(f.properties)))', 4000, 'nome Canazei');
    // Fuori zona c'è OpenStreetMap: chiara, non più a colori invertiti (difetto 201)
    await go(p, [2.4, 46.5], 9); await p.until("__mlMap.getLayoutProperty('base-osm','visibility')==='visible'", 5000, 'OpenStreetMap fuori zona');
    ok(await p.js("return __mlMap.getPaintProperty('base-osm','raster-brightness-min')<__mlMap.getPaintProperty('base-osm','raster-brightness-max')"), 'fuori zona la mappa è scura'); await go(p, CANAZEI, 13); await sleep(800); // la posizione resta salvata per la prova dopo
    return `${n} elementi disegnati a Canazei senza rete, nome dopo ${ms} ms; fuori zona mappa chiara`;
  },
  async 'mappa-incompleta'(p) {
    const F = 'montagna-nordest.pmtiles', out = [];
    await p.js(opfs(`const h=await d.getFileHandle('${F}'); await h.move(d,'${F}.buona')`));
    try {
      for (const [name, body] of [['tagliata a 60 MB', `src.slice(0,60e6)`], ['rovinata', `new Blob([new Uint8Array(1e6)])`]]) {
        await p.js(opfs(`const src=await (await d.getFileHandle('${F}.buona')).getFile(); const h=await d.getFileHandle('${F}',{create:true}); await (${body}).stream().pipeTo(await h.createWritable())`));
        p.errors.length = 0;
        let stato = 'mappa pronta';
        await p.reload().catch(e => { stato = e.message; });
        await go(p, CANAZEI, 13).catch(() => {}); await sleep(3000);
        const txt = await p.text();
        const msg = /Mappa danneggiata sul telefono|Mappa aggiornata disponibile/i.exec(txt)?.[0] ?? 'NESSUN AVVISO';
        out.push({ name, stato, msg, n: await drawn(p).catch(() => 0), err: p.errors[0] });
      }
    } finally {
      await p.js(opfs(`await d.removeEntry('${F}').catch(()=>{}); await (await d.getFileHandle('${F}.buona')).move(d,'${F}')`));
      await p.reload();
    }
    const txt = out.map(o => `${o.name}: ${o.stato}, avviso «${o.msg}», ${o.n} elementi${o.err ? ', ' + o.err : ''}`).join(' | ');
    ok(out.every(o => o.stato === 'mappa pronta' && !o.err && /danneggiat/i.test(o.msg)), txt);
    return txt;
  },
  /** Difetto 151: senza la mappa Montagna, sceglierla apre Mappe offline; il menu Mappe restava aperto e ne copriva la parte bassa */
  async 'montagna-assente'(p) {
    const F = 'montagna-nordest.pmtiles', KEYS = ['mountpro_startup_map_v1', 'mountpro_prova_mappe_v2'], page = `!!document.querySelector('[data-offline-type]')`, sheet = `!!document.querySelector('[data-maps-sheet]')`;
    const start = await p.js(`return ${JSON.stringify(KEYS)}.map(k=>[k,localStorage.getItem(k)])`);
    await p.js(opfs(`await (await d.getFileHandle('${F}')).move(d,'${F}.buona')`));
    const plane = on => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable'); plane(true); // con la rete si legge online (scenario mappa-online)
    try {
      await p.js(`await caches.delete('mountpro-mappa-online-v1')`); await sleep(1200); await p.reload(); p.errors.length = 0;
      await p.tap('[data-tour="layers"]'); await sleep(500); await p.tap('[aria-label="Mappa Satellite"]'); await sleep(400); ok(await p.js(`return ${sheet}`), 'cambiare mappa chiude il menu');
      await p.tap('[aria-label="Mappa Montagna"]'); await p.until(page, 4000, 'Mappe offline aperta'); await sleep(500);
      const over = await p.js(`return [.3,.5,.7,.95].filter(y=>document.elementFromPoint(innerWidth/2,innerHeight*y)?.closest('[data-maps-sheet]')).length`); ok(!over, 'il menu Mappe copre Mappe offline');
      back(); await p.until(`!${page}`, 4000, 'Indietro chiude Mappe offline'); await sleep(300); ok(!(await p.js(`return ${sheet}`)), 'Indietro non torna alla mappa: il menu è ancora aperto');
      ok(!p.errors.length, p.errors[0]); return 'senza la mappa Montagna e senza rete si apre Mappe offline tutta visibile; Indietro torna alla mappa';
    } finally {
      plane(false);
      await p.js(opfs(`await d.removeEntry('${F}').catch(()=>{}); await (await d.getFileHandle('${F}.buona')).move(d,'${F}')`));
      await p.reload(`if(!sessionStorage.__mon){sessionStorage.__mon=1;for(const [k,v] of ${JSON.stringify(start)})v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}`); await p.js('sessionStorage.removeItem("__mon")');
    }
  },
  async 'mappa-online'(p) {
    // Senza i file scaricati la Montagna si legge dalla rete dallo stesso file: deve disegnare le stesse cose (richiesta 46). Serve la rete vera
    const FILES = ['montagna-nordest.pmtiles', 'rilievo-nordest.pmtiles'], STORE = 'mountpro-mappa-online-v1', KEYS = ['mountpro_startup_map_v1', 'mountpro_prova_mappe_v2'];
    const start = await p.js(`return ${JSON.stringify(KEYS)}.map(k=>[k,localStorage.getItem(k)])`), plane = on => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable');
    // Le scritte dipendono dall'ordine di arrivo: si confrontano linee e aree, livello per livello
    const lines = `(()=>{const o={};for(const f of __mlMap.queryRenderedFeatures()){if(f.layer.type==='symbol'||f.source!=='outdoor')continue;(o[f.layer.id]??=new Set()).add(JSON.stringify(f.properties))}return Object.entries(o).map(([k,v])=>k+':'+[...v].sort().join()).sort()})()`;
    const used = `const c=await caches.open('${STORE}');let n=0,b=0;for(const k of await c.keys()){n++;b+=(await (await c.match(k)).arrayBuffer()).byteLength}return [n,b]`;
    const montagna = async () => { await p.tap('[data-tour="layers"]'); await sleep(450); await p.tap('[aria-label="Mappa Montagna"]'); await sleep(350); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450); };
    const view = async (at, zoom, what) => { const t = Date.now(); await go(p, at, zoom); await sleep(250); await p.until('__mlMap.areTilesLoaded()', 25000, what); const ms = Date.now() - t; await sleep(900); return { ms, seen: await p.js(`return ${lines}`) }; };
    await montagna(); const saved = await view(CANAZEI, 13, 'mappa salvata');
    ok(saved.seen.length > 5, `solo ${saved.seen.length} livelli disegnati con la mappa salvata`);
    for (const f of FILES) await p.js(opfs(`await (await d.getFileHandle('${f}')).move(d,'${f}.buona')`));
    try {
      await p.js(`await caches.delete('${STORE}')`); await p.reload(); p.errors.length = 0; await montagna();
      const online = await view(CANAZEI, 13, 'mappa online'), [n, bytes] = await p.js(used);
      const diff = saved.seen.filter(x => !online.seen.includes(x)).concat(online.seen.filter(x => !saved.seen.includes(x))).map(x => x.split(':')[0]);
      ok(!diff.length, `mappa online diversa da quella salvata: ${[...new Set(diff)].join(', ')}`);
      const walk = []; for (const [i, z] of [[1, 13], [2, 14], [3, 15], [4, 13]]) walk.push((await view([CANAZEI[0] + i * .02, CANAZEI[1] + i * .008], z, 'spostamento online')).ms);
      const [n2, bytes2] = await p.js(used);
      let senza; plane(true);
      try { await sleep(1500); await p.reload(); await montagna(); senza = await view(CANAZEI, 13, 'parti già viste senza rete'); } finally { plane(false); }
      ok(senza.seen.length === saved.seen.length, `senza rete la parte già vista ha ${senza.seen.length} livelli invece di ${saved.seen.length}`);
      ok(!p.errors.length, p.errors[0]);
      const MB = b => (b / 1048576).toFixed(1);
      return `online identica alla salvata (${saved.seen.length} livelli) in ${online.ms} ms, ${n} pezzi e ${MB(bytes)} MB; quattro spostamenti ${walk.join('/')} ms, altri ${n2 - n} pezzi e ${MB(bytes2 - bytes)} MB; già vista anche senza rete`;
    } finally {
      for (const f of FILES) await p.js(opfs(`await d.removeEntry('${f}').catch(()=>{}); await (await d.getFileHandle('${f}.buona')).move(d,'${f}')`));
      await p.js(`await caches.delete('${STORE}')`);
      await p.reload(`if(!sessionStorage.__mon){sessionStorage.__mon=1;for(const [k,v] of ${JSON.stringify(start)})v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}`); await p.js('sessionStorage.removeItem("__mon")');
    }
  },
  /** Richiesta 47: si scarica solo Belluno (circa 130 MB, più la rete per i percorsi) e senza rete deve essere uguale al file intero. Serve la rete vera */
  async 'zone'(p, ctx) {
    const FILES = ['montagna-nordest.pmtiles', 'rilievo-nordest.pmtiles', 'sentieri-nordest.bin.gz'], ONLINE = 'mountpro-mappa-online-v1', ARABBA = [11.874, 46.497], BOLZANO = [11.35, 46.5];
    const KEYS = ['mountpro_startup_map_v1', 'mountpro_prova_mappe_v2', 'mountpro_offline_types_v1', 'mountpro_offline_zones_v1'];
    const start = await p.js(`return ${JSON.stringify(KEYS)}.map(k=>[k,localStorage.getItem(k)])`), plane = on => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable');
    // Linee e aree della mappa e curve di livello, livello per livello: le scritte dipendono dall'ordine di arrivo
    const lines = `(()=>{const o={};for(const f of __mlMap.queryRenderedFeatures()){if(f.layer.type==='symbol'||!['outdoor','contours'].includes(f.source))continue;(o[f.layer.id]??=new Set()).add(JSON.stringify(f.properties))}return Object.entries(o).map(([k,v])=>k+':'+[...v].sort().join()).sort()})()`;
    const montagna = async () => { await p.tap('[data-tour="layers"]'); await sleep(450); await p.tap('[aria-label="Mappa Montagna"]'); await sleep(350); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450); };
    const view = async (at, what) => { await go(p, at, 13); await sleep(300); await p.until('__mlMap.areTilesLoaded()', 20000, what); await sleep(1200); return p.js(`return ${lines}`); };
    const names = () => ctx.p.js(opfs(`const f=[]; for await (const n of d.keys()) f.push(n); return f.sort()`)), NOTE = `!!document.querySelector('[data-map-missing]')`;
    const queue = () => ctx.p.js(`const s=await Capacitor.nativePromise('Downloads','status',{}); return s.jobs.map(j=>({id:j.id,fatto:j.done,totale:j.total}))`), sum = q => q.reduce((n, j) => n + j.fatto, 0);
    const inView = async sel => { await ctx.p.js(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center'})`); await sleep(300); await ctx.p.tap(sel); await sleep(400); };
    await montagna(); const whole = await view(ARABBA, 'mappa intera'); ok(whole.length > 5, `solo ${whole.length} livelli disegnati`);
    for (const f of FILES) await p.js(opfs(`await (await d.getFileHandle('${f}')).move(d,'${f}.buona')`));
    try {
      await p.js(`localStorage.removeItem('mountpro_offline_zones_v1');localStorage.setItem('mountpro_offline_types_v1','["montagna"]');await caches.delete('${ONLINE}')`); await p.reload(); p.errors.length = 0;
      await openOffline(p); await p.until(`document.querySelector('[data-offline-zones]')`, 5000, 'scelta delle zone');
      await p.js(`[...document.querySelectorAll('[data-offline-zones] [role=radio]')].find(b=>/Solo alcune zone/.test(b.innerText)).click()`); await sleep(400);
      ok(await p.js(`return document.querySelector('[data-offline-download]').disabled`), 'senza zone scelte si può scaricare');
      await inView('[data-offline-zone="bl"] [role=switch]'); const label = await p.js(`return document.querySelector('[data-offline-download]').innerText`); ok(/19\d MB/.test(label), `peso: ${label}`);
      const t0 = Date.now(); await inView('[data-offline-download]');
      const more = async n => { for (const t = Date.now(); Date.now() - t < 60000; await sleep(200)) { const q = await queue(); if (sum(q) > n) return q; } throw new Error('il download non va avanti'); };
      const q1 = await more(15e6); ok(q1.map(j => j.id).join() === 'vectorbl,terrainbl,trails', `coda: ${q1.map(j => j.id)}`);
      adb('shell', 'am', 'force-stop', PKG); await sleep(500); await launch(); ctx.p = p = await Page.open(); await p.ready();
      for (const t = Date.now(); (await queue()).length; await sleep(700)) if (Date.now() - t > 150000) throw new Error(`download non finito: ${JSON.stringify(await queue())}`);
      const s = ((Date.now() - t0) / 1000).toFixed(0); await sleep(1500); const have = await names();
      ok(have.includes('vectorbl.zona') && have.includes('terrainbl.zona') && have.includes(FILES[2]) && !have.some(n => /scarico|part/.test(n)), `file: ${have}`);
      // Ogni byte uguale a quello del file intero, allo stesso posto
      for (const [z, f] of [['vectorbl.zona', FILES[0]], ['terrainbl.zona', FILES[1]]]) {
        const bad = await p.js(opfs(`const a=await (await d.getFileHandle('${z}')).getFile(),b=await (await d.getFileHandle('${f}.buona')).getFile(),n=new DataView(await a.slice(-4).arrayBuffer()).getUint32(0),t=JSON.parse(await a.slice(a.size-4-n,a.size-4).text());let at=0;
          const h=async x=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await x.arrayBuffer()))].join();for(const [o,l] of t.ranges){if(await h(a.slice(at,at+l))!==await h(b.slice(o,o+l)))return o;at+=l}return -1`)); ok(bad === -1, `${z}: tratto ${bad} diverso`);
      }
      plane(true); await sleep(1500); await p.js(`await caches.delete('${ONLINE}')`); await p.reload(); await montagna();
      const zone = await view(ARABBA, 'zona senza rete'), diff = whole.filter(x => !zone.includes(x)).concat(zone.filter(x => !whole.includes(x))).map(x => x.split(':')[0]);
      ok(!diff.length, `zona diversa dal file intero: ${[...new Set(diff)]}`); ok(!await p.js(`return ${NOTE}`), 'avviso anche dentro la zona');
      await p.tap('[data-tour="view3d"]'); await sleep(1500); ok(await p.js('return !!__mlMap.getTerrain()'), '3D non parte con una zona'); await p.tap('[data-tour="view3d"]'); await sleep(900);
      await go(p, BOLZANO, 13); await p.until(NOTE, 5000, 'avviso fuori dalla zona'); await go(p, ARABBA, 13); await p.until(`!${NOTE}`, 5000, 'avviso tolto tornando nella zona');
      // Chi ha salvato delle aree con la vecchia mappa le rivede dove le zone non arrivano; dentro la zona resta la Montagna
      await p.js(`await (await caches.open('mountpro-tiles-v1-offline')).put('https://tile.openstreetmap.org/prova/zone',new Response('x'))`); await p.reload(); await go(p, ARABBA, 13); await sleep(1500);
      const OLD = `__mlMap.getLayoutProperty('base-osm','visibility')==='visible'`; ok(!await p.js(`return ${OLD}`), 'vecchie aree al posto della zona salvata');
      await go(p, BOLZANO, 13); await p.until(OLD, 5000, 'vecchie aree fuori dalla zona'); await go(p, ARABBA, 13); await p.until(`!(${OLD})`, 5000, 'Montagna tornando nella zona');
      ok(!p.errors.length, p.errors[0]);
      plane(false); await sleep(2500); await openOffline(p); await inView('[aria-label="Elimina Belluno"]'); await p.tap('Tocca di nuovo per eliminare'); await sleep(1500);
      const left = (await names()).filter(n => /zona/.test(n) || n === FILES[2]); ok(!left.length, `dopo «Elimina» restano ${left}`);
      return `Belluno scaricato in ${s} s con l'app chiusa a forza a metà, identico byte per byte; senza rete ${zone.length} livelli uguali al file intero, 3D acceso, avviso solo fuori dalla zona; eliminata senza resti`;
    } finally {
      plane(false); p = ctx.p;
      for (const id of ['vectorbl', 'terrainbl', 'trails']) await p.js(`await Capacitor.nativePromise('Downloads','remove',{id:'${id}'}); return 1`).catch(() => {});
      await p.js(opfs(`for(const n of ['vectorbl.zona','terrainbl.zona','vectorbl.zona.scarico','terrainbl.zona.scarico','${FILES[2]}.scarico'])await d.removeEntry(n).catch(()=>{})`));
      for (const f of FILES) await p.js(opfs(`await d.removeEntry('${f}').catch(()=>{}); await (await d.getFileHandle('${f}.buona')).move(d,'${f}')`));
      await p.js(`await caches.delete('${ONLINE}');await (await caches.open('mountpro-tiles-v1-offline')).delete('https://tile.openstreetmap.org/prova/zone')`);
      await p.reload(`if(!sessionStorage.__mon){sessionStorage.__mon=1;for(const [k,v] of ${JSON.stringify(start)})v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}`); await p.js('sessionStorage.removeItem("__mon")');
    }
  },
  async 'rete-assente'(p) {
    // Con la mappa a centinaia di km (qui in Francia) i luoghi dell'elenco dentro l'app devono uscire lo stesso (difetto 165)
    await p.reload(SENZA_RETE); p.errors.length = 0; await go(p, [2.4, 46.5], 9); await sleep(800);
    await p.tap('[data-tour="search"]'); await sleep(500); await p.send('Input.insertText', { text: 'pordoi' });
    const ms = await p.until('/Passo Pordoi/i.test(document.body.innerText)', 6000, 'ricerca senza rete');
    ok(!p.errors.length, p.errors[0]);
    const calls = await p.js('return [...new Set(__bloccate.map(u=>new URL(u).hostname))]');
    return `«pordoi» trovato in ${ms} ms, nessun errore; richieste tentate: ${calls.join(', ') || 'nessuna'}`;
  },
  /** Richiesta 24: rete persa e ritrovata a menu aperto. In modalità aereo vera si controlla solo la parte senza rete */
  async 'senza-rete'(p) {
    const real = await p.js('return navigator.onLine');
    const net = on => fintaRete(p, on);
    const SW = l => `document.querySelector('[data-maps-sheet] [role="switch"][aria-label="${l}"]')`;
    const read = l => p.js(`const e=${SW(l)};return {off:e.disabled,on:e.getAttribute('aria-checked')==='true',why:/Serve la rete/.test(e.innerText)}`);
    const grey = async (l, want) => { const r = await read(l); ok(r.why === want && r.off === (want && !r.on), `${l} ${want ? 'senza' : 'con la'} rete: ${JSON.stringify(r)}`); };
    const LIVE = ['Webcam', 'Radar precipitazioni'], ALWAYS = ['Pendenze oltre 30°', 'Copertura del telefono'];
    const SAT = 'document.querySelector(\'[aria-label="Mappa Neve satellite"]\')';
    const prefs = await p.js("return localStorage.getItem('mountpro_prova_mappe_v2')");
    try {
      await go(p, [11.7752, 46.4829], 15.5); await p.tap('[data-tour="layers"]'); await sleep(600); // prato vuoto, come in «scheda»
      await p.tap('[aria-label="Mappa Montagna"]'); await sleep(500);
      if ((await read('Webcam')).on) { await p.js(`${SW('Webcam')}.click()`); await sleep(400); }
      if (real) { for (const l of LIVE) await grey(l, false); ok(!await p.js(`return ${SAT}.disabled`), 'Neve satellite spenta con la rete'); }
      if (real) { await p.js(`${SW('Webcam')}.click()`); await sleep(500); await net(false); await sleep(400); }
      for (const l of LIVE) await grey(l, true);
      for (const l of ALWAYS) await grey(l, false);
      ok(await p.js(`return ${SAT}.disabled&&/Serve la rete/.test(${SAT}.innerText)`), 'Neve satellite non è grigia');
      if (real) {
        // Accesa prima di perdere la rete: si spegne, e da spenta non si riaccende
        await p.js(`${SW('Webcam')}.click()`); await sleep(400); const r = await read('Webcam'); ok(!r.on && r.off, `webcam non spenta: ${JSON.stringify(r)}`);
      }
      const h = await p.js('return [...document.querySelectorAll("[data-maps-sheet] [data-info]")].every(b=>!b.disabled)'); ok(h, 'una «i» non si può premere');
      await p.tap('[aria-label="Chiudi mappe"]'); await sleep(1200);
      ok(await p.js(`return /salvato/.test(document.querySelector('[data-tour="weather-chip"]')?.innerText||'')`), 'senza rete il pulsante del meteo è sparito');
      // Scheda di un punto vuoto: «Maps» grigio, gli altri pulsanti no
      const [x, y] = await p.js('const r=__mlMap.getCanvas().getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
      await press(p, x, y); await p.until('document.querySelector("[data-card-action]")', 6000, 'scheda del punto');
      const MAPS = '[...document.querySelectorAll("[data-card-action]")].map(e=>({t:e.innerText.replace(/\\s+/g," ").trim(),tag:e.tagName,off:e.getAttribute("aria-disabled")==="true",w:e.scrollWidth-e.clientWidth}))';
      const acts = await p.js(`return ${MAPS}`), maps = acts.find(a => /Maps/.test(a.t));
      ok(maps, `pulsante Maps assente: ${JSON.stringify(acts)}`); ok(maps.off && maps.tag === 'SPAN' && /Serve la rete/.test(maps.t) && maps.w <= 0, `Maps: ${JSON.stringify(maps)}`);
      ok(acts.filter(a => a !== maps).every(a => !a.off), 'spento anche un pulsante che funziona senza rete');
      if (real) { await net(true); await sleep(500); const m = (await p.js(`return ${MAPS}`)).find(a => /Maps/.test(a.t)); ok(m && m.tag === 'A' && !m.off, 'tornata la rete «Maps» resta grigio'); }
      back(); await sleep(700);
      return `${LIVE.join(', ')} e Neve satellite grigie con il motivo, «Maps» anche; il resto funziona${real ? '; tornata la rete, tutto come prima' : ' (modalità aereo vera)'}`;
    } finally {
      await p.js(`delete navigator.onLine;${prefs === null ? "localStorage.removeItem('mountpro_prova_mappe_v2')" : `localStorage.setItem('mountpro_prova_mappe_v2',${JSON.stringify(prefs)})`}`); await p.reload();
    }
  },
  /** Difetto 156: con «Forza modalità offline» non deve partire nessuna richiesta, neanche dopo il riavvio. Serve la rete vera */
  /** Permessi al primo avvio (richiesta del 30/12/2026): domande vere di Android, una volta sola; avviso nei download solo col risparmio acceso */
  async permessi(p, ctx) {
    const wl = s => adb('shell', 'dumpsys', 'deviceidle', 'whitelist', s + PKG), K = 'proexplorer_permissions_seen_v1', open = `document.querySelector('[role=dialog][aria-label="Permessi"]')`;
    const status = async () => await ctx.p.js(`return await Capacitor.nativePromise('AppPermissions','status',{})`);
    // Pulsanti di Android: si cercano per nome interno, uguale in ogni lingua
    const allow = async () => {
      for (let i = 0; i < 12; i++) {
        const xml = adb('shell', 'uiautomator dump /data/local/tmp/ui.xml >/dev/null 2>&1; cat /data/local/tmp/ui.xml; rm -f /data/local/tmp/ui.xml');
        const node = xml.match(/<node[^>]*resource-id="(?:com\.(?:google\.)?android\.permissioncontroller:id\/permission_allow(?:_foreground_only)?_button|android:id\/button1)"[^>]*>/)?.[0], b = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
        if (b) { adb('shell', 'input', 'tap', String((+b[1] + +b[3]) / 2 | 0), String((+b[2] + +b[4]) / 2 | 0)); return; }
        await sleep(400);
      }
      throw new Error('domanda di Android non comparsa');
    };
    wl('-');
    const PLACES = 'mountpro_weather_places_v1', places = await p.js(`return localStorage.getItem('${PLACES}')`);
    try {
      adb('shell', 'pm', 'revoke', PKG, 'android.permission.POST_NOTIFICATIONS'); await sleep(800); await launch(); ctx.p = await Page.open(); await ctx.p.ready();
      // Dopo il riavvio: togliere un permesso chiude l'app prima che la pagina salvi
      await ctx.p.js(`localStorage.removeItem('${K}')`); await ctx.p.reload();
      await ctx.p.until(open, 12000, 'finestra dei permessi'); const s0 = await status(); ok(s0.notifications === false && s0.battery === false, `stato: ${JSON.stringify(s0)}`);
      await ctx.p.tap('Consenti tutto'); await allow(); await sleep(900); await allow(); await ctx.p.until(`!${open}`, 6000, 'finestra chiusa');
      const s1 = await status(); ok(s1.notifications && s1.battery, `dopo: ${JSON.stringify(s1)}`);
      await ctx.p.reload(); await sleep(3500); ok(!await ctx.p.js(`return !!${open}`), 'finestra mostrata due volte');
      const seen = () => ctx.p.js(`return !!document.querySelector('[data-background-note]')`);
      // I download li porta avanti il servizio di Android: lì l'avviso non serve più. Resta per gli avvisi meteo
      await openOffline(ctx.p); await sleep(900); ok(!await seen(), 'avviso nei download, che ora continuano da soli');
      await ctx.p.js(`localStorage.setItem('${PLACES}',JSON.stringify([{name:'Canazei',lat:46.4769,lng:11.7706,alerts:true}]))`);
      const note = async () => { await ctx.p.reload(); await openSettings(ctx.p); await tapRow(ctx.p, 'Avvisi meteo'); await ctx.p.until(`document.querySelector('[data-alert-settings]')`, 4000, 'pagina degli avvisi'); await sleep(900); return seen(); };
      ok(!await note(), 'avviso con il permesso dato'); wl('-'); const shown = await note(); ok(shown === s0.powerSave, `risparmio ${s0.powerSave}, avviso ${shown}`);
      if (shown) { await ctx.p.tap('Togli le restrizioni'); await allow(); await ctx.p.until(`!document.querySelector('[data-background-note]')`, 5000, 'avviso tolto dopo il permesso'); }
      return `due domande di Android accettate, finestra una volta sola, avviso negli Avvisi meteo ${shown ? 'col risparmio acceso e tolto dal permesso' : 'assente: risparmio spento'}`;
    } finally { wl('-'); adb('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS'); await ctx.p.js(`localStorage.setItem('${K}','1');const v=${JSON.stringify(places)};v===null?localStorage.removeItem('${PLACES}'):localStorage.setItem('${PLACES}',v)`).catch(() => {}); }
  },
  /** Richiesta 30: il widget disegnato dall'app di prova, con la previsione vera; i pulsanti; l'uscita in corso */
  async widget(p) {
    const call = (plugin, m, a = {}) => p.js(`return await Capacitor.nativePromise('${plugin}','${m}',${JSON.stringify(a)})`), look = async a => (await call('HomeWidget', 'look', a)).texts, KEY = 'mountpro_weather_places_v1';
    const prima = await p.js(`return localStorage.getItem('${KEY}')`);
    try {
      await p.js(`localStorage.removeItem('${KEY}')`); await p.reload(); await sleep(800);
      const none = await look(); ok(none.posto === 'Scegli il posto del meteo' && !none.gradi, `senza posti: ${JSON.stringify(none)}`);
      await p.js(`localStorage.setItem('${KEY}',JSON.stringify([{name:'Canazei',lat:46.4769,lng:11.7706}]))`); await p.reload(); await sleep(800);
      const t = await look({ download: true });
      ok(t.posto === 'Canazei' && /^−?\d+°$/.test(t.gradi) && /min .*max /.test(t.cielo) && /Pioggia \d+%.*Raffiche \d+ km\/h.*Tramonto 1[5-9]|2[01]:\d\d/.test(t.giorno) && /^Dati di /.test(t.dati), `meteo: ${JSON.stringify(t)}`);
      ok(!JSON.stringify(t).includes('TAGLIATO'), `testo tagliato: ${JSON.stringify(t)}`);
      await openSettings(p); await tapRow(p, 'Widget'); await p.until(`document.querySelector('[data-widget-settings]')`, 4000, 'pagina Widget'); await sleep(300);
      await look({ tap: 'meteo' }); await p.until(`!document.querySelector('[data-widget-settings]') && /Canazei/.test(document.body.innerText)`, 5000, 'meteo aperto dal widget');
      await look({ tap: 'registra' }); await sleep(2500); ok((await call('Recorder', 'status')).state === 'recording', 'Registra non registra');
      await call('Recorder', 'feed', { fixes: [0, 1, 2, 3].map(i => [Date.now() - 4000 + i * 1000, 46.4769 + i * 9e-4, 11.7706, 5, 1400 + i * 20, 1.2]) });
      const out = await look(); ok(out.stato === 'Uscita in corso' && /km {2}· {2}salita \d+ m/.test(out.numeri) && out.registra === 'Pausa' && !out.gradi, `uscita: ${JSON.stringify(out)}`);
      await look({ tap: 'registra' }); await sleep(1200); const pause = await look(); ok(pause.stato === 'Uscita in pausa' && pause.registra === 'Riprendi', `pausa: ${JSON.stringify(pause)}`);
      return `${t.gradi} ${t.cielo}; ${t.giorno}; ${out.numeri}`;
    } finally {
      if ((await call('Recorder', 'status')).state !== 'none') { await call('Recorder', 'command', { action: 'ferma' }); await sleep(900); await call('Recorder', 'discard'); }
      await p.js(prima === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}',${JSON.stringify(prima)})`); await p.reload();
    }
  },
  /** Richiesta 6: un tocco spegne rete, 3D e avvisi e dirada i punti; un altro rimette le scelte di prima, anche dopo aver chiuso l'app */
  async 'bassi-consumi'(p) {
    const net = () => p.js(`return await Promise.race([fetch('https://api.open-meteo.com/v1/elevation?latitude=46&longitude=11&t='+Date.now()).then(r=>r.ok,()=>false),new Promise(s=>setTimeout(()=>s('nessuna risposta'),6000))])`);
    const saved = () => p.js(`const s=JSON.parse(localStorage.getItem('mountpro_user_settings_v1')||'{}');return [s.lowPower,s.forceOfflineMode,s.recordMode].join()`);
    const prima = await saved(), page = async () => { await openSettings(p); await tapRow(p, 'Bassi consumi'); await p.until(`document.querySelector('[data-power-settings]')`, 4000, 'pagina Bassi consumi'); await sleep(400); };
    ok(await net() === true, 'serve la rete vera');
    try {
      await page(); await p.tap('[data-power-settings] [role=switch]'); await sleep(1500); ok(await net() === false, 'rete ancora accesa');
      await p.tap('Risparmio energetico del telefono'); await sleep(1500); const top = adb('shell', `dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity'; true`); adb('shell', 'input', 'keyevent', '4'); await sleep(800);
      ok(!top.includes(PKG), 'pagina di Android non aperta');
      await p.reload(); await sleep(1500); ok(await net() === false, 'dopo il riavvio la rete torna accesa'); ok((await saved()).startsWith('true,'), 'scelta persa');
      await page(); await p.tap('[data-power-settings] [role=switch]'); await sleep(2500); ok(await net() === true, 'rete rimasta spenta');
      ok((await saved()) === prima.replace(/^(true|false)?/, 'false'), `scelte cambiate: ${prima} e poi ${await saved()}`);
      return `rete spenta e riaccesa, scelte di prima intatte`;
    } finally { await p.js(`const k='mountpro_user_settings_v1',s=JSON.parse(localStorage.getItem(k)||'{}');s.lowPower=false;localStorage.setItem(k,JSON.stringify(s))`); await p.reload(); }
  },
  async 'offline-forzato'(p) {
    // Ogni strada verso la rete: pagina, POST, immagine, worker. Vero = la risposta è arrivata (192 = l'icona dell'app al posto della foto)
    const tryAll = () => p.js(`const u='https://api.open-meteo.com/v1/elevation?latitude=46&longitude=11&t='+Date.now(), yes=f=>Promise.race([f.then(v=>v!==false,()=>false),new Promise(s=>setTimeout(()=>s('nessuna risposta'),6000))]);
      const worker=new Worker(URL.createObjectURL(new Blob(['fetch("'+u+'2").then(()=>postMessage(true),()=>postMessage(false))']))), fromWorker=new Promise(s=>{worker.onmessage=e=>s(e.data)});
      return {pagina:await yes(fetch(u)),post:await yes(fetch(u+'1',{method:'POST',body:'x',mode:'no-cors'})),worker:await yes(fromWorker),
        immagine:await yes(new Promise(s=>{const i=new Image();i.onload=()=>s(i.naturalWidth!==192);i.onerror=()=>s(false);i.src='https://github.com/favicon.ico?t='+Date.now()})),
        app:await yes(fetch('/data/antenne.json').then(r=>{if(!r.ok)throw 1}))}`, 30000);
    // Le richieste fatte da Android, che la pagina non vede
    const SPIA = `window.__native=[];const __t=setInterval(()=>{const c=window.Capacitor;if(!c?.nativePromise)return;clearInterval(__t);const f=c.nativePromise.bind(c);c.nativePromise=(a,b,o)=>{if(/Http|FileTransfer/.test(a))__native.push(o?.url||b);return f(a,b,o)}},1);`;
    const toggle = async () => { await openSettings(p); await tapRow(p, 'Dati e backup'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>/100% Offline/.test(b.innerText)).click()`); await sleep(800); };
    const free = await tryAll(); ok(Object.values(free).every(v => v === true), `rete assente sul telefono: ${JSON.stringify(free)}`);
    await toggle();
    try {
      const on = await tryAll(); ok(on.app && !on.pagina && !on.post && !on.worker && !on.immagine, `appena acceso: ${JSON.stringify(on)}`);
      // Riavvio con la scelta accesa: vale dal primo istante
      await p.reload(`${SPIA}`); await sleep(6000);
      const again = await tryAll(), native = await p.js('return __native'); ok(again.app && !again.pagina && !again.post && !again.worker && !again.immagine, `dopo il riavvio: ${JSON.stringify(again)}`);
      ok(!native.length, `richieste di Android: ${native}`); ok(!p.errors.length, p.errors[0]);
      // Riquadri online mancati mentre era accesa, e una richiesta nell'istante in cui la rete torna
      await go(p, [Math.random() * 5, 44 + Math.random() * 4], 12); // zona a caso in Francia: riquadri mai visti dal telefono
      await p.js(`const m=__mlMap;m.addSource('prova-rete',{type:'raster',tiles:['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19});m.addLayer({id:'prova-rete',type:'raster',source:'prova-rete'});
        window.__subito=null;addEventListener('online',()=>{fetch('https://api.open-meteo.com/v1/elevation?latitude=46&longitude=11&t=s'+Date.now()).then(()=>{__subito=true},()=>{__subito=false})},{once:true})`);
      const TILES = `(()=>{const t=__mlMap.style.tileManagers['prova-rete'];return t.getIds().map(i=>t.getTileByID(i).state)})()`;
      await p.until(`${TILES}.length&&${TILES}.every(s=>s==='errored')`, 8000, 'riquadri bloccati');
      await toggle(); await p.until(`${TILES}.length&&${TILES}.every(s=>s==='loaded')`, 12000, 'riquadri richiesti di nuovo a rete tornata');
      ok(await p.js('return __subito') === true, 'la prima richiesta a rete tornata è fallita');
    } finally { if (await p.js("return JSON.parse(localStorage.getItem('mountpro_user_settings_v1')||'{}').forceOfflineMode===true")) await toggle(); await go(p, CANAZEI, 12); await sleep(1500); await p.reload(); }
    const off = await tryAll(); ok(Object.values(off).every(v => v === true), `spento non torna la rete: ${JSON.stringify(off)}`);
    return 'pagina, POST, immagini, worker e Android fermi, anche dopo il riavvio; spento, la rete torna subito e i riquadri mancati si ricaricano';
  },
  /** Segnale per operatore senza rete: antenne e boschi dall'app, rilievo dal telefono */
  async segnale(p) {
    const KEY = 'mountpro_user_settings_v1';
    const saved = await p.js(`return localStorage.getItem('${KEY}')`);
    try {
      await p.js(`localStorage.setItem('${KEY}', JSON.stringify({ ...JSON.parse(localStorage.getItem('${KEY}') || '{}'), mobileOperator: 'iliad' }))`);
      await p.reload(SENZA_RETE);
      const read = async at => {
        await go(p, at, 15); await sleep(800);
        const [x, y] = await p.js('const r=__mlMap.getCanvas().getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
        await press(p, x, y);
        const row = await p.until('document.querySelector("[data-operator-signal]")', 10000, 'segnale della propria rete nella scheda chiusa');
        await p.js('document.querySelector(\'[title="Espandi dettagli"]\').click()');
        const ms = row + await p.until('/antenna a|nessuna antenna/.test(document.querySelector("[data-signal]")?.innerText||"")', 10000, 'segnale calcolato');
        const text = await p.js('return document.querySelector("[data-signal]").innerText.replace(/\\s+/g," ")');
        back(); await sleep(900);
        return { ms, text };
      };
      const town = await read(CANAZEI), valley = await read([11.79, 46.503]); // Val Lasties, chiusa tra i monti
      ok(/stima ?Iliad ?Buono/.test(town.text), `a Canazei: ${town.text}`);
      ok(/stima ?Iliad ?Assente · antenna a [\d,]+ km, montagna in mezzo/.test(valley.text), `in Val Lasties: ${valley.text}`);
      for (const n of ['TIM', 'Vodafone', 'WindTre']) ok(town.text.includes(n), `manca ${n}`);
      ok(/112/.test(town.text), 'manca la riga sul 112');
      return `senza rete: Canazei buono in ${town.ms} ms, Val Lasties assente (montagna in mezzo) in ${valley.ms} ms`;
    } finally {
      await p.js(saved === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}', ${JSON.stringify(saved)})`);
    }
  },
  /** Difetti 81 e 82: i pulsanti non spariscono; mentre si disegna si cerca, si cambia mappa e si aggiunge il luogo trovato */
  async pulsanti(p) {
    const seen = k => p.js(`const e=document.querySelector('${k}'); if(!e) return false; const r=e.getBoundingClientRect(), t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return getComputedStyle(e).visibility==='visible' && !!t && (e===t||e.contains(t))`);
    const T = k => `[data-tour="${k}"]`;
    const all = async (keys, when) => { for (const k of keys) ok(await seen(T(k)), `${when}: il pulsante «${k}» non si può premere`); };
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).map(w=>w.name)`));
    const search = async text => { await p.tap(T('search')); await sleep(700); await p.send('Input.insertText', { text }); await p.until(`/${text}/i.test(document.body.innerText)`, 8000, 'ricerca'); await sleep(900); };
    try {
      await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
      await p.reload(); p.errors.length = 0; await go(p, CANAZEI, 14); await sleep(800);
      const MAIN = ['list', 'search', 'filters', 'layers', 'trails', 'locate'];
      await p.tapXY(150, 330); await sleep(700); await all(MAIN, 'dopo un tocco sulla mappa');
      await press(p, 150, 330); await sleep(1200); await all(['layers', 'trails', 'locate'], 'dopo aver tenuto premuto'); back(); await sleep(700);
      // Disegno: pulsanti utili sempre lì, il tocco che chiude il menu non mette tappe
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'barra di disegno'); await sleep(900);
      await all(['search', 'layers', 'locate', 'draw-center'], 'durante il disegno');
      await p.tapXY(150, 330); await sleep(900); ok((await wps()).length === 1, 'il primo tocco non ha messo la partenza'); await all(['search', 'layers', 'locate'], 'dopo la prima tappa');
      // Tre volte: la mappa scorre mentre il menu si chiude e la tappa può finire sotto il dito (difetto 84)
      for (const m of ['Satellite', 'Neve', 'Satellite']) {
        await p.tap(T('layers')); await p.until('document.querySelector("[data-maps-sheet]")', 4000, 'menu mappe nel disegno'); await sleep(900);
        await p.tap(`[aria-label="Mappa ${m}"]`); await sleep(1200); await p.tapXY(150, 120); await sleep(900);
        ok(!await p.js('return !!document.querySelector("[data-maps-sheet]")'), 'il menu mappe non si chiude col tocco');
        ok((await wps()).join() === 'Partenza', `il tocco che chiude il menu ha cambiato le tappe: «${await wps()}»`);
      }
      await p.tap(T('layers')); await sleep(700); await p.tap('[aria-label="Mappa Montagna"]'); await sleep(900); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(900);
      await search('Passo Pordoi');
      ok(await p.js("const t=document.elementFromPoint(innerWidth/2,innerHeight-60); return !t?.closest('[data-tour=\"draw-bar\"]')"), 'la barra di disegno copre la ricerca');
      await p.tap('Jouf de Pordoi'); await p.until('document.querySelector("[data-draw-place]")', 6000, 'proposta di aggiungere il luogo'); await sleep(1000);
      ok((await wps()).length === 1, 'luogo aggiunto senza chiedere');
      const cross = () => p.js('const e=[...document.querySelectorAll(".pointer-events-none.fixed")].find(e=>e.className.includes("z-[3550]")), r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
      const stopAt = (lat, lng) => p.js(`const r=__mlMap.getContainer().getBoundingClientRect(), q=__mlMap.project([${lng},${lat}]); return [q.x+r.x,q.y+r.y]`);
      const pos = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).map(w=>[w.lat,w.lng])`));
      const before = await cross();
      await p.js('document.querySelector("[data-draw-place] button").click()'); await sleep(900);
      const names = await wps(); ok(names.length === 2 && /Pordoi/.test(names[1]), `tappe: ${names}`);
      const found = await stopAt(...(await pos())[1]); ok(Math.hypot(found[0] - before[0], found[1] - before[1]) < 8, `luogo trovato a ${Math.round(Math.hypot(found[0] - before[0], found[1] - before[1]))} punti dal mirino`);
      // Difetto 83: la tappa va dove si vede il mirino
      await go(p, [11.80, 46.47], 15); await p.until('/\\d+ (min|h)\\b/.test(document.querySelector(\'[data-tour="draw-bar"]\').innerText)', 15000, 'percorso calcolato'); await sleep(1500); const aim = await cross(); await p.tap(T('draw-center')); await sleep(900);
      const put = await stopAt(...(await pos()).at(-1)); ok((await wps()).length === 3 && Math.hypot(put[0] - aim[0], put[1] - aim[1]) < 4, `tappa al mirino a ${Math.round(Math.hypot(put[0] - aim[0], put[1] - aim[1]))} punti dal mirino: ${(await wps())[2]}`);
      // In orizzontale la barra non copre la mappa (difetto 85)
      await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true });
      try {
        await sleep(1500); await all(['search', 'layers', 'locate', 'draw-center', 'draw-done'], 'disegno in orizzontale');
        const c = await cross(); ok(await p.js(`return document.elementFromPoint(${c[0]},${c[1]})?.tagName`) === 'CANVAS', 'in orizzontale il mirino non è sulla mappa');
      } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(900); }
      // Percorso in sospeso: la ricerca sta sopra la sua riga
      await p.tap('[aria-label="Chiudi il pianificatore"]'); await sleep(900); await search('Canazei');
      ok(await p.js("const h=document.querySelector('[data-tour=\"tour-header\"]').getBoundingClientRect(), t=document.elementFromPoint(h.x+h.width/2,h.y+20); return !t?.closest('[data-tour=\"tour-header\"]')"), 'la riga del percorso copre la ricerca');
      back(); await sleep(600); ok(!p.errors.length, p.errors[0]);
      return `pulsanti sempre premibili; nel disegno: mappa cambiata, tappe ${names.join(' > ')}`;
    } finally {
      await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`)); await p.reload();
    }
  },
  /** Difetto 89: un tocco su un rifugio apre la scheda in basso, uguale per tutti i punti; mentre si disegna mette una tappa */
  async scheda(p) {
    const KEY = 'mountpro_user_settings_v1', T = k => `[data-tour="${k}"]`;
    const impostazioni = await p.js(`return localStorage.getItem('${KEY}')`);
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).map(w=>w.name)`));
    const clear = () => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
    const card = 'document.querySelector("[data-point-card]")';
    try {
      await p.js(`localStorage.setItem('${KEY}', JSON.stringify({ ...JSON.parse(localStorage.getItem('${KEY}') || '{}'), mobileOperator: 'iliad' }))`);
      await clear(); await p.reload(); p.errors.length = 0;
      await onlyHuts(p);
      await p.tapXY(...await hut(p)); await p.until(card, 4000, 'scheda in basso'); await sleep(900); await wideCard(p);
      ok(await p.js('return document.querySelectorAll("[data-point-card]").length') === 1, 'più di una scheda');
      const acts = await p.js(FINGER + 'return [...document.querySelectorAll("[data-point-card] [data-card-action]")].map(e=>{const r=e.getBoundingClientRect();return {t:e.innerText.trim(),h:finger(e).h,w:Math.round(r.width),y:Math.round(r.y),cut:e.scrollWidth>e.clientWidth+1}})');
      ok(acts.length === 4 && acts.every(a => a.h >= 43 && !a.cut && a.y === acts[0].y && Math.abs(a.w - acts[0].w) <= 1), `pulsanti della scheda: ${JSON.stringify(acts)}`);
      await p.until(`/Iliad/i.test(${card}.innerText) && document.querySelector("[data-operator-signal]")`, 10000, 'segnale della rete scelta');
      ok(await p.js(`const m=document.querySelector("[data-selected-poi]").getBoundingClientRect(), c=${card}.getBoundingClientRect(); return m.bottom<=c.top`), 'la scheda copre il segnaposto');
      back(); await p.until(`!${card}`, 4000, 'Indietro chiude la scheda');
      await p.tapXY(...await hut(p)); await p.until(card, 4000, 'scheda riaperta'); await sleep(600);
      await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await p.until(`!${card}`, 4000, 'la X chiude la scheda'); await sleep(500); // i pulsanti tornano in basso in 0,3 s
      await p.tap(T('trails')); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until(`document.querySelector('${T('draw-done')}')`, 4000, 'barra di disegno'); await sleep(900);
      await p.tapXY(...await hut(p)); await sleep(1200);
      const names = await wps(); ok(names.length === 1, `tappe dopo il tocco sul rifugio: ${names}`); ok(!await p.js(`return !!${card}`), 'scheda aperta mentre si disegna');
      ok(!p.errors.length, p.errors[0]);
      return `4 pulsanti uguali (${acts.map(a => a.t).join(', ')}; ${acts[0].w}×${acts[0].h}), segnale Iliad, X e Indietro chiudono, nel disegno mette la tappa`;
    } finally { await clear(); await p.reload(`if(!sessionStorage.__imp){sessionStorage.__imp=1;${impostazioni === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}',${JSON.stringify(impostazioni)})`}}`); }
  },
  /** Richiesta 44: scheda completa leggibile (testi da 12, pulsanti da 44, un solo livello di riquadri), Indietro un punto alla volta */
  // Stessi dati su tutte le mappe (proprietario, 30/12/2026): simbolo, nome e scheda dell'acqua uguali su Montagna, Satellite, Neve, Filtri e Lista
  async acqua(p) {
    const card = 'document.querySelector("[data-point-card]")', done = [];
    const scegli = async v => { await p.tap('[data-tour="layers"]'); await sleep(450); await p.tap(`[aria-label="Mappa ${v}"]`); await sleep(350); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450); };
    const tipi = async (...voci) => { await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(250); for (const v of voci) { await p.tap(v); await sleep(250); } const n = await p.js(SHOWN); await p.tap('[data-show-points]'); await sleep(600); return n; };
    await p.reload(SENZA_RETE); p.errors.length = 0; await tipi();
    // I più vicini a Canazei per ogni caso, dall'archivio dentro l'app
    const cases = await p.js(`const w=t=>t.drinking_water, all=(await (await fetch('/data/poi-nordest.json')).json()).elements.filter(e=>e.type==='node'&&!['private','no'].includes(e.tags.access));
      const near=f=>all.filter(e=>f(e.tags)).map(e=>({id:e.id,c:[e.lon,e.lat],n:e.tags.name,d:Math.hypot(e.lat-${CANAZEI[1]},(e.lon-${CANAZEI[0]})*.69)})).sort((a,b)=>a.d-b.d).slice(0,12);
      return {drinking:near(t=>t.amenity==='drinking_water'&&w(t)!=='no'),fountain:near(t=>t.amenity==='fountain'&&!w(t)),spring:near(t=>t.natural==='spring'&&!t.amenity&&w(t)==='no')}`);
    const label = { drinking: 'Acqua potabile', fountain: 'Fontana (acqua non garantita)', spring: 'Sorgente' }, water = { fountain: 'Non si sa se è potabile', spring: 'Non potabile' };
    const spots = {};
    for (const [kind, list] of Object.entries(cases)) for (const e of list) {
      await go(p, e.c, 16.8); await sleep(900);
      const alone = await p.js(`const m=__mlMap,q=m.project([${e.c}]),b=[[q.x-45,q.y-45],[q.x+45,q.y+45]],f=m.queryRenderedFeatures(b).filter(f=>/^(poi-|ov-huts)/.test(f.layer.id)||f.sourceLayer==='peaks'); return f.some(x=>x.properties.kind==='${kind}')&&new Set(f.map(x=>x.id)).size===1`);
      if (alone) { spots[kind] = e; break; }
    }
    ok(Object.keys(spots).length === 3, `punti isolati trovati solo per ${Object.keys(spots)}`);
    const read = async (kind, e, how) => {
      const r = await p.js(`const r=__mlMap.getContainer().getBoundingClientRect(),q=__mlMap.project([${e.c}]);return [q.x+r.x,q.y+r.y]`);
      if (how === 'Filtri') await p.tapXY(...r); else await press(p, ...r);
      await p.until(card, 4000, `${how}: scheda di ${kind}`); await sleep(700);
      const v = await p.js(`return{t:${card}.innerText.replace(/\\s+/g,' '),k:document.querySelector('[data-selected-poi]')?.dataset.kind}`);
      ok(v.k === kind && v.t.includes(e.n ?? label[kind]) && v.t.includes(label[kind]) && (!water[kind] || v.t.includes(`Acqua ${water[kind]}`)), `${how}, ${kind}: ${JSON.stringify(v)}`);
      await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await p.until(`!${card}`, 4000, 'scheda chiusa'); await sleep(300);
    };
    try {
      for (const map of ['Montagna', 'Satellite', 'Neve']) {
        await scegli(map);
        for (const [kind, e] of Object.entries(spots)) { await go(p, e.c, 16.8); await sleep(1300); await read(kind, e, map); }
        done.push(map);
      }
      await scegli('Montagna'); const all = await tipi('Fontana');
      for (const [kind, e] of Object.entries(spots)) {
        await go(p, e.c, 17); await sleep(1500);
        const pin = await p.js(`const r=__mlMap.getContainer().getBoundingClientRect(),q=__mlMap.project([${e.c}]);return ${PINS}.map(x=>{const b=x.getBoundingClientRect();return{k:x.querySelector('[data-kind]')?.dataset.kind,d:Math.hypot(b.x+b.width/2-q.x-r.x,b.y+b.height/2-q.y-r.y)}}).sort((a,b)=>a.d-b.d)[0]`);
        ok(pin?.k === kind && pin.d < 6, `segnaposto dei Filtri, ${kind}: ${JSON.stringify(pin)}`);
        await read(kind, e, 'Filtri');
      }
      // Filtro «solo potabili»: restano rubinetti e sorgenti che si bevono, e resta scelto dopo il riavvio
      await p.tap('[data-tour="filters"]'); await sleep(400);
      if (!await p.js(`return !![...document.querySelectorAll('button')].find(b=>b.offsetParent&&/solo potabili/.test(b.innerText))`)) { await p.tap('Dotazioni e posti letto'); await sleep(400); }
      await p.tap('Fontane e sorgenti: solo potabili'); await sleep(500); const drink = await p.js(SHOWN);
      const want = await p.js(`const e=(await (await fetch('/data/poi-nordest.json')).json()).elements.map(e=>e.tags).filter(t=>t.amenity==='drinking_water'||t.amenity==='fountain'||t.natural==='spring');return e.filter(t=>t.drinking_water==='yes'||t.amenity==='drinking_water'&&t.drinking_water!=='no').length`);
      ok(drink < all && Math.abs(drink - want) < 60, `solo potabili: ${drink} su ${all}, attesi circa ${want}`);
      await p.tap('[data-show-points]'); await sleep(400); await p.reload(SENZA_RETE); ok(await p.js(`return JSON.parse(localStorage.getItem('mountpro_startup_filters_v1')||'{}').filterDrinkable===true`), 'il filtro non è rimasto');
      ok(!p.errors.length, `errori: ${p.errors}`);
      return `senza rete, stessa scheda e stesso simbolo per rubinetto, vasca e sorgente su ${done.join(', ')} e nei Filtri; potabili ${drink} su ${all}`;
    } finally { await p.js(`const k='mountpro_startup_filters_v1',f=JSON.parse(localStorage.getItem(k)||'{}');f.filterDrinkable=false;localStorage.setItem(k,JSON.stringify(f))`); await p.reload(); }
  },
  // Rifugi e bivacchi, misura «Completa» (docs/info-disponibili.md): contatti e servizi, senza rete
  async 'rifugio-info'(p) {
    const D = 'document.querySelector("[data-detail-page]")', card = 'document.querySelector("[data-point-card]")';
    await p.reload(SENZA_RETE); p.errors.length = 0; await onlyHuts(p);
    await go(p, [11.812, 46.488], 13.5);
    // Il rifugio della zona con più dati, preso dall'archivio dentro l'app
    const h = await p.js(`const n=t=>['opening_hours','winter_room','reservation','fee','capacity'].filter(k=>t[k]).length;
      return (await (await fetch('/data/poi-nordest.json')).json()).elements.filter(e=>e.tags.tourism==='alpine_hut'&&e.tags.phone&&e.tags.email&&e.tags.opening_hours&&Math.abs(e.lat-46.5)<.12&&Math.abs(e.lon-11.8)<.2).sort((a,b)=>n(b.tags)-n(a.tags)||a.id-b.id)[0]`);
    await go(p, [h.lon, h.lat], 15); await p.until(`${PINS}.length`, 6000, 'segnaposto del rifugio'); await sleep(1200);
    await p.tapXY(...await p.js(`const m=[innerWidth/2,innerHeight/2];return ${PINS}.map(e=>e.getBoundingClientRect()).map(r=>[r.x+r.width/2,r.y+r.height/2]).sort((a,b)=>Math.hypot(a[0]-m[0],a[1]-m[1])-Math.hypot(b[0]-m[0],b[1]-m[1]))[0]`));
    await p.until(card, 4000, 'scheda in basso'); await sleep(500);
    const small = await p.js(`return {t:${card}.innerText,tel:${card}.querySelector('a[href^="tel:"]')?.getAttribute('href'),fuori:[...${card}.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).length}`);
    ok(small.t.includes(h.tags.name) && /Orari/.test(small.t) && /^tel:\+?\d{6,15}$/.test(small.tel) && !small.fuori, `scheda ridotta: ${JSON.stringify(small)}`);
    await p.tap('Dettagli'); await p.until(`${D}.getBoundingClientRect().left===0`, 4000, 'scheda completa'); await sleep(500);
    const full = await p.js(`${FINGER}const d=${D},c=[...d.querySelectorAll('[data-contacts] a')];return{dati:d.querySelector('[data-facts]').innerText.replace(/\\s+/g,' '),
      link:c.map(e=>e.getAttribute('href').split(':')[0]),bassi:c.filter(e=>finger(e).h<43).length,spezzati:c.filter(e=>e.getBoundingClientRect().height>50).length,fuori:c.filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth).length,nota:/conferma prima di partire/.test(d.innerText),grigi:d.querySelectorAll('[data-contacts] [aria-disabled]').length}`);
    ok(/Orari/.test(full.dati) && full.link.includes('tel') && full.link.includes('mailto') && !full.bassi && !full.spezzati && !full.fuori && !full.grigi && full.nota, `scheda completa: ${JSON.stringify(full)}`);
    ok(!p.errors.length, `errori: ${p.errors}`);
    return `senza rete, ${h.tags.name}: ${full.dati.slice(0, 160)}; ${full.link.length} contatti da toccare`;
  },
  async 'scheda-completa'(p) {
    const D = 'document.querySelector("[data-detail-page]")', title = () => p.js(`return ${D}.querySelector('h2')?.innerText`);
    const wps = p => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).length`)), clear = () => p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
    const shown = `${D}.getBoundingClientRect().left === 0`, card = 'document.querySelector("[data-point-card]")';
    try {
      await clear(); await p.reload(); p.errors.length = 0; await onlyHuts(p);
      await p.tapXY(...await hut(p)); await p.until(card, 4000, 'scheda in basso'); await sleep(500); await p.tap('Dettagli'); await p.until(shown, 4000, 'scheda completa');
      const name = await title();
      await p.until(`!/Cerco il meteo|Calcolo montagne/.test(${D}.innerText)`, 12000, 'meteo e segnale'); await sleep(300);
      const look = `${FINGER}const d=${D}, all=[...d.querySelectorAll('*')], name=e=>(e.innerText||e.title||e.tagName).trim().slice(0,24), r=e=>e.getBoundingClientRect();
        return { alta:d.lastElementChild.scrollHeight, azioni:[...d.querySelectorAll('[data-card-action]')].map(e=>[name(e),Math.round(r(e).bottom)]), dati:d.querySelector('[data-facts]')?.innerText.replace(/\\s+/g,' '),
          bassi:[...d.querySelectorAll('button,a,[role=link]')].filter(e=>!e.dataset.info&&finger(e).h<43).map(name), piccoli:all.filter(e=>!e.children.length&&e.innerText?.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).map(name),
          fuori:all.filter(e=>r(e).width&&!e.closest('[data-hourly]')&&(r(e).right>innerWidth+1||(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&!e.classList.contains('touch-all')&&!/truncate/.test(e.className)&&getComputedStyle(e).display!=='inline'))).map(name), dentro:d.querySelectorAll('[data-box] [data-box], [data-box] [data-signal]').length }`;
      const v = await p.js(look);
      ok(v.azioni.map(a => a[0]).join() === 'Mappa,Percorso,Punta,Preferito' && v.azioni.every(a => a[1] < 260), `azioni in alto: ${JSON.stringify(v.azioni)}`);
      ok(/Acqua (Presente|Assente|Non indicata) Stufa/.test(v.dati), `dati: ${v.dati}`);
      ok(!v.bassi.length, `pulsanti bassi: ${v.bassi}`); ok(!v.piccoli.length, `testi piccoli: ${v.piccoli}`); ok(!v.fuori.length, `testi tagliati o fuori: ${v.fuori}`);
      ok(v.dentro === 0, 'riquadri dentro riquadri'); ok(v.alta < 2100, `scheda lunga ${v.alta}`); // prima 2713
      // Senza rete i siti restano, grigi: la scritta «Serve la rete» non deve uscire dal pulsante
      await fintaRete(p, false); await sleep(300); const off = await p.js(look), grey = await p.js(`return ${D}.querySelectorAll('[aria-disabled="true"]').length`); await fintaRete(p, true);
      ok(grey >= 2 && !off.fuori.length && !off.bassi.length && !off.piccoli.length, `senza rete: ${grey} siti grigi, fuori: ${off.fuori}, bassi: ${off.bassi}, piccoli: ${off.piccoli}`);
      // Fonte vicina, poi Indietro: prima il rifugio, poi la scheda in basso
      // Tornata la rete, meteo e siti si riscrivono e la scheda si sposta: si tocca solo quando la fonte sta ferma da un secondo
      const top = () => p.js(`const e=document.querySelector('[data-water]');e.scrollIntoView({block:'center'});return [Math.round(e.getBoundingClientRect().top),${D}.lastElementChild.scrollHeight].join()`);
      for (let at = await top(), same = 0; same < 5; await sleep(200)) { const now = await top(); if (now === at) same++; else { at = now; same = 0; } }
      await p.tap('[data-water]'); await sleep(500); const arrow = await p.js(`return ${D}?.querySelector('[aria-label^="Torna a "]')?.ariaLabel ?? 'assente; '+(${D}?.innerText||'scheda chiusa').replace(/\\s+/g,' ').slice(0,160)`); ok(arrow === `Torna a ${name}`, `la freccia non torna al rifugio: ${arrow}`);
      back(); await sleep(700); ok(await title() === name && await p.js(`return ${shown}`), `dopo Indietro: ${await title()}`);
      back(); await p.until(card, 4000, 'Indietro torna alla scheda in basso'); await sleep(400);
      await p.tap('Dettagli'); await p.until(shown, 4000, 'scheda completa'); await sleep(400);
      await p.js(`${D}.querySelector('[title="Aggiungi al percorso"]').click()`); await p.until(`!(${shown})`, 4000, 'Percorso torna alla mappa'); await sleep(600);
      ok(await wps(p) === 1, 'il rifugio non è nel percorso'); ok(!p.errors.length, p.errors[0]);
      return `alta ${v.alta} punti, 4 azioni in alto, ${v.dati}; Indietro un punto alla volta; senza rete ${grey} siti grigi`;
    } finally { await fintaRete(p, true).catch(() => {}); await clear(); await p.reload(); }
  },
  /** Difetto 172: la risposta lenta del punto di prima non finisce sotto il punto aperto; servizio muto: «Riprova» chiede di nuovo */
  async 'meteo-in-ritardo'(p) {
    const D = 'document.querySelector("[data-detail-page]")', K = 'mountpro_geo_analysis_cache_v2', cache = await p.js(`return localStorage.getItem('${K}')`);
    try {
      await p.reload(); p.errors.length = 0; await onlyHuts(p); const at = await hut(p);
      // Meteo finto: il primo punto risponde dopo 4 s con 41 gradi, il secondo subito con 7; poi il servizio tace
      await p.js(`localStorage.removeItem('${K}'); window.__chieste=0; window.__muto=false; const f=window.fetch; window.__fetch=f; window.fetch=async(u,o)=>{ const s=String(u?.url??u); if(!s.includes('api.open-meteo.com/v1/forecast')) return f.call(window,u,o);
        const n=++window.__chieste; if(window.__muto) throw new TypeError('muto'); if(n===1) await new Promise(r=>setTimeout(r,4000));
        const d=new Date(), z=x=>String(x).padStart(2,'0'), day=d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()), time=Array.from({length:24},(_,i)=>day+'T'+z(i)+':00'), all=v=>time.map(()=>v);
        return new Response(JSON.stringify({hourly:{time,temperature_2m:all(n===1?41:7),weather_code:all(0),precipitation_probability:all(0),wind_speed_10m:all(3),freezing_level_height:all(3000)},daily:{time:[day],uv_index_max:[1]}})); }`);
      await p.tapXY(...at); await p.until('document.querySelector("[data-point-card]")', 4000, 'scheda in basso'); await p.tap('Dettagli'); await p.until(`${D}.getBoundingClientRect().left === 0`, 3000, 'scheda completa'); await sleep(300);
      await p.js(`${D}.querySelector('[data-water]').click()`); await p.until(`/7°/.test(${D}.innerText)`, 9000, 'meteo del secondo punto'); await sleep(4500);
      ok(!/41°/.test(await p.js(`return ${D}.innerText`)), 'il meteo del punto di prima è finito sotto quello aperto');
      await p.js(`window.__muto=true; localStorage.removeItem('${K}'); ${D}.querySelectorAll('[data-water]')[1].click()`); await p.until(`/non risponde/.test(${D}.innerText)`, 10000, 'avviso che il servizio non risponde');
      await p.js('window.__muto=false'); await p.tap('Riprova'); await p.until(`/7°/.test(${D}.innerText)`, 9000, 'meteo dopo «Riprova»'); ok(!p.errors.length, p.errors[0]);
      return 'resta il meteo del punto aperto; «Riprova» lo richiede davvero';
    } finally { await p.reload(`if(!sessionStorage.__met){sessionStorage.__met=1;${cache === null ? `localStorage.removeItem('${K}')` : `localStorage.setItem('${K}',${JSON.stringify(cache)})`}}`); await p.js('sessionStorage.removeItem("__met")'); }
  },
  /** Difetto 92: la scheda di una cima mostra solo la quota scritta nella mappa, non anche quella stimata dal rilievo */
  async quota(p) {
    const card = 'document.querySelector("[data-point-card]")', C = [12.2674, 46.34861]; // Sfornioi di Mezzo, 2425 m
    await go(p, C, 15.5); await sleep(2500); p.errors.length = 0;
    const at = await p.js(`const r=__mlMap.getContainer().getBoundingClientRect(), q=__mlMap.project(${JSON.stringify(C)}); return [q.x+r.x,q.y+r.y]`);
    await press(p, ...at); await p.until(`${card} && /Sfornioi/i.test(${card}.innerText)`, 5000, 'scheda della cima'); await sleep(4000);
    const text = await p.js(`return ${card}.innerText`), found = text.match(/\d{3,4} m\b/g) || [];
    await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`);
    ok(found.length === 1 && found[0] === '2425 m', `quote nella scheda: ${found.join(', ') || 'nessuna'}`);
    ok(!p.errors.length, p.errors[0]);
    return 'Sfornioi di Mezzo: una sola quota, 2425 m';
  },
  /** Difetto 93: rilievo giusto sulle torri e una sola fonte di quote per scheda e isoipse */
  async rilievo(p) {
    const card = 'document.querySelector("[data-point-card]")', out = [];
    // Punto del rilievo sotto la cima: col rilievo vecchio Sfornioi di Mezzo stava a 2102 m e Piz Pisciadù a 2888
    // Difetto 103: nome e linee nello stesso punto. Ultimo numero: metri mancanti ammessi (il laser stesso spiana Sfornioi di Mezzo a 2403)
    for (const [nome, c, quota, sotto] of [['Sfornioi Di Mezzo', [12.2674, 46.34861], 2425, 36], ['Torre Pisciadù', [11.82748, 46.53136], 2882, 16], ['Piz Pisciadù', [11.82521, 46.53142], 2985, 16], ['Sfornioi Nord', [12.26552, 46.35082], 2410, 16]]) {
      await go(p, c, 15); await sleep(3500);
      const top = await p.js(`const f=__mlMap.querySourceFeatures('contours',{sourceLayer:'contours'}); const d=(a)=>Math.hypot((a[0]-(${c[0]}))*76500,(a[1]-${c[1]})*111200); let m=0; for(const x of f){const L=x.geometry.type==='LineString'?[x.geometry.coordinates]:x.geometry.coordinates; if(L.some(l=>l.some(q=>d(q)<40))) m=Math.max(m,x.properties.ele)} return m`);
      ok(top >= quota - sotto && top <= quota + 5, `${nome} ${quota} m: l'isoipsa più alta entro 40 m è ${top}`);
      const off = await p.js(`const f=__mlMap.querySourceFeatures('outdoor',{sourceLayer:'peaks'}).filter(f=>f.properties.name&&f.properties.name.startsWith(${JSON.stringify(nome)})); return Math.round(Math.min(...f.map(({geometry:{coordinates:a}})=>Math.hypot((a[0]-(${c[0]}))*76500,(a[1]-${c[1]})*111200))))`);
      ok(off <= 5, `${nome}: il punto è a ${off} m dalla cima vera`); out.push(`${nome} ${top}/${quota}`);
    }
    // Quattro punti vicini al rifugio Pisciadù: prima 2598 e 2587 a 20 m di distanza (quadretti di Open-Meteo)
    const read = async c => {
      await go(p, c, 17.5); await sleep(1500);
      const at = await p.js(`const r=__mlMap.getContainer().getBoundingClientRect(), q=__mlMap.project(${JSON.stringify(c)}); return [q.x+r.x,q.y+r.y]`);
      await press(p, ...at); await p.until(`${card} && /\\d{3,4} m\\b/.test(${card}.innerText)`, 6000, 'quota nella scheda');
      const v = await p.js(`return +${card}.innerText.match(/(\\d{3,4}) m\\b/)[1]`); await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await sleep(400); return v;
    };
    const w = await read([11.82153, 46.53635]), s = await read([11.8219, 46.53627]);
    ok(Math.abs(w - 2590) <= 2 && Math.abs(s - 2587) <= 2, `cartelli al Pisciadù: ${w} e ${s} m, il rilievo dice 2590 e 2587`);
    ok(!p.errors.length, p.errors[0]);
    return `isoipsa più alta/quota: ${out.join(', ')}; cartelli al Pisciadù ${w} e ${s} m`;
  },
  /** Richiesta 36: un colpetto scegliendo un punto, con un interruttore. Difetto 168: una malga non è un «Caffè» */
  async vibrazione(p) {
    const card = 'document.querySelector("[data-point-card]")', MALGA = [11.89954, 46.59718];
    // Conta le chiamate accettate; che il telefono vibri davvero lo dice Android (appops)
    const watch = () => watchVibration(p), count = () => p.js('return window.__vib');
    const real = () => { const t = /time=\+(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m(?!s))?(?:(\d+)s)?/.exec(adb('shell', 'cmd', 'appops', 'get', PKG, 'VIBRATE')); return t ? (+t[1] || 0) * 86400 + (+t[2] || 0) * 3600 + (+t[3] || 0) * 60 + (+t[4] || 0) : Infinity; }; // secondi dall'ultima
    const hold = async () => {
      await go(p, MALGA, 17.5); await p.until('__mlMap.areTilesLoaded()&&__mlMap.queryRenderedFeatures({layers:["poi-minor"]}).some(f=>f.properties.name==="Malga Paraciora")', 12000, 'malga disegnata'); await sleep(700);
      await press(p, ...await p.js(`const r=__mlMap.getContainer().getBoundingClientRect(),q=__mlMap.project(${JSON.stringify(MALGA)});return [q.x+r.x,q.y+r.y]`));
      await p.until(card, 5000, 'scheda della malga'); await sleep(500);
    };
    const shut = async () => { await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await p.until(`!${card}`, 4000, 'scheda chiusa'); await sleep(500); };
    const SW = '[role="switch"][aria-label="Vibrazione sui punti"]';
    const flip = async on => {
      await p.tap('[data-tour="list"]'); await sleep(600); await p.tap('[data-tour="settings"]'); await sleep(600);
      await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Mappa predefinita, coordinate')).click()`); await p.until(`document.querySelector('${SW}')`, 4000, 'interruttore');
      if (await p.js(`return document.querySelector('${SW}').getAttribute('aria-checked')==='true'`) !== on) await p.js(`document.querySelector('${SW}').click()`);
      await sleep(400); ok(await p.js(`return document.querySelector('${SW}').getAttribute('aria-checked')`) === String(on), 'interruttore fermo');
      await p.tap('[title="Torna alle Impostazioni"]'); await sleep(400); back(); await sleep(700); await p.tap('[data-tour="list"]'); await sleep(900);
    };
    // Da pagina appena aperta: la prima pressione è quella che il telefono rifiutava (difetto 169)
    const fresh = async () => { await p.reload(); await p.until('window.__mlMap?.loaded()', 30000, 'mappa dopo il riavvio'); await sleep(1500); await watch(); };
    await fresh(); p.errors.length = 0;
    await hold(); const text = await p.js(`return ${card}.innerText`), kind = await p.js('return document.querySelector("[data-selected-poi]")?.dataset.kind');
    ok(/Ristoro/.test(text) && !/Caffè/.test(text) && kind === 'food', `la malga è «${text.split('\n')[1]}», simbolo ${kind}`);
    ok(await count() === 1, `pressione prolungata: ${await count()} vibrazioni`); ok(real() < 6, `Android non ha fatto vibrare il telefono: ultima volta ${real()} s fa`); await shut();
    try {
      await flip(false); await hold(); ok(await count() === 1 && real() > 5, 'vibra anche da spenta'); await shut();
      await fresh();
      await hold(); ok(await count() === 0, 'spenta, ma dopo il riavvio vibra di nuovo'); await shut();
    } finally { await flip(true); }
    await hold(); ok(await count() === 1, 'riaccesa, non vibra'); await shut();
    ok(!p.errors.length, p.errors[0]);
    return `la malga è un «Ristoro»; un colpetto alla scelta, zitta da spenta anche dopo il riavvio; vibrazione vera, confermata da Android`;
  },
  /** Difetto 90: panchine, cartelli, parcheggi, bagni... scelti sulla mappa diventano una goccia grande, tolta con la scheda */
  /** Richiesta 36: un segnaposto toccato vibra; disegnando un percorso o scegliendo la casa no, perché non si apre nessuna scheda */
  async 'vibrazione-segnaposto'(p) {
    const card = 'document.querySelector("[data-point-card]")', count = () => p.js('return window.__vib');
    const PINS = '[...document.querySelectorAll(".maplibregl-marker")].filter(e=>e.querySelector("svg")&&!/\\d/.test(e.innerText)&&!e.closest("[data-home-marker]")&&!e.querySelector("[data-home-marker]"))';
    await p.js(`const k='mountpro_startup_filters_v1';localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)||'{}'),selectedTypes:['Rifugio'],homeMaxKm:0}))`);
    await p.reload(); await p.until('window.__mlMap?.loaded()', 30000, 'mappa'); await go(p, [11.812, 46.488], 13.5); await p.until(`${PINS}.length`, 8000, 'segnaposto di un rifugio');
    await p.js(`const r=${PINS}[0].getBoundingClientRect(),m=__mlMap.getContainer().getBoundingClientRect();__mlMap.jumpTo({center:__mlMap.unproject([r.x+r.width/2-m.x,r.y+r.height/2-m.y]),zoom:15})`); await sleep(1500);
    const tapPin = async () => { const at = await p.js(`return ${PINS}.map(e=>e.getBoundingClientRect()).map(r=>[r.x+r.width/2,r.y+r.height/2]).sort((a,b)=>Math.hypot(a[0]-innerWidth/2,a[1]-innerHeight/2)-Math.hypot(b[0]-innerWidth/2,b[1]-innerHeight/2))[0]`); ok(at, 'nessun segnaposto'); await p.tapXY(...at); await sleep(900); };
    await watchVibration(p); await tapPin(); ok(await p.js(`return !!${card}`), 'scheda del rifugio non aperta'); ok(await count() === 1, `segnaposto toccato: ${await count()} vibrazioni`);
    await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await sleep(600);
    // Un rifugio scelto e poi chiuso: il suo segnaposto è lo stesso di prima e deve vibrare ancora
    await tapPin(); ok(await count() === 2, `ritoccato: ${await count()} vibrazioni`); await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await sleep(600);
    const wps = () => p.js(db(`return ((await q(st('readonly').get('tour_waypoints_v1')))?.value||[]).length`));
    const had = await p.js(db(`return (await q(st('readonly').get('tour_waypoints_v1')))?.value||[]`));
    try {
      await p.tap('[data-tour="trails"]'); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until('document.querySelector(\'[data-tour="draw-done"]\')', 4000, 'barra di disegno'); await sleep(800);
      const n = await wps(); await tapPin(); await p.tap('[aria-label="Chiudi il pianificatore"]'); await sleep(700);
      ok(await wps() === n + 1, 'il rifugio toccato non è diventato una tappa'); ok(await count() === 2, 'vibra anche disegnando');
    } finally { await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:${JSON.stringify(had)},updatedAt:Date.now()}))`)); }
    return 'un colpetto a ogni segnaposto toccato, anche ritoccato; disegnando mette la tappa e tace';
  },
  async goccia(p) {
    const card = 'document.querySelector("[data-point-card]")', done = [];
    await go(p, CANAZEI, 16.3); await sleep(2500); p.errors.length = 0;
    // Punti isolati (niente lista di scelta) dei tipi chiesti dal proprietario, più altri se mancano
    const kinds = await p.js(`const m=__mlMap, ids=m.getStyle().layers.filter(l=>/^poi-/.test(l.id)).map(l=>l.id); const fs=m.queryRenderedFeatures({layers:ids}).filter(f=>f.properties.kind&&f.geometry.type==='Point').map(f=>({k:f.properties.kind,c:f.geometry.coordinates,q:m.project(f.geometry.coordinates)}));
      const alone=fs.filter(f=>!fs.some(g=>(g.k!==f.k||g.c.join()!==f.c.join())&&Math.hypot(g.q.x-f.q.x,g.q.y-f.q.y)<45)); const out={}; for(const f of alone) out[f.k]??=f.c; return out`);
    const picked = c => p.js(`const f=__mlMap.querySourceFeatures('outdoor',{sourceLayer:'pois'}).find(f=>f.geometry.type==='Point'&&Math.hypot(f.geometry.coordinates[0]-${c[0]},f.geometry.coordinates[1]-${c[1]})<2e-6); return f ? !!__mlMap.getFeatureState({source:'outdoor',sourceLayer:'pois',id:f.id}).picked : null`);
    const want = [...['bench', 'guidepost', 'parking', 'toilets', 'drinking', 'fountain', 'water'].filter(k => kinds[k]), ...Object.keys(kinds)].filter((k, i, a) => a.indexOf(k) === i).slice(0, 5);
    ok(want.length >= 3, `pochi punti isolati a Canazei: ${Object.keys(kinds)}`);
    for (const k of want) {
      await go(p, kinds[k], 16.8); await sleep(1300);
      const spot = () => p.js(`const r=__mlMap.getContainer().getBoundingClientRect(), q=__mlMap.project(${JSON.stringify(kinds[k])}); return [q.x+r.x,q.y+r.y]`);
      await press(p, ...await spot()); await p.until(`${card} && document.querySelector('[data-selected-poi][data-kind="${k}"]')`, 5000, `goccia per «${k}»`); await sleep(700);
      const at = await spot(), pin = await p.js(`const r=document.querySelector('[data-selected-poi]').getBoundingClientRect(); return {w:r.width,x:r.x+r.width/2,tip:r.y+r.height*22/24,b:r.bottom,card:${card}.getBoundingClientRect().top,n:document.querySelectorAll('[data-selected-poi]').length}`);
      ok(pin.n === 1 && pin.w >= 42, `${k}: ${JSON.stringify(pin)}`);
      ok(Math.hypot(pin.x - at[0], pin.tip - at[1]) < 3, `${k}: la punta è a ${Math.hypot(pin.x - at[0], pin.tip - at[1]).toFixed(1)} punti dal posto vero`);
      ok(pin.b <= pin.card, `${k}: la scheda copre la goccia`);
      ok(await picked(kinds[k]) === true, `${k}: sotto la goccia resta l'icona piccola`);
      if (done.length % 2) back(); else await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`);
      await p.until(`!${card} && !document.querySelector('[data-selected-poi]')`, 4000, `${k}: chiusa la scheda resta la goccia`); await sleep(400);
      ok(await picked(kinds[k]) === false, `${k}: chiusa la scheda l'icona piccola non torna`); done.push(k);
    }
    ok(!p.errors.length, p.errors[0]);
    return `goccia col simbolo giusto per ${done.join(', ')}; la punta è sul posto, l'icona piccola sparisce e torna chiudendo la scheda`;
  },
  /** Difetto 113: chiudendo la scheda di un ricovero appariva per un attimo l'ombrello della mappa sotto l'icona dell'app */
  async ricovero(p) {
    const at = [11.888302, 46.46348], card = 'document.querySelector("[data-point-card]")'; // Bivacco Bontadini: ricovero anche nella mappa
    await go(p, at, 15.6); await sleep(3000);
    ok(await p.js(`return __mlMap.querySourceFeatures('outdoor',{sourceLayer:'pois'}).some(f=>f.properties.kind==='shelter'&&f.geometry.type==='Point'&&Math.hypot(f.geometry.coordinates[0]-${at[0]},f.geometry.coordinates[1]-${at[1]})<4e-4)`), 'nella mappa non c\'è il ricovero: prova non valida');
    const id = await p.js(`return __mlMap.querySourceFeatures('outdoor',{sourceLayer:'pois'}).find(f=>f.properties.name==='Bivacco Bontadini').id`);
    const spot = () => p.js(`const r=__mlMap.getContainer().getBoundingClientRect(), q=__mlMap.project(${JSON.stringify(at)}); return [q.x+r.x,q.y+r.y]`);
    // Marrone dell'ombrello (#795548) nel solo riquadro dell'icona, a ogni disegno: più in basso c'è il nome, che sfumando è marrone anche lui
    const closeAndCount = async () => {
      await press(p, ...await spot()); await p.until(card, 5000, 'scheda del ricovero'); await sleep(1500);
      await p.js(`window.__omb={max:0,n:0}; const m=__mlMap,gl=m.painter.context.gl,k=gl.drawingBufferWidth/m.getContainer().clientWidth,s=Math.round(22*k),b=new Uint8Array(s*s*4);
        window.__ombF=()=>{const q=m.project(${JSON.stringify(at)});gl.readPixels(Math.round(q.x*k-s/2),Math.round(gl.drawingBufferHeight-q.y*k-s/2),s,s,gl.RGBA,gl.UNSIGNED_BYTE,b);let c=0;for(let i=0;i<b.length;i+=4)if(Math.abs(b[i]-121)<10&&Math.abs(b[i+1]-85)<10&&Math.abs(b[i+2]-72)<10)c++;__omb.n++;__omb.max=Math.max(__omb.max,c)};m.on('render',__ombF)`);
      await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await sleep(1500);
      return p.js(`__mlMap.off('render',__ombF); return __omb`);
    };
    const state = `{source:'outdoor',sourceLayer:'pois',id:${id}}`;
    // Prima senza la correzione: la misura deve vedere l'ombrello, altrimenti non prova nulla
    await p.js(`__mlMap.setFeatureState(${state},{hut:false})`); await sleep(400);
    const without = await closeAndCount();
    await p.js(`__mlMap.setFeatureState(${state},{hut:true})`); await sleep(400);
    ok(without.max >= 60, `la misura non vede l'ombrello nemmeno senza correzione (${without.max} pixel)`);
    await p.reload(); await go(p, at, 15.6); await sleep(3000); // stato messo dall'app, non dalla prova
    const o = await closeAndCount();
    ok(o.n > 0, 'la mappa non si è ridisegnata'); ok(o.max < 15, `chiusa la scheda appare l'ombrello (${o.max} pixel marroni)`);
    // Con «Bivacco» acceso nei Filtri l'icona è il segnaposto dei Filtri, altrimenti quella della mappa
    const [x, y] = await spot(), pin = `[...document.querySelectorAll('.maplibregl-marker')].some(e=>{const r=(e.querySelector('svg')??e).getBoundingClientRect();return r.width>0&&Math.hypot(r.x+r.width/2-${x},r.y+r.height/2-${y})<25})`;
    ok(await p.js(`return __mlMap.queryRenderedFeatures({layers:['ov-huts']}).some(f=>/Bontadini/.test(f.properties.name))||${pin}`), 'manca l\'icona del bivacco');
    return `scheda chiusa senza lampo (${o.max} pixel dell'ombrello, senza correzione ${without.max}), icona del bivacco al suo posto`;
  },
  /** Difetto 91: con più filtri accesi ogni gruppo ha un pallino nero per tipo, col bordo del suo colore */
  async gruppi(p) {
    await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(300); await p.tap('Tutti'); await sleep(500); await p.tap('[data-show-points]'); await sleep(900);
    const seen = new Set(); let groups = 0, most = 0, covered = 0;
    for (const zoom of [8, 10, 12]) {
      await go(p, CANAZEI, zoom); await sleep(1500);
      const g = await p.js('return [...document.querySelectorAll(".custom-poi-cluster")].map(c=>[...c.querySelectorAll("[data-cluster-type]")].map(d=>{const r=d.getBoundingClientRect(),s=getComputedStyle(d);return {t:d.dataset.clusterType,n:d.innerText,c:s.borderTopColor,x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}}))');
      ok(g.length, `nessun gruppo a zoom ${zoom}`); groups += g.length;
      covered = Math.max(covered, await p.js('const d=[...document.querySelectorAll("[data-cluster-type]")].map(e=>e.getBoundingClientRect()).filter(r=>r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight); return d.reduce((s,r)=>s+Math.PI*r.width*r.width/4,0)/(innerWidth*innerHeight)'));
      for (const dots of g) {
        most = Math.max(most, dots.length); dots.forEach(d => { ok(/^\d+\+?$/.test(d.n), `numero «${d.n}»`); seen.add(`${d.t} ${d.c}`); });
        ok(new Set(dots.map(d => d.t)).size === dots.length, 'due pallini dello stesso tipo nel gruppo');
        for (const a of dots) for (const b of dots) ok(a === b || Math.hypot(a.x - b.x, a.y - b.y) > (a.w + b.w) / 2 - 6, `pallini uno sull'altro: ${a.t}, ${b.t}`);
      }
    }
    ok(most > 1, 'nessun gruppo con più tipi'); ok(covered < 0.35, `i pallini coprono il ${Math.round(covered * 100)}% della mappa`); ok(seen.size === 5 && new Set([...seen].map(s => s.split(' rgb')[1])).size === 5, `colori: ${[...seen]}`);
    const z = await p.js('return __mlMap.getZoom()'); const at = await p.js('const r=[...document.querySelectorAll("[data-cluster-type]")].map(e=>e.getBoundingClientRect()).map(r=>[r.x+r.width/2,r.y+r.height/2]).find(([x,y])=>x>40&&x<270&&y>160&&y<600&&document.elementFromPoint(x,y)?.closest("[data-cluster-type]")); return r');
    ok(at, 'nessun pallino da toccare'); await p.tapXY(...at); await p.until(`__mlMap.getZoom()>${z + 0.5}`, 4000, 'il tocco sul pallino ingrandisce');
    ok(!p.errors.length, p.errors[0]);
    return `${groups} gruppi, fino a ${most} pallini l'uno, 5 tipi con 5 colori, mappa coperta al massimo al ${Math.round(covered * 100)}%, il tocco ingrandisce`;
  },
  /** Casa: dal paese (senza rete) al punto preciso sulla mappa, icona, filtro per distanza */
  async casa(p) {
    const HOME = 'mountpro_home_v1', FILTERS = 'mountpro_startup_filters_v1';
    const saved = await p.js(`return ['${HOME}','${FILTERS}'].map(k=>localStorage.getItem(k))`);
    const count = () => p.js(SHOWN);
    const icon = () => p.js('const e=document.querySelector("[data-home-marker]"); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
    const cross = () => p.js('const e=[...document.querySelectorAll(".pointer-events-none.fixed")].find(e=>e.className.includes("z-[3550]")); const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
    try {
      await p.js(`localStorage.removeItem('${HOME}')`); await p.reload(SENZA_RETE); p.errors.length = 0;
      ok(!await icon(), 'icona senza casa');
      await p.tap('[data-tour="filters"]'); await sleep(500);
      if (!await p.js('return /Scegli prima dove abiti/.test(document.body.innerText)')) await p.tap('Distanza da casa');
      await p.tap('Scegli prima dove abiti'); await p.until('document.querySelector("[data-home] input")', 5000, 'casella Casa nel profilo');
      await p.js('const i=document.querySelector("[data-home] input"); i.scrollIntoView({block:"center"}); i.focus()'); await p.send('Input.insertText', { text: 'canazei' });
      await p.until('/Canazei/.test(document.querySelector("[data-home] [data-place-hit]")?.innerText||"")', 8000, 'Canazei trovata senza rete');
      await p.js('document.querySelector("[data-home] [data-place-hit]").click()'); await p.until('document.querySelector("[data-home-bar]")', 4000, 'scelta sulla mappa'); await sleep(2200);
      await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true });
      try { await sleep(1300); ok(await p.js('const e=document.querySelector("[data-tour=\\"sos\\"]"),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.y>=0&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(x,y))'), 'in orizzontale SOS è sotto la barra della casa'); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(1200); }
      ok(await p.js('return __mlMap.getZoom()') >= 15.5, 'mappa troppo lontana per scegliere una casa');
      // Il tocco porta il mirino sul punto toccato
      const want = await p.js('const r=__mlMap.getContainer().getBoundingClientRect(); const l=__mlMap.unproject([110-r.x,250-r.y]); return [l.lat,l.lng]');
      await p.tapXY(110, 250); await sleep(1500); const c = await cross();
      await p.tap('Casa è qui'); await p.until('document.querySelector("[data-home-marker]")', 5000, 'icona della casa'); await sleep(500);
      const home = JSON.parse(await p.js(`return localStorage.getItem('${HOME}')`));
      const off = Math.hypot((home.lat - want[0]) * 111320, (home.lng - want[1]) * 111320 * Math.cos(home.lat * Math.PI / 180));
      ok(off < 5, `casa a ${off.toFixed(0)} m dal punto toccato`);
      const at = await icon(); ok(Math.hypot(at[0] - c[0], at[1] - c[1]) < 4, `icona in ${at}, mirino in ${c}`);
      ok(/Canazei/.test(home.name), `paese sbagliato: ${home.name}`);
      await p.reload(SENZA_RETE); await p.until('document.querySelector("[data-home-marker]")', 6000, 'icona dopo il riavvio');
      await p.tap('[data-tour="filters"]'); await sleep(500);
      await nessunTipo(p); await sleep(200); await p.tap('Rifugio'); await sleep(500); const all = await count();
      if (!await p.js('return !!document.querySelector(\'[role="group"][aria-label="Distanza da casa"]\')')) await p.tap('Distanza da casa');
      const pick = async t => { await p.js(`[...document.querySelectorAll('[aria-label="Distanza da casa"] button')].find(b=>b.innerText.trim()==='${t}').click()`); await sleep(600); return count(); };
      const senza = await pick('10 km') && await pick('10 km'); ok(senza === all, `ritoccata, la distanza da casa non si spegne: ${senza} su ${all}`); const c50 = await pick('50 km'), c10 = await pick('10 km');
      ok(all > c50 && c50 > c10 && c10 > 0, `rifugi: tutti ${all}, 50 km ${c50}, 10 km ${c10}`);
      ok(!p.errors.length, p.errors[0]);
      return `senza rete: casa a ${off.toFixed(1)} m dal punto toccato, icona al suo posto; rifugi ${all}, entro 50 km ${c50}, entro 10 km ${c10}`;
    } finally {
      await p.js(`[['${HOME}',${JSON.stringify(saved[0])}],['${FILTERS}',${JSON.stringify(saved[1])}]].forEach(([k,v])=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v))`); await p.reload();
    }
  },
  /** Livello «Copertura del telefono» senza rete: si accende, cambia rete, si spegne */
  async copertura(p) {
    const KEY = 'mountpro_prova_mappe_v2';
    const saved = await p.js(`return localStorage.getItem('${KEY}')`);
    const layer = "__mlMap.getStyle().layers.some(l=>l.id==='ovl-coverage')";
    const tile = `document.querySelector('[role="switch"][aria-label="Copertura del telefono"]')`;
    const url = () => p.js("return __mlMap.getSource('ovl-coverage')?.url");
    try {
      await p.js(`localStorage.setItem('${KEY}', JSON.stringify({ ...JSON.parse(localStorage.getItem('${KEY}') || '{}'), coverage: false }))`);
      await p.reload(SENZA_RETE); await go(p, CANAZEI, 11); await sleep(800); p.errors.length = 0;
      ok(!await p.js(`return ${layer}`), 'accesa senza averla scelta');
      await p.tap('[data-tour="layers"]'); await p.until(tile, 5000, 'menu Mappe');
      await p.js(`${tile}.click()`);
      const ms = await p.until(`${layer} && __mlMap.isSourceLoaded('ovl-coverage')`, 15000, 'copertura disegnata');
      ok(ms < 4000, `copertura accesa solo dopo ${ms} ms`); // difetto 99: 4 o 13 s quando il browser rimanda la conversione in PNG
      const first = await url();
      // Una rete diversa da quella accesa: con «Iliad» fisso, se era già scelta non cambiava niente
      await p.js(`const b=[...document.querySelectorAll('[role="radio"]')].filter(b=>/^(Iliad|TIM|Vodafone|WindTre)$/i.test(b.innerText.trim())); if(b.length<2) throw new Error('reti nel menu: '+b.length); b.find(x=>x.getAttribute('aria-checked')!=='true').click()`);
      const swap = await p.until(`__mlMap.getSource('ovl-coverage')?.url !== ${JSON.stringify(first)}`, 10000, 'cambio di rete');
      await p.js(`${tile}.click()`); await p.until(`!${layer}`, 5000, 'copertura spenta');
      back(); await sleep(500);
      ok(!p.errors.length, p.errors[0]);
      return `senza rete: accesa in ${ms} ms, cambio di rete in ${swap} ms, spenta bene`;
    } finally {
      await p.js(saved === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}', ${JSON.stringify(saved)})`);
    }
  },
  /** Richiesta 13: elenco dei posti del meteo, separato dai preferiti. Serve la rete vera per la prima parte. */
  async 'posti-meteo'(p) {
    const KEY = 'mountpro_weather_places_v1', FAV = 'mountpro_favorites';
    const [saved, favorites] = await p.js(`return ['${KEY}','${FAV}'].map(k=>localStorage.getItem(k))`);
    const chips = () => p.js('return [...document.querySelectorAll("[data-weather-place]")].map(b=>b.innerText.replace(/\\s+/g," ").trim())');
    const name = () => p.js('return document.querySelector("[data-weather-name]")?.innerText');
    const add = async (text, want) => {
      await p.tap('Cerca posto'); await p.until('document.querySelector("[data-weather-places] input")', 3000, 'casella di ricerca');
      await p.js('document.querySelector("[data-weather-places] input").focus()'); await p.send('Input.insertText', { text });
      await p.until(`${want}.test(document.querySelector("[data-weather-places] [data-place-hit]")?.innerText||"")`, 8000, `${text} trovato`);
      await p.js('document.querySelector("[data-weather-places] [data-place-hit]").click()');
      await p.until(`${want}.test(document.querySelector("[data-weather-name]")?.innerText||"")&&/Percepita/.test(document.body.innerText)`, 15000, `meteo di ${text}`);
    };
    try {
      await p.js(`localStorage.removeItem('${KEY}')`); await p.reload(); p.errors.length = 0; await go(p, [11.0, 45.9], 12); await sleep(2500);
      await p.tap('[data-tour="weather-chip"]'); await p.until('/Percepita/.test(document.body.innerText)', 15000, 'meteo al centro della mappa');
      ok(await name() === 'Centro della mappa', `titolo: ${await name()}`); ok(!(await chips()).length, 'posti già presenti');
      // Un punto senza nome prende quello del paese vicino
      await p.tap('Aggiungi'); await p.until('document.querySelector("[data-weather-place]")', 8000, 'centro della mappa aggiunto');
      ok(/^Vicino a ./.test(await name()), `nome del punto: ${await name()}`); await p.tap('Togli'); await sleep(300); ok(!(await chips()).length, 'punto non tolto');
      await add('canazei', '/^Canazei/'); await add('passo pordoi', '/Pordoi/');
      await p.until('[...document.querySelectorAll("[data-weather-place]")].length===2&&[...document.querySelectorAll("[data-weather-place]")].every(b=>/-?\\d+°/.test(b.innerText))', 10000, 'temperatura di tutti e due');
      const link = await p.js('return [...document.querySelectorAll("a")].find(a=>/meteoblue/.test(a.href))?.href');
      ok(/settimana\/46\.4\d+N11\.8\d+E/.test(link), 'Meteoblue non apre il Pordoi');
      ok(await p.js(`return localStorage.getItem('${FAV}')`) === favorites, 'i preferiti sono cambiati');
      const [w, edge] = await p.js(FINGER + 'return [Math.min(...[...document.querySelectorAll("[data-weather-places] button")].filter(b=>b.getBoundingClientRect().right<innerWidth).map(b=>finger(b).h)), document.documentElement.scrollWidth-innerWidth]');
      ok(w >= 43, `il dito prende ${w} px`); ok(edge <= 0, 'il pannello esce dallo schermo');
      // Due tocchi veloci: vale l'ultimo posto, col suo meteo
      await p.js('const b=document.querySelectorAll("[data-weather-place]"); b[1].click(); b[0].click()');
      await p.until('/^Canazei/.test(document.querySelector("[data-weather-name]").innerText)&&/Percepita/.test(document.body.innerText)', 15000, 'meteo di Canazei');
      const online = await chips(), big = await p.js('return document.querySelector("[data-weather-page] [data-temp]").innerText'); ok(online[0].includes(big), `striscia «${online[0]}», previsione ${big}`);
      // Con la ricerca aperta un tocco su un posto la chiude; Indietro chiude prima la ricerca, poi il pannello (rilettura della 13)
      const box = () => p.js('return !!document.querySelector("[data-weather-places] input")');
      await p.tap('Cerca posto'); await sleep(300); await p.js('document.activeElement?.blur(); document.querySelectorAll("[data-weather-place]")[1].click()');
      await p.until('/Pordoi/.test(document.querySelector("[data-weather-name]")?.innerText||"")&&/Percepita/.test(document.body.innerText)', 15000, 'previsione toccando un posto con la ricerca aperta'); ok(!await box(), 'la ricerca resta aperta');
      await p.tap('Cerca posto'); await sleep(500); await p.js('document.activeElement?.blur()'); await sleep(900);
      for (let i = 0; i < 2 && await box(); i++) { back(); await sleep(700); } // il primo Indietro può chiudere la tastiera
      ok(!await box() && await p.js('return !!document.querySelector("[data-weather-places]")'), 'Indietro non chiude prima la ricerca');
      // Difetto 166: pannello rimasto aperto. Tornando all'app senza rete la previsione dice di essere salvata; quando la rete torna si rifà da sola
      const NOTE = '/Previsione salvata, non in diretta/.test(document.body.innerText)'; ok(!await p.js(`return ${NOTE}`), 'avviso con la rete presente');
      await fintaRete(p, false); await p.js('document.dispatchEvent(new Event("visibilitychange"))'); await p.until(NOTE, 6000, 'avviso tornando all\'app senza rete');
      await fintaRete(p, true); await p.until(`!${NOTE}&&/Percepita/.test(document.body.innerText)`, 15000, 'previsione rifatta al ritorno della rete'); ok(/Pordoi/.test(await name()), 'cambiato posto');
      // Riavvio senza rete: elenco e previsioni ci sono ancora, con l'avviso
      await p.reload(SENZA_RETE); await sleep(800); await p.tap('[data-tour="weather-chip"]'); await sleep(1500);
      const offline = await chips(); ok(offline.length === 2 && offline.every(t => /-?\d+°/.test(t)), `senza rete: ${offline}`);
      await p.js('document.querySelectorAll("[data-weather-place]")[1].click()'); await p.until('/Pordoi/.test(document.querySelector("[data-weather-name]").innerText)&&/Previsione salvata, non in diretta/.test(document.body.innerText)', 6000, 'previsione salvata del Pordoi');
      await p.tap('Togli'); await sleep(400); ok((await chips()).length === 1, 'posto non tolto');
      await p.tap('Aggiungi'); await sleep(400); ok((await chips()).length === 2, 'posto non rimesso');
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(700); ok(!await p.js('return !!document.querySelector("[data-weather-places]")'), 'Indietro non chiude il meteo');
      // Backup: un file vecchio lascia l'elenco, uno nuovo lo rimette
      const give = async data => { await p.file('input[accept*="json"]', 'backup.json', `()=>${JSON.stringify(JSON.stringify(data))}`); await sleep(1200); return JSON.parse(await p.js(`return localStorage.getItem('${KEY}')`)); };
      ok((await give({ app: 'Pro Explorer' })).length === 2, 'il backup vecchio ha svuotato l\'elenco');
      ok((await give({ weatherPlaces: [{ name: 'Canazei', lat: 46.4769, lng: 11.7706 }, { name: 'rotto' }] })).length === 1, 'backup nuovo non letto');
      ok((await give({ weatherPlaces: [{ name: 'Canazei', lat: '46.4', lng: '11.7' }] })).length === 1, 'un elenco illeggibile ha cancellato i posti');
      ok(!p.errors.length, p.errors[0]); return `con rete ${online.join(', ')}; senza rete ${offline.join(', ')}`;
    } finally { await p.js(`${JSON.stringify([[KEY, saved]])}.forEach(([k,v])=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v))`); await p.reload(); }
  },
  /** Difetto 182: una parola generica vale come tipo, i più vicini per primi; un nome vero si cerca come prima */
  /** Bagni e servizi (richiesta 49): categoria in cima, tutti sulla mappa, tocco e pressione aprono la scheda; anche senza rete */
  async servizi(p) {
    await p.reload(SENZA_RETE); p.errors.length = 0; await go(p, CANAZEI, 14); await sleep(600);
    const write = q => p.js(`const i=document.activeElement.tagName==='INPUT'?document.activeElement:document.querySelector('input[type=text],input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(q)});i.dispatchEvent(new Event('input',{bubbles:true}))`);
    const dito = (type, q) => p.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y, id: 1 }] : [] });
    const told = [];
    await p.tap('[data-tour="search"]'); await sleep(700);
    for (const [q, kind] of [['farmacia', 'pharmacy'], ['bancomat', 'bank'], ['fermata', 'bus'], ['bagno', 'toilets']]) {
      await write(q); await p.until(`document.querySelector('[data-found-row]')`, 8000, `categoria di «${q}»`); await sleep(500);
      const r = await p.js(`return{riga:document.querySelector('[data-found-row]').innerText.replace(/\\s+/g,' '),icone:[...document.querySelectorAll('[data-poi-row] [data-kind-icon]')].slice(0,8).map(e=>e.dataset.kindIcon)}`);
      ok(r.icone.length === 8 && r.icone.every(k => k === kind), `«${q}»: ${JSON.stringify(r)}`); told.push(r.riga);
    }
    scatta('servizi-ricerca');
    await p.tap('[data-found-row]'); await p.until(`document.querySelector('[data-found-chip]')`, 5000, 'categoria sulla mappa'); await sleep(2500);
    const shown = () => p.js(`const m=__mlMap,c=m.getContainer().getBoundingClientRect();return[...new Map(m.queryRenderedFeatures({layers:['ov-found']}).map(f=>[f.properties.id,m.project(f.geometry.coordinates)])).values()].map(q=>({x:q.x+c.x,y:q.y+c.y})).filter(q=>q.y>150&&q.y<innerHeight-170&&q.x>60&&q.x<innerWidth-60)`);
    let at = await shown(); ok(at.length >= 1, 'nessun bagno sulla mappa'); scatta('servizi-mappa');
    // Stesso posto, stessa scheda: tocco e pressione lunga
    for (const hold of [40, 700]) {
      at = await shown(); await dito('touchStart', at[0]); await sleep(hold); await dito('touchEnd'); await p.until(`/Bagno pubblico/.test(document.querySelector('[data-point-card]')?.innerText)`, 5000, hold > 100 ? 'scheda tenendo premuto' : 'scheda col tocco');
      await p.until(`/\\d{3,4} m/.test(document.querySelector('[data-point-card]').innerText)`, 8000, 'quota dal rilievo'); if (hold < 100) scatta('servizi-scheda');
      back(); await sleep(700);
    }
    ok(await p.js(`return !!document.querySelector('[data-found-chip]')`), 'chiudendo la scheda la categoria sparisce');
    back(); await sleep(600); ok(!await p.js(`return document.querySelector('[data-found-chip]')`) && !(await shown()).length, 'Indietro non toglie la categoria');
    // Difetto 235: i parcheggi senza nome, nella mappa che si guarda; spostandola arrivano quelli di lì, e da lontano pochi e sparsi
    await go(p, [11.8128, 46.4881], 15); await sleep(800); await p.tap('[data-tour="search"]'); await sleep(700); await write('parcheggi'); await p.until(`/nella mappa visibile/.test(document.querySelector('[data-found-row]')?.innerText)`, 8000, 'parcheggi della mappa visibile'); await sleep(500);
    const riga = await p.js(`return document.querySelector('[data-found-row]').innerText.replace(/\\s+/g,' ')`); ok(/ [1-9]\d* nella mappa visibile/.test(riga), `parcheggi al Pordoi: ${riga}`); told.push(riga); scatta('servizi-parcheggi-lista');
    const dove = () => p.js('const c=__mlMap.getCenter();return [c.lng,c.lat,__mlMap.getZoom()].map(x=>x.toFixed(3)).join()'), prima = await dove(); await p.tap('[data-found-row]'); await sleep(2500);
    ok(await dove() === prima, 'la mappa si è spostata, e i parcheggi erano già lì'); const qui = await shown(); ok(qui.length >= 1, 'nessun parcheggio al Pordoi'); scatta('servizi-parcheggi-mappa');
    await go(p, CANAZEI, 15.5); await sleep(1500); const la = await shown(); ok(la.length >= 3, `spostata la mappa: ${la.length} parcheggi a Canazei`); scatta('servizi-parcheggi-altrove');
    await go(p, CANAZEI, 10); await sleep(1800); const tanti = await p.js(`return new Set(__mlMap.querySourceFeatures(__mlMap.getLayer('ov-found').source).map(f=>f.properties.id)).size`); ok(tanti > 40 && tanti <= 336, `da lontano ${tanti} parcheggi`); scatta('servizi-parcheggi-lontano'); told.push(`Canazei ${la.length}, da lontano ${tanti}`);
    back(); await sleep(600);
    ok(!p.errors.length, p.errors[0]); return told.join('; ');
  },
  async 'ricerca-tipo'(p) {
    await p.reload(); p.errors.length = 0; await go(p, CANAZEI, 13); await sleep(600);
    await p.tap('[data-tour="search"]'); await sleep(700);
    const type = async q => {
      const ms = await p.js(`const i=document.activeElement.tagName==='INPUT'?document.activeElement:document.querySelector('input[type=text],input[type=search]'); const t=performance.now(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(q)}); i.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>requestAnimationFrame(()=>setTimeout(r))); return performance.now()-t`);
      // Anche i servizi online devono aver risposto: sono loro a portare gli omonimi lontani
      await sleep(600); await p.until(`!/ricerca in corso/.test(document.body.innerText)`, 12000, `risultati di «${q}»`); await sleep(300);
      const rows = await p.js(`return [...document.querySelectorAll('[data-poi-row]')].filter(e=>!e.closest('[data-poi-list]')).map(e=>({testo:e.innerText.replace(/\\s+/g,' '),icona:e.querySelector('[data-kind-icon]').dataset.kindIcon,km:(t=>parseFloat(t.replace(',','.'))/(/ km/.test(t)?1:1000))(e.querySelector('[data-row-km]').textContent)}))`);
      return { ms, rows };
    };
    const told = [];
    for (const [q, icon, within] of [['rifugio', 'rifugio', 3], ['bivacchi', 'bivacco', 12], ['fontana', 'drinking|fountain|spring', 1], ['passo', 'saddle', 7], ['cima', 'peak', 6], ['parcheggio', 'parking', 1], ['picnic', 'app-picnic|picnic', 2], ['malga', null, 12]]) {
      const { ms, rows } = await type(q), first = rows.slice(0, 8);
      ok(first.length === 8 && first[0].km <= within, `«${q}»: il primo è ${first[0]?.testo}`);
      ok(first.every((r, i) => !i || r.km >= first[i - 1].km - 0.051), `«${q}»: non dal più vicino: ${first.map(r => r.km)}`);
      ok(!icon || first.every(r => icon.split('|').includes(r.icona)), `«${q}»: tipi sbagliati: ${first.map(r => r.icona)}`); ok(ms < 1500, `«${q}»: ${Math.round(ms)} ms`);
      told.push(`${q} ${first[0].km} km (${Math.round(ms)} ms)`);
    }
    // Lo stesso posto con due tipi (rifugio e ristorante) è una riga sola
    const huts = (await type('baita')).rows.map(r => `${r.testo.replace(/^[\d.,]+ k?m /, '').split(/ \d+ m /)[0]}|${r.km}`);
    ok(huts.length > 10 && new Set(huts).size === huts.length, `«baita» ripetute: ${huts.filter((h, i) => huts.indexOf(h) !== i)}`);
    // Invio lascia l'elenco: prima apriva una frazione lontana chiamata «Rifugio» (difetto 185)
    await type('rifugio'); await p.js(`document.querySelector('[data-poi-row]') && document.activeElement.form?.requestSubmit()`); await sleep(900);
    ok(await p.js(`return document.querySelectorAll('[data-poi-row]').length > 8`), 'Invio su «rifugio» chiude l\'elenco');
    await p.tap('input[type=text],input[type=search]'); await sleep(400);
    // Difetto 236: spostata la mappa a ricerca chiusa, riaprendola l'elenco era ancora quello di prima
    await type('rifugi'); await p.tap('[data-found-row]'); await sleep(1500); await go(p, [12.139, 46.537], 13); await sleep(900); await p.tap('[data-tour="search"]'); await sleep(1500);
    const poi = await p.js(`return [...document.querySelectorAll('[data-poi-row]')].slice(0,5).map(e=>(t=>parseFloat(t.replace(',','.'))/(/ km/.test(t)?1:1000))(e.querySelector('[data-row-km]').innerText))`); ok(poi.length === 5 && poi[0] < 6, `a Cortina i rifugi sono a ${poi} km`);
    // Un tavolo senza nome già aperto stava due volte nell'elenco
    for (let k = 0; k < 3 && await p.js(`return !!document.querySelector('[data-found-row]')`); k++) { back(); await sleep(700); } await go(p, CANAZEI, 14); await sleep(600); await p.tap('[data-tour="search"]'); await sleep(500); const tavoli = async () => (await type('picnic')).rows.map(r => r.testo).filter(t => /Tavolo da picnic/.test(t)).map(t => t.replace(/picnic [\d.]+ m /, 'picnic ')); // aperto, prende anche la quota
    const prima = await tavoli(), quello = prima[0]; ok(quello, 'nessun tavolo senza nome');
    await p.js(`[...document.querySelectorAll('[data-poi-row]')].find(e=>!e.closest('[data-poi-list]')&&/Tavolo da picnic/.test(e.innerText)).click()`); await p.until('document.querySelector("[data-point-card]")', 5000, 'scheda del tavolo'); await sleep(800);
    await go(p, CANAZEI, 14); await sleep(600); await p.tap('[data-tour="search"]'); await sleep(500); const dopo = await tavoli(), quanti = l => l.filter(t => t === quello).length; ok(quanti(dopo) === quanti(prima), `tavolo ripetuto: ${quanti(prima)} e poi ${quanti(dopo)} volte «${quello}»`);
    const named = (await type('passo pordoi')).rows; ok(/Pordoi/.test(named[0].testo), `«passo pordoi»: ${named[0].testo}`);
    ok(!p.errors.length, p.errors[0]); return told.join(', ');
  },
  /** Richiesta 44, Lista: prima i punti in mappa, poi gli altri, dal più vicino, anche senza tipi scelti; stessa riga e stesse distanze della ricerca; «Vedi nella lista» in cima */
  /** Filtri attivi e avviso senza rete stanno nella prima fila, in mezzo, non sopra la mappa; il pulsante Sport mostra lo sport acceso (richieste 73 e 74) */
  async 'stato-mappa'(p) {
    const K = 'mountpro_startup_filters_v1', F = 'button[title*="tocca per rimuovere"]';
    const misura = () => p.js(`const c=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y+r.height/2,r:r.right,b:r.bottom,w:r.width}},l=c(document.querySelector('[data-tour="list"]')),t=document.querySelector('[data-offline-tag]');return{lista:l.y,rete:t&&c(t),filtri:[...document.querySelectorAll('[data-map-state] ${F}')].map(c)}`);
    try {
      await onlyHuts(p); if (await p.js(`return !!document.querySelector('[data-poi-list]')`)) await p.tap('[data-tour="list"]'); await go(p, CANAZEI, 13); await fermo(p);
      let m = await misura(); ok(m.filtri.length === 1 && Math.abs(m.filtri[0].y - m.lista) <= 3, `filtro non nella prima fila: ${JSON.stringify(m)}`); await nienteSovrapposti(p, 'filtro acceso', ['list', 'search', 'filters']); scatta('stato-filtro');
      await fintaRete(p, false); await p.until(`document.querySelector('[data-offline-tag]')`, 4000, 'senza rete'); await fermo(p);
      m = await misura(); ok(m.rete.w < 32 && Math.abs(m.rete.y - m.lista) <= 3 && m.rete.r < m.filtri[0].x, `senza rete col filtro: ${JSON.stringify(m)}`); await nienteSovrapposti(p, 'filtro e senza rete', ['list', 'search', 'filters']); scatta('stato-filtro-senza-rete');
      await p.tap('[data-offline-tag]'); await sleep(400); ok(await p.js(`const r=document.querySelector('[data-offline-sheet]').getBoundingClientRect();return r.left>=4&&r.right<=innerWidth-4&&r.top>40`), 'spiegazione fuori dallo schermo'); back(); await sleep(500);
      ok(!await p.js(`return !!document.querySelector('[data-offline-sheet]')`), 'Indietro non chiude la spiegazione');
      // Senza filtri l'avviso torna scritto per intero
      await p.tap(`[data-map-state] ${F}`); await fermo(p); m = await misura(); ok(!m.filtri.length && m.rete.w > 60, `senza filtri: ${JSON.stringify(m)}`); scatta('stato-senza-rete');
      ok(await p.js(`return !document.querySelector('[data-tour="profile"] .lucide-user')`), 'il pulsante Sport ha ancora il simbolo del profilo'); ok(!p.errors.length, p.errors[0]);
      return 'filtro e senza rete nella prima fila, spiegazione dentro lo schermo';
    } finally { await fintaRete(p, true); await p.js(`localStorage.removeItem('${K}')`); await p.reload(); }
  },
  /** La Lista comincia subito sotto quello che c'è in alto: niente vuoto con una fila di pulsanti, niente coperto con un percorso da riprendere (difetto 256) */
  async 'lista-inizio'(p) {
    const vuoto = () => p.js(`const m=document.querySelector('main'),h=[...m.querySelectorAll(':scope > header button')].map(e=>e.getBoundingClientRect()).filter(r=>r.height).map(r=>r.bottom),d=document.querySelector('[data-poi-list] h2').getBoundingClientRect().top;return Math.round(d-Math.max(...h))`);
    const apri = async () => { await go(p, CANAZEI, 13); await sleep(500); await p.tap('[data-tour="list"]'); await p.until('document.querySelector("[data-poi-list] [data-poi-row]")', 5000, 'righe della Lista'); await sleep(400); };
    try {
      await apri(); const solo = await vuoto(); ok(solo >= 4 && solo <= 32, `vuoto di ${solo} px sotto i pulsanti`); scatta('lista-inizio');
      await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[{id:'a',lat:46.4875,lng:11.813,name:'A'},{id:'b',lat:46.4822,lng:11.8155,name:'B'}],updatedAt:Date.now()}))`)); await p.reload();
      await apri(); await p.until(`[...document.querySelectorAll('main > header button')].length>4`, 4000, 'riga del percorso da riprendere'); await sleep(400);
      const con = await vuoto(); ok(con >= 4 && con <= 32, `col percorso da riprendere: ${con} px`); scatta('lista-inizio-percorso'); ok(!p.errors.length, p.errors[0]);
      return `elenco a ${solo} px dai pulsanti, a ${con} px dal percorso da riprendere`;
    } finally { await p.js(db(`await q(st('readwrite').delete('tour_waypoints_v1'))`)); await p.reload(); }
  },
  async lista(p) {
    const ORDER = 'mountpro_list_order_v1', wasOrder = await p.js(`return localStorage.getItem('${ORDER}')`), FILTERS = 'mountpro_startup_filters_v1', saved = await p.js(`return localStorage.getItem('${FILTERS}')`), L = 'document.querySelector("[data-poi-list]")';
    const read = () => p.js(`const d=${L}; if(!d) return null; const r=[...d.querySelectorAll('[data-poi-row]')]; return { titolo:d.querySelector('h2')?.innerText, nota:d.querySelector('p')?.innerText, righe:r.map(e=>({id:e.id.slice(9),gruppo:e.closest('[data-list-group]').dataset.listGroup,gradi:parseFloat(e.querySelector('[data-row-km] svg').style.transform.slice(7)),testo:e.innerText.replace(/\\s+/g,' '),km:(t=>parseFloat(t.replace(',','.'))/(/ km/.test(t)?1:1000))(e.querySelector('[data-row-km]').textContent),h:Math.round(e.getBoundingClientRect().height)})) }`);
    const open = async () => { await p.tap('[data-tour="list"]'); await p.until(`${L}?.querySelector('[data-poi-row]')`, 5000, 'righe della Lista'); await sleep(400); };
    const sorted = (v, when) => ok(v.righe.length >= 60 && v.righe.every((r, i) => !i || r.gruppo !== v.righe[i - 1].gruppo || r.km >= v.righe[i - 1].km - 0.051), `${when}: non dal più vicino: ${v.righe.slice(0, 8).map(r => r.km)}`);
    const detail = () => p.js(`const e=document.querySelector('[data-detail-page]'); if(!e) return false; const r=e.getBoundingClientRect(); return r.left<innerWidth-5&&r.top<innerHeight-5&&r.width>0`);
    const IN = 'Nella vista della mappa', OUT = 'Fuori dalla vista della mappa', groups = v => [...new Set(v.righe.map(r => r.gruppo))].join('|');
    try {
      await p.reload(); p.errors.length = 0; await p.js(`localStorage.removeItem('${ORDER}')`); await go(p, CANAZEI, 14); await sleep(800);
      await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(300); await p.tap('[data-show-points]'); await sleep(700);
      await open(); const all = await read(); sorted(all, 'senza tipi');
      ok(/^[\d.]+ punti$/.test(all.titolo) && /^Distanze .*tutti i tipi/.test(all.nota) && all.righe[0].gruppo === IN, `testata: ${all.titolo}, ${all.nota}`); ok(!/dal centro/.test(all.nota) || all.righe[0].km < 1, `il primo è a ${all.righe[0].km} km`);
      const look = await p.js(`${FINGER}const d=${L}, a=[...d.querySelectorAll('*')], r=e=>e.getBoundingClientRect(); return { bassi:[...d.querySelectorAll('button')].filter(e=>{const f=finger(e);return f.h<43||f.w<43}).length, piccoli:a.filter(e=>!e.children.length&&e.innerText?.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length, fuori:a.filter(e=>r(e).right>innerWidth+1||(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&!e.classList.contains('touch-all')&&!/truncate|line-clamp/.test(e.className?.baseVal??e.className)&&getComputedStyle(e).display!=='inline')).length, viste:[...d.querySelectorAll('[data-poi-row]')].filter(e=>r(e).bottom<innerHeight).length }`);
      ok(!look.bassi && !look.piccoli && !look.fuori, `pulsanti piccoli ${look.bassi}, testi piccoli ${look.piccoli}, fuori ${look.fuori}`); ok(look.viste >= 7, `solo ${look.viste} righe a schermo`); // prima 2-3 schede
      // I Filtri aperti da qui contano gli stessi punti della Lista
      await p.tap('[data-tour="filters"]'); await sleep(500); const said = await p.js(SHOWN); ok(+said === +all.titolo.replace(/\D/g, ''), `Filtri: ${said}, Lista: ${all.titolo}`); await p.tap('[data-show-points]'); await sleep(500);
      // Scorrendo arrivano le altre
      await p.js(`${L}.scrollTop=1e6`); await p.until(`${L}.querySelectorAll('[data-poi-row]').length>60`, 4000, 'altre righe'); await p.tap('[data-tour="list"]'); await sleep(500);
      // Solo rifugi: il centro della mappa cambia, l'ordine lo segue
      await onlyHuts(p); if (await p.js(`return !!${L}`)) await p.tap('[data-tour="list"]'); await go(p, PORDOI, 13); await sleep(800);
      const t0 = Date.now(); await open(); const ms = Date.now() - t0 - 400, huts = await read(); sorted(huts, 'solo rifugi'); ok(huts.righe.every(r => /Rifugio/i.test(r.testo)), 'non solo rifugi'); ok(ms < 2500, `Lista aperta in ${ms} ms`);
      // Prima quelli inquadrati, poi gli altri; «Dal più vicino» toglie i gruppi e resta scelto
      const inside = huts.righe.filter(r => r.gruppo === IN); ok(groups(huts) === `${IN}|${OUT}` && inside.length >= 3, `gruppi: ${groups(huts)}, in mappa ${inside.length}`);
      // Menu dell'ordine: tocco fuori e Indietro lo chiudono e basta; la riga sotto il dito non si apre
      const menu = '[data-poi-list] [role="menu"]', isMenu = () => p.js(`return !!document.querySelector('${menu}')`), pickOrder = async o => { await p.tap('[data-tour="list-order"]'); await p.until(`document.querySelector('${menu}')`, 3000, 'menu'); await p.tap(`[data-order="${o}"]`); await sleep(500); ok(!await isMenu(), 'menu ancora aperto'); };
      await p.tap('[data-tour="list-order"]'); await sleep(300); ok(await isMenu(), 'menu non aperto'); ok(await p.js(`const r=document.querySelector('${menu}').getBoundingClientRect(); return r.right<=innerWidth&&r.left>=0&&[...document.querySelectorAll('${menu} button')].every(b=>b.getBoundingClientRect().height>=43.5)`), 'menu fuori o voci piccole');
      for (const type of ['touchStart', 'touchEnd']) await p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: 120, y: 600 }] : [] }); await sleep(600); ok(!await isMenu() && !await detail(), 'il tocco fuori non chiude solo il menu');
      await p.tap('[data-tour="list-order"]'); await sleep(300); back(); await sleep(600); ok(!await isMenu() && await p.js(`return !!${L}`), 'Indietro non chiude solo il menu');
      await pickOrder('near'); const near = await read(); sorted(near, 'dal più vicino'); ok(groups(near) === '' && near.titolo === huts.titolo, 'gruppi ancora presenti');
      await p.tap('[data-tour="list"]'); await sleep(500); await open(); ok(groups(await read()) === '', 'ordine non ricordato'); await pickOrder('map');
      // Ogni riga del primo gruppo si vede davvero nella mappa, anche ruotata e inclinata; nessuna di quelle fuori
      await p.tap('[data-tour="list"]'); await sleep(500); await p.js(`__mlMap.jumpTo({bearing:45,pitch:50})`); await sleep(700); await open(); const turned = await read();
      await p.tap('[data-tour="list"]'); await sleep(900);
      // La posizione di ogni riga si ricava da distanza e freccia: per questo la prova vuole la posizione spenta
      ok(/dal centro/.test(turned.nota), 'posizione accesa: spegnerla per questa prova');
      const check = await p.js(`const m=__mlMap, c=m.getCenter(), {clientWidth:w,clientHeight:h}=m.getContainer(), T=12, bad=[]; let dentro=0; for(const r of ${JSON.stringify(turned.righe)}){ const a=r.gradi*Math.PI/180, q=m.project([c.lng+r.km*Math.sin(a)/(111.19*Math.cos(c.lat*Math.PI/180)), c.lat+r.km*Math.cos(a)/111.19]), over=Math.max(-q.x,q.x-w,-q.y,q.y-h); if(over<0) dentro++; if(r.gruppo==='${IN}'?over>T:over<-T) bad.push(r.testo.slice(0,30)+' '+Math.round(over)); } return {bad,dentro}`);
      ok(!check.bad.length && check.dentro >= 3, `gruppo sbagliato con la mappa ruotata e inclinata (dentro ${check.dentro}): ${check.bad.slice(0, 4)}`);
      await p.js(`__mlMap.jumpTo({bearing:0,pitch:0})`); await sleep(500); await open();
      // Cuore: si accende senza spostare la riga né aprire la scheda
      const heart = '[...document.querySelectorAll("[data-poi-list] [data-poi-row]")][1].querySelector("button")', was = await p.js(`return ${heart}.getAttribute('aria-pressed')`);
      await p.js(`${heart}.click()`); await sleep(500); ok(await p.js(`return ${heart}.getAttribute('aria-pressed')`) !== was && (await read()).righe[1].id === huts.righe[1].id, 'il cuore non cambia o sposta la riga');
      ok(!await detail(), 'il cuore apre la scheda');
      await p.js(`${heart}.click()`); await sleep(400); ok(await p.js(`return ${heart}.getAttribute('aria-pressed')`) === was, 'cuore non rimesso');
      // Un rifugio lontano dalla sua scheda completa: «Vedi nella lista» lo mette in cima, senza disegnare tutti quelli prima
      await p.js(`${L}.scrollTop=1e6`); await sleep(900); await p.js(`${L}.scrollTop=1e6`); await sleep(900); const far = (await read()).righe.at(-1);
      await p.js(`document.getElementById('poi-card-${far.id}').click()`); await sleep(900); await p.js(`[...document.querySelectorAll('[data-detail-page] button')].find(b=>/Vedi nella lista/.test(b.innerText)).click()`); await sleep(900);
      const top = await read(); ok(top.righe[0].id === far.id && await p.js(`return ${L}.scrollTop`) === 0, `in cima c'è ${top.righe[0].testo}`);
      // Lo stesso punto fuori dai filtri: resta in cima ma non si conta; la nota scritta adesso si vede e non si perde (difetto 181)
      await p.tap('[data-tour="filters"]'); await sleep(400); await nessunTipo(p); await sleep(200); await p.tap('Fontana'); await sleep(400);
      const wet = await p.js(SHOWN); await p.tap('[data-show-points]'); await sleep(700);
      const out = await read(); ok(out.righe[0].id === far.id && out.righe[0].gruppo === 'Punto scelto' && +out.titolo.replace(/\D/g, '') === wet, `fuori dai filtri: ${out.righe[0].testo}, ${out.titolo}, Filtri ${wet}`);
      const page = `document.querySelector('[data-detail-page]')`, openFar = async () => { await p.js(`document.getElementById('poi-card-${far.id}').click()`); await p.until(`${page}?.querySelector('textarea')`, 5000, 'nota nella scheda'); await sleep(500); };
      const note = async text => { await p.js(`const t=${page}.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${JSON.stringify(text)}); t.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,200)); [...${page}.querySelectorAll('button')].find(b=>b.innerText==='Salva nota').click()`); await sleep(500); };
      await openFar(); const before = await p.js(`return ${page}.querySelector('textarea').value`); await note('prova lista'); back(); await sleep(700);
      const noted = (await read()).righe[0].testo; await openFar(); const kept = await p.js(`return ${page}.querySelector('textarea').value`); await note(before); back(); await sleep(700);
      ok(/prova lista/.test(noted) && kept === 'prova lista', `nota persa: riga «${noted}», scheda «${kept}»`);
      // Tornando alla mappa e riaprendo, l'ordine è di nuovo per distanza
      await p.tap('[data-tour="list"]'); await sleep(500); await open(); const re = await read(); sorted(re, 'riaperta'); ok(re.righe.every(r => r.gruppo !== 'Punto scelto'), 'il punto scelto resta anche dopo'); ok(!p.errors.length, p.errors[0]);
      return `${all.titolo} senza tipi scelti, ${inside.length} rifugi in mappa, primo a ${Math.round(all.righe[0].km * 1000)} m, ${look.viste} righe a schermo; rifugi: ${huts.righe[0].testo.slice(0, 50)}; aperta in ${ms} ms; «Vedi nella lista» in cima (era a ${far.km} km)`;
    } finally { await p.js(wasOrder === null ? `localStorage.removeItem('${ORDER}')` : `localStorage.setItem('${ORDER}','${wasOrder}')`); await p.js(saved === null ? `localStorage.removeItem('${FILTERS}')` : `localStorage.setItem('${FILTERS}', ${JSON.stringify(saved)})`); await p.reload(); }
  },
  /** Richiesta 44, schermata Meteo: corta, parole intere, un solo livello di riquadri. Con la rete e senza, e quando il servizio non risponde. */
  async meteo(p) {
    const W = 'document.querySelector("[data-weather-page]")', NOW = `/Percepita/.test(${W}?.innerText||'')`;
    const look = `${FINGER}const d=${W}, all=[...d.querySelectorAll('*')], name=e=>(e.innerText||e.tagName).trim().slice(0,24), r=e=>e.getBoundingClientRect();
      return { alta:d.scrollHeight, vista:d.clientHeight, testo:d.innerText, titoli:[...d.querySelectorAll('[data-box] h3')].map(e=>e.innerText), ore:Math.round(r(d.querySelector('[data-hourly]')).bottom-r(d).top),
        bassi:[...d.querySelectorAll('button,a,[role=link]')].filter(e=>!e.dataset.info&&finger(e).h<43).map(name), piccoli:all.filter(e=>!e.children.length&&e.innerText?.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).map(name),
        fuori:all.filter(e=>r(e).width&&!e.closest('[data-hourly]')&&(r(e).right>innerWidth+1||(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&!e.classList.contains('touch-all')&&getComputedStyle(e).display!=='inline'))).map(name), dentro:d.querySelectorAll('[data-box] [data-box]').length }`;
    const good = (v, when) => {
      ok(v.titoli.join() === 'Adesso,Ora per ora,Prossimi giorni,Altri valori,Ore di luce', `${when}: riquadri ${v.titoli}`); ok(v.dentro === 0, 'riquadri dentro riquadri');
      ok(!v.bassi.length && !v.piccoli.length && !v.fuori.length, `${when}: bassi ${v.bassi}, piccoli ${v.piccoli}, fuori ${v.fuori}`);
      ok(!/Cop\.|Prob\.|Umid\.|AQI|UV Index|0° Termico|NaN|undefined|null/.test(v.testo), `${when}: sigle o valori rotti`);
    };
    try {
      await p.reload(); p.errors.length = 0; await go(p, CANAZEI, 12); await sleep(1500);
      await p.tap('[data-tour="weather-chip"]'); await p.until(NOW, 15000, 'meteo'); await sleep(500);
      const v = await p.js(look); good(v, 'con la rete');
      const giorni = await p.js('return [...document.querySelectorAll("[data-day] button")].map(b=>b.innerText.replace(/\\s+/g," "))'); ok(giorni.length === 7 && /^Oggi/.test(giorni[0]) && giorni.filter(g => /meno sicuro/.test(g)).length === 3, `giorni: ${giorni}`);
      await p.js('document.querySelectorAll("[data-day] button")[2].click()'); await sleep(400); const ore = await p.js('const b=document.querySelector("[data-day-hours]"),t=b.querySelector("th").getBoundingClientRect(),s=b.querySelector("[data-hour=\\"06:00\\"]").getBoundingClientRect();return [b.innerText,Math.round(s.left-t.right)]');
      ok(/Raffiche/.test(ore[0]) && /Zero term/.test(ore[0]) && Math.abs(ore[1]) <= 2, `giorno aperto: ${ore}`); if (process.env.FOTO) { await p.js('document.querySelector("[data-weather-days]").scrollIntoView()'); await sleep(400); execFileSync('bash', ['-c', `"$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe" -d exec-out screencap -p > "${process.env.FOTO}/meteo-giorni.png"`]); }
      await p.js('document.querySelectorAll("[data-day] button")[2].click()'); await sleep(300);
      ok(v.alta < 1450, `pagina lunga ${v.alta}`); ok(v.ore <= v.vista, `le ore finiscono a ${v.ore}, si vede fino a ${v.vista}`); // prima 1288
      // Persa la rete con il pannello aperto: resta tutto, con l'avviso, e Meteoblue è grigio
      await fintaRete(p, false); await p.js('document.dispatchEvent(new Event("visibilitychange"))'); await p.until(`/Previsione salvata, non in diretta/.test(${W}.innerText)`, 6000, 'avviso senza rete');
      good(await p.js(look), 'senza rete'); ok(await p.js(`return ${W}.querySelectorAll('[aria-disabled="true"]').length`) === 1, 'Meteoblue non è grigio');
      await fintaRete(p, true); await p.until(`${NOW}&&!/Previsione salvata/.test(${W}.innerText)`, 15000, 'previsione rifatta'); back(); await sleep(700);
      // Servizio fermo e niente di salvato lì: lo dice, e «Riprova» carica davvero, sempre al centro della mappa
      await go(p, [11.0, 45.9], 12); await sleep(1500);
      const KEY = 'mountpro_geo_analysis_cache_v2', cache = await p.js(`return localStorage.getItem('${KEY}')`);
      try {
        await p.js(`localStorage.removeItem('${KEY}'); window.__f=window.fetch; window.fetch=(u,o)=>/open-meteo/.test(String(u?.url??u))?Promise.reject(new TypeError('Failed to fetch')):__f.call(window,u,o)`);
        await p.tap('[data-tour="weather-chip"]'); await p.until(`/Il servizio meteo non risponde/.test(${W}?.innerText||'')`, 15000, 'avviso di servizio fermo');
        ok(!await p.js(`return ${NOW}`), 'dati inventati');
        // Senza rete lo dice; quando torna, finché carica scrive «Cerco il meteo…» (difetto 178)
        await fintaRete(p, false); await p.until(`/Serve la rete: quando torna/.test(${W}.innerText)`, 4000, 'avviso senza rete e senza previsione');
        await p.js('window.fetch=(u,o)=>new Promise(r=>setTimeout(r,1500)).then(()=>/open-meteo/.test(String(u?.url??u))?Promise.reject(new TypeError("Failed to fetch")):__f.call(window,u,o))'); await fintaRete(p, true); await sleep(500);
        ok(await p.js(`return /Cerco il meteo/.test(${W}.innerText)`), 'tornata la rete, dice che il servizio non risponde mentre carica');
        await p.until(`/Il servizio meteo non risponde/.test(${W}.innerText)`, 8000, 'avviso di servizio ancora fermo'); await p.js('window.fetch=__f');
        await p.tap('Riprova'); await p.until(NOW, 15000, '«Riprova» carica il meteo');
        ok(await p.js('return document.querySelector("[data-weather-name]").innerText') === 'Centro della mappa', '«Riprova» ha cambiato posto');
      } finally { await p.js(`if(window.__f) window.fetch=__f; ${cache === null ? `localStorage.removeItem('${KEY}')` : `localStorage.setItem('${KEY}', ${JSON.stringify(cache)})`}`); }
      ok(!p.errors.length, p.errors[0]);
      return `alta ${v.alta} punti (prima 1288), le ore si vedono senza scorrere; senza rete e a servizio fermo lo dice`;
    } finally { await fintaRete(p, true).catch(() => {}); await p.reload(); }
  },
  async 'meteo-scaduto'(p) {
    const old = Date.now() - 6 * 864e5, day = new Date(old).toISOString().slice(0, 10);
    const h = { time: Array.from({ length: 24 }, (_, i) => `${day}T${String(i).padStart(2, '0')}:00`), temperature_2m: Array(24).fill(77) };
    await p.js(`localStorage.setItem('mountpro_geo_analysis_cache_v2', ${JSON.stringify(JSON.stringify({ '46.477,11.771': { ts: old, aqi: 0, physics: null, forecast: { hourly: h, daily: {} } } }))})`);
    await p.reload(SENZA_RETE); await go(p, CANAZEI, 15); await sleep(800);
    const [x, y] = await p.js('const r=__mlMap.getCanvas().getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]');
    await press(p, x, y); await sleep(1200);
    await p.js("[...document.querySelectorAll('button')].find(b=>b.querySelector('.lucide-chevron-up')&&b.getBoundingClientRect().top>300)?.click()"); await sleep(700);
    await p.tap('[title="Apri meteo completo del punto"]'); await sleep(1800);
    const txt = await p.text(); await p.js("localStorage.removeItem('mountpro_geo_analysis_cache_v2')");
    ok(!/77 ?°/.test(txt), 'mostra la temperatura scaduta');
    const m = /[^\n]*(scadut|troppo vecchia|non disponibil)[^\n]*/i.exec(txt)?.[0]; ok(m, 'nessun avviso di meteo scaduto');
    return `temperatura vecchia nascosta, avviso: «${m.trim().slice(0, 90)}»`;
  },
  async gps(p) {
    ok(adb('shell', 'settings', 'get', 'secure', 'location_mode') === '0', 'la posizione del telefono è accesa: prova saltata per non mostrare dove si trova');
    await p.tap('[data-tour="locate"]'); await sleep(2000);
    if (!inFront()) { adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(1000); } // chiude la finestra «Attivare la posizione?» senza accettare
    ok(inFront(), 'l\'app non è tornata davanti');
    await p.until('/posizione|gps/i.test(document.body.innerText)', 3000, 'avviso posizione');
    const m = /[^\n]*(posizione|gps)[^\n]*(spent|disponibil|attiv|debole)[^\n]*/i.exec(await p.text())?.[0];
    ok(m, 'nessun messaggio dopo il no'); ok(adb('shell', 'settings', 'get', 'secure', 'location_mode') === '0', 'posizione accesa dalla prova!');
    return `messaggio: «${m.trim().slice(0, 90)}», posizione rimasta spenta`;
  },
  async 'chiusura-forzata'(p, ctx) {
    await p.js(setTracks([])); await p.reload(); await load(p, 'prima.gpx', gpx(2000)); await sleep(1200);
    const res = [];
    for (const wait of [300, 1000, 2500]) {
      await load(p, `seconda${wait}.gpx`, gpx(60000)); await sleep(wait);
      p.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(400);
      await launch(); ctx.p = p = await Page.open(); await p.ready();
      const t = await p.js(getTracks); const first = t.find(x => x.name === 'prima'), second = t.find(x => x.name === `seconda${wait}`);
      ok(first?.n === 2000, `chiusura dopo ${wait} ms: traccia già salvata persa`);
      ok(!second || second.n === 60000, `chiusura dopo ${wait} ms: traccia salvata a metà`);
      res.push(`${wait} ms: nuova ${second ? 'salvata intera' : 'non salvata'}`);
    }
    return `traccia già salvata sempre intatta (${res.join(', ')})`;
  },
  async indietro(p, ctx) {
    // App appena aperta: i ricaricamenti delle altre prove lasciano voci di cronologia che un utente non ha
    p.close(); adb('shell', 'am', 'force-stop', PKG); await sleep(400); await launch(); ctx.p = p = await Page.open(); await p.ready(); await sleep(1000);
    const open = { layers: '/Satellite/.test(t)', trails: '/I miei percorsi/i.test(t)', profile: "!!document.querySelector('[data-sport-menu]')" };
    for (const [k, c] of Object.entries(open)) {
      const is = `(()=>{const t=document.body.innerText;return ${c}})()`;
      await p.tap(`[data-tour="${k}"]`); await p.until(is, 4000, `aperto ${k}`); await sleep(300);
      back(); await p.until(`!${is}`, 4000, `Indietro chiude ${k}`); ok(inFront(), `Indietro su ${k} ha chiuso l'app`);
    }
    // Pannello aperto senza nessun tocco dopo l'avvio (come la guida): Indietro chiude quello, non chiede di uscire
    await p.reload(); await p.js('document.querySelector(\'[data-tour="layers"]\').click()'); await sleep(900);
    back(); await sleep(900); ok(!await p.js('return /Uscire da Pro Explorer/.test(document.body.innerText)'), 'Indietro chiede di uscire con un pannello aperto');
    back(); await p.until('/Uscire da Pro Explorer/.test(document.body.innerText)', 4000, 'domanda di uscita');
    back(); await sleep(500); ok(inFront(), 'uscita senza conferma');
    return 'chiude un pannello alla volta, poi chiede prima di uscire';
  },
  async 'tocchi-veloci'(p) {
    // I tocchi a caso spengono anche «Nomi» o «Punti»: alla fine si rimettono le scelte, se no «webcam» fallisce per colpa di questa prova
    const scelte = await p.js("return localStorage.getItem('mountpro_prova_mappe_v2')");
    const rimetti = `if(!sessionStorage.__scelte){sessionStorage.__scelte=1;${scelte === null ? "localStorage.removeItem('mountpro_prova_mappe_v2')" : `localStorage.setItem('mountpro_prova_mappe_v2',${JSON.stringify(scelte)})`}}`;
    const at = await p.js("return ['layers','trails','filters','list','layers'].map(k=>{const r=document.querySelector('[data-tour=\"'+k+'\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})");
    // I tocchi alla cieca possono finire su «Scarica Waypoint .GPX» o su un link (Wikipedia, 112): la finestra di Android che si apre
    // sopra l'app è giusta, ma ferma i tocchi e sembrerebbe un blocco
    await p.js("document.addEventListener('click',e=>{if(e.target.closest('a[href]')||/gpx/i.test(e.target.closest('button')?.innerText||'')){e.stopImmediatePropagation();e.preventDefault()}},true)");
    p.errors.length = 0;
    for (let i = 0; i < 80; i++) { await p.tapXY(...at[i % at.length]); if (i % 7 === 0) await p.tapXY(180, 400); await sleep(25); }
    await sleep(1500); ok(!p.errors.length, p.errors[0]); ok(inFront(), 'app uscita');
    const t0 = Date.now(); await p.js('await new Promise(r=>requestAnimationFrame(r))'); const lag = Date.now() - t0;
    ok(lag < 500, `risponde in ${lag} ms`); await p.js('sessionStorage.removeItem("__scelte")'); await p.reload(rimetti);
    ok(await p.js("return localStorage.getItem('mountpro_prova_mappe_v2')") === scelte, 'scelte del menu Mappe non rimesse');
    return `90 tocchi in pochi secondi, nessun errore, risposta in ${lag} ms`;
  },
  async 'annulla-download'(p, ctx) {
    // Toglie dalla vista la rete dei sentieri (70 MB, il file più piccolo), la scarica e annulla, poi la scarica tutta e la confronta
    const F = 'sentieri-nordest.bin.gz';
    const sha = n => opfs(`const b=await (await (await d.getFileHandle('${n}')).getFile()).arrayBuffer(); return b.byteLength+' '+[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].slice(0,8).join('.')`);
    const empty = () => ctx.p.js(`await Capacitor.nativePromise('Downloads','remove',{id:'trails'}); return 1`); await empty();
    const good = await p.js(sha(F));
    await p.js(opfs(`await (await d.getFileHandle('${F}')).move(d,'${F}.buona')`));
    try {
      await p.reload(); await openOffline(p); await p.until(`document.querySelector('[data-offline-download]')`, 5000, 'pulsante Scarica');
      await p.js(`document.querySelector('[data-offline-download]').scrollIntoView({block:'center'})`); await sleep(300); await p.tap('[data-offline-download]'); // sotto l'avviso sul risparmio energetico può essere fuori schermo
      await p.until('/[1-9]\\d* MB \\/ /.test(document.body.innerText)', 20000, 'download partito');
      const busy = "[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Annulla'&&b.offsetParent)";
      await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Annulla').scrollIntoView({block:'center'})`); await sleep(300); await p.tap('Annulla'); const ms = await p.until(`!${busy}`, 5000, 'download fermato'); await sleep(2500);
      const left = await p.js(opfs(`const f=[]; for await (const n of d.keys()) f.push(n); return f.filter(n=>n==='${F}'||n.endsWith('.part'))`));
      ok(!left.length, `restano pezzi: ${left}`); ok(ms < 1000, `fermato solo dopo ${ms} ms`);
      // Richiesta 45: il secondo lo porta avanti Android. Rete assente davvero (difetto 145), fuori dall'app, pausa dalla notifica, app chiusa a forza
      const q = () => ctx.p.js(`const s=await Capacitor.nativePromise('Downloads','status',{}),j=s.jobs[0]; return j?{fatto:j.done,ritirati:j.consumed,pausa:s.paused,attesa:s.waiting}:null`);
      const MB = 1e6, more = async (n, ms, what) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(400)) { const s = await q(); if (!s || s.fatto > n) return s; } throw new Error(what); };
      const t0 = Date.now(); await p.tap('[data-offline-download]'); await p.until(busy, 5000, 'secondo download'); await more(3 * MB, 25000, 'non parte');
      const plane = on => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable');
      let ferma; plane(true); // con la rete spenta il momento è certo: accesa, 70 MB possono arrivare in tre secondi
      try {
        await p.until("document.body.innerText.includes('In attesa della rete')", 45000, 'avviso di attesa'); ferma = await q();
        adb('shell', 'input', 'keyevent', '3'); await sleep(1000);
        await notificationTap('Pausa', 'DOWNLOAD_PAUSA'); await sleep(1200); ok((await q())?.pausa, 'la pausa dalla notifica non funziona');
        plane(false); await sleep(5000); ok((await q()).fatto === ferma.fatto, 'in pausa scarica lo stesso');
        plane(true); await sleep(1500); await launch(); await sleep(800); await notificationTap('Riprendi', 'DOWNLOAD_RIPRENDI'); /* app davanti: da dietro Android lo permette solo al tocco vero */ await sleep(1500); ok((await q())?.pausa === false, 'non riprende dalla notifica');
        adb('shell', 'am', 'force-stop', PKG); await sleep(500); await launch(); ctx.p = p = await Page.open(); await p.ready(); await sleep(1500);
        const dopo = await q(); ok(dopo && dopo.fatto >= ferma.fatto && ferma.fatto > 3 * MB, `dopo la chiusura a forza riparte da ${dopo?.fatto} invece di ${ferma.fatto}`);
        adb('shell', 'input', 'keyevent', '3'); await sleep(1000);
      } finally { plane(false); }
      await more(ferma.fatto + 2 * MB, 70000, 'fuori dall\'app non riprende quando torna la rete');
      for (const t = Date.now(); await q(); await sleep(700)) if (Date.now() - t > 120000) throw new Error('download non finito');
      await launch(); await sleep(1500);
      const again = await p.js(sha(F)).catch(() => 'assente'); ok(again === good, `file scaricato diverso: ${again} / ${good}`);
      ok(!(await p.js(opfs(`const f=[]; for await (const n of d.keys()) f.push(n); return f.filter(n=>/part|scarico/.test(n))`))).length, 'restano pezzi alla fine');
      return `fermato in ${ms} ms senza resti; poi intero e identico in ${((Date.now() - t0) / 1000).toFixed(0)} s con rete caduta, pausa e ripresa dalla notifica, chiusura forzata e fine fuori dall'app`;
    } finally { await empty().catch(() => {}); await p.js(opfs(`await d.removeEntry('${F}').catch(()=>{}); await (await d.getFileHandle('${F}.buona')).move(d,'${F}')`)); }
  },
  /** Satellite salvato: senza rete si vede la foto a 1,6 m in Trentino, quella a 10 m in Veneto, mai quella online */
  async 'satellite-salvato'(p) {
    const have = await p.js(opfs(`const f=[]; for await (const n of d.keys()) f.push(n); return ['satellite-nordest.pmtiles','satellite-dettaglio.pmtiles'].every(n=>f.includes(n))`));
    ok(have, 'mancano i due file del satellite sul telefono di prova');
    const start = await p.js(`return localStorage.getItem('mountpro_startup_map_v1')`), HI = 'satellite-salvato-dettaglio', LO = 'satellite-salvato';
    // Nitidezza: differenza media tra punti vicini della sola foto, letta appena disegnata
    const sharp = (lon, lat, hide) => p.js(`const m=__mlMap;for(const l of m.getStyle().layers)if(!['${LO}','${HI}'].includes(l.id))m.setLayoutProperty(l.id,'visibility','none');m.setLayoutProperty('${HI}','visibility',${hide}?'none':'visible');m.jumpTo({center:[${lon},${lat}],zoom:15});await new Promise(r=>m.once('idle',r));
      return await new Promise(r=>{m.once('render',()=>{const g=m.painter.context.gl,n=300,b=new Uint8Array(n*n*4);g.readPixels((g.drawingBufferWidth-n)>>1,(g.drawingBufferHeight-n)>>1,n,n,g.RGBA,g.UNSIGNED_BYTE,b);let s=0,lit=0;for(let i=0;i<b.length-4*n;i+=4){s+=Math.abs(b[i]-b[i+4]);if(b[i]+b[i+1]+b[i+2]>30)lit++}r([s/(n*n),lit/(n*n)])});m.triggerRepaint()})`);
    try {
      await p.js(`const s=JSON.parse(localStorage.getItem('mountpro_startup_map_v1')||'{}');localStorage.setItem('mountpro_startup_map_v1',JSON.stringify({...s,mapStyle:'satellite'}))`); await p.reload(SENZA_RETE); await sleep(1500);
      const vis = await p.js(`return ['${LO}','${HI}','satellite'].map(i=>__mlMap.getLayoutProperty(i,'visibility')).join()`); ok(vis === 'visible,visible,none', `livelli senza rete: ${vis}`);
      const [fine] = await sharp(11.773, 46.476, false), [soft, lit] = await sharp(11.773, 46.476, true); ok(lit > 0.9, 'foto a 10 m vuota a Canazei'); ok(fine > soft * 1.5, `la foto dettagliata non è più nitida: ${fine} / ${soft}`);
      const [, veneto] = await sharp(12.13, 46.54, false); ok(veneto > 0.8, `Veneto vuoto: ${veneto}`); ok(!p.errors.length, p.errors[0]);
      return `senza rete: dettaglio ${fine.toFixed(1)} contro ${soft.toFixed(1)} a Canazei, Veneto con la foto a 10 m`;
    } finally { await p.js(start === null ? `localStorage.removeItem('mountpro_startup_map_v1')` : `localStorage.setItem('mountpro_startup_map_v1',${JSON.stringify(start)})`); await p.reload(); }
  },
  async 'centro-mappe'(p) {
    await openOffline(p); const txt = await p.text();
    ok(/Montagna/.test(txt) && /«Neve satellite» si vede solo con la rete/.test(txt), 'mancano le mappe da scegliere');
    // Tre tipi; la spunta cambia il peso da scaricare e si ricorda
    const types = () => p.js(`return [...document.querySelectorAll('[data-offline-type]')].map(e=>e.dataset.offlineType).join()`); ok(await types() === 'montagna,neve,satellite', `tipi: ${await types()}`);
    const kept = await p.js(`return localStorage.getItem('mountpro_offline_types_v1')`), on = () => p.js(`return document.querySelector('[data-offline-type="satellite"] [role=switch]').getAttribute('aria-checked')`);
    if (!await p.js(`return !!document.querySelector('[aria-label="Elimina Satellite"]')`)) {
      const first = await on(); await p.tap('[data-offline-type="satellite"] [role=switch]'); await sleep(300); ok(await on() !== first, 'la spunta non cambia');
      await p.reload(); await openOffline(p); ok(await on() !== first, 'scelta dimenticata dopo il riavvio'); await p.tap('[data-offline-type="satellite"] [role=switch]'); await sleep(300); ok(await on() === first, 'la spunta non torna');
    }
    // Qualità del satellite: una sola accesa, si ricorda dopo il riavvio
    if (!await p.js(`return !!document.querySelector('[aria-label="Elimina Satellite"]')`)) {
      const q = () => p.js(`return [...document.querySelectorAll('[aria-label="Qualità del satellite"] [role=radio]')].filter(b=>b.getAttribute('aria-checked')==='true').map(b=>b.innerText.split(' ')[0]).join()`);
      const tapQ = name => p.js(`[...document.querySelectorAll('[aria-label="Qualità del satellite"] [role=radio]')].find(b=>b.innerText.startsWith('${name}')).click()`);
      const was = await q(), other = was === 'Leggera' ? 'Dettagliata' : 'Leggera';
      await tapQ(other); await sleep(300); ok(await q() === other, `qualità non cambiata: ${await q()}`);
      await p.reload(); await openOffline(p); ok(await q() === other, 'qualità dimenticata dopo il riavvio'); await tapQ(was); await sleep(300); ok(await q() === was, 'qualità non rimessa');
    }
    if (kept !== null) await p.js(`localStorage.setItem('mountpro_offline_types_v1',${JSON.stringify(kept)})`);
    const old = /Regioni & Zone Alpine|Riquadro Manuale|Ibrida|Altri formati|Sfoglia Regioni/i.exec(txt); ok(!old, `c'è ancora «${old?.[0]}»`);
    // Un vecchio pacchetto già scaricato resta visibile, senza pulsanti per scaricare
    const pkg = { id: 'prova__hybrid', baseRegionId: 'prova', name: 'Pacchetto di prova', subtitle: 'x', regionGroup: 'x', mapStyle: 'hybrid', bounds: { south: 46.4, west: 11.7, north: 46.5, east: 11.8 }, sizeBytes: 1e6, tileCount: 1, poiCount: 0, areaKm2: 1, minZoom: 9, maxNativeZoom: 16, downloadedAt: Date.now() };
    const KEY = 'offline_map_packages_v1';
    const before = await p.js(db(`return (await q(st('readonly').get('${KEY}')))?.value??null`));
    await p.js(db(`await q(st('readwrite').put({key:'${KEY}',value:${JSON.stringify([pkg])},updatedAt:Date.now()}))`));
    try {
      await p.reload(); await openOffline(p); const t = await p.text();
      ok(/Pacchetto di prova/.test(t), 'il vecchio pacchetto non si vede più'); ok(!/\+ Scarica/.test(t), 'propone ancora di scaricare altri formati');
    } finally {
      await p.js(db(before === null ? `await q(st('readwrite').delete('${KEY}'))` : `await q(st('readwrite').put({key:'${KEY}',value:${JSON.stringify(before)},updatedAt:Date.now()}))`));
    }
    return 'si sceglie tra Montagna, Neve e Satellite; i vecchi pacchetti restano visibili';
  },
  async invernale(p) {
    // Senza rete: piste e fondo dai nostri dati. Poi cambio mappa ripetuto: Montagna e Satellite devono tornare identici
    const vis = id => p.js(`return __mlMap.getLayoutProperty('${id}','visibility')!=='none'`);
    const visScialp = () => p.js("return !!__mlMap.getLayer('ov-scialp-line') && __mlMap.getLayoutProperty('ov-scialp-line','visibility')!=='none'");
    const dump = () => p.js("return JSON.stringify(__mlMap.getStyle().layers.filter(l=>['outdoor','contours','dem'].includes(l.source)||/^(background|satellite|base-)/.test(l.id)).map(l=>[l.id,l.paint,l.layout]))");
    // Menu a pannello (components/MapsSheet.tsx)
    const menu = async (...voci) => { await p.tap('[data-tour="layers"]'); await sleep(450); for (const v of voci) { await p.tap(`[aria-label="${v}"]`); await sleep(350); } };
    const chiudi = async () => { await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450); };
    // «Neve satellite» senza rete non si può scegliere (richiesta 24): solo per il tocco si finge la rete
    const scegli = async v => { const sat = v === 'Neve satellite'; if (sat) await fintaRete(p, true); await menu(`Mappa ${v}`); if (sat) await fintaRete(p, false); await chiudi(); };
    await p.js("localStorage.removeItem('mountpro_content_winter_v1');localStorage.removeItem('mountpro_prova_mappe_v1')"); await p.reload(SENZA_RETE); p.errors.length = 0;
    await scegli('Montagna'); const montagna = await dump(); await scegli('Satellite'); const sat = await dump();
    await scegli('Neve'); await go(p, CANAZEI, 12.3); await p.until('__mlMap.areTilesLoaded()', 15000, 'tessere invernali'); const attesa = await p.until("__mlMap.getLayer('win-piste')&&__mlMap.queryRenderedFeatures({layers:['win-piste']}).length>10", 5000, 'piste a Canazei'); await sleep(600);
    const count = l => p.js(`return __mlMap.queryRenderedFeatures({layers:['${l}']}).length`);
    const piste = await count('win-piste'); ok(piste > 10, `solo ${piste} piste a Canazei`); ok(!(await vis('path-t2-3')), 'sentieri estivi accesi'); ok(await vis('contour'), 'curve spente'); ok(!(await vis('base-osm')), 'usa ancora OSM online');
    await go(p, [11.49, 46.355], 13); await p.until('__mlMap.areTilesLoaded()', 15000, 'tessere Lavazè'); await sleep(600); const fondo = await count('win-nordic'); ok(fondo > 10, `solo ${fondo} tratti di fondo a Lavazè`);
    await go(p, [12.2, 46.65], 12.3); await p.until('__mlMap.areTilesLoaded()', 15000, 'tessere Picco di Vallandro'); await sleep(600); const sci = await count('ov-scialp-line'), ciaspole = await count('win-hike'); ok(sci > 0, `solo ${sci} tratti di scialpinismo al Picco di Vallandro`); ok(ciaspole > 0, 'nessun tratto di ciaspole');
    await go(p, CANAZEI, 10.5); await p.until('__mlMap.areTilesLoaded()', 15000, 'tessere lontane'); await sleep(600); const lontano = await count('win-piste'); ok(lontano > 50, `solo ${lontano} piste da lontano`);
    const inverno = await dump();
    for (let i = 0; i < 3; i++) for (const v of ['Satellite', 'Montagna', 'Neve satellite', 'Neve']) await scegli(v);
    ok(await dump() === inverno, 'Invernale diversa dopo i cambi'); await scegli('Montagna'); ok(await dump() === montagna, 'Montagna diversa dopo i cambi'); await scegli('Satellite'); ok(await dump() === sat, 'Satellite diverso dopo i cambi');
    await menu('Mappa Neve', 'Scialpinismo: salite e discese', 'Sentieri estivi e ferrate'); await chiudi(); ok(!(await visScialp()) && await vis('path-t2-3'), 'interruttori senza effetto');
    ok(!p.errors.length, p.errors[0]); await p.reload(); await scegli('Neve'); ok(!(await visScialp()) && await vis('path-t2-3'), 'scelte dimenticate dopo il riavvio');
    return `senza rete ${piste} piste a Canazei (dopo ${attesa} ms), ${fondo} tratti di fondo a Lavazè, ${sci} di scialpinismo e ${ciaspole} di ciaspole al Picco di Vallandro, ${lontano} piste da lontano; 14 cambi di mappa, colori identici; scelte ricordate`;
  },
  /** Difetto 159: dopo «Svuota database locale» le tracce restavano in memoria e alla prima modifica tornavano nell'archivio */
  async svuota(p) {
    const DB = `const apri=n=>new Promise((s,e)=>{const r=indexedDB.open(n);r.onupgradeneeded=()=>['pois','offline_state'].forEach(k=>r.result.createObjectStore(k));r.onsuccess=()=>s(r.result);r.onerror=()=>e(r.error)});const q=r=>new Promise((s,e)=>{r.onsuccess=()=>s(r.result);r.onerror=()=>e(r.error)});const vero=await apri('MountProDB');`;
    // Copia dell'archivio di prova dentro il telefono, rimessa alla fine anche se la prova fallisce
    const copia = (da, a) => p.js(`${DB}const copia=await apri('prova-copia');for(const k of ['pois','offline_state']){const v=await q(${da}.transaction(k).objectStore(k).getAll());const t=${a}.transaction(k,'readwrite'),o=t.objectStore(k);o.clear();v.forEach(x=>o.keyPath?o.put(x):o.put(x,x.id??x.key));await new Promise((s,e)=>{t.oncomplete=s;t.onerror=()=>e(t.error)})}copia.close()`);
    const nomi = async () => ((await p.js(getTracks)) || []).map(t => t.name);
    await copia('vero', 'copia');
    try {
      await load(p, 'vecchia.gpx', gpx(200)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'traccia vecchia'); await sleep(800); ok((await nomi()).join() === 'vecchia', 'traccia non salvata');
      await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(500);
      await openSettings(p); await tapRow(p, 'Dati e backup'); await sleep(500); await p.js(`[...document.querySelectorAll('button')].find(b=>/Svuota Database/.test(b.innerText)).click();window.__prima=true`); await sleep(400);
      ok((await nomi()).join() === 'vecchia', 'svuotato al primo tocco');
      await p.js(`setTimeout(()=>[...document.querySelectorAll('button')].find(b=>/Tocca di nuovo/.test(b.innerText)).click(),50)`); await sleep(2500);
      ok(!await p.js('return !!window.__prima'), 'app non riavviata'); await p.ready(); await sleep(800); ok(!(await nomi()).length, 'tracce ancora in archivio');
      await load(p, 'nuova.gpx', gpx(150)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'traccia nuova'); await sleep(800);
      ok((await nomi()).join() === 'nuova', `tornate dopo lo svuotamento: ${await nomi()}`);
    } finally { await copia('copia', 'vero'); await p.js(`await new Promise(s=>{const r=indexedDB.deleteDatabase('prova-copia');r.onsuccess=r.onerror=r.onblocked=s})`); await p.reload(); }
    return 'conferma in due tocchi, l\'app riparte, le tracce cancellate non tornano';
  },
  /** Pulsanti «i» (docs/info-funzioni.md): tutti e 16 al loro posto; aprono solo la spiegazione e chiudendola sotto è tutto come prima */
  async info(p) {
    const sheet = `document.querySelector('[data-info-sheet]')`, seen = new Set(); let n = 0;
    /** Tocca la «i» con un dito vero e chiude a turno con X, tocco fuori e Indietro; `sotto` deve restare uguale */
    const check = async (id, sotto) => {
      const B = `[...document.querySelectorAll('[data-info="${id}"]')].find(e=>e.getBoundingClientRect().width)`;
      await p.until(B, 8000, `pulsante ${id}`); await p.js(`${B}.scrollIntoView({block:'center'})`); await sleep(250);
      const b = await p.js(`const e=${B},r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return{w:r.width,h:r.height,x,y,mio:e.contains(document.elementFromPoint(x,y)),dentro:r.left>=0&&r.right<=innerWidth}`);
      ok(b.w >= 44 && b.h >= 44 && b.mio && b.dentro, `${id}: pulsante piccolo, coperto o tagliato ${JSON.stringify(b)}`);
      const prima = await p.js(`return ${sotto}`); ok(prima, `${id}: manca quello che sta sotto`);
      await p.tapXY(b.x, b.y); await p.until(sheet, 3000, `spiegazione ${id}`); await sleep(150);
      const t = await p.js(`const e=${sheet},c=e.firstElementChild,r=c.getBoundingClientRect();return{id:e.dataset.infoSheet,testo:e.innerText,su:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+20)),alto:r.top,basso:r.bottom<=innerHeight+1,largo:c.scrollWidth>c.clientWidth+1}`);
      ok(t.id === id && ['A cosa serve', 'Da dove viene', 'Cosa non dice'].every(h => t.testo.includes(h)) && t.su && t.basso && !t.largo, `${id}: scheda sbagliata ${JSON.stringify(t)}`);
      const come = ['X', 'fuori', 'Indietro'][n++ % 3];
      if (come === 'X') await p.tap('[aria-label="Chiudi spiegazione"]'); else if (come === 'fuori') await p.tapXY(180, Math.max(30, t.alto / 2)); else back();
      await p.until(`!${sheet}`, 3000, `${id}: chiusa con ${come}`); await sleep(400);
      ok(await p.js(`return ${sotto}`) === prima, `${id}: chiudendo con ${come} è cambiato quello che sta sotto`); seen.add(id);
    };
    const maps = `[...document.querySelectorAll('[data-maps-sheet] [role=switch]')].map(e=>e.getAttribute('aria-label')+e.getAttribute('aria-checked')).join()`;
    // La mappa scelta resta salvata: si rimette, altrimenti gli scenari dopo partono dalla Neve
    const MAPPA = ['mountpro_startup_map_v1', 'mountpro_prova_mappe_v2'], prime = await p.js(`return ${JSON.stringify(MAPPA)}.map(k=>localStorage.getItem(k))`);
    try {
    await p.reload(); p.errors.length = 0;
    await p.tap('[data-tour="layers"]'); await sleep(500); await p.tap('[aria-label="Mappa Neve"]'); await sleep(500);
    for (const id of ['snow', 'slopes', 'aspect', 'signal']) await check(id, maps);
    back(); await sleep(600);
    await p.tap('[data-tour="filters"]'); await sleep(500);
    await check('equipment', `[...document.querySelectorAll('section [aria-expanded]')].map(e=>e.innerText+e.getAttribute('aria-expanded')).join()`);
    back(); await sleep(600);
    // Traccia corta a Canazei: numeri, fondo, meteo, modifica
    await load(p, 'info.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'scheda della traccia'); await sleep(900);
    await p.js(`document.querySelector('[data-track-sheet] .sheet-grip').click()`); await sleep(700);
    const traccia = `String(!!document.querySelector('[data-tour="track-edit"]'))+!!document.querySelector('[data-track-repair]')`;
    for (const id of ['trackNumbers', 'repair', 'editPoints', 'grade', 'trackWeather']) await check(id, traccia);
    await p.js(`document.querySelector('[aria-label="Chiudi traccia"]').click()`); await sleep(600);
    await p.tap('[data-tour="trails"]'); await sleep(400); await p.tap('Pianifica sulla mappa'); await p.until('document.querySelector(\'[data-tour="draw-menu"]\')', 4000, 'pianificatore'); await sleep(900); await p.tap('[data-tour="draw-menu"]'); await sleep(400);
    await check('drawModes', `document.querySelector('[data-tour="draw-mode"]')?.innerText`);
    // Punto qualsiasi, tenendo premuto: valanghe; poi un luogo dalla Lista e «Punta»: la «i» è nella scheda della destinazione.
    // Senza la traccia di prima, che prenderebbe il tocco
    await p.js(setTracks([])); await p.reload();
    await go(p, CANAZEI, 14); await sleep(600); await press(p, 180, 400); await p.until(`document.querySelector('[data-point-card]')`, 5000, 'scheda del punto'); await sleep(500);
    // La «i» delle valanghe sta nella pagina del bollettino, aperta dalla riga della scheda (1.15.0)
    const ROW = '[data-point-card] [data-avalanche-row]';
    if (!await p.js(`return !!document.querySelector('${ROW}')`)) { await p.js(`document.querySelector('[data-point-card] .lucide-chevron-up').closest('button').click()`); await sleep(500); }
    await p.until(`document.querySelector('${ROW}')`, 5000, 'riga delle valanghe'); await p.js(`document.querySelector('${ROW}').click()`); await p.until(`document.querySelector('[data-avalanche-page]')`, 5000, 'bollettino'); await sleep(600);
    await check('avalanche', `document.querySelector('[data-avalanche-page]')?.dataset.zone`);
    back(); await p.until(`!document.querySelector('[data-avalanche-page]')`, 3000, 'bollettino chiuso'); await sleep(400);
    await p.js(`document.querySelector('[data-point-card] [aria-label^="Chiudi"]').click()`); await sleep(500);
    await p.tap('[data-tour="list"]'); await sleep(800); await p.js(`document.querySelector('[id^="poi-card-"]').click()`); await sleep(900);
    await p.js(`document.querySelector('[data-detail-page] [title^="Direzione e distanza"]').click()`); await sleep(900);
    await check('target', `String(!!document.querySelector('[aria-label="Togli destinazione"]'))`); await p.tap('[aria-label="Togli destinazione"]'); await sleep(300); await p.reload();
    await openSettings(p); await tapRow(p, 'Il mio profilo'); await sleep(500); await check('pace', `document.querySelectorAll('input[type=range]').length`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Registrazione'); await sleep(500); await check('record', `document.querySelectorAll('[data-record-settings] [aria-checked=true]').length`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Dati e backup'); await sleep(500);
    await p.reload(); await openSettings(p); await tapRow(p, 'Avvisi meteo'); await sleep(500); await check('weatherAlerts', `document.querySelectorAll('[data-alert-settings] [aria-checked=true]').length`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Widget'); await sleep(500); await check('widget', `document.querySelectorAll('[data-widget-settings] [aria-checked=true]').length`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Bassi consumi'); await sleep(500); await check('lowPower', `document.querySelector('[data-power-settings] [role=switch]').getAttribute('aria-checked')`);
    await p.reload(); await openSettings(p); await tapRow(p, 'Dati e backup'); await sleep(500); for (const id of ['forceOffline', 'clearData']) await check(id, `(localStorage.getItem('mountpro_user_settings_v1')||'-')+/Tocca di nuovo/.test(document.body.innerText)`);
    const manca = ALL_INFO.filter(id => !seen.has(id)); ok(!manca.length, `mai trovati: ${manca}`);
    ok(!p.errors.length, `errori: ${p.errors.slice(0, 2)}`);
    return `${seen.size} spiegazioni aperte e chiuse con X, tocco fuori e Indietro`;
    } finally { await p.js(`${JSON.stringify(MAPPA)}.forEach((k,i)=>{const v=${JSON.stringify(prime)}[i];v===null?localStorage.removeItem(k):localStorage.setItem(k,v)})`); }
  },
  /** Richiesta 27: segnavia sulla mappa, sentiero tutto intero col dito con salita e profilo, scelta quando ne passano più d'uno. Senza rete */
  async sentieri(p) {
    const VIEL = [11.8255, 46.481], card = 'document.querySelector("[data-point-card]")';
    // Dito vero di Android: col tocco simulato, alzandolo, si sceglie da sola la riga della lista comparsa sotto
    const dpr = await p.js('return devicePixelRatio'), hold = async (x, y) => { ok(inFront(), 'app di prova non in primo piano'); const q = [x, y, x, y].map(v => String(Math.round(v * dpr))); adb('shell', 'input', 'swipe', ...q, '900'); };
    await p.reload(SENZA_RETE); p.errors.length = 0;
    await p.tap('[data-tour="layers"]'); await sleep(450); await p.tap('[aria-label="Mappa Montagna"]'); await sleep(350); await p.tap('[aria-label="Chiudi mappe"]'); await sleep(450);
    const lit = () => p.js(`return __mlMap.queryRenderedFeatures({layers:['ov-highlight-trail']}).map(f=>f.properties.ids)`);
    const shut = async () => { await p.js(`${card}.querySelector('[aria-label^="Chiudi"]').click()`); await p.until(`!${card}`, 4000, 'scheda chiusa'); await sleep(500); ok(!(await lit()).length, 'chiusa la scheda il sentiero resta colorato'); };
    // Un punto di un sentiero lontano dalle altre linee e dai punti: n = quanti sentieri ci passano
    const find = async (many) => {
      await go(p, VIEL, 13.8); await p.until(`__mlMap.areTilesLoaded()&&__mlMap.queryRenderedFeatures({layers:['label-trail']}).length`, 15000, 'segnavia dei sentieri: serve la mappa del 29/12/2026 (mappe.sh)'); await sleep(800);
      return p.js(`const m=__mlMap,R=m.getContainer().getBoundingClientRect(),pts=m.getStyle().layers.filter(l=>/^(poi-|peak|label-peak|ov-huts)/.test(l.id)).map(l=>l.id);
        for(const f of m.queryRenderedFeatures({layers:['trail-hit']})){const info=JSON.parse(f.properties.info);if(${many ? 'info.length<2' : 'info.length!==1||!info[0].r||!info[0].p'})continue;
          for(const l of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates)for(const c of l){const q=m.project(c);if(q.x<60||q.x>R.width-90||q.y<160||q.y>R.height-330)continue;
            const box=t=>[[q.x-t,q.y-t],[q.x+t,q.y+t]];if(m.queryRenderedFeatures(box(24),{layers:pts}).length)continue;
            if(new Set(m.queryRenderedFeatures(box(16),{layers:['trail-hit']}).map(x=>x.properties.ids)).size!==1)continue;
            if(document.elementFromPoint(q.x+R.x,q.y+R.y)?.tagName!=='CANVAS')continue;return{at:[q.x+R.x,q.y+R.y],info}}}return null`);
    };
    const one = await find(false); ok(one, 'nessun sentiero da solo da toccare');
    // Numero o sigla dentro il segnavia da vicino; le immagini esistono davvero
    // (si aspettano: le immagini si disegnano quando servono, un attimo dopo la mappa)
    await p.until(`__mlMap.queryRenderedFeatures({layers:['label-trail']}).map(f=>f.layer.layout['icon-image']).map(i=>String(i?.name??i)).some(i=>/^trail:.*\\|.+$/.test(i)&&__mlMap.hasImage(i))`, 5000, 'numero nei segnavia');
    // Se vicino c'è anche una strada si apre la lista: si sceglie il sentiero
    const t = one.info[0], pick = async name => { await p.js(`[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith(${JSON.stringify(name)})).click()`); await p.until(card, 5000, 'scheda dopo la scelta'); await sleep(700); };
    await hold(...one.at); await p.until(`${card}||/Quale vuoi aprire/.test(document.body.innerText)`, 5000, 'scheda del sentiero'); await sleep(700);
    if (!await p.js(`return !!${card}`)) await pick(t.n || `Sentiero ${t.r}`);
    const text = await p.js(`return ${card}.innerText`);
    ok(text.includes(t.r) && /Distanza/.test(text), `scheda senza numero o distanza: ${text.slice(0, 80)}`);
    // Come PeakVisor: segnavia accanto al nome, salita, discesa, tempo e profilo di tutto il sentiero
    const stats = await p.js(`const c=${card};return{sign:!!c.querySelector('[data-trail-sign] svg'),stats:c.querySelector('[data-trail-stats]')?.innerText||'',profile:!!c.querySelector('[data-profile] svg path')}`);
    ok(stats.sign === !!t.s && stats.profile && stats.stats.includes(`+${t.u}`) && stats.stats.includes(`-${t.d}`) && /Tempo/.test(stats.stats), `misure del sentiero: ${JSON.stringify(stats).slice(0, 160)}`);
    // La fascia colorata sta sopra le strade (sotto spariva) e sotto sentieri e scritte
    const order = await p.js(`const i=n=>__mlMap.getStyle().layers.findIndex(l=>l.id===n);return[i('road'),i('ov-highlight-trail'),i('path-town-casing'),i('label-trail')]`);
    ok(order.every((v, i) => v >= 0 && (!i || v > order[i - 1])), `ordine dei livelli: ${order}`);
    await wideCard(p);
    // Scheda intera: le quattro percentuali del profilo non si sovrappongono
    await p.js(`document.querySelector('[title="Espandi dettagli"]').click()`); await p.until(`document.querySelector('[data-slope-legend]')`, 4000, 'scheda intera col profilo'); await sleep(500);
    ok(await p.js(`const e=[...document.querySelectorAll('[data-slope-legend]>div')].map(d=>{const g=document.createRange();g.selectNodeContents(d);return g.getBoundingClientRect()});return e.length===4&&e.every((a,i)=>e.every((b,j)=>i>=j||a.right<=b.left||a.bottom<=b.top))`), 'percentuali del profilo sovrapposte');
    await p.js(`document.querySelector('[title="Riduci scheda"]').click()`); await sleep(500);
    const near = await lit(); ok(near.length && near.every(i => i.includes(`,${t.i},`)), 'sentiero non colorato, o colorato quello sbagliato');
    // Tutto intero: allontanandosi si vede il resto senza ritoccare, ed è lungo come dice la scheda
    await go(p, VIEL, 11.5); await p.until(`__mlMap.areTilesLoaded()&&__mlMap.queryRenderedFeatures({layers:['ov-highlight-trail']}).length`, 10000, 'sentiero colorato da lontano'); await sleep(500);
    ok((await lit()).every(i => i.includes(`,${t.i},`)), 'da lontano è colorato un altro sentiero'); await shut();
    const two = await find(true); ok(two, 'nessun tratto con più sentieri');
    await hold(...two.at); await p.until(`/Quale vuoi aprire/.test(document.body.innerText)`, 5000, 'lista dei sentieri'); await sleep(900);
    const rows = await p.js(`return [...[...document.querySelectorAll('h2')].find(h=>/Quale vuoi aprire/.test(h.innerText)).parentElement.parentElement.children].slice(1).map(e=>e.innerText)`);
    ok(two.info.slice(0, 6).every((x, i) => rows[i]?.startsWith(x.n || `Sentiero ${x.r}`)), `in cima alla lista mancano i sentieri: ${rows}`); // sotto, le strade vicine
    // Difetto 193: la lista nasce sotto il dito. Si porta il sentiero dove compare il titolo e si preme lì
    const word = await p.js(`const r=document.querySelector('[data-tap-choices] h2').getBoundingClientRect();document.querySelector('[data-tap-choices] [aria-label="Chiudi lista"]').click();return[r.left+r.width*.45,r.top+r.height/2]`); await sleep(500);
    await p.js(`__mlMap.panBy([${two.at[0] - word[0]},${two.at[1] - word[1]}],{duration:0})`); await p.until('__mlMap.areTilesLoaded()', 8000, 'mappa spostata'); await sleep(500);
    await hold(...word); await p.until(`document.querySelector('[data-tap-choices]')`, 5000, 'lista sotto il dito'); await sleep(900);
    ok(!await p.js(`return getSelection().toString()`), 'il dito fermo seleziona il testo della lista e Android apre «Copia»');
    const last = two.info[1], name = last.n || `Sentiero ${last.r}`;
    await pick(name);
    const chosen = await lit(); ok(chosen.length && chosen.every(i => i.includes(`,${last.i},`)), 'dalla lista si colora un altro sentiero'); await shut();
    ok(!p.errors.length, p.errors[0]);
    return `senza rete: sentiero ${t.r} colorato tutto intero da vicino e da lontano; ${two.info.length} sentieri sullo stesso tratto, scelti dalla lista`;
  },
  /** Legenda: dalla mappa accesa a tutte, anche senza rete; Indietro torna al menu Mappe o alle Impostazioni */
  async legenda(p) {
    const start = await p.js(`return localStorage.getItem('mountpro_startup_map_v1')`), scelte = await p.js(`return localStorage.getItem('mountpro_prova_mappe_v2')`);
    const page = `!!document.querySelector('[data-legend-page]')`, items = () => p.js(`return [...document.querySelectorAll('[data-legend-item]')].map(e=>e.dataset.legendItem)`);
    // Senza rete «Neve satellite» non si può scegliere (richiesta 24): solo per il tocco si finge la rete
    const pick = async v => { const sat = v === 'Neve satellite'; if (sat) { await fintaRete(p, true); await sleep(300); } await p.tap(`[aria-label="Mappa ${v}"]`); await sleep(400); if (sat) { await fintaRete(p, false); await sleep(300); } };
    try {
      await p.reload(SENZA_RETE); p.errors.length = 0; await p.tap('[data-tour="layers"]'); await sleep(500);
      const count = {};
      for (const [map, si, no] of [['Montagna', 'Bosco', 'Pista da fondo'], ['Satellite', 'Via ferrata', 'Bosco'], ['Neve', 'Pista da fondo', null], ['Neve satellite', 'Solo discesa', 'Bosco']]) {
        await pick(map); await p.js(`document.querySelector('[data-tour="maps-legend"]').scrollIntoView({block:'center'})`); await sleep(200); await p.tap('[data-tour="maps-legend"]'); await p.until(page, 4000, 'legenda aperta'); await sleep(300);
        const list = await items(); count[map] = list.length; ok(list.includes(si) && !list.includes(no), `${map}: voci sbagliate`) /* la Neve disegna tutto: niente da escludere */;
        const over = await p.js(`return [.2,.5,.95].filter(y=>!document.elementFromPoint(innerWidth/2,innerHeight*y)?.closest('[data-legend-page]')).length`); ok(!over, 'il menu Mappe copre la legenda');
        const empty = await p.js(`return [...document.querySelectorAll('[data-legend-item]')].filter(e=>{const d=e.firstElementChild,r=d.getBoundingClientRect();return r.width<40||!d.firstElementChild}).map(e=>e.dataset.legendItem)`); ok(!empty.length, `senza disegno: ${empty}`);
        const wide = await p.js(`const b=document.querySelector('[data-legend-page] .overflow-y-auto');return b.scrollWidth-b.clientWidth`); ok(wide <= 0, `esce dallo schermo di ${wide} px`);
        back(); await p.until(`!${page}`, 4000, 'Indietro chiude la legenda'); ok(await p.js(`return !!document.querySelector('[data-maps-sheet]')`), 'Indietro ha chiuso anche il menu Mappe'); await sleep(300);
      }
      await p.tap('[data-tour="maps-legend"]'); await p.until(page, 4000, 'legenda aperta'); await p.tap('Tutte le mappe'); await sleep(300); const all = await items();
      ok(all.includes('Bosco') && all.includes('Pista da fondo') && new Set(all).size === all.length, 'Tutte le mappe: voci mancanti o doppie'); back(); await sleep(500); back(); await sleep(500);
      await openSettings(p); await tapRow(p, "Guida dell'app"); await sleep(400); await p.tap('Legenda: simboli'); await p.until(page, 4000, 'legenda dalle Impostazioni'); back(); await p.until(`!${page}`, 4000, 'Indietro'); ok(/Guida completa/.test(await p.text()), 'Indietro non torna alla Guida');
      ok(!p.errors.length, p.errors[0]); return `senza rete, voci: ${Object.entries(count).map(x => x.join(' ')).join(', ')}, tutte ${all.length}; Indietro torna al menu di partenza`;
    } finally { await p.reload(`if(!sessionStorage.__leg){sessionStorage.__leg=1;for(const [k,v] of ${JSON.stringify([['mountpro_startup_map_v1', start], ['mountpro_prova_mappe_v2', scelte]])})v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}`); await p.js('sessionStorage.removeItem("__leg")'); }
  },
  async '3d'(p) {
    // Pulsante sulla mappa (solo app di prova): rilievo e inclinazione, senza spostare centro e nord
    await go(p, CANAZEI, 13); await p.js('__mlMap.setBearing(25)'); await sleep(500);
    const stato = () => p.js('const c=__mlMap.getCenter();return {t:!!__mlMap.getTerrain(),p:Math.round(__mlMap.getPitch()),b:Math.round(__mlMap.getBearing()),c:[c.lng,c.lat]}');
    const fermo = s => ok(s.b === 25 && Math.abs(s.c[0] - CANAZEI[0]) < 0.002 && Math.abs(s.c[1] - CANAZEI[1]) < 0.002, `centro o nord spostati (${JSON.stringify(s)})`);
    await p.tap('[data-tour="view3d"]'); await sleep(1800); const su = await stato(); ok(su.t && su.p > 45, 'il 3D non si accende'); fermo(su);
    await p.tap('[data-tour="view3d"]'); await sleep(1500); const giu = await stato(); ok(!giu.t && giu.p === 0, 'non torna in piano'); fermo(giu);
    await p.js('__mlMap.setBearing(0)'); ok(!p.errors.length, p.errors[0]);
    return 'rilievo acceso e spento con un tocco, centro e nord fermi';
  },
  /** Dopo un aggiornamento: finestra «Novità» una volta sola; registro in Informazioni */
  async novita(p) {
    const K = 'proexplorer_news_seen_v1', D = '[role="dialog"][aria-label="Novità"]', log = JSON.parse(fs.readFileSync(new URL('../../services/changelog.json', import.meta.url), 'utf8'));
    const start = async v => { await p.js(v ? `localStorage.setItem('${K}','${v}')` : `localStorage.removeItem('${K}')`); await p.reload(); };
    const shown = () => p.js(`return [...document.querySelectorAll('${D} [data-release]')].map(e=>e.dataset.release)`);
    await start(log[2].version); await p.until(`!!document.querySelector('${D}')`, 8000, 'finestra Novità');
    ok((await shown()).join() === [log[0].version, log[1].version].join(), `mostra ${await shown()}`);
    const box = await p.js(`const d=document.querySelector('${D}').firstElementChild.getBoundingClientRect(); return d.top>0&&d.bottom<=innerHeight+1&&d.right<=innerWidth+1`); ok(box, 'finestra fuori dallo schermo');
    back(); await p.until(`!document.querySelector('${D}')`, 3000, 'Indietro chiude le novità');
    await p.reload(); await sleep(3500); ok(!(await shown()).length, 'le novità tornano alla seconda apertura');
    await start(null); await p.until(`!!document.querySelector('${D}')`, 8000, 'novità per chi viene da una versione vecchia'); ok((await shown()).length === 3, 'attese le ultime 3');
    // «Fammi vedere come funziona»: apre la scheda GPX e spiega solo i passi nuovi; senza tracce li mostra al centro
    const passo = () => p.js(`const g=document.querySelector('[data-app-tour]');return g&&g.innerText`), chiedi = async () => { await p.tap('Fammi vedere come funziona'); await p.until(`document.querySelector('[data-app-tour]')`, 4000, 'guida delle novità'); await sleep(500); return passo(); };
    // Da una versione fissa: con le ultime 3 il passo cercato usciva a ogni pubblicazione
    await start(log[log.findIndex(v => v.version === '1.9.11') + 1].version); await p.until(`!!document.querySelector('${D}')`, 8000, 'finestra Novità');
    const g1 = await chiedi(); ok(/NOVITÀ · 1 DI/i.test(g1), `guida: ${g1}`);
    // Quale passo viene prima cambia a ogni versione: conta che ci siano tutti e che la guida finisca
    const avanti = async t => { await p.tap(/Fine/.test(t) ? 'Fine' : 'Avanti'); await p.until(`(document.querySelector('[data-app-tour]')?.innerText||'')!==${JSON.stringify(t)}`, 4000, 'passo successivo'); await sleep(150); if (!await passo()) await sleep(1200); }; // tra un menu e l'altro la guida sparisce un momento
    const finisci = async () => { let letti = ''; for (let i = 0, t; i < 80 && (t = await passo()); i++) { letti += t; await avanti(t); } ok(!await passo(), `la guida delle novità non finisce, ferma su: ${(await passo())?.split('\n').slice(0, 2).join(' ')}`); return letti; };
    ok(/Aggiungi al GPX/.test(g1 + await finisci()), 'nella guida delle novità manca «Aggiungi al GPX»');
    await load(p, 'novita.gpx', gpx(300)); await p.until(`document.querySelector('[data-track-stats]')`, 8000, 'traccia'); await start(log[log.findIndex(v => v.version === '1.9.8') + 1].version); // «Ripara» è della 1.9.8
    await p.until(`!!document.querySelector('${D}')`, 8000, 'finestra Novità'); await chiedi();
    const inLuce = nome => p.js(`const r=document.querySelector('[data-tour="${nome}"]')?.getBoundingClientRect(),q=document.querySelector('[data-app-tour] .ring-2')?.getBoundingClientRect();return r&&q&&Math.abs(r.x-q.x-6)<3&&Math.abs(r.y-q.y-6)<3`);
    // I passi nuovi in fila, ognuno sul suo pulsante, fino a «Ripara»
    const visti = []; for (let i = 0; i < 60 && !/^Ripara$/m.test(await passo()); i++) { for (const [t, n] of [['Esporta GPX', 'track-export'], ['Il percorso in breve', 'track-facts']]) if (new RegExp(`^${t}$`, 'm').test(await passo())) { ok(await inLuce(n), `«${t}» non è evidenziato`); visti.push(n); } await avanti(await passo()); if (/^(Esporta GPX|Il percorso in breve|Ripara)$/m.test(await passo())) await sleep(900); }
    ok(visti.length === 2, `passi nuovi della scheda GPX: ${visti}`); ok(await inLuce('track-repair'), '«Ripara» non è aperto ed evidenziato');
    await finisci(); await p.js(setTracks([])); await start(null); await p.until(`!!document.querySelector('${D}')`, 8000, 'novità');
    await p.tap('Tutte le versioni'); await sleep(700);
    const page = () => p.js('return document.querySelectorAll("[data-release]").length'); const few = await page(); ok(few > 3 && few < log.length, `${few} versioni in Informazioni`);
    await p.js("[...document.querySelectorAll('button')].find(b=>b.innerText.startsWith('Mostra le versioni')).scrollIntoView({block:'center'})"); await sleep(300); await p.tap('Mostra le versioni precedenti'); await sleep(400); ok(await page() === log.length, 'elenco incompleto');
    ok(!p.errors.length, p.errors[0]);
    return `novità una volta sola, Indietro le chiude, ${log.length} versioni in Informazioni`;
  },
  async guida(p) {
    // Come chi aggiorna: vede solo le novità (mappe e 3D), poi la guida del menu nuovo la prima volta che lo apre
    const G = '[data-app-tour]', visti = steps.filter(id => id !== 'view3d' && !id.startsWith('maps')), out = [];
    await p.js(`localStorage.setItem('proexplorer_tour_seen_v1', ${JSON.stringify(JSON.stringify(visti))})`); await p.reload();
    const scorri = async () => {
      const titoli = [];
      for (let i = 0; i < 12; i++) {
        await sleep(700);
        const g = await p.js(`const g=document.querySelector('${G}'); if(!g) return null; const r=g.querySelector('.ring-2')?.getBoundingClientRect(), c=g.querySelector('.max-w-sm').getBoundingClientRect(), b=[...g.querySelectorAll('button')].pop();
          return {titolo:g.querySelector('h1,h2,h3,h4,.font-bold.text-base,.text-base')?.innerText||g.innerText.split('\\n')[1], r:r&&[r.top,r.bottom], c:[c.top,c.bottom], h:innerHeight}`);
        if (!g) return titoli;
        ok(g.r, `«${g.titolo}»: niente evidenziato`); ok(g.r[0] >= -8 && g.r[1] <= g.h + 8, `«${g.titolo}»: elemento fuori schermo (${g.r})`);
        ok(g.c[0] >= 0 && g.c[1] <= g.h, `«${g.titolo}»: scheda fuori schermo`); ok(g.r[1] <= g.c[0] + 8 || g.r[0] >= g.c[1] - 8, `«${g.titolo}»: la scheda copre l'elemento`);
        titoli.push(g.titolo); await p.js(`[...document.querySelectorAll('${G} button')].pop().click()`);
      }
      throw new Error('la guida non finisce');
    };
    await p.until(`document.querySelector('${G}')`, 8000, 'novità all\'avvio'); const main = await scorri(); ok(main.length === 2, `novità: ${main}`);
    await p.tap('[data-tour="layers"]'); await p.until(`document.querySelector('${G}')`, 5000, 'guida del menu mappe'); const menu = await scorri(); ok(menu.length === steps.filter(id => id.startsWith('maps.')).length, `guida del menu: ${menu}`);
    await p.tap('[aria-label="Chiudi mappe"]'); await sleep(500); await p.tap('[data-tour="layers"]'); await sleep(1600); ok(!await p.js(`return !!document.querySelector('${G}')`), 'la guida del menu riparte ogni volta');
    return `novità: ${main.join(', ')}; menu: ${menu.join(', ')}`;
  },
  async 'avviso-neve'(p) {
    // Stima di 5 giorni fa e risposta di GitHub simulata: avviso sulla mappa e nel menu, con il pulsante
    ok(![5, 6, 7, 8].includes(new Date().getMonth()), 'da giugno a settembre il calcolo è fermo apposta: prova da fare da ottobre a maggio');
    const out = [];
    for (const [stato, testo] of [['disabled_inactivity', 'GitHub ha sospeso il calcolo della neve'], ['active', 'Il calcolo della neve non si aggiorna da 5 giorni']]) {
      await p.reload(`localStorage.removeItem('mountpro_neve_avviso_v1');
        { const s=JSON.parse(localStorage.getItem('mountpro_prova_neve_v1')||'{}'),d=new Date(Date.now()-5*864e5); if(s.latest){ s.latest.stima=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); s.saved=null; s.checked=Date.now(); localStorage.setItem('mountpro_prova_neve_v1',JSON.stringify(s)); } }
        { const f=window.fetch; window.fetch=(u,o)=>/api\\.github\\.com.*neve\\.yml/.test(String(u?.url??u))?Promise.resolve(new Response(JSON.stringify({state:'${stato}'}))):f.call(window,u,o); }`);
      ok(await p.js("return !!JSON.parse(localStorage.getItem('mountpro_prova_neve_v1')||'{}').latest"), 'stima della neve mai scaricata: aprire l\'app con la rete');
      await p.until(`document.body.innerText.includes('${testo}')`, 8000, `avviso sulla mappa (${stato})`);
      ok(await p.js("return [...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Apri GitHub')"), 'manca il pulsante nell\'avviso');
      await sleep(7500); await p.tap('[data-tour="layers"]'); await sleep(500); await p.tap('[aria-label="Mappa Neve"]'); await sleep(400);
      if (await p.js('return document.querySelector(\'[aria-label="Neve stimata"]\').getAttribute("aria-checked")') === 'false') { await p.tap('[aria-label="Neve stimata"]'); await sleep(400); }
      const menu = await p.js("return document.querySelector('[data-maps-sheet]').innerText"); ok(menu.includes(testo) && menu.includes('Apri GitHub per'), `nel menu manca l'avviso (${stato})`);
      out.push(testo);
    }
    return out.join('; ');
  },
  async bussola(p) {
    // In cima alla colonna a destra, mai sopra altri pulsanti, in verticale e in orizzontale; un tocco rimette il nord
    const B = '[title^="Riporta la mappa"]', out = [];
    const libera = async dove => {
      const r = await p.js(`const b=document.querySelector('${B}')?.getBoundingClientRect(); if(!b) return null;
        const tocca=[...document.querySelectorAll('button,[data-tour="weather-chip"]')].filter(e=>!e.matches('${B}')&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})).filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.left<b.right&&q.right>b.left&&q.top<b.bottom&&q.bottom>b.top}).map(e=>e.title||e.ariaLabel||e.innerText);
        const m=document.querySelector('[data-tour="layers"]').getBoundingClientRect(); return {x:innerWidth-b.right,y:b.top,sotto:b.bottom,h:innerHeight,mappe:m.top,tocca}`);
      ok(r, `${dove}: bussola assente con la mappa ruotata`); ok(r.x < 40 && r.y > 0 && r.sotto <= r.h, `${dove}: bussola fuori posto (${JSON.stringify(r)})`);
      ok(r.sotto <= r.mappe, `${dove}: bussola non sopra Mappe`); ok(!r.tocca.length, `${dove}: bussola sopra ${r.tocca}`); out.push(dove);
    };
    await go(p, CANAZEI, 13); await p.js('__mlMap.setBearing(25)'); await sleep(1500); await libera('verticale');
    await p.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 360, deviceScaleFactor: 0, mobile: true });
    try { await sleep(1000); await libera('orizzontale'); } finally { await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(800); }
    await p.tap(B); await sleep(900); ok(Math.abs(await p.js('return __mlMap.getBearing()')) < 0.5, 'il tocco non rimette il nord');
    ok(!await p.js(`return !!document.querySelector('${B}')`), 'con il nord in alto la bussola resta');
    return `al suo posto in ${out.join(' e ')}, un tocco rimette il nord`;
  },
  async webcam(p) {
    // Le webcam non devono far sparire il nome del paese vicino (capitava a Canazei), neanche dopo un cambio di mappa
    const acceso = () => p.js('return document.querySelector(\'[role="switch"][aria-label="Webcam"]\').getAttribute("aria-checked")==="true"');
    const menu = async () => { await p.tap('[data-tour="layers"]'); await sleep(500); };
    await menu();
    await p.tap('[aria-label="Mappa Montagna"]'); await sleep(600); // dopo «invernale» resta la neve, con un menu più lungo
    if (!await acceso()) await p.tap('[role="switch"][aria-label="Webcam"]');
    for (const m of ['Montagna', 'Satellite', 'Montagna']) {
      await p.tap(`[aria-label="Mappa ${m}"]`); await sleep(400); await p.tap('[aria-label="Chiudi mappe"]'); await go(p, CANAZEI, 13);
      await p.until('__mlMap.getLayer("ov-webcam-icone")&&__mlMap.queryRenderedFeatures({layers:["ov-webcam-icone"]}).length>0', 10000, `webcam su ${m}`); await sleep(1200);
      ok(await p.js('return __mlMap.queryRenderedFeatures({layers:["label-village","label-town"]}).some(f=>/Canazei/.test(f.properties.name))'), `${m}: con le webcam accese manca il nome Canazei`);
      await menu();
    }
    // Scheda aperta: niente pulsanti della mappa che spuntano dai bordi (25/12/2026)
    await p.tap('[aria-label="Chiudi mappe"]'); await sleep(900);
    const cam = await p.js(`const r=__mlMap.getCanvas().getBoundingClientRect();return __mlMap.queryRenderedFeatures({layers:["ov-webcam-icone"]}).filter(f=>!f.properties.cluster&&!f.properties.point_count).map(f=>{const q=__mlMap.project(f.geometry.coordinates);return [q.x+r.x,q.y+r.y]}).find(([x,y])=>x>30&&x<innerWidth-90&&y>150&&y<innerHeight-150&&document.elementFromPoint(x,y)?.closest('.maplibregl-map'))`);
    ok(cam, 'nessuna webcam da toccare'); await watchVibration(p); const shaken = await p.js('return window.__vib'); await p.tapXY(...cam); await p.until('document.querySelector("[data-webcam-card]")', 5000, 'scheda webcam'); await sleep(600);
    ok(await p.js('return window.__vib') === shaken + 1, 'aprendo la webcam non vibra una volta sola');
    // I pulsanti restano (richiesta del proprietario): la scheda, un po' più larga, copre del tutto quelli dietro
    const out = await p.js(`const c=document.querySelector('[data-webcam-card]').getBoundingClientRect();const all=[document.querySelector('[data-map-side]'),document.querySelector('[data-map-left]')].flatMap(e=>[...e.querySelectorAll('button,[data-tour],canvas,svg')]).filter(e=>getComputedStyle(e).visibility!=='hidden').map(e=>[e.getAttribute('aria-label')||e.title||e.tagName,e.getBoundingClientRect()]).filter(([,r])=>r.width>0);
      return {n:all.length, fuori:all.filter(([,r])=>r.bottom>c.top+1&&(r.left<c.left||r.right>c.right||r.bottom>c.bottom)).map(([n])=>n)}`);
    ok(out.n > 5, 'con la webcam aperta i pulsanti della mappa spariscono'); ok(!out.fuori.length, `spuntano dietro la scheda: ${out.fuori}`);
    // Il menu Percorsi porta i pulsanti sopra: la scheda si chiude
    await p.js(`document.querySelector('[data-tour="trails"]').click()`); await sleep(600);
    const left = await p.js(`return !!document.querySelector('[data-webcam-card]')`);
    await p.tap('[aria-label="Chiudi percorsi"]');
    ok(!left, 'la scheda webcam resta aperta sotto il menu Percorsi');
    return 'nome Canazei visibile con le webcam su Montagna e Satellite; scheda senza pulsanti che spuntano';
  },
  /** Ultime 2 ore vere, poi le ore previste (file finto già in memoria: neve su Canazei), sempre ben distinte */
  async radar(p) {
    const real = await p.js("return (await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json()).radar.past.length");
    const w = 400, h = 250, n = 24, start = Math.floor(Date.now() / 900_000) * 900_000, cells = Buffer.alloc(w * h * n);
    for (let k = 0; k < n; k++) for (let y = 65; y < 80; y++) for (let x = 170; x < 185; x++) cells[(k * h + y) * w + x] = 128 + 20;
    const file = { v: 1, run: new Date(start - 3600_000).toISOString(), first: new Date(start).toISOString(), stepMin: 15, frames: n, w, h, north: 47.2, south: 44.7, west: 10, east: 14, data: gzipSync(cells).toString('base64') };
    // Modello tedesco: 27 ore, celle da 2 km (25/12/2026)
    const far = Buffer.alloc(200 * 125 * 108); for (let k = 0; k < 108; k++) for (let y = 32; y < 40; y++) for (let x = 85; x < 93; x++) far[(k * 125 + y) * 200 + x] = 20;
    file.later = { ...file, frames: 108, w: 200, h: 125, data: gzipSync(far).toString('base64') };
    await p.js(`localStorage.setItem('proexplorer_rain_v1', JSON.stringify({ at: Date.now(), file: ${JSON.stringify(file)} }))`);
    await p.send('Network.enable'); const bad = [], old = p.ws.onmessage;
    p.ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.method === 'Network.responseReceived' && /rainviewer/.test(m.params.response.url) && m.params.response.status >= 400) bad.push(m.params.response.status); old(ev); };
    await go(p, CANAZEI, 8); await p.tap('[data-tour="layers"]'); await sleep(500); await p.js("document.querySelector('[role=switch][aria-label=\"Radar precipitazioni\"]').scrollIntoView({block:'center'})"); await sleep(400); await p.tap('Radar precipitazioni');
    const S = 'document.querySelector("[data-radar-strip]")';
    await p.until(`${S}?.innerText.includes('previsto ')`, 15000, 'ore previste nella barra'); await sleep(6000);
    const types = await p.js("return __mlMap.getStyle().layers.filter(l=>/^radar-\\d/.test(l.id)).map(l=>__mlMap.getStyle().sources[l.source].type)");
    const past = types.filter(x => x === 'raster').length, ahead = types.filter(x => x === 'image').length;
    await p.send('Network.disable'); ok(past === real, `${past} immagini misurate, RainViewer ne ha ${real}`); ok(!bad.length, `${bad.length} immagini in errore (${[...new Set(bad)]})`);
    ok(ahead >= 40 && ahead < 55, `${ahead} istanti previsti invece di circa 45`);
    await p.tap('Adesso'); await sleep(400);
    const at = i => p.js(`const e=${S}.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${i}); e.dispatchEvent(new Event('input',{bubbles:true}))`);
    const see = () => p.js(`return {t:${S}.querySelector('[data-radar-label]').dataset.radarLabel, on:__mlMap.getStyle().layers.filter(l=>/^radar-\\d/.test(l.id)&&l.paint['raster-opacity']>0).map(l=>+l.id.slice(6)), fuori:__mlMap.getPaintProperty('radar-fuori','fill-opacity')}`);
    let s = await see(); ok(s.t === 'Adesso' && s.on.join() === `${past - 1}` && s.fuori === 0, `Adesso: ${JSON.stringify(s)}`);
    await at(0); await sleep(300); s = await see(); ok(s.t === 'Misurato' && s.on.join() === '0', `inizio: ${JSON.stringify(s)}`);
    await at(past + ahead - 1); await sleep(300); s = await see(); ok(s.t === 'Previsto' && s.on.join() === `${past + ahead - 1}` && s.fuori > 0, `fine: ${JSON.stringify(s)}`);
    const far2 = await p.js(`return {testo:${S}.innerText, alto:${S}.querySelector('[data-radar-label] p').getBoundingClientRect().height}`);
    const [, inH, inM] = far2.testo.match(/tra (2\d) h(?: (\d+) min)?/) ?? [], tomorrow = new Date(), last = new Date(Date.now() + ((+inH || 0) * 60 + (+inM || 0) + 5) * 60000); // dopo le 22 l'ultima ora cade dopodomani
    tomorrow.setDate(tomorrow.getDate() + 1); const day = last.toDateString() === tomorrow.toDateString() ? 'domani' : last.toLocaleDateString('it-IT', { weekday: 'long' });
    ok(inH && far2.testo.includes(`${day}, tra ${inH} h`) && new RegExp(`previsto ${day} \\d`).test(far2.testo) && /DWD/.test(far2.testo) && /media dell’ora/.test(far2.testo) && far2.alto < 24, `ultima ora: ${JSON.stringify(far2)}`);
    const small = await p.js(`${FINGER}return [...${S}.querySelectorAll('button,input')].map(b=>[b.getAttribute('aria-label')||b.innerText,b.getBoundingClientRect(),b]).filter(([,r,b])=>(b.tagName==='INPUT'?r.height:finger(b).h)<43||r.right>innerWidth).map(([n])=>n)`); ok(!small.length, `troppo piccoli o fuori: ${small}`);
    const hidden = await p.js('return [...document.querySelectorAll("[data-map-side] button")].filter(b=>{const r=b.getBoundingClientRect(); if(!r.width) return false; const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return !t||!b.contains(t)}).map(b=>b.getAttribute("aria-label")||b.title||b.innerText)'); ok(!hidden.length, `la barra copre: ${hidden}`);
    await p.tap('[aria-label="Chiudi radar"]'); await sleep(500); ok(!await p.js("return __mlMap.getStyle().layers.some(l=>l.id.startsWith('radar-'))"), 'chiuso il radar restano dei livelli');
    const again = async f => {
      await p.js(`localStorage.setItem('proexplorer_rain_v1', JSON.stringify({ at: Date.now(), file: ${JSON.stringify(f)} }))`);
      await p.tap('[data-tour="layers"]'); await sleep(500); await p.js("document.querySelector('[role=switch][aria-label=\"Radar precipitazioni\"]').scrollIntoView({block:'center'})"); await sleep(400); await p.tap('Radar precipitazioni');
    };
    // Primo modello scaduto (il giro su GitHub salta anche 8 ore): le ore previste ci sono lo stesso
    await again({ ...file, first: new Date(start - 86400_000).toISOString() });
    await p.until(`${S}?.innerText.includes('previsto ')`, 15000, 'ore previste col primo modello scaduto'); await sleep(800);
    await p.tap('[aria-label="Chiudi radar"]'); await sleep(500);
    // Senza previsione il radar misurato funziona lo stesso e lo dice
    await again({ ...file, later: undefined, first: new Date(start - 86400_000).toISOString() });
    await p.until(`${S}?.innerText.includes('Previsione non disponibile')`, 15000, 'avviso senza previsione'); ok(!p.errors.length, p.errors[0]);
    return `${past} misurate e ${ahead} previste, distinte; fuori zona scura; senza previsione lo dice`;
  },
};

// Secondi al massimo per scenario (gli altri 40): uno bloccato non ferma tutta la serie
const LIMITE = { animazioni: 90, 'animazioni-schede': 80, sistema: 80, 'sistema-numeri': 70, disposizione: 80, disposizioni: 200, configurabile: 100, finestre: 80, maniglie: 110, aspetto: 130, bollettino: 100, zone: 260, info: 90, acqua: 90, 'gpx-da-fuori': 80, registrazione: 90, 'avvisi-meteo': 70, widget: 60, permessi: 75, lista: 80, 'ricerca-tipo': 80, 'posti-meteo': 70, vibrazione: 75, 'vibrazione-segnaposto': 60, svuota: 60, 'disegno-avviso': 75, impostazioni: 70, sport: 60, 'sport-profilo': 70, 'scheda-traccia': 60, 'punti-gpx': 70, partenza: 70, ripara: 70, novita: 100, radar: 100, webcam: 60, 'annulla-download': 200, 'gpx-rotto': 60, 'gpx-enorme': 70, 'mappa-incompleta': 90, 'chiusura-forzata': 60, invernale: 80, 'avviso-neve': 60, pulsanti: 60, scheda: 60, 'scheda-completa': 60, goccia: 60 };
const want = process.argv.slice(2);
if (!inFront()) await launch();
const ctx = { p: await Page.open() };
const saved = await ctx.p.js('return JSON.stringify(localStorage)');
const tracks = await ctx.p.js(db(`return (await q(st('readonly').get('active_gpx_tracks_v1')))?.value||[]`));
// La guida che si apre alla prima visita di un menu coprirebbe i pulsanti: la si segna come già vista
const steps = [...fs.readFileSync(new URL('../../components/AppTour.tsx', import.meta.url), 'utf8').matchAll(/\bid: '([\w.-]+)'/g)].map(m => m[1]);
const seen = `localStorage.setItem('proexplorer_tour_seen_v1', ${JSON.stringify(JSON.stringify(steps))}); localStorage.setItem('proexplorer_news_seen_v1', '99.0.0'); localStorage.setItem('proexplorer_permissions_seen_v1', '1')`; // e niente finestra «Novità»
/** Ogni prova parte dallo stesso stato (proprietario, 31/12/2026): una caduta a metà non trascina le altre.
 *  Via registrazione, tracce, tappe e filtri lasciati; le impostazioni tornano quelle trovate all'inizio,
 *  tranne la disposizione dei pulsanti (un giro interrotto a metà li lasciava tutti tolti, e da lì cadevano dieci prove di fila)
 *  e la mappa, che è sempre Montagna: sulla Neve i sentieri non ci sono e «ripara» cadeva */
// Filtri e contenuti delle mappe partono come in un'app nuova: «Punti e rifugi» rimasto spento faceva cadere quattro prove (31/12/2026)
const PULITI = ['mountpro_startup_filters_v1', 'mountpro_prova_mappe_v2', 'mountpro_content_winter_v1', 'mountpro_content_satellite_v1', 'mountpro_contours_v1', 'mountpro_slopes_v1', 'mountpro_aspect_v1', 'mountpro_avalanche_layer_v1'];
const clean = async p => {
  await p.js(`const r=(m,a={})=>Capacitor.nativePromise('Recorder',m,a);try{if((await r('status')).state!=='none'){await r('command',{action:'ferma'});await new Promise(f=>setTimeout(f,800));await r('discard')}}catch{}`);
  await p.js(setTracks([])); await p.js(db(`await q(st('readwrite').put({key:'tour_waypoints_v1',value:[],updatedAt:Date.now()}))`));
  await p.js(`sessionStorage.removeItem('__pulito')`);
  await p.reload(`if(!sessionStorage.__pulito){sessionStorage.__pulito=1;localStorage.clear();for(const [k,v] of Object.entries(${saved}))if(!${JSON.stringify(PULITI)}.includes(k))localStorage.setItem(k,v);${seen};const u=JSON.parse(localStorage.getItem('${IMPOSTAZIONI}')||'{}');delete u.layout;localStorage.setItem('${IMPOSTAZIONI}',JSON.stringify(u));const m=JSON.parse(localStorage.getItem('mountpro_startup_map_v1')||'null');if(m){delete m.mapStyle;localStorage.setItem('mountpro_startup_map_v1',JSON.stringify(m))}}`);
};
let failed = 0;
const queue = want.length ? want : Object.keys(S), again = {};
for (const name of queue) {
  const t0 = Date.now(); let res;
  try {
    if (name !== 'avvio') { await clean(ctx.p); }
    const limit = (LIMITE[name] ?? 40) * 1000; let timer;
    const detail = await Promise.race([S[name](ctx.p, ctx), new Promise((_, ko) => { timer = setTimeout(() => ko(new Error(`oltre ${limit / 1000} s`)), limit); })]).finally(() => clearTimeout(timer));
    res = `PASSATO  ${name}: ${detail}`;
  } catch (e) {
    // Cavo staccato: non dice niente sull'app, lo scenario si rifà (al massimo due volte)
    const cable = cableLost(); if (cable) await waitPhone();
    if (cable && (again[name] = (again[name] ?? 0) + 1) <= 2) { queue.splice(queue.indexOf(name) + 1, 0, name); res = `RIPETO   ${name}: telefono staccato dal cavo`; }
    else { failed++; res = `FALLITO  ${name}: ${e.message}`; }
    ctx.p.close(); if (cable || !inFront()) await launch(); ctx.p = await Page.open().catch(async () => { await launch(); return Page.open(); });
  }
  console.log(`${res} [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
}
await ctx.p.js(setTracks(tracks));
await ctx.p.reload(`if(!sessionStorage.__rimesso){sessionStorage.__rimesso=1;localStorage.clear();for(const [k,v] of Object.entries(${saved}))localStorage.setItem(k,v)}`).catch(e => console.log('ripristino:', e.message));
await ctx.p.js('sessionStorage.removeItem("__rimesso")');
ctx.p.close();
process.exit(failed ? 1 : 0);
