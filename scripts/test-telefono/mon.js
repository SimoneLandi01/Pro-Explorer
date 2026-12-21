const t0=performance.now(); const log=[]; let last='';
const read=()=>{const txt=document.body.innerText; const busy=/ricerca in corso/i.test(txt); const m=txt.match(/(\d+) risultat/); return {busy, n:m?m[1]:'?'};};
await new Promise(r=>setTimeout(r,300));
while(performance.now()-t0<30000){ const s=read(); const k=s.busy+':'+s.n; if(k!==last){log.push(((performance.now()-t0)/1000).toFixed(1)+'s busy='+s.busy+' n='+s.n); last=k;} if(!s.busy && performance.now()-t0>4000) break; await new Promise(r=>setTimeout(r,200)); }
const rows=[...document.querySelectorAll('button, [role=button], li, div')].filter(e=>/·|•/.test(e.innerText||'') && (e.innerText||'').length<160 && e.children.length<8).map(e=>e.innerText.replace(/\s+/g,' ')).filter((v,i,a)=>a.indexOf(v)===i).slice(0,12);
return {q:document.querySelector('input[placeholder="Cerca un luogo"]')?.value, log, rows};
