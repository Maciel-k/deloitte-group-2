// Seam principal: API HTTP sobre um PostgreSQL real, carregado pelo ETL com um conjunto manual pequeno.
// Precisa das variáveis POSTGRES_* e da base a correr (docker compose up -d --wait); sem isso ignora.
// Os valores esperados foram calculados à mão (ADR 0003) antes da implementação.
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
const SCHEMA = 'api_test_abc';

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
  const dir = mkdtempSync(path.join(tmpdir(), 'abc-'));
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    let lines = [];
    if (f.file === 'Customer_Order.csv') lines = orderLines;
    if (f.file === 'Product.csv') lines = productLines;
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...lines].join('\r\n') + '\r\n');
  }
  return dir;
}

const line = (n, ref, qty) => `C1;${n};1;${ref};9;${qty};10/01/2023 08:00;10;Operator_1`;

// Conjunto manual. Unidades por referência (total 105):
//   Q01 45 · Q02 40 · Q03 10 · Q04 5 · Q05 5 · Q06 0 (só em Product, sem encomendas)
// Ordem: unidades decrescentes, empate por Reference ascendente (Q04 antes de Q05).
// Acumulado antes da referência (% do total):
//   Q01  0,00 %  → A      Q02 42,86 % → A (atravessa 80 %, fica A)
//   Q03 80,95 %  → B      (não é < 80 %)
//   Q04 90,48 %  → B      Q05 95,24 % → C  (não é < 95 %)
//   Q06 100 %    → C
// ABCCOD fornecida vs calculada: Q01 A=A ✓, Q02 B≠A, Q03 B=B ✓, Q04 A≠B, Q05 C=C ✓, Q06 A≠C → 3 de 6.
// Acumulado depois (%): Q01 42,8571 · Q02 80,9524 · Q03 90,4762 · Q04 95,2381 · Q05 100 · Q06 100.
// Classes: A 2 referências, 85 unidades, 80,9524 %; B 2 refs, 15 un., 14,2857 %; C 2 refs, 5 un., 4,7619 %.
const ORDERS = [
  line(1, 'Q01', 45),
  line(2, 'Q02', 40),
  line(3, 'Q03', 10),
  line(4, 'Q04', 5),
  line(5, 'Q05', 5),
];
const PRODUCTS = ['Q01;A;PF', 'Q02;B;PF', 'Q03;B;PF', 'Q04;A;PF', 'Q05;C;PF', 'Q06;A;PF'];

let server;
let base;
let body;

async function load() {
  const client = new pg.Client(dbConfig);
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await runEtl(client, { dataDir: makeDir(ORDERS, PRODUCTS), schema: SCHEMA });
  } finally {
    await client.end();
  }
}

before(async () => {
  if (!enabled) return;
  await load();
  const app = await createApp({ db: dbConfig, schema: SCHEMA, frontendOrigin: ORIGIN, quiet: true });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  server = app;
  base = url.replace('[::1]', 'localhost');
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
  const res = await fetch(`${base}/kpis/abc${qs}`);
  return { res, body: await res.json() };
};
const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('AC1/T01: curva por referência com empate no limite e referência que atravessa os 80 %', { skip: !enabled }, async () => {
  const { res, body: b } = await get();
  assert.equal(res.status, 200);
  body = b;
  const expected = [
    { reference: 'Q01', rank: 1, units: 45, cumPct: 42.8571, abcClass: 'A' },
    { reference: 'Q02', rank: 2, units: 40, cumPct: 80.9524, abcClass: 'A' },
    { reference: 'Q03', rank: 3, units: 10, cumPct: 90.4762, abcClass: 'B' },
    { reference: 'Q04', rank: 4, units: 5, cumPct: 95.2381, abcClass: 'B' },
    { reference: 'Q05', rank: 5, units: 5, cumPct: 100, abcClass: 'C' },
    { reference: 'Q06', rank: 6, units: 0, cumPct: 100, abcClass: 'C' },
  ];
  assert.equal(b.details.curve.length, expected.length);
  expected.forEach((e, i) => {
    const got = b.details.curve[i];
    assert.equal(got.reference, e.reference);
    assert.equal(got.rank, e.rank);
    assert.equal(got.units, e.units);
    assert.equal(got.abcClass, e.abcClass, `classe de ${e.reference}`);
    close(got.cumPct, e.cumPct);
  });
});

test('AC1/T01: classes fixas com n.º de referências, unidades e participação', { skip: !enabled }, async () => {
  const classes = Object.fromEntries(body.details.classes.map((c) => [c.abcClass, c]));
  assert.equal(classes.A.references, 2);
  assert.equal(classes.A.units, 85);
  close(classes.A.sharePct, 80.9524);
  assert.equal(classes.B.references, 2);
  assert.equal(classes.B.units, 15);
  close(classes.B.sharePct, 14.2857);
  assert.equal(classes.C.references, 2);
  assert.equal(classes.C.units, 5);
  close(classes.C.sharePct, 4.7619);
});

test('AC3/T03: contagem de ABCCOD coincidente com a classe calculada', { skip: !enabled }, async () => {
  assert.equal(body.details.references, 6);
  assert.equal(body.details.withAbcCod, 6);
  assert.equal(body.details.matches, 3);
  assert.equal(body.value, 3);
  const pairs = body.details.curve.map((p) => [p.reference, p.abcCod, p.abcClass]);
  assert.deepEqual(pairs, [
    ['Q01', 'A', 'A'],
    ['Q02', 'B', 'A'],
    ['Q03', 'B', 'B'],
    ['Q04', 'A', 'B'],
    ['Q05', 'C', 'C'],
    ['Q06', 'A', 'C'],
  ]);
});

test('AC2/T02: nenhum filtro altera a classe nem a curva', { skip: !enabled }, async () => {
  const { body: unfiltered } = await get();
  for (const qs of [
    '?from=2030-01-01',
    '?to=2023-01-09',
    '?product=Q02',
    '?product=Q06',
    '?abcClass=C',
    '?from=2023-01-10&to=2023-01-10&abcClass=A',
  ]) {
    const { res, body: filtered } = await get(qs);
    assert.equal(res.status, 200, qs);
    assert.deepEqual(filtered, unfiltered, `filtro ${qs} alterou a ABC`);
  }
});

test('AC3/AC18: envelope com regra de convenção, comparação, limitação e frase gerada', { skip: !enabled }, async () => {
  assert.equal(body.unit, 'referências com ABCCOD igual à classe calculada');
  assert.deepEqual(body.comparison, { available: false, label: 'sem período comparável' });
  assert.equal(body.empty, false);
  assert.equal(body.rule.code, 'nao_aplicavel');
  assert.match(body.rule.label, /fixo/i);
  assert.match(body.limitation, /3 de 6/);
  assert.match(body.limitation, /80\/95|convenção/i);
  assert.equal(typeof body.context, 'string');
  assert.match(body.sentence, /classe A/);
  assert.match(body.sentence, /3 de 6/);
});
