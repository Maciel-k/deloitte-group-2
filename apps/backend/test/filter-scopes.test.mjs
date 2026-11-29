// Seam: API HTTP sobre PostgreSQL real, carregado pelo ETL (ADR 0004: três semânticas de filtro).
// Ignora se não há variáveis POSTGRES_* (ver units-per-order.test.mjs).
// Conjunto manual (referências A, B, C; ondas 10 e 11):
//  pedido 1: A 5 + B 10 = 15  (05/01, onda 10)
//  pedido 2: A 3        = 3   (06/01, onda 10)
//  pedido 3: C 1        = 1   (06/01, onda 11)
//  pedido 4: B 2        = 2   (07/01, onda 10)   onda 10 contém A mas este pedido não
// Picks: 4 na onda 10, 2 na onda 11. Totais: A 8, B 12, C 1 → B (A), A (A, antes 57 %), C (C, antes 95,2 %).
//
// Filtro produto A:
//   linhas  → 8 unidades; pedidos que contêm → pedidos 1 e 2: 18 unidades, 9 por pedido;
//   ondas que contêm → onda 10: pedidos 1, 2, 4 (20 unidades) e 4 picks.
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
const SCHEMA = 'api_test_scopes';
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
const ORDERS = [
  'C1;1;1;A;9;5;05/01/2023 08:00;10;Op',
  'C1;1;1;B;9;10;05/01/2023 08:00;10;Op',
  'C1;2;1;A;9;3;06/01/2023 09:00;10;Op',
  'C1;3;1;C;9;1;06/01/2023 10:00;11;Op',
  'C1;4;1;B;9;2;07/01/2023 10:00;10;Op',
];
const PICKS = ['10;A;9;1;A-01;Op', '10;A;9;1;A-01;Op', '10;B;9;1;B-01;Op', '10;B;9;1;B-01;Op', '11;C;9;1;C-01;Op', '11;C;9;1;C-01;Op'];
const PRODUCTS = ['A;A;PF', 'B;A;PF', 'C;C;PF'];

function makeDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'scopes-'));
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    const lines = { 'Customer_Order.csv': ORDERS, 'Picking_Wave.csv': PICKS, 'Product.csv': PRODUCTS }[f.file] ?? [];
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...lines].join('\r\n') + '\r\n');
  }
  return dir;
}

let server;
let base;

before(async () => {
  if (!enabled) return;
  const client = new pg.Client(dbConfig);
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await runEtl(client, { dataDir: makeDir(), schema: SCHEMA });
  } finally {
    await client.end();
  }
  server = await createApp({ db: dbConfig, schema: SCHEMA, frontendOrigin: 'http://localhost:3000', quiet: true });
  await server.listen(0, '127.0.0.1');
  base = (await server.getUrl()).replace('[::1]', 'localhost');
});

after(async () => {
  if (server) await server.close();
  if (!enabled) return;
  const c = new pg.Client(dbConfig);
  await c.connect();
  await c.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
  await c.end();
});

const get = async (qs = '') => {
  const res = await fetch(`${base}/filters/scopes${qs}`);
  return { res, body: await res.json() };
};

test('sem filtros: regra não aplicável nas três semânticas', { skip: !enabled }, async () => {
  const { body } = await get();
  assert.equal(body.empty, false);
  assert.equal(body.lines.rule.code, 'nao_aplicavel');
  assert.equal(body.orders.rule.code, 'nao_aplicavel');
  assert.equal(body.waves.rule.code, 'nao_aplicavel');
  assert.equal(body.lines.units, 21);
  assert.equal(body.orders.orders, 4);
  assert.equal(body.waves.waves, 2);
  assert.equal(body.waves.picks, 6);
});

test('AC10/T09: produto A nas três semânticas', { skip: !enabled }, async () => {
  const { body } = await get('?product=A');
  assert.equal(body.lines.rule.code, 'linhas');
  assert.equal(body.lines.units, 8);
  assert.equal(body.orders.rule.code, 'pedidos_que_contem');
  assert.equal(body.orders.orders, 2);
  assert.equal(body.orders.units, 18);
  assert.equal(body.orders.unitsPerOrder, 9);
  assert.equal(body.waves.rule.code, 'ondas_que_contem');
  assert.equal(body.waves.waves, 1);
  assert.equal(body.waves.orders, 3);
  assert.equal(body.waves.units, 20);
  assert.equal(body.waves.picks, 4);
});

test('AC11: a regra traz rótulo com o filtro aplicado', { skip: !enabled }, async () => {
  const { body } = await get('?product=A');
  assert.match(body.lines.rule.label, /unidades da referência A/);
  assert.match(body.orders.rule.label, /pedidos que contêm .*A/);
  assert.match(body.waves.rule.label, /ondas que contêm .*A/);
});

test('AC40/T39: classe ABC calculada fixa nas três semânticas', { skip: !enabled }, async () => {
  // Classe A = referências A e B; classe C = referência C.
  const a = (await get('?abcClass=A')).body;
  assert.equal(a.lines.units, 20);
  assert.equal(a.orders.orders, 3);
  assert.equal(a.orders.units, 20);
  assert.equal(a.waves.waves, 1);
  assert.equal(a.waves.units, 20);
  const c = (await get('?abcClass=C')).body;
  assert.equal(c.lines.units, 1);
  assert.equal(c.orders.orders, 1);
  assert.equal(c.orders.units, 1);
  assert.equal(c.waves.waves, 1);
  assert.equal(c.waves.orders, 1);
  assert.equal(c.waves.picks, 2);
  assert.match(c.orders.rule.label, /classe C/);
  // classe fixa: um período que só apanha o pedido 2 não recalcula a classe de A (continua A)
  const p = (await get('?abcClass=A&from=2023-01-06&to=2023-01-06')).body;
  assert.equal(p.lines.units, 3);
});

test('produto e classe combinados: linhas pela interseção, pedidos e ondas por "contém" independentes', { skip: !enabled }, async () => {
  const both = (await get('?product=A&abcClass=A')).body;
  assert.equal(both.lines.units, 8);
  assert.equal(both.orders.units, 18);
  assert.equal(both.waves.units, 20);
  const none = (await get('?product=A&abcClass=C')).body;
  assert.equal(none.empty, true);
});

test('AC9/T08: período por data de criação do pedido, extremos incluídos', { skip: !enabled }, async () => {
  const { body } = await get('?from=2023-01-06&to=2023-01-07');
  assert.equal(body.orders.orders, 3);
  assert.equal(body.lines.units, 6);
  const one = (await get('?from=2023-01-05&to=2023-01-05')).body;
  assert.equal(one.orders.orders, 1);
  assert.equal(one.orders.units, 15);
});

test('AC12/T10: filtro sem resultados devolve resposta vazia explícita', { skip: !enabled }, async () => {
  const { res, body } = await get('?product=ZZZ');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.lines.units, 0);
  assert.equal(body.orders.orders, 0);
  assert.equal(body.orders.unitsPerOrder, null);
  assert.equal(body.waves.waves, 0);
});

test('parâmetros inválidos dão 400 genérico', { skip: !enabled }, async () => {
  for (const qs of ['?from=abc', '?abcClass=Z', "?product=x'%3B--", '?from=2023-03-01&to=2023-01-01']) {
    const { res, body } = await get(qs);
    assert.equal(res.status, 400, qs);
    assert.deepEqual(Object.keys(body).sort(), ['message', 'statusCode']);
  }
});
