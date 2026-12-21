const inp=()=>document.querySelector('input[placeholder^="Cerca vetta"]');
const t0=performance.now(); const log=[]; let last=''; let typedAt=null;
while(performance.now()-t0<20000){ const q=inp()?.value||''; const t=document.body.innerText; const busy=/ricerca in corso/.test(t); const spin=!!document.querySelector('.animate-spin'); const n=(t.match(/(\d+) risultat/)||[])[1]||'0'; if(typedAt===null && q.length>=6) typedAt=performance.now(); const k=q+'|'+busy+'|'+n+'|'+spin; if(k!==last){log.push(((performance.now()-t0)/1000).toFixed(1)+'s q='+q+' busy='+busy+' n='+n+' spin='+spin); last=k;} if(typedAt && !busy && !spin && performance.now()-typedAt>3000) break; await new Promise(r=>setTimeout(r,100)); }
return log.join('\n');
