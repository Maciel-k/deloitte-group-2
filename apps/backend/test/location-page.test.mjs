// Subpágina Localizações (#14): picks por corredor com o balde fora do layout (AC16, T15) e painel de
// detalhe com referências e ondas (AC16). Seam: API HTTP sobre um PostgreSQL real. Sem POSTGRES_* é ignorado.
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
const SCHEMAS = { main: 'locpage_main', empty: 'locpage_empty' };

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
  const dir = mkdtempSync(path.join(tmpdir(), 'locpage-'));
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

const LAYOUT = [loc('A-01-01', 1), loc('A-01-02', 2), loc('A-01-03', 3), loc('B-01-01', 1), loc('B-01-02', 2), loc('B-02-02', 4)];
const ORDERS = [
  order(1, 'P001', 1, '05/01/2023 08:00'),
  order(2, 'P002', 1, '05/01/2023 08:00'),
  order(3, 'P001', 2, '05/01/2023 09:00'),
  order(4, 'P003', 3, '06/01/2023 08:00'),
  order(5, 'P004', 4, '06/01/2023 09:00'),
  order(6, 'P002', 5, '07/01/2023 08:00'),
];
// 11 picks: corredor A = 5, corredor B = 4, fora do layout (RC-01) = 2.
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
  await load(SCHEMAS.main, { orders: ORDERS, picks: PICKS, layout: LAYOUT });
  await load(SCHEMAS.empty, { orders: ORDERS, picks: [], layout: LAYOUT });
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

// ---------- Picks por corredor (AC16, T15) ----------

test('AC16/T15: picks por corredor só do layout e o balde fora do layout sempre visível com contagem e %', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'aisle-picks');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.deepEqual(body.details.aisles.map((a) => [a.aisle, a.picks]), [['A', 5], ['B', 4]]);
  assert.equal(body.details.outsideLayoutPicks, 2);
  close(body.details.outsidePct, (100 * 2) / 11);
  close(body.details.aisles[0].sharePct, (100 * 5) / 11);
  assert.equal(body.details.layoutPicks, 9);
  assert.match(body.limitation, /fora do layout/i);
});

test('AC16/T15: o balde fora do layout aparece mesmo quando é o único (sem picks no layout)', { skip: !enabled }, async () => {
  // 06/01 tem a onda 3 (B) e a onda 4 (só RC-01); a referência P004 só tem o balde.
  const { body } = await get(main.url, 'aisle-picks', '?product=P004');
  assert.equal(body.empty, false);
  assert.deepEqual(body.details.aisles, []);
  assert.equal(body.details.outsideLayoutPicks, 1);
  close(body.details.outsidePct, 100);
});

test('AC11/AC16: filtro de produto segue a semântica de linhas e a regra vem do servidor', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'aisle-picks', '?product=P002');
  assert.equal(body.rule.code, 'linhas');
  assert.deepEqual(body.details.aisles.map((a) => [a.aisle, a.picks]), [['B', 2], ['A', 1]]);
  assert.equal(body.details.outsideLayoutPicks, 0);
});

test('AC12: sem picks, estado vazio', { skip: !enabled }, async () => {
  const { body } = await get(empty.url, 'aisle-picks');
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.match(body.sentence, /sem dados/i);
});

test('AC8: valida os filtros (400 com intervalo invertido)', { skip: !enabled }, async () => {
  for (const ep of ['aisle-picks', 'location-detail']) {
    const { res } = await get(main.url, ep, '?from=2023-02-01&to=2023-01-01');
    assert.equal(res.status, 400, ep);
  }
});

// ---------- Picks por nível z e nunca picadas sobre todas as localizações (AC-E2, T-E2) ----------

test('AC-E2/T-E2: picks por nível z só do layout e % de nunca picadas sobre os níveis 1–4', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'level-picks');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  // Os 2 picks de RC-01 ficam de fora; os 9 do layout repartem-se pelos níveis 1–4.
  assert.deepEqual(body.details.levels.map((l) => [l.z, l.picks, l.locations, l.neverPicked]), [
    [1, 4, 2, 0],
    [2, 3, 2, 0],
    [3, 1, 1, 0],
    [4, 1, 1, 0],
  ]);
  assert.equal(body.details.layoutPicks, 9);
  assert.equal(body.details.outsideLayoutPicks, 2);
  assert.equal(body.details.locations, 6);
  assert.equal(body.details.neverPicked, 0);
  close(body.value, 0);
  // O rótulo diz que usa todos os níveis, ao contrário do indicador da página principal.
  assert.match(body.unit, /todos os níveis \(1–4\)/);
  assert.match(body.limitation, /fora do layout/i);
});

test('AC-E2/AC11: respeita os filtros (linhas) e devolve a regra aplicada', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'level-picks', '?product=P001');
  assert.equal(body.rule.code, 'linhas');
  assert.deepEqual(body.details.levels.map((l) => [l.z, l.picks, l.neverPicked]), [
    [1, 3, 1],
    [2, 1, 1],
    [3, 0, 1],
    [4, 0, 1],
  ]);
  assert.equal(body.details.neverPicked, 4);
  close(body.value, (100 * 4) / 6);
});

test('AC-E2/AC9: o filtro de datas só decide que picks contam; o denominador continua a ser o layout completo', { skip: !enabled }, async () => {
  // 06/01: ondas 3 (B-01-02 ×2) e 4 (só RC-01).
  const { body } = await get(main.url, 'level-picks', '?from=2023-01-06&to=2023-01-06');
  assert.deepEqual(body.details.levels.map((l) => [l.z, l.picks, l.neverPicked]), [
    [1, 0, 2],
    [2, 2, 1],
    [3, 0, 1],
    [4, 0, 1],
  ]);
  close(body.value, (100 * 5) / 6);
});

test('AC-E2/AC12: sem picks no layout, estado vazio', { skip: !enabled }, async () => {
  const none = await get(empty.url, 'level-picks');
  assert.equal(none.body.empty, true);
  assert.equal(none.body.value, null);
  assert.match(none.body.sentence, /sem dados/i);
  // Só o balde fora do layout (P004) também é vazio: não se afirma "100 % nunca picadas".
  const bucket = await get(main.url, 'level-picks', '?product=P004');
  assert.equal(bucket.body.empty, true);
  assert.equal(bucket.body.value, null);
  assert.equal(bucket.body.details.outsideLayoutPicks, 1);
});

test('AC8: level-picks valida os filtros (400 com intervalo invertido)', { skip: !enabled }, async () => {
  const { res } = await get(main.url, 'level-picks', '?from=2023-02-01&to=2023-01-01');
  assert.equal(res.status, 400);
});

// ---------- Pareto de picks por localização (AC-E3, T-E3) ----------

test('AC-E3/T-E3: localizações do layout por picks decrescentes, com % acumulada, e o balde fora do layout excluído', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'location-pareto');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  // Empates desfeitos pelo nome da localização; RC-01 (2 picks) não entra.
  assert.deepEqual(body.details.locations.map((l) => [l.location, l.picks]), [
    ['A-01-01', 3],
    ['B-01-02', 2],
    ['A-01-02', 1],
    ['A-01-03', 1],
    ['B-01-01', 1],
    ['B-02-02', 1],
  ]);
  const cum = body.details.locations.map((l) => l.cumPct);
  close(cum[0], (100 * 3) / 9);
  close(cum[1], (100 * 5) / 9);
  close(cum[5], 100);
  assert.ok(cum.every((c, i) => i === 0 || c >= cum[i - 1]));
  assert.equal(body.details.layoutPicks, 9);
  assert.equal(body.details.outsideLayoutPicks, 2);
  assert.ok(!body.details.locations.some((l) => l.location === 'RC-01'));
  // 80 % dos 9 picks (7,2) só se atinge à 5.ª localização, de 6 picadas.
  assert.equal(body.details.locationsFor80, 5);
  close(body.value, (100 * 5) / 6);
  // O rótulo diz que o balde fora do layout fica excluído.
  assert.match(body.limitation, /fora do layout/i);
  assert.match(body.context, /fora do layout/i);
});

test('AC-E3/AC11: respeita os filtros (linhas) e devolve a regra aplicada', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'location-pareto', '?product=P002');
  assert.equal(body.rule.code, 'linhas');
  assert.deepEqual(body.details.locations.map((l) => [l.location, l.picks]), [
    ['A-01-03', 1],
    ['B-01-01', 1],
    ['B-02-02', 1],
  ]);
  close(body.details.locations[2].cumPct, 100);
});

test('AC-E3/AC12: sem picks no layout, estado vazio (também quando só há o balde)', { skip: !enabled }, async () => {
  const none = await get(empty.url, 'location-pareto');
  assert.equal(none.body.empty, true);
  assert.equal(none.body.value, null);
  assert.deepEqual(none.body.details.locations, []);
  assert.match(none.body.sentence, /sem dados/i);
  const bucket = await get(main.url, 'location-pareto', '?product=P004');
  assert.equal(bucket.body.empty, true);
  assert.equal(bucket.body.details.outsideLayoutPicks, 1);
});

test('AC8: location-pareto valida os filtros (400 com intervalo invertido)', { skip: !enabled }, async () => {
  const { res } = await get(main.url, 'location-pareto', '?from=2023-02-01&to=2023-01-01');
  assert.equal(res.status, 400);
});

// ---------- Painel de detalhe (AC16) ----------

test('AC16: o detalhe de um corredor traz referências e ondas, sem pedidos', { skip: !enabled }, async () => {
  const { res, body } = await get(main.url, 'location-detail', '?aisle=A');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.deepEqual(body.details.references.map((r) => [r.reference, r.picks, r.locations]), [['P001', 4, 2], ['P002', 1, 1]]);
  assert.deepEqual(body.details.waves.map((w) => [w.wave, w.picks]), [['1', 2], ['2', 2], ['5', 1]]);
  assert.equal('orders' in body.details, false);
  assert.equal(body.details.aisle, 'A');
});

test('AC16: o detalhe de uma referência (filtro de produto) mostra as suas ondas', { skip: !enabled }, async () => {
  const { body } = await get(main.url, 'location-detail', '?product=P002');
  assert.deepEqual(body.details.references.map((r) => [r.reference, r.picks]), [['P002', 3]]);
  assert.deepEqual(body.details.waves.map((w) => [w.wave, w.picks]), [['5', 2], ['1', 1]]);
});

test('AC16: referência e corredor combinam-se; sem picks na combinação, estado vazio', { skip: !enabled }, async () => {
  const hit = await get(main.url, 'location-detail', '?product=P002&aisle=B');
  assert.deepEqual(hit.body.details.references.map((r) => [r.reference, r.picks]), [['P002', 2]]);
  const miss = await get(main.url, 'location-detail', '?product=P001&aisle=B');
  assert.equal(miss.body.empty, true);
  assert.match(miss.body.sentence, /sem dados/i);
});

test('AC10: o corredor tem de ser uma letra A–R (400 caso contrário)', { skip: !enabled }, async () => {
  for (const bad of ['Z', 'AB', "A'--", '1']) {
    const { res } = await get(main.url, 'location-detail', `?aisle=${encodeURIComponent(bad)}`);
    assert.equal(res.status, 400, bad);
  }
});
