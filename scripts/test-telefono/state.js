const map=window.__peMap||null;
const t=document.body.innerText;
const f=JSON.parse(localStorage.getItem('mountpro_startup_filters_v1')||'{}').selectedTypes;
const inp=document.querySelector("input[placeholder^=\"Cerca vetta\"]")||document.querySelector("input[placeholder=\"Cerca un luogo\"]");
return JSON.stringify({q:inp?.value, focus:document.activeElement===inp, busy:/ricerca in corso/.test(t), n:(t.match(/(\d+) risultat/)||[])[1]||null, filtri:f, card:(t.match(/(Dettagli)/)||[])[0]||null, head:t.slice(0,120).replace(/\n/g,' | ')});
