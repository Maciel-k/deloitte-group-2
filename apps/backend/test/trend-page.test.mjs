// Subpágina Tendência e qualidade (#15): série mensal com meses parciais, drill-down, normalização por dia com
// atividade (AC42, T12), comparação (AC15) e reconciliação (AC17, T17). Seam: API HTTP sobre um PostgreSQL real.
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
const SCHEMAS = { main: 'trend_main', empty: 'trend_empty' };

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

function makeDir({ orders, picks }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'trend-'));
  const content = { 'Customer_Order.csv': orders, 'Picking_Wave.csv': picks, 'Storage_Location.csv': ['A-01-01,"1, 0, 1",1,0,1'] };
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...(content[f.file] ?? [])].join('\r\n') + '\r\n');
  }
  return dir;
}

const order = (n, ref, qty, wave, date) => `C1;${n};1;${ref};9;${qty};${date};${wave};Operator_1`;
const pick = (wave, ref, qty) => `${wave};${ref};9.0;${qty};A-01-01     ;Operator_1`;

// Janeiro: 3 dias com atividade (05, 06, 07), 4 pedidos, 20 unidades, 3 ondas. Parcial: os dados começam a 05/01.
// Fevereiro: 2 dias com atividade (10, 20), 4 pedidos, 45 unidades, 2 ondas. Completo.
// Março: 1 dia (01/03), 1 pedido, 3 unidades, onda 6. Parcial: os dados acabam a 01/03.
// Janeiro e fevereiro têm os mesmos 4 pedidos, mas por dia com atividade são 4/3 e 2.
const ORDERS = [
  order(1, 'P001', 2, 1, '05/01/2023 08:00'),
  order(2, 'P002', 4, 1, '05/01/2023 09:00'),
  order(3, 'P001', 6, 2, '06/01/2023 08:00'),
  order(4, 'P002', 8, 3, '07/01/2023 08:00'),
  order(5, 'P001', 10, 4, '10/02/2023 08:00'),
  order(6, 'P002', 10, 4, '10/02/2023 09:00'),
  order(7, 'P001', 10, 5, '20/02/2023 08:00'),
  order(8, 'P002', 10, 5, '20/02/2023 09:00'),
  order(8, 'P001', 5, 5, '20/02/2023 09:00'),
  order(9, 'P001', 3, 6, '01/03/2023 08:00'),
];
// Picking só tem as ondas 1, 4 e 5. As ondas 2, 3 e 6 não existem nele (6 + 8 + 3 = 17 unidades em 3 ondas).
// Onda 1: P002 encomendado 4, picado 1 (faltam 3). Onda 4: completa. Onda 5: P001 15 vs 10 (faltam 5), P002 10 vs 8 (faltam 2).
const PICKS = [
  pick(1, 'P001', 2), pick(1, 'P002', 1),
  pick(4, 'P001', 10), pick(4, 'P002', 10),
  pick(5, 'P001', 10), pick(5, 'P002', 8),
];

let main;
let empty;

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
  return { app, url: (await app.getUrl()).replace('[::1]', 'localhost') };
}

before(async () => {
  if (!enabled) return;
  await load(SCHEMAS.main, { orders: ORDERS, picks: PICKS });
  await load(SCHEMAS.empty, { orders: [], picks: [] });
  main = await start(SCHEMAS.main);
  empty = await start(SCHEMAS.empty);
});

after(async () => {
  for (const s of [main, empty]) if (s) await s.app.close();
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
const byBucket = (body) => Object.fromEntries(body.details.points.map((p) => [p.bucket, p]));

// ---------- Série mensal (AC14, AC42, T12) ----------

test('AC14: a série mensal marca o primeiro e o último mês como parciais', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'trend');
  assert.equal(res.status, 200);
  assert.equal(body.details.level, 'month');
  assert.deepEqual(body.details.points.map((p) => [p.bucket, p.partial]), [['2023-01-01', true], ['2023-02-01', false], ['2023-03-01', true]]);
  assert.deepEqual(body.details.points.map((p) => p.window.to), ['2023-01-31', '2023-02-28', '2023-03-31']);
});

test('AC42/T12: o total por dia com atividade é o total do mês ÷ os seus dias, e o n.º de dias vem na resposta', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'trend');
  const m = byBucket(body);
  // Dois meses com os mesmos 4 pedidos mas 3 e 2 dias com atividade.
  assert.equal(m['2023-01-01'].activeDays, 3);
  assert.equal(m['2023-02-01'].activeDays, 2);
  assert.equal(m['2023-01-01'].orders, 4);
  assert.equal(m['2023-02-01'].orders, 4);
  close(m['2023-01-01'].ordersPerActiveDay, 4 / 3);
  close(m['2023-02-01'].ordersPerActiveDay, 4 / 2);
  close(m['2023-01-01'].unitsPerActiveDay, 20 / 3);
  close(m['2023-02-01'].unitsPerActiveDay, 45 / 2);
});

test('AC42/T12: os rácios do mesmo mês não são divididos pelos dias com atividade', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'trend');
  const m = byBucket(body);
  close(m['2023-01-01'].unitsPerOrder, 20 / 4);
  close(m['2023-02-01'].unitsPerOrder, 45 / 4);
  close(m['2023-01-01'].ordersPerWave, 4 / 3); // ondas 1 (2 pedidos), 2 (1) e 3 (1)
  close(m['2023-02-01'].ordersPerWave, 2); // ondas 4 e 5, 2 pedidos cada
});

test('AC14/T12: drill-down de mês para semana e de semana para dia, com janela e parciais', { skip: !enabled }, async () => {
  const weeks = await get(main.url, 'trend', '?level=week&periodFrom=2023-02-01&periodTo=2023-02-28');
  assert.deepEqual(weeks.body.details.points.map((p) => [p.bucket, p.orders, p.activeDays]), [['2023-02-06', 2, 1], ['2023-02-20', 2, 1]]);
  assert.deepEqual(weeks.body.details.points.map((p) => p.window), [
    { from: '2023-02-06', to: '2023-02-12' },
    { from: '2023-02-20', to: '2023-02-26' },
  ]);
  assert.equal(weeks.body.details.points.every((p) => !p.partial), true);

  // Janeiro tem a semana de 02/01 cortada pelo início dos dados (05/01): parcial.
  const jan = await get(main.url, 'trend', '?level=week&periodFrom=2023-01-01&periodTo=2023-01-31');
  assert.deepEqual(jan.body.details.points.map((p) => [p.bucket, p.partial, p.activeDays]), [['2023-01-02', true, 3]]);

  const days = await get(main.url, 'trend', '?level=day&periodFrom=2023-01-02&periodTo=2023-01-08');
  assert.deepEqual(days.body.details.points.map((p) => [p.bucket, p.orders, p.units, p.activeDays]), [
    ['2023-01-05', 2, 6, 1],
    ['2023-01-06', 1, 6, 1],
    ['2023-01-07', 1, 8, 1],
  ]);
});

test('AC14: o drill-down preserva os filtros (produto, classe e datas)', { skip: !enabled }, async () => {
  // Pedidos que contêm P001 em fevereiro: 5, 7 e 8 (o pedido 8 conta as 2 linhas).
  const { body } = await get(main.url, 'trend', '?product=P001&level=week&periodFrom=2023-02-01&periodTo=2023-02-28');
  assert.deepEqual(body.details.points.map((p) => [p.bucket, p.orders, p.units]), [['2023-02-06', 1, 10], ['2023-02-20', 2, 25]]);
  assert.equal(body.rule.code, 'pedidos_que_contem');
  const dates = await get(main.url, 'trend', '?from=2023-02-15&level=week&periodFrom=2023-02-01&periodTo=2023-02-28');
  assert.deepEqual(dates.body.details.points.map((p) => p.bucket), ['2023-02-20']);
});

// ---------- Comparação (AC15) ----------

test('AC15: período anterior de igual duração; totais por dia com atividade e rácios sem normalizar', { skip: !enabled }, async () => {
  // 02/02–28/02 (27 dias); anterior 06/01–01/02: pedidos 3 e 4 (2 dias), 14 unidades.
  const { body } = await get(main.url, 'trend', '?from=2023-02-02&to=2023-02-28');
  const c = body.details.comparisons;
  assert.deepEqual(body.comparison.previousPeriod, { from: '2023-01-06', to: '2023-02-01' });
  assert.equal(c.ordersPerActiveDay.normalized, true);
  close(c.ordersPerActiveDay.previous, 2 / 2);
  close(c.ordersPerActiveDay.changePct, 100);
  close(c.unitsPerActiveDay.previous, 14 / 2);
  assert.equal(c.unitsPerOrder.normalized, false);
  close(c.unitsPerOrder.previous, 14 / 2); // 7 unidades por pedido, sem dividir por dias
  assert.equal(c.ordersPerWave.normalized, false);
  close(c.ordersPerWave.previous, 1);
});

test('AC15: sem período anterior inteiro nos dados, "sem período comparável"', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'trend');
  assert.equal(body.comparison.available, false);
  assert.match(body.comparison.label, /sem período comparável/);
  assert.equal(body.details.comparisons.unitsPerOrder.available, false);
});

// ---------- Frase (AC18, T18) ----------

test('AC18/T18: a frase é determinística, muda com os filtros e é neutra com menos de 30 pedidos ou ondas', { skip: !enabled }, async () => {
  const a = await get(main.url, 'trend');
  const b = await get(main.url, 'trend');
  assert.equal(a.body.sentence, b.body.sentence);
  assert.match(a.body.sentence, /menos de 30/);
  assert.match(a.body.sentence, /só indicativa/);
  assert.match(a.body.sentence, /parciais/);
  assert.doesNotMatch(a.body.sentence, /variação de|passaram de/);
  const filtered = await get(main.url, 'trend', '?product=P001');
  assert.notEqual(filtered.body.sentence, a.body.sentence);
});

test('AC12: sem pedidos, estado vazio', { skip: !enabled }, async () => {
  for (const [url, qs] of [[empty.url, ''], [main.url, '?from=2023-06-01&to=2023-06-30']]) {
    const { body } = await get(url, 'trend', qs);
    assert.equal(body.empty, true);
    assert.equal(body.value, null);
    assert.deepEqual(body.details.points, []);
    assert.match(body.sentence, /sem dados/i);
  }
});

test('AC8/AC10: valida nível, janela e filtros (400)', { skip: !enabled }, async () => {
  for (const qs of ['?level=year', '?periodFrom=ontem', '?from=2023-02-01&to=2023-01-01', "?level=day'--"]) {
    const { res } = await get(main.url, 'trend', qs);
    assert.equal(res.status, 400, qs);
  }
  const { res } = await get(main.url, 'reconciliation', '?from=2023-02-01&to=2023-01-01');
  assert.equal(res.status, 400);
});

// ---------- Reconciliação (AC17, T17) ----------

test('AC17/T17: unidades sem picking nas ondas existentes e unidades em ondas sem picking', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'reconciliation');
  assert.equal(res.status, 200);
  const d = body.details;
  assert.equal(d.orderedUnits, 68);
  assert.equal(d.orderedUnitsInPickingWaves, 51);
  assert.equal(d.unitsWithoutPicking, 3 + 5 + 2);
  assert.equal(d.keysWithoutPicking, 3);
  assert.equal(d.unitsInWavesWithoutPicking, 17);
  assert.equal(d.wavesWithoutPicking, 3);
  close(body.value, (100 * (10 + 17)) / 68);
  assert.match(body.sentence, /10 unidades encomendadas/);
});

test('AC17: a reconciliação respeita o período e o produto', { skip: !enabled }, async () => {
  const feb = await get(main.url, 'reconciliation', '?from=2023-02-01&to=2023-02-28');
  assert.equal(feb.body.details.unitsWithoutPicking, 7);
  assert.equal(feb.body.details.unitsInWavesWithoutPicking, 0);
  const p2 = await get(main.url, 'reconciliation', '?product=P002');
  assert.equal(p2.body.details.unitsWithoutPicking, 3 + 2);
  assert.equal(p2.body.details.unitsInWavesWithoutPicking, 8);
  assert.equal(p2.body.rule.code, 'linhas');
});

test('AC12/AC17: sem encomendas, a reconciliação fica vazia', { skip: !enabled }, async () => {
  const { body } = await get(empty.url, 'reconciliation');
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.match(body.sentence, /sem dados/i);
});
