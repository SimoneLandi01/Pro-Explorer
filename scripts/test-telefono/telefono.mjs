// Guida «Pro Explorer Test» dal PC: una connessione alla pagina (CDP, porta 9333) più adb. Usato da scenari.mjs.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ADB = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
export const PKG = 'it.mountpro.explorer.test';
export const adb = (...args) => execFileSync(ADB, ['-d', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
export const sleep = ms => new Promise(r => setTimeout(r, ms));
/** L'app di prova è in primo piano? Da controllare prima di ogni tocco vero: mai toccare altre app. */
export const inFront = () => adb('shell', 'dumpsys activity activities | grep topResumedActivity').includes(`${PKG}/`);
export const back = () => { if (!inFront()) throw new Error('app di prova non in primo piano'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); };

export const launch = async () => {
  adb('shell', 'am', 'start', '-n', `${PKG}/it.mountpro.explorer.MainActivity`);
  for (let i = 0; i < 40; i++) {
    let pid = '';
    try { pid = adb('shell', 'pidof', PKG); } catch {}
    if (pid) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try { if ((await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(2000) })).json()).length) return; } catch {}
    }
    await sleep(150);
  }
  throw new Error('la pagina non risponde sulla porta 9333');
};

/** Il cavo si è staccato, anche per un attimo? adb allora dimentica il collegamento alla porta (se si chiude l'app no). */
export const cableLost = () => { try { return !adb('forward', '--list').includes('tcp:9333'); } catch { return true; } };
/** Aspetta che il telefono torni, al massimo un minuto */
export const waitPhone = async () => {
  for (let i = 0; i < 60; i++) { try { if (adb('get-state') === 'device') return; } catch {} await sleep(1000); }
  throw new Error('telefono non collegato');
};

/** Da un collegamento nuovo: la pagina risponde? Se sì, il blocco era solo nel canale di prova */
const pageAnswers = async () => {
  try {
    const list = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(2000) })).json();
    const ws = new WebSocket((list.find(x => x.type === 'page') ?? list[0]).webSocketDebuggerUrl);
    const alive = await new Promise(done => {
      setTimeout(() => done(false), 3000); ws.onerror = () => done(false); ws.onmessage = () => done(true);
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: '1' } }));
    });
    ws.close(); return alive;
  } catch { return false; }
};

export class Page {
  errors = [];
  #id = 0; #wait = new Map(); #stuck = null;
  static async open() {
    const list = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(2000) })).json();
    const p = new Page();
    p.ws = new WebSocket((list.find(x => x.type === 'page') ?? list[0]).webSocketDebuggerUrl);
    await new Promise((ok, ko) => { p.ws.onopen = ok; p.ws.onerror = ko; setTimeout(() => ko(new Error('collegamento alla pagina non riuscito')), 5000); });
    p.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id) { p.#wait.get(m.id)?.(m); p.#wait.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') p.errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
    };
    await p.send('Runtime.enable'); await p.send('Page.enable');
    await p.until('window.Capacitor?.Plugins?.App', 10000, 'pagina avviata');
    const id = await p.js('return (await Capacitor.Plugins.App.getInfo()).id');
    if (id !== PKG) throw new Error(`la porta 9333 non è sull'app di prova (${id})`);
    return p;
  }
  close() { this.ws.close(); }
  send(method, params = {}, timeout = 20000) {
    const id = ++this.#id;
    // Dopo una mancata risposta si aspetta poco: la pulizia della prova non deve nascondere il primo errore
    if (this.#stuck) timeout = Math.min(timeout, 3000);
    return new Promise((ok, ko) => {
      const t = setTimeout(async () => {
        this.#wait.delete(id);
        if (!this.#stuck) {
          const what = `${method}: nessuna risposta in ${timeout / 1000} s${params.expression ? `: ${params.expression.slice(12, 172)}` : ''}`;
          this.#stuck = new Error(what);
          this.#stuck.message = `${cableLost() ? 'telefono staccato dal cavo' : await pageAnswers() ? 'la pagina è viva, fermo il canale di prova' : 'pagina bloccata'}. ${what}`;
        }
        ko(this.#stuck);
      }, timeout);
      this.#wait.set(id, m => { clearTimeout(t); m.error ? ko(new Error(m.error.message)) : ok(m.result); });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  /** Corpo di una funzione async, come in cdp.mjs */
  async js(code, timeout) {
    const r = await this.send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }, timeout);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] ?? 'errore nella pagina');
    return r.result.value;
  }
  async until(cond, ms = 15000, what = cond) {
    const t = Date.now();
    while (Date.now() - t < ms) { if (await this.js(`return !!(${cond})`, 5000).catch(() => false)) return Date.now() - t; await sleep(60); }
    throw new Error(`non è successo entro ${ms / 1000} s: ${what}`);
  }
  ready() { return this.until('window.__mlMap && window.__mlMap.isStyleLoaded() && document.querySelector(\'[data-tour="search"]\')', 30000, 'mappa pronta'); }
  async reload(init) {
    const s = init ? (await this.send('Page.addScriptToEvaluateOnNewDocument', { source: init })).identifier : null;
    await this.js('window.__vecchia = true');
    await this.send('Page.reload');
    await this.until('!window.__vecchia && document.body', 15000, 'pagina ricaricata');
    if (s) await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: s });
    await this.ready();
  }
  /** Tocco vero (fidato), in pixel CSS */
  async tapXY(x, y) {
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  /** Tocca il più piccolo elemento visibile con quel testo (inizio del testo) o quel selettore [..] */
  async tap(what) {
    const p = await this.js(`const w=${JSON.stringify(what)};
      const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
      let els=/^[\\[#.]/.test(w)||/^[a-z]+\\[/.test(w)?[...document.querySelectorAll(w)]:[...document.querySelectorAll('button,a,label,[role=button],h1,h2,h3,span,div,p')].filter(e=>(e.innerText||'').trim().toLowerCase().startsWith(w.toLowerCase()));
      els=els.filter(vis).sort((a,b)=>(a.innerText||'').length-(b.innerText||'').length||(a.contains(b)?1:b.contains(a)?-1:0));
      const e=els[0]; if(!e) return null; const y0=e.getBoundingClientRect().y; e.scrollIntoView({block:'nearest'});
      // Un tocco nello stesso istante dello scorrimento va perso: si aspetta che la pagina sia ferma
      let r=e.getBoundingClientRect(); if(r.y!==y0){await new Promise(f=>setTimeout(f,300)); r=e.getBoundingClientRect();} return [r.x+r.width/2,r.y+r.height/2];`);
    if (!p) throw new Error(`non trovo «${what}»`);
    await this.tapXY(...p);
  }
  text() { return this.js('return document.body.innerText'); }
  /** Dà un file a un campo di caricamento senza aprire il selettore */
  file(selector, name, makeText) {
    return this.js(`const i=document.querySelector(${JSON.stringify(selector)}); const d=new DataTransfer(); d.items.add(new File([(${makeText})()], ${JSON.stringify(name)})); i.files=d.files; i.dispatchEvent(new Event('change',{bubbles:true}));`);
  }
}
