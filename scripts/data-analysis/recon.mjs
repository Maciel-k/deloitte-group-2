import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^﻿/, '');
const parse = (t,sep)=>t.split(/\r?\n/).filter(Boolean).map(l=>l.split(sep));
const cnt = (arr) => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x)||0)+1); return m; };
const top = (m, n=10) => [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n);
const out = (k, v) => console.log(k.padEnd(44), typeof v === 'string' ? v : JSON.stringify(v));
const sum = (a) => a.reduce((x,y)=>x+y,0);
const ns = (s) => { if (s==='') return 'NA'; const n = Number(s); return n >= 30 && n<=320 && !(n>=1&&n<=16) ? n/10 : (n>20&&n<=320? n/10: n); };
const ord = parse(read('Customer_Order.csv'), ';').slice(1);
const pw = parse(read('Picking_Wave.csv'), ';').slice(1);
const [cC,cO,cT,cR,cS,cQ,cD,cW,cOp] = [0,1,2,3,4,5,6,7,8];
out('size raw values >=20 min/max in orders', [Math.min(...ord.map(r=>Number(r[cS])).filter(x=>x>=20)), Math.max(...ord.map(r=>Number(r[cS])))]);
out('size in (16,20) any?', [ord.filter(r=>Number(r[cS])>16&&Number(r[cS])<=20).length, pw.filter(r=>Number(r[2])>16&&Number(r[2])<=20).length]);
const run = (label, rows) => {
  const kO = new Map(), kW = new Map();
  for (const r of rows){ const k=[r[cW],r[cR],ns(r[cS])].join('|'); kO.set(k,(kO.get(k)||0)+Number(r[cQ])); }
  for (const r of pw){ const k=[r[0],r[1],ns(r[2])].join('|'); kW.set(k,(kW.get(k)||0)+1); }
  const waves = new Set(pw.map(r=>r[0]));
  let eq=0, lt=0, gt=0, onlyW=0, onlyO=0, uo=0, uw=0;
  for (const [k,v] of kO){ if(!waves.has(k.split('|')[0])) continue; const w=kW.get(k)||0; if(w===v) eq++; else if(w<v){lt++; uo+=v-w;} else {gt++; uw+=w-v;} }
  for (const k of kW.keys()) if(!kO.has(k)) onlyW++;
  out(label, {eq, waveLessThanOrder:lt, unitsMissingInWave:uo, waveMoreThanOrder:gt, unitsExtraInWave:uw, onlyWaveKeys:onlyW});
};
run('raw order lines', ord);
const seen = new Set(); const dedup = ord.filter(r=>{const k=r.join('|'); if(seen.has(k)) return false; seen.add(k); return true;});
run('exact-duplicate order lines removed', dedup);
const shared = new Set(pw.map(r=>r[0]));
out('units shared waves raw / dedup / wave file', [sum(ord.filter(r=>shared.has(r[cW])).map(r=>Number(r[cQ]))), sum(dedup.filter(r=>shared.has(r[cW])).map(r=>Number(r[cQ]))), pw.length]);
// duplicates example
const g = new Map(); for (const r of ord){ const k=r.join('|'); g.set(k,(g.get(k)||0)+1); }
const ex5 = [...g].filter(([k,v])=>v===5).slice(0,3).map(([k])=>k); out('example 5x duplicated lines', ex5);
const dupOrders = new Set([...g].filter(([k,v])=>v>1).map(([k])=>k.split(';')[0]));
const dupOrd = new Set(ord.filter(r=>g.get(r.join('|'))>1).map(r=>r[cO])); out('orders containing dup lines', dupOrd.size);
const dupCust = cnt(ord.filter(r=>g.get(r.join('|'))>1).map(r=>r[cC].trim())); out('top customers in dup lines', top(dupCust,5));
// Are dup lines in multi-wave orders? (same line across waves is not an exact duplicate since wave differs) -> check exact dup includes wave: yes row-level
// orders missing from picking by wave range
const wavesOnlyOrd = [...new Set(ord.map(r=>r[cW]))].filter(w=>!shared.has(w)).map(Number).sort((a,b)=>a-b); out('77 waves absent from Picking_Wave (min,max,sample)', [wavesOnlyOrd.length, wavesOnlyOrd[0], wavesOnlyOrd.at(-1), wavesOnlyOrd.slice(0,12)]);
// monthly stats for KPI preview
const mon = (d)=>d.slice(6,10)+'-'+d.slice(3,5);
const byM = new Map(); for (const r of dedup){ const m=mon(r[cD]); if(!byM.has(m)) byM.set(m,{o:new Set(),u:0,w:new Set()}); const x=byM.get(m); x.o.add(r[cO]); x.u+=Number(r[cQ]); x.w.add(r[cW]); }
out('by month (dedup): orders, units, waves, units/order', [...byM].sort().map(([m,x])=>[m,x.o.size,x.u,x.w.size,+(x.u/x.o.size).toFixed(2)]));
// KPI 3 preview
const w2o = new Map(); for (const r of ord){ if(!w2o.has(r[cW])) w2o.set(r[cW],new Set()); w2o.get(r[cW]).add(r[cO]); }
out('KPI03 distinct orders per wave (avg)', sum([...w2o.values()].map(s=>s.size))/w2o.size);
out('KPI03 naive rows per wave (avg) (WRONG way)', ord.length/w2o.size);
const o2u = new Map(); for (const r of ord) o2u.set(r[cO], (o2u.get(r[cO])||0)+Number(r[cQ]));
out('KPI02 raw units/order', sum([...o2u.values()])/o2u.size);
const o2ud = new Map(); for (const r of dedup) o2ud.set(r[cO], (o2ud.get(r[cO])||0)+Number(r[cQ])); out('KPI02 dedup units/order', sum([...o2ud.values()])/o2ud.size);
// ABC preview by units (raw)
const pu = new Map(); for (const r of ord) pu.set(r[cR],(pu.get(r[cR])||0)+Number(r[cQ]));
const prod = parse(read('Product.csv'),';').slice(1).map(r=>[r[0].trim(), r[1].trim()]);
const sorted = [...pu].sort((a,b)=>b[1]-a[1]); const tot = sum(sorted.map(x=>x[1])); let acc=0; const cls={A:0,B:0,C:0}; const cmp={AA:0};
const given = new Map(prod); const agree = {same:0,diff:0}; const conf = new Map();
sorted.forEach(([ref,u])=>{ acc+=u; const c = (acc-u)/tot < 0.8 ? 'A' : (acc-u)/tot < 0.95 ? 'B' : 'C'; cls[c]++; const g2 = given.get(ref); conf.set(c+'<-'+g2,(conf.get(c+'<-'+g2)||0)+1); });
out('ABC 80/95 on units: # products per class', cls); out('computed vs given ABCCOD', [...conf].sort());
const share=(n)=>+(sum(sorted.slice(0,n).map(x=>x[1]))/tot).toFixed(3); out('cum share top 44 / 114 products', [share(44), share(114)]);
out('given ABC: share of units by class', (()=>{const m={}; for(const [ref,u] of pu){const c=given.get(ref); m[c]=(m[c]||0)+u;} for(const k in m) m[k]=+(m[k]/tot).toFixed(3); return m;})());
out('ties at boundaries (units top 40..50)', sorted.slice(40,50).map(x=>x[1]));
