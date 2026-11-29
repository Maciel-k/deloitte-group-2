// Indicadores de localização (#11): dispersão por referência (AC37, T36), % de localizações nunca
// picadas nos níveis 1–2 (AC38, T37) e % de ondas com mais de um corredor (AC39, T38).
// Seam: API HTTP sobre um PostgreSQL real. Valores esperados calculados à mão antes da implementação.
// Sem POSTGRES_* a API é ignorada.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { runEtl } from '../../etl/src/etl.mjs';
import { FILES } from '../../etl/src/files.mjs';
import { createApp } from '../dist/app.js';

const enabled = Boolean(process.env.POSTGRES_USER && process.env.POSTGRES_PASSWORD && process.env.POSTGRES_DB);
const ORIGIN = 'http://localhost:3000';
const SCHEMAS = { main: 'kpi1011_main', empty: 'kpi1011_empty', big: 'kpi1011_big' };

const dbConfig = {
  host: process.env.POSTGRES_HOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
};

const header = {
  'Customer_Order.csv': 'codCustomer;orderNumber;orderToCollect;Reference;Size (US);quantity (units);creationDate;waveNumber;operator',
  'Picking_Wave.csv': 'waveNumber;reference;Size (US);quantityToPick (units);locations;operator',
  'Product.csv': 'Reference;ABCCOD;Sector',
  'Storage_Location.csv': 'originalLocation,position,x,y,z',
  'Support_Points_Navigation.csv': 'points_specified;labels',
};

function makeDir({ orders, picks, layout }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kpi1011-'));
  const content = { 'Customer_Order.csv': orders, 'Picking_Wave.csv': picks, 'Storage_Location.csv': layout };
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...(content[f.file] ?? [])].join('\r\n') + '\r\n');
  }
  return dir;
}

const order = (n, ref, wave, date) => `C1;${n};1;${ref};9;1;${date};${wave};Operator_1`;
const pick = (wave, ref, loc) => `${wave};${ref};9.0;1;${loc}     ;Operator_1`;
const loc = (name, z) => `${name},"1, 0, ${z}",1,0,${z}`;

// Layout: 9 localizações. Níveis 1–2: A-01-01, A-01-02, B-01-01, B-01-02, B-02-01, C-01-01 (6).
// Níveis 3–4: A-01-03 (z3), B-02-02 (z4), D-01-03 (z3). RC-01 não existe no layout (balde fora do layout).
const LAYOUT = [
  loc('A-01-01', 1),
  loc('A-01-02', 2),
  loc('A-01-03', 3),
  loc('B-01-01', 1),
  loc('B-01-02', 2),
  loc('B-02-01', 1),
  loc('B-02-02', 4),
  loc('C-01-01', 1),
  loc('D-01-03', 3),
];

// Encomendas (a data de criação decide o período; cada onda tem um só dia):
//  onda 1 (05/01): pedido 1 P001, pedido 2 P002 | onda 2 (05/01): pedido 3 P001
//  onda 3 (06/01): pedido 4 P003               | onda 4 (06/01): pedido 5 P004
//  onda 5 (07/01): pedido 6 P002
const ORDERS = [
  order(1, 'P001', 1, '05/01/2023 08:00'),
  order(2, 'P002', 1, '05/01/2023 08:00'),
  order(3, 'P001', 2, '05/01/2023 09:00'),
  order(4, 'P003', 3, '06/01/2023 08:00'),
  order(5, 'P004', 4, '06/01/2023 09:00'),
  order(6, 'P002', 5, '07/01/2023 08:00'),
];

// Picks (cada linha é um pick):
//  onda 1: P001 A-01-01 ×2, P002 B-01-01, P001 RC-01 (fora do layout)   → corredores A e B (2)
//  onda 2: P001 A-01-02, P001 A-01-01                                  → corredor A (1)
//  onda 3: P003 B-01-02 ×2                                             → corredor B (1)
//  onda 4: P004 RC-01 (só fora do layout)                              → sem picks no layout
//  onda 5: P002 A-01-03 (z3), P002 B-02-02 (z4)                        → corredores A e B (2)
const PICKS = [
  pick(1, 'P001', 'A-01-01'),
  pick(1, 'P001', 'A-01-01'),
  pick(1, 'P002', 'B-01-01'),
  pick(1, 'P001', 'RC-01'),
  pick(2, 'P001', 'A-01-02'),
  pick(2, 'P001', 'A-01-01'),
  pick(3, 'P003', 'B-01-02'),
  pick(3, 'P003', 'B-01-02'),
  pick(4, 'P004', 'RC-01'),
  pick(5, 'P002', 'A-01-03'),
  pick(5, 'P002', 'B-02-02'),
];
// Dispersão (só layout): P001 → localizações {A-01-01, A-01-02} = 2, corredores {A} = 1;
//   P002 → {B-01-01, A-01-03, B-02-02} = 3, corredores {A, B} = 2; P003 → {B-01-02} = 1, {B} = 1.
//   P004 só tem picks fora do layout: não aparece. Medianas: localizações 2, corredores 1.
// Ondas: com picks no layout = 1, 2, 3, 5 (4 ondas); mais de um corredor = 1 e 5 → 2 de 4 = 50 %.
// Nunca picadas (níveis 1–2): picadas A-01-01, A-01-02, B-01-01, B-01-02 → faltam B-02-01 e C-01-01 → 2 de 6.
//   (A-01-03, B-02-02 e D-01-03 são dos níveis 3–4 e ficam fora do denominador.)

// Conjunto grande: 30 ondas com picks no layout (frase deixa de ser neutra, ADR 0007); 15 com dois corredores.
const BIG_ORDERS = Array.from({ length: 30 }, (_, i) => order(i + 1, 'P001', i + 1, '10/03/2023 08:00'));
const BIG_PICKS = Array.from({ length: 30 }, (_, i) => i + 1).flatMap((w) =>
  w <= 15 ? [pick(w, 'P001', 'A-01-01'), pick(w, 'P001', 'B-01-01')] : [pick(w, 'P001', 'A-01-01')],
);

let main;
let empty;
let big;

async function load(schema, data) {
  const client = new pg.Client(dbConfig);
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await runEtl(client, { dataDir: makeDir(data), schema });
  } finally {
    await client.end();
  }
}

async function start(schema) {
  const app = await createApp({ db: dbConfig, schema, frontendOrigin: ORIGIN, quiet: true });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  return { app, url: url.replace('[::1]', 'localhost') };
}

before(async () => {
  if (!enabled) return;
  await load(SCHEMAS.main, { orders: ORDERS, picks: PICKS, layout: LAYOUT });
  await load(SCHEMAS.empty, { orders: ORDERS, picks: [], layout: LAYOUT });
  await load(SCHEMAS.big, { orders: BIG_ORDERS, picks: BIG_PICKS, layout: LAYOUT });
  main = await start(SCHEMAS.main);
  empty = await start(SCHEMAS.empty);
  big = await start(SCHEMAS.big);
});

after(async () => {
  for (const s of [main, empty, big]) if (s) await s.app.close();
  if (!enabled) return;
  const c = new pg.Client(dbConfig);
  await c.connect();
  for (const s of Object.values(SCHEMAS)) await c.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  await c.end();
});

const get = async (url, endpoint, qs = '') => {
  const res = await fetch(`${url}/kpis/${endpoint}${qs}`);
  return { res, body: await res.json() };
};
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const ref = (body, r) => body.details.references.find((x) => x.reference === r);

// ---------- Dispersão por referência (AC37, T36) ----------

test('AC37/T36: por referência, localizações e corredores distintos nos picks do layout', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'reference-dispersion');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.deepEqual(
    body.details.references.map((r) => [r.reference, r.locations, r.aisles]),
    [
      ['P002', 3, 2],
      ['P001', 2, 1],
      ['P003', 1, 1],
    ],
  );
});

test('AC37/T36: a referência só com picks fora do layout não aparece e o balde é contado à parte', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'reference-dispersion');
  assert.equal(ref(body, 'P004'), undefined);
  assert.equal(body.details.outsideLayoutPicks, 2);
  assert.equal(body.details.layoutPicks, 9);
});

test('AC37/T36: mediana entre referências (localizações e corredores)', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'reference-dispersion');
  assert.equal(body.value, 2);
  assert.equal(body.details.medianLocations, 2);
  assert.equal(body.details.medianAisles, 1);
  assert.match(body.unit, /localizações/);
});

test('AC37/T36: o rótulo diz que o balde fora do layout fica de fora', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'reference-dispersion');
  assert.match(body.limitation, /fora do layout/i);
  assert.match(body.context, /fora do layout/i);
});

test('AC37/AC11: filtro de produto segue a semântica de linhas e a regra vem do servidor', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'reference-dispersion', '?product=P002');
  assert.equal(body.rule.code, 'linhas');
  assert.match(body.rule.label, /P002/);
  assert.deepEqual(
    body.details.references.map((r) => [r.reference, r.locations, r.aisles]),
    [['P002', 3, 2]],
  );
  assert.equal(body.value, 3);
});

test('AC8: o período filtra pela data de criação do pedido (ondas do dia)', { skip: !enabled }, async () => {
  // 06/01: ondas 3 e 4. Só P003 tem picks no layout.
  const { body } = await get(main.url, 'reference-dispersion', '?from=2023-01-06&to=2023-01-06');
  assert.deepEqual(
    body.details.references.map((r) => [r.reference, r.locations]),
    [['P003', 1]],
  );
  assert.equal(body.details.outsideLayoutPicks, 1);
});

test('AC8: a classe ABC parte as referências (cada referência está numa só classe)', { skip: !enabled }, async () => {
  let refs = 0;
  for (const c of ['A', 'B', 'C']) {
    const { res, body } = await get(main.url, 'reference-dispersion', `?abcClass=${c}`);
    assert.equal(res.status, 200);
    refs += body.details.references.length;
  }
  assert.equal(refs, 3);
});

test('AC15: comparação com o período anterior (rácio, sem normalizar)', { skip: !enabled }, async () => {
  // Atual 07/01 (onda 5): P002 com 2 localizações (A-01-03, B-02-02) → mediana 2. Anterior 06/01: P003 com 1 → mediana 1. +100 %.
  const { body } = await get(main.url, 'reference-dispersion', '?from=2023-01-07&to=2023-01-07');
  assert.equal(body.value, 2);
  assert.equal(body.comparison.available, true);
  assert.equal(body.comparison.previous, 1);
  close(body.comparison.changePct, 100);
  assert.equal(body.comparison.normalized, false);
});

test('AC12: sem picks para o filtro, estado vazio e valor nulo', { skip: !enabled }, async () => {
  const { res, body } = await get(empty.url, 'reference-dispersion');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.deepEqual(body.details.references, []);
  assert.match(body.sentence, /sem dados/i);
});

// ---------- % de localizações nunca picadas, níveis 1–2 (AC38, T37) ----------

test('AC38/T37: só os níveis 1–2 do layout entram no denominador', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'never-picked');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.equal(body.details.locations, 6);
  assert.equal(body.details.neverPicked, 2);
  close(body.value, (100 * 2) / 6);
});

test('AC38/T37: o rótulo indica os níveis usados e que o balde fora do layout fica de fora', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'never-picked');
  assert.deepEqual(body.details.levels, [1, 2]);
  assert.match(body.unit, /níveis 1–2/);
  assert.match(body.limitation, /níveis 1–2/);
  assert.match(body.limitation, /fora do layout/i);
});

test('AC38/T37: picks nos níveis 3–4 não contam para as localizações picadas', { skip: !enabled }, async () => {
  // Filtro P002: os seus picks estão em B-01-01 (z1), A-01-03 (z3) e B-02-02 (z4). Só 1 de 6 picada → 5 nunca picadas.
  const { body } = await get(main.url, 'never-picked', '?product=P002');
  assert.equal(body.rule.code, 'linhas');
  assert.equal(body.details.neverPicked, 5);
  close(body.value, (100 * 5) / 6);
});

test('AC38/AC8: o período restringe os picks considerados (data de criação do pedido)', { skip: !enabled }, async () => {
  // 06/01: onda 3 pica B-01-02 → 1 picada de 6 → 5 nunca picadas.
  const { body } = await get(main.url, 'never-picked', '?from=2023-01-06&to=2023-01-06');
  assert.equal(body.details.neverPicked, 5);
  close(body.value, (100 * 5) / 6);
});

test('AC15: comparação da % de nunca picadas com o período anterior', { skip: !enabled }, async () => {
  // Atual 07/01: nenhuma localização de nível 1–2 picada → 100 %. Anterior 06/01: 5/6 = 83,33 %.
  const { body } = await get(main.url, 'never-picked', '?from=2023-01-07&to=2023-01-07');
  close(body.value, 100);
  assert.equal(body.comparison.available, true);
  close(body.comparison.previous, (100 * 5) / 6);
  close(body.comparison.changePct, 20);
});

test('AC12: sem picks para o filtro, estado vazio e valor nulo (não 100 %)', { skip: !enabled }, async () => {
  const { body } = await get(empty.url, 'never-picked');
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
});

// ---------- % de ondas com mais de um corredor (AC39, T38) ----------

test('AC39/T38: calcula-se por onda, só com picks do layout', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'multi-aisle-waves');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  // A onda 4 só tem picks fora do layout: não conta como onda. Ondas 1 e 5 têm dois corredores.
  assert.equal(body.details.waves, 4);
  assert.equal(body.details.multiAisleWaves, 2);
  close(body.value, 50);
});

test('#13: distribuição das ondas por n.º de corredores, mesma base da %, sem o balde fora do layout', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'multi-aisle-waves');
  const d = body.details.distribution;
  assert.deepEqual(d.map((b) => [b.label, b.count]), [['1', 2], ['2', 2], ['3', 0], ['4 ou mais', 0]]);
  // A onda 4 (só fora do layout) não entra; as faixas somam as ondas do cálculo da %.
  assert.equal(d.reduce((s, b) => s + b.count, 0), body.details.waves);
  close(d[1].sharePct, 50);
  // O filtro de produto aplica-se à distribuição (ondas 1 e 5, ambas com dois corredores).
  const p = await get(main.url, 'multi-aisle-waves', '?product=P002');
  assert.deepEqual(p.body.details.distribution.map((b) => b.count), [0, 2, 0, 0]);
  // Sem ondas: faixas a zero.
  const e = await get(empty.url, 'multi-aisle-waves');
  assert.deepEqual(e.body.details.distribution.map((b) => b.count), [0, 0, 0, 0]);
});

test('AC39/T38: o rótulo diz que o balde fora do layout fica de fora e que não é por pedido', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'multi-aisle-waves');
  assert.match(body.limitation, /fora do layout/i);
  assert.match(body.limitation, /por onda/i);
  assert.equal(body.details.outsideLayoutPicks, 2);
});

test('AC39/AC10: filtro de produto segue "ondas que contêm", com todos os picks dessas ondas', { skip: !enabled }, async () => {
  // P002 está nas ondas 1 e 5; ambas têm dois corredores contando todos os picks da onda (incl. P001 na 1).
  const { body } = await get(main.url, 'multi-aisle-waves', '?product=P002');
  assert.equal(body.rule.code, 'ondas_que_contem');
  assert.match(body.rule.label, /P002/);
  assert.equal(body.details.waves, 2);
  close(body.value, 100);
});

test('AC39/AC8: o período filtra pela data de criação do pedido', { skip: !enabled }, async () => {
  // 05/01: ondas 1 e 2 → 1 de 2.
  const { body } = await get(main.url, 'multi-aisle-waves', '?from=2023-01-05&to=2023-01-05');
  assert.equal(body.details.waves, 2);
  close(body.value, 50);
  // 06/01: onda 3 (um corredor) e onda 4 (sem picks no layout).
  const six = await get(main.url, 'multi-aisle-waves', '?from=2023-01-06&to=2023-01-06');
  assert.equal(six.body.details.waves, 1);
  close(six.body.value, 0);
});

test('AC15: comparação com o período anterior; anterior a 0 não tem variação percentual', { skip: !enabled }, async () => {
  // Atual 07/01: onda 5 (dois corredores) → 100 %. Anterior 06/01: onda 3 → 0 %.
  const { body } = await get(main.url, 'multi-aisle-waves', '?from=2023-01-07&to=2023-01-07');
  close(body.value, 100);
  assert.equal(body.comparison.available, true);
  assert.equal(body.comparison.previous, 0);
  assert.equal(body.comparison.changePct, null);
});

test('AC12: sem ondas com picks no layout, estado vazio', { skip: !enabled }, async () => {
  const { body } = await get(empty.url, 'multi-aisle-waves');
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.match(body.sentence, /sem dados/i);
});

test('ADR 0007: a frase é neutra com menos de 30 ondas e deixa de o ser com 30', { skip: !enabled }, async () => {
  const small = await get(main.url, 'multi-aisle-waves');
  assert.match(small.body.sentence, /menos de 30/);
  const large = await get(big.url, 'multi-aisle-waves');
  assert.equal(large.body.details.waves, 30);
  close(large.body.value, 50);
  assert.doesNotMatch(large.body.sentence, /menos de 30/);
  assert.match(large.body.sentence, /50 %/);
});

test('AC8: valida os filtros (400 com intervalo invertido)', { skip: !enabled }, async () => {
  for (const ep of ['reference-dispersion', 'never-picked', 'multi-aisle-waves']) {
    const { res } = await get(main.url, ep, '?from=2023-02-01&to=2023-01-01');
    assert.equal(res.status, 400, ep);
  }
});
