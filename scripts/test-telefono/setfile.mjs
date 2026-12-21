// Uso: node setfile.mjs <selettore CSS del campo file> <percorso sul telefono>
// Mette un file del telefono in un <input type=file> dell'app (senza selettore di Android).
const [sel, file] = process.argv.slice(2);
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = list.find(p => p.type === 'page') || list[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); pending.get(m.id)?.(m); });
const call = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const doc = await call('DOM.getDocument', { depth: 0 });
const q = await call('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: sel });
if (!q.result?.nodeId) { console.log('campo non trovato'); process.exit(1); }
const r = await call('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [file] });
console.log(r.error ? 'ERRORE ' + r.error.message : 'ok');
ws.close(); process.exit(0);
