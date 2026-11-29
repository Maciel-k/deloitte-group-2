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
const out = (k, v) => console.log(k.padEnd(38), typeof v === 'string' ? v : JSON.stringify(v));
const ws = (s) => s !== s.trim();
const sum = (a) => a.reduce((x,y)=>x+y,0);
const mm = (a) => [Math.min(...a), +(sum(a)/a.length).toFixed(3), Math.max(...a)];

// Product
console.log('=== Product');
let [ph, ...prod] = parse(read('Product.csv'), ';').filter(r=>r.length>1||r[0]);
out('header', ph); out('rows', prod.length);
out('cols per row', [...cnt(prod.map(r=>r.length))]);
out('rows with padding whitespace', prod.filter(r=>r.some(ws)).length);
const pRef = prod.map(r=>r[0].trim());
out('distinct Reference', new Set(pRef).size);
out('dup refs', top(cnt(pRef)).filter(x=>x[1]>1));
out('ABCCOD', [...cnt(prod.map(r=>r[1].trim()))]);
out('Sector', [...cnt(prod.map(r=>JSON.stringify(r[2])))]);
out('empty fields', prod.filter(r=>r.some(x=>x.trim()==='')).length);
const sector = new Map(prod.map(r=>[r[0].trim(), r[2].trim()]));
out('ABC x Sector', [...cnt(prod.map(r=>r[1].trim()+'/'+r[2].trim()))]);
const prodSet = new Set(pRef);

// Customer_Order
console.log('=== Customer_Order');
let [oh, ...ord] = parse(read('Customer_Order.csv'), ';');
ord = ord.filter(r=>r.length>1);
out('header', oh); out('rows', ord.length);
out('cols per row', [...cnt(ord.map(r=>r.length))]);
const [cC,cO,cT,cR,cS,cQ,cD,cW,cOp] = [0,1,2,3,4,5,6,7,8];
for (let i=0;i<oh.length;i++) out('empty/ws '+oh[i], {empty: ord.filter(r=>r[i].trim()==='').length, padded: ord.filter(r=>ws(r[i])).length});
out('distinct customers', new Set(ord.map(r=>r[cC].trim())).size);
out('distinct orderNumber', new Set(ord.map(r=>r[cO])).size);
out('distinct (cust,order)', new Set(ord.map(r=>r[cC].trim()+'|'+r[cO])).size);
const ordCust = new Map(); for (const r of ord){ if(!ordCust.has(r[cO])) ordCust.set(r[cO], new Set()); ordCust.get(r[cO]).add(r[cC].trim()); }
out('orderNumbers w/ >1 customer', [...ordCust.values()].filter(s=>s.size>1).length);
out('distinct waveNumber', new Set(ord.map(r=>r[cW])).size);
out('distinct operator', [...cnt(ord.map(r=>r[cOp]))]);
out('qty non-integer / <=0', {nonInt: ord.filter(r=>!/^\d+$/.test(r[cQ])).length, zeroOrNeg: ord.filter(r=>Number(r[cQ])<=0).length});
const q = ord.map(r=>Number(r[cQ])).filter(Number.isFinite);
out('qty sum/min/max', [sum(q), Math.min(...q), Math.max(...q)]);
out('qty distribution top', top(cnt(q),8));
out('size top values', top(cnt(ord.map(r=>r[cS])),12));
out('size non-numeric', ord.filter(r=>!/^\d+(\.\d+)?$/.test(r[cS])).length);
out('orderToCollect top', top(cnt(ord.map(r=>r[cT])),8));
const dre = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/;
const bad = ord.filter(r=>!dre.test(r[cD]));
out('dates not dd/mm/yyyy hh:mm', bad.length); out('bad date sample', bad.slice(0,3).map(r=>r[cD]));
const dts = ord.filter(r=>dre.test(r[cD])).map(r=>{const m=r[cD].match(dre);return new Date(Date.UTC(+m[3],+m[2]-1,+m[1],+m[4],+m[5]));});
let dmin = dts[0], dmax = dts[0]; for (const d of dts){ if(d<dmin) dmin=d; if(d>dmax) dmax=d; }
out('date range', [dmin.toISOString(), dmax.toISOString()]);
out('distinct days', new Set(dts.map(d=>d.toISOString().slice(0,10))).size);
out('rows by month', [...cnt(dts.map(d=>d.toISOString().slice(0,7)))].sort());
out('first-field>12 / second-field>12', [ord.some(r=>+r[cD].slice(0,2)>12), ord.some(r=>+r[cD].slice(3,5)>12)]);
out('exact duplicate rows', ord.length - new Set(ord.map(r=>r.join('|'))).size);
out('dup (order,orderToCollect)', ord.length - new Set(ord.map(r=>[r[cO],r[cT]].join('|'))).size);
out('dup (order,ref,size)', ord.length - new Set(ord.map(r=>[r[cO],r[cR].trim(),r[cS]].join('|'))).size);
const o2w = new Map(), o2d = new Map(), w2o = new Map(), lines = new Map();
const add = (m,k,v)=>{ if(!m.has(k)) m.set(k,new Set()); m.get(k).add(v); };
for (const r of ord){ add(o2w,r[cO],r[cW]); add(o2d,r[cO],r[cD]); add(w2o,r[cW],r[cO]); lines.set(r[cO],(lines.get(r[cO])||0)+1);}
out('orders in >1 wave', [...o2w.values()].filter(s=>s.size>1).length);
out('orders with >1 creationDate', [...o2d.values()].filter(s=>s.size>1).length);
out('orders per wave min/avg/max', mm([...w2o.values()].map(s=>s.size)));
out('lines per order min/avg/max', mm([...lines.values()]));
const refsO = ord.map(r=>r[cR].trim());
out('ref padded rows', ord.filter(r=>ws(r[cR])).length);
const refOSet = new Set(refsO);
out('distinct refs in orders', refOSet.size);
const missingRefs = [...refOSet].filter(x=>!prodSet.has(x));
out('order refs not in Product', [missingRefs.length, missingRefs.slice(0,10)]);
out('order lines w/ ref not in Product', refsO.filter(x=>!prodSet.has(x)).length);
out('Product refs never ordered', [...prodSet].filter(x=>!refOSet.has(x)).length);
const secQ = new Map(); for (const r of ord){ const s = sector.get(r[cR].trim()) ?? '(no product)'; secQ.set(s,(secQ.get(s)||0)+Number(r[cQ])); }
out('units by sector', [...secQ]);
const oSec = new Map(); for (const r of ord){ add(oSec, r[cO], sector.get(r[cR].trim()) ?? null); }
out('orders >1 sector (null counted)', [...oSec.values()].filter(s=>s.size>1).length);
out('orders >1 non-null sector', [...oSec.values()].filter(s=>[...s].filter(x=>x!==null).length>1).length);
const upo = new Map(); for (const r of ord) upo.set(r[cO],(upo.get(r[cO])||0)+Number(r[cQ]));
out('units per order min/avg/max', mm([...upo.values()]));
out('wave number range', [Math.min(...[...w2o.keys()].map(Number)), Math.max(...[...w2o.keys()].map(Number))]);
const w2d = new Map(); for (const r of ord) add(w2d, r[cW], r[cD].slice(0,10));
out('waves spanning >1 day', [...w2d.values()].filter(s=>s.size>1).length);
const w2dt = new Map(); for (const r of ord) add(w2dt, r[cW], r[cD]);
out('waves with >1 creationDate value', [...w2dt.values()].filter(s=>s.size>1).length);

// Picking_Wave
console.log('=== Picking_Wave');
let [wh, ...pw] = parse(read('Picking_Wave.csv'), ';'); pw = pw.filter(r=>r.length>1);
out('header', wh); out('rows', pw.length);
out('cols per row', [...cnt(pw.map(r=>r.length))]);
for (let i=0;i<wh.length;i++) out('empty/ws '+wh[i], {empty: pw.filter(r=>r[i].trim()==='').length, padded: pw.filter(r=>ws(r[i])).length});
const pwWaves = new Set(pw.map(r=>r[0]));
out('distinct waves', pwWaves.size);
out('qty values', [...cnt(pw.map(r=>r[3]))].sort());
out('qty sum', sum(pw.map(r=>Number(r[3]))));
out('exact duplicate rows', pw.length - new Set(pw.map(r=>r.join('|'))).size);
out('distinct locations', new Set(pw.map(r=>r[4].trim())).size);
out('location formats', top(cnt(pw.map(r=>r[4].trim().replace(/[A-Z]/g,'A').replace(/\d/g,'9'))),8));
out('operators', [...cnt(pw.map(r=>r[5]))]);
out('refs not in Product', [...new Set(pw.map(r=>r[1].trim()))].filter(x=>!prodSet.has(x)).length);
out('waves only-in-Wave / only-in-Orders', [[...pwWaves].filter(x=>!w2o.has(x)).length, [...w2o.keys()].filter(x=>!pwWaves.has(x)).length]);
const kO = new Map(), kW = new Map();
for (const r of ord){ const k=[r[cW],r[cR].trim(),Number(r[cS])].join('|'); kO.set(k,(kO.get(k)||0)+Number(r[cQ])); }
for (const r of pw){ const k=[r[0],r[1].trim(),Number(r[2])].join('|'); kW.set(k,(kW.get(k)||0)+Number(r[3])); }
let eq=0, diff=0, onlyO=0, onlyW=0; const ex=[];
for (const [k,v] of kO){ if(!kW.has(k)) onlyO++; else if(kW.get(k)===v) eq++; else { diff++; if(ex.length<3) ex.push([k,v,kW.get(k)]);} }
for (const k of kW.keys()) if(!kO.has(k)) onlyW++;
out('wave|ref|size: equal/diff/onlyOrd/onlyWave', [eq,diff,onlyO,onlyW]); out('diff examples', ex);
out('total units orders vs wave', [sum(ord.map(r=>Number(r[cQ]))), sum(pw.map(r=>Number(r[3])))]);
const wlocs = new Set(pw.map(r=>r[4].trim()));
// wave operator vs order operator
const wOp = new Map(), oOp = new Map(); for (const r of pw) add(wOp,r[0],r[5]); for (const r of ord) add(oOp,r[cW],r[cOp]);
out('waves w/ >1 operator (wave file/order file)', [[...wOp.values()].filter(s=>s.size>1).length,[...oOp.values()].filter(s=>s.size>1).length]);
// refs picked from how many locations
const refLocs = new Map(); for (const r of pw) add(refLocs, r[1].trim(), r[4].trim());
out('picked refs / avg distinct locs per ref', [refLocs.size, mm([...refLocs.values()].map(s=>s.size))]);

// Storage_Location
console.log('=== Storage_Location');
let [sh, ...sl] = parse(read('Storage_Location.csv'), ','); sl = sl.filter(r=>r.length>1);
out('header', sh); out('rows', sl.length); out('cols', [...cnt(sl.map(r=>r.length))]);
out('distinct location', new Set(sl.map(r=>r[0])).size);
out('ws padded', sl.filter(r=>r.some(ws)).length);
out('position != x, y, z', sl.filter(r=>r[1]!==`${r[2]}, ${r[3]}, ${r[4]}`).length);
out('x,y,z distinct', [new Set(sl.map(r=>r[2])).size,new Set(sl.map(r=>r[3])).size,new Set(sl.map(r=>r[4])).size]);
out('dup positions', sl.length - new Set(sl.map(r=>r[1])).size);
out('location formats', top(cnt(sl.map(r=>r[0].replace(/[A-Z]/g,'A').replace(/\d/g,'9'))),6));
out('aisle letters', [...cnt(sl.map(r=>r[0][0]))]);
const locSet = new Set(sl.map(r=>r[0]));
const missL = [...wlocs].filter(x=>!locSet.has(x));
out('wave locations not in Storage_Location', [missL.length, missL.slice(0,10)]);
out('storage locations never picked', [...locSet].filter(x=>!wlocs.has(x)).length);

// Storage policy files
for (const [f, sep] of [['Class_Based_Storage.csv',';'],['Dedicated_Storage.csv',';'],['Hybrid_Storage.csv',';'],['Random_Storage.csv',',']]) {
  console.log('=== '+f);
  let [h, ...rows] = parse(read(f), sep); rows = rows.filter(r=>r.length>1);
  const first = f==='Random_Storage.csv'?1:2;
  out('header', h.slice(0,4).concat(['...',h[h.length-1]])); out('rows', rows.length);
  out('cols per row', [...cnt(rows.map(r=>r.length))]);
  const fl = new Set(rows.map(r=>r[0]));
  out('distinct locations', fl.size);
  out('locations not in Storage_Location', [...fl].filter(x=>!locSet.has(x)).length);
  out('Storage_Location not in file', [...locSet].filter(x=>!fl.has(x)).length);
  if (first===2) out('class col', [...cnt(rows.map(r=>r[1]))]);
  const cells = rows.flatMap(r=>r.slice(first));
  out('cells total/empty', [cells.length, cells.filter(c=>c.trim()==='').length]);
  const ne = cells.filter(c=>c.trim()!=='');
  out('cell ; count formats', [...cnt(ne.map(c=>c.split(';').length-1))]);
  const parsed = ne.map(c=>c.split(';'));
  const refs = new Set(parsed.map(p=>p[0].trim()));
  out('distinct refs', refs.size);
  out('refs not in Product', [...refs].filter(x=>!prodSet.has(x)).length);
  out('size numeric', parsed.every(p=>p.length===2 && /^\d+(\.\d+)?$/.test(p[1])));
  out('size top', top(cnt(parsed.map(p=>p[1])),6));
  out('Product refs absent from file', [...prodSet].filter(x=>!refs.has(x)).length);
  out('avg distinct refs per location', +(sum(rows.map(r=>new Set(r.slice(first).map(c=>c.split(';')[0])).size))/rows.length).toFixed(2));
  out('ws padded cells', cells.filter(ws).length);
  const classRefs = new Map(); // ref -> class (first-col) for class files
  if (first===2) { for (const r of rows) for (const c of r.slice(2)) add(classRefs, c.split(';')[0], r[1]); out('refs in >1 class', [...classRefs.values()].filter(s=>s.size>1).length); }
}
// Support points
console.log('=== Support_Points_Navigation');
const sp = read('Support_Points_Navigation.csv');
const parts = sp.split(/\r\n|\r|\n/);
out('physical lines (split on CR/LF)', parts.length);
const cells2 = sp.split(/\r|\n/).join(';').split(';').filter(Boolean);
out('first', cells2.slice(0,4)); out('last', cells2.slice(-3));
const pts = sp.split(/\r|\n/).filter(Boolean);
out('records', pts.length);
