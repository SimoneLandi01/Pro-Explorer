// Uso: node cdp.mjs <file.js | codice>  — valuta nella WebView dell'app (porta 9333 inoltrata con adb)
import fs from 'node:fs';
const arg = process.argv[2];
const code = fs.existsSync(arg) ? fs.readFileSync(arg, 'utf8') : arg;
const list = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = list.find(p => p.type === 'page') || list[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true } }));
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id !== 1) return;
  const r = m.result?.result;
  console.log(m.result?.exceptionDetails ? 'ERRORE ' + JSON.stringify(m.result.exceptionDetails).slice(0, 400) : (typeof r?.value === 'string' ? r.value : JSON.stringify(r?.value)));
  ws.close(); process.exit(0);
});
