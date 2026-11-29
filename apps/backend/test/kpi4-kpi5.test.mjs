// KPI 4 (participação por setor) e KPI 5 (pedidos multissetor), com aviso de setor único (ADR 0005).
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
const SCHEMAS = { multi: 'kpi45_multi', single: 'kpi45_single', big: 'kpi45_big', dense: 'kpi45_dense' };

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
  const dir = mkdtempSync(path.join(tmpdir(), 'kpi45-'));
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    let lines = [];
    if (f.file === 'Customer_Order.csv') lines = orderLines;
    if (f.file === 'Product.csv') lines = productLines;
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...lines].join('\r\n') + '\r\n');
  }
  return dir;
}

const line = (n, ref, qty, date) => `C1;${n};1;${ref};9;${qty};${date};1;Operator_1`;

// Conjunto com dois setores e um sem setor. Os setores têm espaços em Product (ETL aplica btrim).
//  Setores: P001 e P002 = PF (com espaços); P003 e P004 = SX; P005 = vazio (sem setor); P006 fora de Product.
//  1 (05/01): P001 4, P003 2          → PF e SX: multissetor
//  2 (05/01): P002 6                  → PF
//  3 (06/01): P004 3, P005 1          → SX + sem setor: um setor
//  4 (06/01): P006 5                  → sem setor
//  5 (07/01): P003 10, P001 0        → SX e PF (quantidade 0 conta o setor): multissetor
// Unidades: PF 4+6+0 = 10; SX 2+3+10 = 15; sem setor 1+5 = 6; total 31.
// Pedidos: 5; multissetor: 1 e 5 → 2 de 5 = 40 %.
const MULTI_ORDERS = [
  line(1, 'P001', 4, '05/01/2023 08:00'),
  line(1, 'P003', 2, '05/01/2023 08:00'),
  line(2, 'P002', 6, '05/01/2023 09:00'),
  line(3, 'P004', 3, '06/01/2023 08:00'),
  line(3, 'P005', 1, '06/01/2023 08:00'),
  line(4, 'P006', 5, '06/01/2023 09:00'),
  line(5, 'P003', 10, '07/01/2023 08:00'),
  line(5, 'P001', 0, '07/01/2023 08:00'),
];
const MULTI_PRODUCTS = ['P001;A; PF ', 'P002;A;PF', 'P003;B;SX', 'P004;C;SX ', 'P005;C;'];

// Conjunto só com PF (com espaços à direita e à esquerda): 12 unidades, 2 pedidos, nenhum multissetor.
const SINGLE_ORDERS = [
  line(1, 'P001', 5, '05/01/2023 08:00'),
  line(1, 'P002', 3, '05/01/2023 08:00'),
  line(2, 'P003', 4, '06/01/2023 09:00'),
];
const SINGLE_PRODUCTS = ['P001;A; PF ', 'P002;A;PF', 'P003;B;PF  '];

// Conjunto grande: 30 pedidos (ADR 0007: a partir de 30 a frase deixa de ser neutra).
// Pedidos 1 a 20 com P001 (PF); 21 a 30 com P003 (SX); o pedido 1 tem também P003 (multissetor). 1 unidade por linha.
// Unidades: PF 20, SX 10 + 1 = 11, total 31 → setor principal PF com 20/31 = 64,516 %. Multissetor: 1 de 30.
const BIG_ORDERS = [
  ...Array.from({ length: 20 }, (_, i) => line(i + 1, 'P001', 1, '10/03/2023 08:00')),
  line(1, 'P003', 1, '10/03/2023 08:00'),
  ...Array.from({ length: 10 }, (_, i) => line(i + 21, 'P003', 1, '10/03/2023 08:00')),
];
const BIG_PRODUCTS = ['P001;A;PF', 'P003;B;SX'];

// Conjunto denso: 32 linhas mas só 2 pedidos. Mostra que a regra de frase neutra conta pedidos e não linhas.
// Cada pedido tem 8 linhas de P001 (PF) e 8 de P003 (SX), 1 unidade cada: PF 16, SX 16 (empate: ordem alfabética, PF).
const DENSE_ORDERS = [1, 2].flatMap((n) =>
  Array.from({ length: 16 }, (_, i) => line(n, i % 2 === 0 ? 'P001' : 'P003', 1, '10/03/2023 08:00')),
);

let multi;
let single;
let big;
let dense;

async function load(schema, orders, products) {
  const client = new pg.Client(dbConfig);
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await runEtl(client, { dataDir: makeDir(orders, products), schema });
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
  await load(SCHEMAS.multi, MULTI_ORDERS, MULTI_PRODUCTS);
  await load(SCHEMAS.single, SINGLE_ORDERS, SINGLE_PRODUCTS);
  await load(SCHEMAS.big, BIG_ORDERS, BIG_PRODUCTS);
  await load(SCHEMAS.dense, DENSE_ORDERS, BIG_PRODUCTS);
  multi = await start(SCHEMAS.multi);
  single = await start(SCHEMAS.single);
  big = await start(SCHEMAS.big);
  dense = await start(SCHEMAS.dense);
});

after(async () => {
  if (multi) await multi.app.close();
  if (single) await single.app.close();
  if (big) await big.app.close();
  if (dense) await dense.app.close();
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
const share = (body, sector) => body.details.sectors.find((s) => s.sector === sector);

// ---------- KPI 4: participação por setor (AC6, T06) ----------

test('AC6/T06: participação por setor = unidades por Sector (sem espaços) ÷ unidades totais', { skip: !enabled }, async () => {
  const { res, body } = await get(multi.url, 'sector-share');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.equal(body.details.totalUnits, 31);
  assert.equal(body.details.topSector, 'SX');
  close(body.value, (100 * 15) / 31);
  assert.equal(body.unit.includes('SX'), true);
  assert.deepEqual(
    body.details.sectors.map((s) => [s.sector, s.units]),
    [
      ['SX', 15],
      ['PF', 10],
    ],
  );
  close(share(body, 'PF').sharePct, (100 * 10) / 31);
  close(share(body, 'SX').sharePct, (100 * 15) / 31);
});

test('AC6/T06: unidades sem setor (vazio em Product ou fora de Product) ficam fora dos setores, mas no total', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'sector-share');
  assert.equal(body.details.unassignedUnits, 6);
  close(body.details.unassignedPct, (100 * 6) / 31);
  const sum = body.details.sectors.reduce((s, x) => s + x.units, 0);
  assert.equal(sum + body.details.unassignedUnits, body.details.totalUnits);
});

test('AC6/T06: Sector com espaços em Product é o mesmo setor (um só setor PF, sem duplicados)', { skip: !enabled }, async () => {
  const { body } = await get(single.url, 'sector-share');
  assert.deepEqual(
    body.details.sectors.map((s) => [s.sector, s.units]),
    [['PF', 12]],
  );
  assert.equal(body.details.topSector, 'PF');
  close(body.value, 100);
  assert.equal(body.details.unassignedUnits, 0);
});

test('AC6/T06: com um só setor mostra 100 % PF e o aviso de setor único', { skip: !enabled }, async () => {
  const { body } = await get(single.url, 'sector-share');
  close(share(body, 'PF').sharePct, 100);
  assert.match(body.limitation, /só existe o setor PF/i);
  assert.match(body.sentence, /PF/);
});

test('AC6: com vários setores o aviso de setor único não aparece', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'sector-share');
  assert.doesNotMatch(body.limitation, /só existe o setor PF/i);
});

test('AC6: filtro de produto segue a semântica de linhas (ADR 0004)', { skip: !enabled }, async () => {
  // P003 (SX): linhas dos pedidos 1 e 5 → 2 + 10 = 12 unidades, todas SX.
  const { body } = await get(multi.url, 'sector-share', '?product=P003');
  assert.equal(body.rule.code, 'linhas');
  assert.match(body.rule.label, /P003/);
  assert.equal(body.details.totalUnits, 12);
  close(body.value, 100);
  assert.equal(body.details.topSector, 'SX');
  assert.equal(body.details.unassignedUnits, 0);
});

test('AC6: filtro de data pela data de criação do pedido (6 a 7 de janeiro)', { skip: !enabled }, async () => {
  // Pedidos 3, 4 e 5: SX 3 + 10 = 13; sem setor 1 + 5 = 6; PF 0. Total 19.
  const { body } = await get(multi.url, 'sector-share', '?from=2023-01-06&to=2023-01-07');
  assert.equal(body.details.totalUnits, 19);
  close(body.value, (100 * 13) / 19);
  close(share(body, 'PF').sharePct, 0);
});

test('AC8/T07: participação com comparação do período anterior (rácio, sem normalizar)', { skip: !enabled }, async () => {
  // 7 jan: só pedido 5 → SX 10 de 10 = 100 %. 6 jan: pedidos 3 e 4 → SX 3 de 9 = 33,33 %.
  const { body } = await get(multi.url, 'sector-share', '?from=2023-01-07&to=2023-01-07');
  close(body.value, 100);
  assert.equal(body.comparison.available, true);
  assert.deepEqual(body.comparison.previousPeriod, { from: '2023-01-06', to: '2023-01-06' });
  close(body.comparison.previous, (100 * 3) / 9);
  assert.equal(body.comparison.normalized, false);
  close(body.comparison.changePct, ((100 - (100 * 3) / 9) / ((100 * 3) / 9)) * 100);
  assert.match(body.comparison.label, /06\/01\/2023/);
});

test('AC8/T07: sem dados no filtro devolve resposta vazia explícita', { skip: !enabled }, async () => {
  const { res, body } = await get(multi.url, 'sector-share', '?product=P999');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.deepEqual(body.details.sectors, []);
  assert.match(body.sentence, /sem dados para este filtro/i);
});

test('AC18: frase neutra com menos de 30 linhas, sem recomendação', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'sector-share');
  assert.match(body.sentence, /menos de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC8/T07: envelope do KPI 4 com valor, unidade, comparação, contexto, limitação, regra e frase', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'sector-share');
  assert.equal(typeof body.unit, 'string');
  assert.ok(body.context.length > 0);
  assert.ok(body.limitation.length > 0);
  assert.equal(typeof body.comparison.label, 'string');
  assert.equal(typeof body.sentence, 'string');
  assert.equal(body.rule.code, 'nao_aplicavel');
});

// ---------- KPI 5: pedidos multissetor (AC7, T06) ----------

test('AC7/T06: pedidos multissetor = pedidos com mais de um Sector distinto ÷ pedidos totais', { skip: !enabled }, async () => {
  const { res, body } = await get(multi.url, 'multi-sector-orders');
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  assert.equal(body.details.orders, 5);
  assert.equal(body.details.multiOrders, 2);
  close(body.value, 40);
  assert.equal(body.rule.code, 'nao_aplicavel');
});

test('AC7/T06: com um só setor mostra 0 % multissetor e o aviso', { skip: !enabled }, async () => {
  const { body } = await get(single.url, 'multi-sector-orders');
  assert.equal(body.details.orders, 2);
  assert.equal(body.details.multiOrders, 0);
  close(body.value, 0);
  assert.match(body.limitation, /só existe o setor PF/i);
});

test('AC7: pedido com linhas sem setor não conta como multissetor', { skip: !enabled }, async () => {
  // Pedido 3: SX + vazio = um setor. Pedido 4: só fora de Product = zero setores.
  const { body } = await get(multi.url, 'multi-sector-orders', '?from=2023-01-06&to=2023-01-06');
  assert.equal(body.details.orders, 2);
  assert.equal(body.details.multiOrders, 0);
  close(body.value, 0);
});

test('AC7: filtro de produto segue a semântica de pedidos que contêm (ADR 0004)', { skip: !enabled }, async () => {
  // Pedidos que contêm P003: 1 e 5, ambos multissetor → 100 %.
  const { body } = await get(multi.url, 'multi-sector-orders', '?product=P003');
  assert.equal(body.rule.code, 'pedidos_que_contem');
  assert.match(body.rule.label, /P003/);
  assert.equal(body.details.orders, 2);
  close(body.value, 100);
  // P002: só o pedido 2, um setor → 0 %.
  const p002 = await get(multi.url, 'multi-sector-orders', '?product=P002');
  close(p002.body.value, 0);
  assert.equal(p002.body.details.orders, 1);
});

test('AC7/T07: filtro de data com pedidos de 6 a 7 de janeiro', { skip: !enabled }, async () => {
  // Pedidos 3, 4 e 5: só o 5 é multissetor → 1 de 3 = 33,33 %.
  const { body } = await get(multi.url, 'multi-sector-orders', '?from=2023-01-06&to=2023-01-07');
  assert.equal(body.details.orders, 3);
  assert.equal(body.details.multiOrders, 1);
  close(body.value, (100 * 1) / 3);
});

test('AC8/T07: comparação do KPI 5 (rácio, sem normalizar): 7 jan contra 6 jan', { skip: !enabled }, async () => {
  // 7 jan: pedido 5 multissetor → 100 %. 6 jan: pedidos 3 e 4 → 0 %; variação sem base (anterior 0).
  const { body } = await get(multi.url, 'multi-sector-orders', '?from=2023-01-07&to=2023-01-07');
  close(body.value, 100);
  assert.equal(body.comparison.available, true);
  close(body.comparison.previous, 0);
  assert.equal(body.comparison.normalized, false);
  assert.equal(body.comparison.changePct, null);
});

test('AC8/T07: envelope do KPI 5 e frase neutra com menos de 30 pedidos', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'multi-sector-orders');
  assert.equal(body.unit, '% de pedidos multissetor');
  assert.ok(body.context.length > 0);
  assert.ok(body.limitation.length > 0);
  assert.match(body.sentence, /menos de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC8/T07: produto sem resultados devolve resposta vazia explícita (KPI 5)', { skip: !enabled }, async () => {
  const { res, body } = await get(multi.url, 'multi-sector-orders', '?product=P999');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.match(body.sentence, /sem dados para este filtro/i);
});

// ---------- Filtro de classe ABC (AC40) ----------
// Classes calculadas do período completo (unidades: P003 12, P002 6, P006 5, P001 4, P004 3, P005 1; total 31):
// A = P003, P002, P006, P001 (acumulado antes inferior a 80 %: 0, 38,7, 58,1, 74,2 %); B = P004 (87,1 %); C = P005 (96,8 %).

test('AC40/T39: KPI 4 com a classe A segue as linhas das referências da classe A', { skip: !enabled }, async () => {
  // P003 12 (SX), P002 6 (PF), P006 5 (fora de Product, sem setor), P001 4 + 0 (PF): total 27.
  const { body } = await get(multi.url, 'sector-share', '?abcClass=A');
  assert.equal(body.rule.code, 'linhas');
  assert.match(body.rule.label, /classe A/);
  assert.equal(body.details.totalUnits, 27);
  assert.equal(body.details.unassignedUnits, 5);
  assert.equal(body.details.topSector, 'SX');
  close(body.value, (100 * 12) / 27);
  close(share(body, 'PF').sharePct, (100 * 10) / 27);
});

test('AC40/T39: KPI 4 com a classe B só tem as linhas de P004 (SX)', { skip: !enabled }, async () => {
  const { body } = await get(multi.url, 'sector-share', '?abcClass=B');
  assert.equal(body.details.totalUnits, 3);
  assert.equal(body.details.topSector, 'SX');
  close(body.value, 100);
  assert.equal(body.details.unassignedUnits, 0);
});

test('AC40/T39: KPI 5 com a classe A segue os pedidos que contêm uma referência da classe A', { skip: !enabled }, async () => {
  // Pedidos 1 (P001, P003), 2 (P002), 4 (P006) e 5 (P003, P001); o 3 só tem P004 e P005. Multissetor: 1 e 5 → 2 de 4.
  const { body } = await get(multi.url, 'multi-sector-orders', '?abcClass=A');
  assert.equal(body.rule.code, 'pedidos_que_contem');
  assert.match(body.rule.label, /classe A/);
  assert.equal(body.details.orders, 4);
  assert.equal(body.details.multiOrders, 2);
  close(body.value, 50);
});

test('AC40/T39: KPI 5 com a classe B traz todas as linhas do pedido (P004 e P005 sem setor = um setor)', { skip: !enabled }, async () => {
  // Só o pedido 3 contém P004. Tem SX e uma linha sem setor: um único setor, logo 0 %.
  const { body } = await get(multi.url, 'multi-sector-orders', '?abcClass=B');
  assert.equal(body.details.orders, 1);
  assert.equal(body.details.multiOrders, 0);
  close(body.value, 0);
});

// ---------- Frase neutra: guarda de 30 pedidos (ADR 0007, AC18) ----------

test('AC18: com um só setor e menos de 30 pedidos a frase do KPI 4 também é neutra', { skip: !enabled }, async () => {
  const { body } = await get(single.url, 'sector-share');
  assert.match(body.sentence, /menos de 30/);
  assert.match(body.sentence, /2 pedidos/);
  assert.match(body.sentence, /só existe o setor PF/i);
  assert.match(body.sentence, /não distingue situações/);
});

test('AC18: a frase do KPI 4 conta pedidos e não linhas (32 linhas, 2 pedidos continua neutra)', { skip: !enabled }, async () => {
  const { body } = await get(dense.url, 'sector-share');
  assert.equal(body.details.lines, 32);
  assert.equal(body.details.orders, 2);
  assert.match(body.sentence, /menos de 30/);
  assert.match(body.sentence, /2 pedidos/);
});

test('AC18: com 30 ou mais pedidos a frase do KPI 4 deixa de ser neutra, sem recomendação', { skip: !enabled }, async () => {
  const { body } = await get(big.url, 'sector-share');
  assert.equal(body.details.orders, 30);
  assert.equal(body.details.topSector, 'PF');
  close(body.value, (100 * 20) / 31);
  assert.doesNotMatch(body.sentence, /menos de 30/);
  assert.match(body.sentence, /setor PF/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC18: com 30 ou mais pedidos a frase do KPI 5 deixa de ser neutra, sem recomendação', { skip: !enabled }, async () => {
  const { body } = await get(big.url, 'multi-sector-orders');
  assert.equal(body.details.orders, 30);
  assert.equal(body.details.multiOrders, 1);
  close(body.value, 100 / 30);
  assert.doesNotMatch(body.sentence, /menos de 30/);
  assert.match(body.sentence, /1 de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

// ---------- Comparação: sem período comparável (AC15) ----------

test('AC15/T13: KPI 4 e 5 sem filtro de datas dão "sem período comparável" (o mês anterior está fora dos dados)', { skip: !enabled }, async () => {
  // Dados de 5 a 7 de janeiro: o último mês completo é dezembro de 2022 e o anterior, novembro, está antes dos dados.
  for (const endpoint of ['sector-share', 'multi-sector-orders']) {
    const { body } = await get(multi.url, endpoint);
    assert.equal(body.comparison.available, false, endpoint);
    assert.equal(body.comparison.label, 'sem período comparável', endpoint);
    assert.equal(body.comparison.previous, null, endpoint);
  }
});

test('AC15: KPI 4 e 5 sem período anterior comparável quando este começa antes dos dados', { skip: !enabled }, async () => {
  // 6 a 7 de janeiro (2 dias): o anterior seria 4 a 5 de janeiro, que começa antes do primeiro dia com dados (5).
  for (const endpoint of ['sector-share', 'multi-sector-orders']) {
    const { body } = await get(multi.url, endpoint, '?from=2023-01-06&to=2023-01-07');
    assert.equal(body.comparison.available, false, endpoint);
    assert.equal(body.comparison.label, 'sem período comparável', endpoint);
  }
});

test('AC15: sem valor no período anterior o KPI 4 fala de unidades e o KPI 5 de pedidos', { skip: !enabled }, async () => {
  // Classe B: só P004, no pedido 3 (6 jan). Com o filtro de 7 jan o valor atual e o anterior não existem para o setor principal.
  const q = '?from=2023-01-07&to=2023-01-07&abcClass=B';
  const k4 = await get(multi.url, 'sector-share', q);
  assert.equal(k4.body.comparison.available, false);
  assert.match(k4.body.comparison.label, /sem unidades no período/);
  assert.doesNotMatch(k4.body.comparison.label, /pedidos/);
  const k5 = await get(multi.url, 'multi-sector-orders', q);
  assert.equal(k5.body.comparison.available, false);
  assert.match(k5.body.comparison.label, /sem pedidos no período/);
});

// ---------- Validação e contrato (AC29, AC28) ----------

test('AC29/T28: parâmetros inválidos nos KPI 4 e 5 dão 400 genérico', { skip: !enabled }, async () => {
  for (const endpoint of ['sector-share', 'multi-sector-orders']) {
    const { res, body } = await get(multi.url, endpoint, '?from=2023-03-01&to=2023-01-01');
    assert.equal(res.status, 400);
    assert.deepEqual(body, { statusCode: 400, message: 'Pedido inválido' });
  }
});

test('AC28/T27: o documento OpenAPI descreve os KPI 4 e 5', { skip: !enabled }, async () => {
  const res = await fetch(`${multi.url}/openapi.json`);
  const doc = await res.json();
  assert.ok(doc.paths['/kpis/sector-share']?.get, 'endpoint do KPI 4 em falta');
  assert.ok(doc.paths['/kpis/multi-sector-orders']?.get, 'endpoint do KPI 5 em falta');
  assert.ok(doc.components.schemas.SectorShareResponse);
  assert.ok(doc.components.schemas.MultiSectorOrdersResponse);
});
