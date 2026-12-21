const T=async(name,f)=>{const t=performance.now(); try{const r=await f(); return name+': '+((performance.now()-t)/1000).toFixed(1)+'s '+r;}catch(e){return name+': '+((performance.now()-t)/1000).toFixed(1)+'s ERR '+e;}};
const to=(ms)=>{const c=new AbortController(); setTimeout(()=>c.abort(),ms); return c.signal;};
const q='[out:json][timeout:6];nwr(around:85000,46.4800,11.8500)["name"~"[Pp]ordoi",i];out center 40;';
const ov=async(u)=>{const r=await fetch(u,{method:'POST',body:new URLSearchParams({data:q}),signal:to(15000)}); const t=await r.text(); if(!r.ok) return 'HTTP '+r.status+' '+t.slice(0,80); try{const j=JSON.parse(t); return j.elements.length+' el '+(j.remark||'');}catch{return 'non JSON '+t.slice(0,80)}};
return await Promise.all([
 T('kumi',()=>ov('https://overpass.kumi.systems/api/interpreter')),
 T('overpass-api.de',()=>ov('https://overpass-api.de/api/interpreter')),
 T('photon',async()=>{const r=await fetch('https://photon.komoot.io/api/?q=Pordoi&lat=46.48&lon=11.85&limit=18&lang=it',{signal:to(15000)}); const j=await r.json(); return j.features.length+' feat';}),
 T('nominatim',async()=>{const r=await fetch('https://nominatim.openstreetmap.org/search?q=Pordoi&format=json&limit=15&viewbox=6.4,47.2,18.6,36.5&bounded=0',{signal:to(15000)}); const j=await r.json(); return j.length+' ris';}),
]);
