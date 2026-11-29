import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^﻿/, '');
function parse(text, sep) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i+1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
  return rows;
}
const cnt = (arr) => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x)||0)+1); return m; };
const top = (m, n=10) => [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n);
const out = (k, v) => console.log(k.padEnd(40), typeof v === 'string' ? v : JSON.stringify(v));
const add = (m,k,v)=>{ if(!m.has(k)) m.set(k,new Set()); m.get(k).add(v); };
const sum = (a) => a.reduce((x,y)=>x+y,0);

const ord = parse(read('Customer_Order.csv'), ';').slice(1).filter(r=>r.length>1);
const pw = parse(read('Picking_Wave.csv'), ';').slice(1).filter(r=>r.length>1);
const sl = parse(read('Storage_Location.csv'), ',').slice(1).filter(r=>r.length>1);
const [cC,cO,cT,cR,cS,cQ,cD,cW,cOp] = [0,1,2,3,4,5,6,7,8];
const normSize = (s) => { const n = Number(s); if (!Number.isFinite(n)||s==='') return null; return n > 20 ? n/10 : n; };
out('size normalised values', [...cnt(ord.map(r=>normSize(r[cS])))].sort((a,b)=>a[0]-b[0]));
out('pw size values', [...cnt(pw.map(r=>Number(r[2])))].sort((a,b)=>a[0]-b[0]));

console.log('--- orderToCollect semantics');
const byOrder = new Map(); for (const r of ord){ if(!byOrder.has(r[cO])) byOrder.set(r[cO],[]); byOrder.get(r[cO]).push(r); }
let desc=0, other=0, ex=[];
for (const [o, rs] of byOrder){ const v = rs.map(r=>Number(r[cT])); const isDesc = v.every((x,i)=>i===0||x<=v[i-1]); if(isDesc) desc++; else { other++; if(ex.length<2) ex.push([o, v.slice(0,15)]); } }
out('orders non-increasing orderToCollect', [desc, other]); out('examples non-monotonic', ex);
let firstEqLines=0, maxEqLines=0; for (const [o, rs] of byOrder){ if(Number(rs[0][cT])===rs.length) firstEqLines++; if(Math.max(...rs.map(r=>Number(r[cT])))===rs.length) maxEqLines++; }
out('first orderToCollect == #lines', firstEqLines); out('max orderToCollect == #lines', maxEqLines);
const d1 = [...byOrder.values()].filter(rs=>rs.length<=3).slice(0,4).map(rs=>rs.map(r=>r.slice(1,6).join('|')));
out('small order examples', d1);

console.log('--- exact duplicate lines in orders');
const seen = new Map(); for (const r of ord){ const k=r.join('|'); seen.set(k,(seen.get(k)||0)+1); }
out('distinct dup groups', [...seen.values()].filter(v=>v>1).length);
out('dup-group size dist', top(cnt([...seen.values()].filter(v=>v>1)),6));
out('units in dup lines (extra copies)', sum(ord.map(r=>0)) || sum([...seen.entries()].filter(([k,v])=>v>1).map(([k,v])=>(v-1)*Number(k.split('|')[cQ]))));

console.log('--- anomalies');
const zero = ord.filter(r=>Number(r[cQ])===0); out('qty==0 rows (sample)', zero.slice(0,3).map(r=>r.slice(1)));
out('qty==0 orders / orders with total 0', [new Set(zero.map(r=>r[cO])).size, [...byOrder].filter(([o,rs])=>sum(rs.map(r=>Number(r[cQ])))===0).length]);
const empSize = ord.filter(r=>r[cS]===''); out('empty size rows', empSize.slice(0,3).map(r=>r.slice(1))); out('empty size refs/orders', [new Set(empSize.map(r=>r[cR])).size, new Set(empSize.map(r=>r[cO])).size]);
const big = [...byOrder].map(([o,rs])=>[o,rs.length,sum(rs.map(r=>Number(r[cQ]))),rs[0][cC].trim()]).sort((a,b)=>b[2]-a[2]).slice(0,5); out('largest orders [order,lines,units,cust]', big);
const upo = [...byOrder.values()].map(rs=>sum(rs.map(r=>Number(r[cQ])))).sort((a,b)=>a-b);
const pct = (p)=>upo[Math.floor(p*(upo.length-1))];
out('units/order p50,p75,p90,p99', [pct(.5),pct(.75),pct(.9),pct(.99)]);
out('orders with 1 line / with 1 unit', [[...byOrder.values()].filter(rs=>rs.length===1).length, upo.filter(x=>x===1).length]);

console.log('--- order in >1 wave');
const o2w = new Map(); for (const r of ord) add(o2w,r[cO],r[cW]);
const multi = [...o2w].filter(([o,s])=>s.size>1); out('orders in >1 wave count / dist', [multi.length, [...cnt(multi.map(([o,s])=>s.size))]]);
const wByO = multi.slice(0,2).map(([o,s])=>[o,[...s], byOrder.get(o).length]); out('examples', wByO);
// are split by lines? same ref+size in 2 waves?
let sameLineTwoWaves=0; for (const [o] of multi){ const m=new Map(); for (const r of byOrder.get(o)){ add(m,r[cR]+'|'+r[cS],r[cW]); } if([...m.values()].some(s=>s.size>1)) sameLineTwoWaves++; } out('multi-wave orders w/ same ref+size in >1 wave', sameLineTwoWaves);

console.log('--- reconciliation after size normalisation (order vs wave units per wave|ref|size)');
const kO = new Map(), kW = new Map();
for (const r of ord){ const k=[r[cW],r[cR],normSize(r[cS])].join('|'); kO.set(k,(kO.get(k)||0)+Number(r[cQ])); }
for (const r of pw){ const k=[r[0],r[1],Number(r[2])].join('|'); kW.set(k,(kW.get(k)||0)+1); }
let eq=0, lt=0, gt=0, onlyO=0, onlyW=0, du=0, dw=0;
for (const [k,v] of kO){ if(!kW.has(k)) {onlyO++; du+=v;} else { const w=kW.get(k); if(w===v) eq++; else if(w<v){lt++;} else gt++; } }
for (const [k,v] of kW) if(!kO.has(k)) {onlyW++; dw+=v;}
out('keys eq / wave<order / wave>order', [eq,lt,gt]); out('only in orders (keys, units)', [onlyO, du]); out('only in wave (keys, units)', [onlyW, dw]);
const wavesOrd = new Set(ord.map(r=>r[cW])); const wavesPw = new Set(pw.map(r=>r[0]));
const unitsOrdWaveMissing = sum(ord.filter(r=>!wavesPw.has(r[cW])).map(r=>Number(r[cQ]))); out('units in 77 waves absent from Picking_Wave', unitsOrdWaveMissing);
// restrict to waves in both
let eq2=0, diff2=0, ex2=[];
for (const [k,v] of kO){ const w=k.split('|')[0]; if(!wavesPw.has(w)) continue; if(kW.get(k)===v) eq2++; else { diff2++; if(ex2.length<5) ex2.push([k,v,kW.get(k)||0]); } }
out('within shared waves: keys eq / differ', [eq2,diff2]); out('examples differ [key,orderUnits,waveUnits]', ex2);
const unitsShared = sum(ord.filter(r=>wavesPw.has(r[cW])).map(r=>Number(r[cQ]))); out('units orders(shared waves) vs wave file', [unitsShared, pw.length]);
const dupEffect = (()=>{ // if exact duplicate order rows are collapsed
  const s=new Set(); let u=0; for (const r of ord){ if(!wavesPw.has(r[cW])) continue; const k=r.join('|'); if(s.has(k)) continue; s.add(k); u+=Number(r[cQ]); } return u; })();
out('units if exact-duplicate order lines removed', dupEffect);

console.log('--- Picking_Wave locations');
const locCnt = cnt(pw.map(r=>r[4].trim()));
const locSet = new Set(sl.map(r=>r[0]));
const notIn = [...locCnt].filter(([l])=>!locSet.has(l)); out('picks at locations not in Storage_Location (n locs, picks)', [notIn.length, sum(notIn.map(x=>x[1]))]);
out('those locations', notIn.sort((a,b)=>b[1]-a[1]));
out('AA-99 prefix counts', top(cnt(pw.map(r=>r[4].trim()).filter(l=>/^[A-Z]{2}-\d\d$/.test(l)).map(l=>l.slice(0,2))),10));
const t = (l)=>/^[A-Z]-\d\d-\d\d$/.test(l); out('picks at rack locations vs other', [pw.filter(r=>t(r[4].trim())).length, pw.filter(r=>!t(r[4].trim())).length]);
const top10 = top(locCnt,10); out('top10 locations', top10); out('share of picks top 10 / top 100 locs', [sum(top10.map(x=>x[1]))/pw.length, sum(top(locCnt,100).map(x=>x[1]))/pw.length]);
const aisle = cnt(pw.map(r=>r[4].trim()).filter(t).map(l=>l[0])); out('picks per aisle letter', [...aisle].sort());
// dup position
const pc = cnt(sl.map(r=>r[1])); out('duplicate position', [...pc].filter(([k,v])=>v>1).map(([k])=>[k, sl.filter(r=>r[1]===k).map(r=>r[0])]));
out('z levels', [...cnt(sl.map(r=>r[4]))]);

console.log('--- Which storage policy matches picks? (share of picks where ref+size is stored at the picked location)');
const files = [['Class_Based_Storage.csv',';',2],['Dedicated_Storage.csv',';',2],['Hybrid_Storage.csv',';',2],['Random_Storage.csv',',',1]];
for (const [f,sep,first] of files){
  const rows = parse(read(f), sep).slice(1).filter(r=>r.length>1);
  const m = new Map(); for (const r of rows){ const set=new Set(); for (const c of r.slice(first)){ const [ref,sz]=c.split(';'); set.add(ref+'|'+Number(sz)); } m.set(r[0],set); }
  let hit=0, hitRef=0, tot=0, noLoc=0;
  for (const r of pw){ const l=r[4].trim(); const s=m.get(l); if(!s){noLoc++; continue;} tot++; if(s.has(r[1]+'|'+Number(r[2]))) hit++; if([...s].some(x=>x.startsWith(r[1]+'|'))) hitRef++; }
  out(f, {picksMatched: tot, noLoc, refSizeHit: +(hit/tot).toFixed(4), refHit: +(hitRef/tot).toFixed(4)});
}
console.log('--- Class_Based extra rows & refs');
const cb = parse(read('Class_Based_Storage.csv'), ';').slice(1).filter(r=>r.length>1);
const extra = cb.filter(r=>!locSet.has(r[0])); out('class-based locs not in Storage_Location', extra.slice(0,12).map(r=>r[0]));
const prodRefs = new Set(parse(read('Product.csv'),';').slice(1).map(r=>r[0].trim()));
const cbRefs = cb.flatMap(r=>r.slice(2).map(c=>c.split(';')[0])); const unk = cbRefs.filter(x=>!prodRefs.has(x));
out('class-based cells w/ ref not in Product / share', [unk.length, +(unk.length/cbRefs.length).toFixed(3)]); out('unknown ref samples', [...new Set(unk)].slice(0,8));
const dd = parse(read('Dedicated_Storage.csv'), ';').slice(1).filter(r=>r.length>1);
out('dedicated locs not in Storage_Location', dd.filter(r=>!locSet.has(r[0])).slice(0,12).map(r=>r[0]));
out('dedicated: locations where all 18 cells identical', dd.filter(r=>new Set(r.slice(2)).size===1).length);
out('dedicated: distinct cells per row dist', [...cnt(dd.map(r=>new Set(r.slice(2)).size))].sort((a,b)=>a[0]-b[0]));
// Do the 18 columns look like slots or time periods? ref counts by column
