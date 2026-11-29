// KPI 2 (distribuição, comparação) e KPI 3 (pedidos por onda, % partidos), motor de comparação temporal.
// Seam principal: API HTTP sobre um PostgreSQL real, com o conjunto manual abaixo (ondas incluídas).
// Os valores esperados foram calculados à mão antes da implementação. Sem POSTGRES_* a API é ignorada.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { runEtl } from '../../etl/src/etl.mjs';
import { FILES } from '../../etl/src/files.mjs';
import { createApp } from '../dist/app.js';
import { buildComparison, comparisonWindows, normalizePerActiveDay } from '../dist/kpis/comparison.js';

const enabled = Boolean(process.env.POSTGRES_USER && process.env.POSTGRES_PASSWORD && process.env.POSTGRES_DB);
const ORIGIN = 'http://localhost:3000';
const SCHEMAS = { small: 'kpi23_small', big: 'kpi23_big' };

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

function makeDir(orderLines, productLines) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kpi23-'));
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    let lines = [];
    if (f.file === 'Customer_Order.csv') lines = orderLines;
    if (f.file === 'Product.csv') lines = productLines;
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...lines].join('\r\n') + '\r\n');
  }
  return dir;
}

const line = (n, ref, qty, date, wave) => `C1;${n};1;${ref};9;${qty};${date};${wave};Operator_1`;

// Conjunto manual (8 pedidos, 6 ondas). Cada linha: pedido, referência, unidades, data, onda.
//  1: P001 5, P002 3       (05/01)  onda 101
//  2: P001 10              (06/01)  onda 102
//  3: P002 0               (06/01)  onda 102   (pedido com total 0)
//  4: P003 4 + P003 4      (01/02)  onda 201   (linha repetida)
//  5: P002 6               (28/02 23:59) onda 202
//  6: P003 2               (01/03)  onda 301
//  7: P001 1 (onda 301) + P003 1 (onda 302)   (pedido partido por duas ondas)
//  8: P004 30              (01/03)  onda 302
// Pedidos por onda (pares pedido-onda): 101:1, 102:2, 201:1, 202:1, 301:2, 302:2 → 9 pares / 6 ondas = 1,5.
//   (contar linhas daria 11 / 6 = 1,8333; contar pares distintos é o correto, AC5.)
// Pedidos distintos: 8; partidos por várias ondas: só o 7 → 1 de 8 = 12,5 %.
// Distribuição de pedidos por onda: 1 → 3 ondas (101, 201, 202); 2 → 3 ondas (102, 301, 302).
// Unidades por pedido: 8, 10, 0, 8, 6, 2, 2, 30 → 0:1, 2:2, 6–10:4, mais de 20:1.
const SMALL_ORDERS = [
  line(1, 'P001', 5, '05/01/2023 08:00', 101),
  line(1, 'P002', 3, '05/01/2023 08:00', 101),
  line(2, 'P001', 10, '06/01/2023 09:00', 102),
  line(3, 'P002', 0, '06/01/2023 10:00', 102),
  line(4, 'P003', 4, '01/02/2023 00:00', 201),
  line(4, 'P003', 4, '01/02/2023 00:00', 201),
  line(5, 'P002', 6, '28/02/2023 23:59', 202),
  line(6, 'P003', 2, '01/03/2023 08:00', 301),
  line(7, 'P001', 1, '01/03/2023 09:00', 301),
  line(7, 'P003', 1, '01/03/2023 09:00', 302),
  line(8, 'P004', 30, '01/03/2023 10:00', 302),
];
const PRODUCTS = ['P001;A;PF', 'P002;A;PF', 'P003;B;PF', 'P004;C;PF'];

// Conjunto grande: 30 pedidos de uma linha, cada um na sua onda (30 ondas, um pedido cada), no mesmo dia.
// Pedidos por onda = 1; 30 ondas, por isso a frase já não é neutra (mínimo de 30 ondas e pedidos).
const BIG_ORDERS = Array.from({ length: 30 }, (_, i) =>
  line(i + 1, 'P001', i === 29 ? 120 : i + 1, '10/03/2023 08:00', 1001 + i),
);

let small;
let big;

async function load(schema, orders) {
  const client = new pg.Client(dbConfig);
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await runEtl(client, { dataDir: makeDir(orders, PRODUCTS), schema });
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
  await load(SCHEMAS.small, SMALL_ORDERS);
  await load(SCHEMAS.big, BIG_ORDERS);
  small = await start(SCHEMAS.small);
  big = await start(SCHEMAS.big);
});

after(async () => {
  if (small) await small.app.close();
  if (big) await big.app.close();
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
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// ---------- Motor de comparação temporal (AC15), funções puras ----------

const BOUNDS = { minDay: '2023-01-05', maxDay: '2023-10-19' };

test('AC15/T13: sem filtro de datas, o último mês completo contra o anterior', () => {
  // Último dia com dados é 19/10 (parcial), por isso o último mês completo é setembro.
  const w = comparisonWindows({}, BOUNDS);
  assert.deepEqual(w, {
    current: { from: '2023-09-01', to: '2023-09-30' },
    previous: { from: '2023-08-01', to: '2023-08-31' },
  });
});

test('AC15/T13: se o último dia com dados é fim de mês, esse mês já é completo', () => {
  const w = comparisonWindows({}, { minDay: '2023-01-05', maxDay: '2023-09-30' });
  assert.deepEqual(w.current, { from: '2023-09-01', to: '2023-09-30' });
});

test('AC15/T13: período anterior com a mesma duração do filtro, imediatamente antes', () => {
  // 1 a 3 de março são 3 dias; o anterior são 26, 27 e 28 de fevereiro.
  const w = comparisonWindows({ from: '2023-03-01', to: '2023-03-03' }, BOUNDS);
  assert.deepEqual(w.previous, { from: '2023-02-26', to: '2023-02-28' });
});

test('AC15/T13: sem período equivalente nos dados devolve null (sem período comparável)', () => {
  // Fevereiro inteiro: o anterior (4 a 31 de janeiro) começa antes do primeiro dia com dados (05/01).
  assert.equal(comparisonWindows({ from: '2023-02-01', to: '2023-02-28' }, BOUNDS), null);
});

test('AC15: totais normalizados por dia com atividade; rácios não', () => {
  assert.equal(normalizePerActiveDay(100, 20), 5);
  assert.equal(normalizePerActiveDay(100, 0), null);
  const ratio = buildComparison({
    windows: { current: { from: '2023-03-01', to: '2023-03-01' }, previous: { from: '2023-02-28', to: '2023-02-28' } },
    current: 11.5,
    previous: 6,
    normalized: false,
  });
  assert.equal(ratio.normalized, false);
  assert.equal(ratio.previous, 6);
  close(ratio.changePct, ((11.5 - 6) / 6) * 100);
});

// ---------- KPI 2: distribuição e comparação ----------

test('AC8/T07 + distribuição: unidades por pedido com as faixas de distribuição (conjunto manual)', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'units-per-order');
  assert.equal(body.details.orders, 8);
  const dist = body.details.distribution;
  assert.deepEqual(
    dist.map((b) => [b.label, b.count]),
    [
      ['0', 1],
      ['1', 0],
      ['2', 2],
      ['3 a 5', 0],
      ['6 a 10', 4],
      ['11 a 20', 0],
      ['mais de 20', 1],
    ],
  );
  assert.equal(dist.reduce((s, b) => s + b.count, 0), body.details.orders);
  close(dist.find((b) => b.label === 'mais de 20').sharePct, 12.5);
});

test('AC15/T13: KPI 2 compara o dia 1 de março com o dia 28 de fevereiro (rácio, sem normalizar)', { skip: !enabled }, async () => {
  // 1 mar: pedidos 6, 7 e 8 → 34 unidades em 3 pedidos = 11,33. 28 fev: pedido 5 → 6 unidades em 1 pedido = 6.
  const { body } = await get(small.url, 'units-per-order', '?from=2023-03-01&to=2023-03-01');
  close(body.value, 34 / 3);
  assert.equal(body.comparison.available, true);
  assert.deepEqual(body.comparison.previousPeriod, { from: '2023-02-28', to: '2023-02-28' });
  close(body.comparison.previous, 6);
  assert.equal(body.comparison.normalized, false);
  close(body.comparison.changePct, ((34 / 3 - 6) / 6) * 100);
  assert.match(body.comparison.label, /28\/02\/2023/);
});

test('AC15: KPI 2 sem período comparável quando o anterior começa antes dos dados', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'units-per-order', '?from=2023-02-01&to=2023-02-28');
  assert.equal(body.comparison.available, false);
  assert.equal(body.comparison.label, 'sem período comparável');
  assert.equal(body.comparison.previous, null);
});

// ---------- KPI 3: pedidos por onda ----------

test('AC5/T05: pedidos por onda = média, sobre as ondas, dos pedidos distintos (não se contam linhas)', { skip: !enabled }, async () => {
  const { res, body } = await get(small.url, 'orders-per-wave');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  close(body.value, 1.5); // 9 pares pedido-onda / 6 ondas; 1,8333 seria a contagem de linhas
  assert.equal(body.details.waves, 6);
  assert.equal(body.details.orders, 8);
});

test('AC5/T05: pedido partido por várias ondas; % de pedidos partidos sobre os pedidos distintos', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'orders-per-wave');
  assert.equal(body.details.splitOrders, 1);
  close(body.details.splitPct, 12.5);
  assert.equal(body.rule.code, 'nao_aplicavel');
});

test('história 30: distribuição de pedidos por onda', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'orders-per-wave');
  assert.deepEqual(
    body.details.distribution.map((b) => [b.label, b.count]),
    [
      ['1', 3],
      ['2', 3],
      ['3 a 5', 0],
      ['6 a 10', 0],
      ['11 a 20', 0],
      ['mais de 20', 0],
    ],
  );
});

test('AC10/T09: produto = ondas que contêm a referência, com todos os pedidos dessas ondas', { skip: !enabled }, async () => {
  // P001 está nas ondas 101 (pedido 1), 102 (pedido 2) e 301 (pedido 7). Pedidos por onda: 1 + 2 + 2 = 5 em 3 ondas.
  // Pedidos distintos: 1, 2, 3, 6, 7 → 5. O pedido 7 está também na onda 302, fora do filtro, e conta como partido.
  const { body } = await get(small.url, 'orders-per-wave', '?product=P001');
  assert.equal(body.rule.code, 'ondas_que_contem');
  assert.match(body.rule.label, /P001/);
  close(body.value, 5 / 3);
  assert.equal(body.details.waves, 3);
  assert.equal(body.details.orders, 5);
  close(body.details.splitPct, 20);
});

test('AC40/T39: classe B = ondas que contêm uma referência da classe B', { skip: !enabled }, async () => {
  // P002 (classe B) está nos pedidos 1, 3 e 5, nas ondas 101, 102 e 202: 1 + 2 + 1 = 4 em 3 ondas.
  const { body } = await get(small.url, 'orders-per-wave', '?abcClass=B');
  assert.equal(body.rule.code, 'ondas_que_contem');
  close(body.value, 4 / 3);
  assert.equal(body.details.waves, 3);
  assert.equal(body.details.orders, 4);
  close(body.details.splitPct, 0);
});

test('AC18/T18: frase neutra com menos de 30 pedidos ou ondas', { skip: !enabled }, async () => {
  // P004 está só na onda 302, com os pedidos 7 e 8: uma onda, dois pedidos.
  const { body } = await get(small.url, 'orders-per-wave', '?product=P004');
  assert.equal(body.details.waves, 1);
  assert.match(body.sentence, /menos de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC18/T18: frase calculada com 30 ou mais ondas, sem a marca de neutra', { skip: !enabled }, async () => {
  const { body } = await get(big.url, 'orders-per-wave');
  assert.equal(body.details.waves, 30);
  close(body.value, 1);
  assert.equal(body.details.splitPct, 0);
  assert.doesNotMatch(body.sentence, /menos de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC15/T13: KPI 3 compara o dia 1 de março com 28 de fevereiro (ondas, rácio)', { skip: !enabled }, async () => {
  // 1 mar: ondas 301 (pedidos 6, 7) e 302 (pedidos 7, 8) → 2 e 2 = média 2. 28 fev: onda 202 (pedido 5) → 1.
  const { body } = await get(small.url, 'orders-per-wave', '?from=2023-03-01&to=2023-03-01');
  close(body.value, 2);
  assert.equal(body.comparison.available, true);
  close(body.comparison.previous, 1);
  close(body.comparison.changePct, 100);
  close(body.details.splitPct, 100 / 3);
});

test('AC15: KPI 3 sem período comparável com o filtro de fevereiro', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'orders-per-wave', '?from=2023-02-01&to=2023-02-28');
  close(body.value, 1);
  assert.equal(body.details.waves, 2);
  assert.equal(body.comparison.available, false);
  assert.equal(body.comparison.label, 'sem período comparável');
});

test('AC8/T07: envelope do KPI 3 com valor, unidade, comparação, contexto, limitação, regra e frase', { skip: !enabled }, async () => {
  const { body } = await get(small.url, 'orders-per-wave');
  assert.equal(body.unit, 'pedidos por onda');
  assert.equal(typeof body.context, 'string');
  assert.ok(body.context.length > 0);
  assert.equal(typeof body.limitation, 'string');
  assert.equal(typeof body.comparison.label, 'string');
  assert.equal(typeof body.sentence, 'string');
  assert.equal(body.rule.code, 'nao_aplicavel');
});

test('AC8/T10: produto sem resultados devolve resposta vazia explícita', { skip: !enabled }, async () => {
  const { res, body } = await get(small.url, 'orders-per-wave', '?product=P999');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.match(body.sentence, /sem dados para este filtro/i);
});

test('AC29/T28: parâmetros inválidos no KPI 3 dão 400 genérico', { skip: !enabled }, async () => {
  const { res, body } = await get(small.url, 'orders-per-wave', '?from=2023-03-01&to=2023-01-01');
  assert.equal(res.status, 400);
  assert.deepEqual(body, { statusCode: 400, message: 'Pedido inválido' });
});

test('AC28/T27: o documento OpenAPI descreve o KPI 3 e a distribuição', { skip: !enabled }, async () => {
  const res = await fetch(`${small.url}/openapi.json`);
  const doc = await res.json();
  const op = doc.paths['/kpis/orders-per-wave']?.get;
  assert.ok(op, 'endpoint em falta');
  assert.ok(op.responses['200']);
  assert.ok(doc.components.schemas.OrdersPerWaveResponse);
  assert.ok(doc.components.schemas.UnitsPerOrderDetails.properties.distribution);
});
