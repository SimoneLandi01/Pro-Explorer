// Misura fondo, acqua, rifugi e bivacchi lungo giri veri (docs/gruppo-6-pianificatore.md, passo 3). Meno di un minuto.
//   node --experimental-strip-types scripts/misura-lungo-giri.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const R=fileURLToPath(new URL('../',import.meta.url)), u=f=>new URL('../'+f,import.meta.url).href;
const { parseTrailGraph, attrSurface, attrKind } = await import(u('services/trailGraph.ts')), { generateLoops } = await import(u('services/loopGenerator.ts'));
const { drinkableOf } = await import(u('utils/water.ts'));
const b=zlib.gunzipSync(fs.readFileSync(R+'maps-build/out/rilievo/sentieri-nordest.bin.gz')); const g=parseTrailGraph(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
const el=JSON.parse(fs.readFileSync(R+'public/data/poi-nordest.json','utf8')).elements;
const lat=e=>e.lat??e.center?.lat, lon=e=>e.lon??e.center?.lon, w=[],h=[],bv=[];
for(const e of el){const t=e.tags||{}; if(t.amenity==='drinking_water'||t.amenity==='fountain'||t.natural==='spring') w.push([lat(e),lon(e),drinkableOf(t)===false?0:t.amenity==='drinking_water'||drinkableOf(t)?2:1]); if(t.tourism==='alpine_hut') h.push([lat(e),lon(e)]); if(t.tourism==='wilderness_hut'||t.amenity==='shelter') bv.push([lat(e),lon(e)]);}
const Z={Canazei:[46.4767,11.7707],Pordoi:[46.4881,11.8128],Paganella:[46.1436,11.0369],Civetta:[46.38,12.053],Asiago:[45.8757,11.5096],Ortles:[46.545,10.59]};
const K=111195;
function along(c,P,max){const out=[];const co=Math.cos(c[0][0]*Math.PI/180);for(const p of P){if(Math.abs(p[0]-c[0][0])>.2||Math.abs(p[1]-c[0][1])>.3)continue;let best=1e9,at=0,d=0;for(let i=0;i<c.length;i++){if(i)d+=Math.hypot(c[i][0]-c[i-1][0],(c[i][1]-c[i-1][1])*co)*K;const m=Math.hypot(c[i][0]-p[0],(c[i][1]-p[1])*co)*K;if(m<best){best=m;at=d}}if(best<max)out.push({at,p,m:best});}return out.sort((x,y)=>x.at-y.at)}
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
for(const [name,req,q] of [['10 km',{km:10}],['20 km',{km:20}],['12 ore (2 giorni)',{hours:12}]].map(x=>[x[0],x[1]])){
 let n=0,unk=[],w100=[],w300=[],wc=[],gap=[],h300=[],bv300=[],mid=0,mid2=0,midb=0;
 for(const z of Object.values(Z)) for(const [dx,dy] of [[0,0],[.015,.01],[-.015,.01]]){
  const a=generateLoops(g,{start:[z[0]+dy,z[1]+dx],...req,maxSac:3,ferrata:false,via:[],roads:'few'});
  for(const l of a.loops){n++;const s=[0,0,0,0];for(const p of l.parts)s[attrSurface(p.attr)]+=p.m??p.lengthM??0;const T=s.reduce((x,y)=>x+y,0);unk.push(T?s[0]/T:NaN);
   const W=along(l.coords,w,300);w300.push(W.length);w100.push(W.filter(x=>x.m<100).length);const sure=W.filter(x=>x.p[2]===2&&x.m<100);wc.push(sure.length);let g0=0,mx=0;for(const x of [...sure,{at:l.lengthM}]){mx=Math.max(mx,x.at-g0);g0=x.at}gap.push(mx/1000);
   const H=along(l.coords,h,300);h300.push(H.length);const B=along(l.coords,bv,300);bv300.push(B.length);const inMid=x=>x.at>l.lengthM*.35&&x.at<l.lengthM*.65;if(H.some(inMid))mid++;else if(B.some(inMid))midb++;}
 }
 console.log(name,'giri',n,'| fondo ignoto mediana',Math.round(med(unk)*100)+'%','| acqua <100 m',med(w100),'<300 m',med(w300),'potabile sicura <100 m',med(wc),'senza:',Math.round(wc.filter(x=>!x).length/n*100)+'%','| tratto più lungo senza',med(gap).toFixed(1),'km | rifugi <300 m',med(h300),'nessuno',Math.round(h300.filter(x=>!x).length/n*100)+'%','| bivacchi',med(bv300),'| rifugio a metà',Math.round(mid/n*100)+'%, solo bivacco',Math.round(midb/n*100)+'%');
}
