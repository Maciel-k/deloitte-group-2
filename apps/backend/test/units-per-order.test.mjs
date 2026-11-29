// Seam principal: API HTTP sobre um PostgreSQL real, carregado pelo ETL com CSV pequenos.
// Precisa das variáveis POSTGRES_* e da base a correr (docker compose up -d --wait); sem isso ignora.
// Os valores esperados foram calculados à mão (ver comentários) antes da implementação.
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
const SCHEMAS = { small: 'api_test_small', big: 'api_test_big' };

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
  const dir = mkdtempSync(path.join(tmpdir(), 'api-'));
  for (const f of FILES) {
    const h = header[f.file] ?? f.columns.join(f.delimiter);
    let lines = [];
    if (f.file === 'Customer_Order.csv') lines = orderLines;
    if (f.file === 'Product.csv') lines = productLines;
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...lines].join('\r\n') + '\r\n');
  }
  return dir;
}

const line = (n, ref, qty, date) => `C1;${n};1;${ref};9;${qty};${date};10;Operator_1`;

// Conjunto manual (8 pedidos). Totais por pedido:
//  1: P001 5 + P002 3 = 8     (05/01)
//  2: P001 10 = 10            (06/01)
//  3: P002 0 = 0              (06/01)  pedido com total 0 fica no denominador
//  4: P003 4 + P003 4 = 8     (01/02)  linha repetida mantida
//  5: P002 6 = 6              (28/02 23:59)
//  6: P003 2 = 2              (01/03)
//  7: P001 1 + P003 1 = 2     (01/03)
//  8: P004 30 = 30            (01/03)
// Ordenados: 0 2 2 6 8 8 10 30 → soma 66, n 8, média 8,25, mediana (6+8)/2 = 7,
// p90 (interpolação linear, posição 0,9×7 = 6,3) = 10 + 0,3×(30−10) = 16.
const SMALL_ORDERS = [
  line(1, 'P001', 5, '05/01/2023 08:00'),
  line(1, 'P002', 3, '05/01/2023 08:00'),
  line(2, 'P001', 10, '06/01/2023 09:00'),
  line(3, 'P002', 0, '06/01/2023 10:00'),
  line(4, 'P003', 4, '01/02/2023 00:00'),
  line(4, 'P003', 4, '01/02/2023 00:00'),
  line(5, 'P002', 6, '28/02/2023 23:59'),
  line(6, 'P003', 2, '01/03/2023 08:00'),
  line(7, 'P001', 1, '01/03/2023 09:00'),
  line(7, 'P003', 1, '01/03/2023 09:00'),
  line(8, 'P004', 30, '01/03/2023 10:00'),
];
const PRODUCTS = ['P001;A;PF', 'P002;A;PF', 'P003;B;PF', 'P004;C;PF'];

// Conjunto grande: 30 pedidos de uma linha, quantidades 1..29 e 120.
// Soma 435 − 0 + 120 = 555 (1..29 = 435), média 18,5; mediana (15+16)/2 = 15,5;
// p90: posição 0,9×29 = 26,1 → 27 + 0,1×(28−27) = 27,1.
const BIG_ORDERS = Array.from({ length: 30 }, (_, i) => line(i + 1, 'P001', i === 29 ? 120 : i + 1, '10/03/2023 08:00'));

let server;
let base;
let origins;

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

async function start(schema, origin = ORIGIN) {
  const app = await createApp({ db: dbConfig, schema, frontendOrigin: origin, quiet: true });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  return { app, url: url.replace('[::1]', 'localhost') };
}

before(async () => {
  if (!enabled) return;
  await load(SCHEMAS.small, SMALL_ORDERS);
  await load(SCHEMAS.big, BIG_ORDERS);
  server = await start(SCHEMAS.small);
  base = server.url;
  origins = await start(SCHEMAS.big);
});

after(async () => {
  if (server) await server.app.close();
  if (origins) await origins.app.close();
  if (!enabled) return;
  const c = new pg.Client(dbConfig);
  await c.connect();
  for (const s of Object.values(SCHEMAS)) await c.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  await c.end();
});

const get = async (b, qs = '', headers = {}) => {
  const res = await fetch(`${b}/kpis/units-per-order${qs}`, { headers });
  return { res, body: await res.json() };
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('AC4/T04: unidades por pedido, mediana e p90 (qtd 0 e total 0 no denominador)', { skip: !enabled }, async () => {
  const { res, body } = await get(base);
  assert.equal(res.status, 200);
  assert.equal(body.empty, false);
  close(body.value, 8.25);
  assert.equal(body.details.orders, 8);
  assert.equal(body.details.units, 66);
  close(body.details.median, 7);
  close(body.details.p90, 16);
});

test('AC8/T07: envelope com valor, unidade, comparação, contexto, regra, limitação e frase', { skip: !enabled }, async () => {
  const { body } = await get(base);
  assert.equal(body.unit, 'unidades por pedido');
  // Sem filtro: último mês completo (fevereiro) contra janeiro, que começa a 05/01 e não é comparável.
  assert.deepEqual(body.comparison, {
    available: false,
    label: 'sem período comparável',
    normalized: false,
    previous: null,
    previousPeriod: null,
    changePct: null,
  });
  assert.equal(typeof body.context, 'string');
  assert.ok(body.context.length > 0);
  assert.equal(typeof body.limitation, 'string');
  assert.equal(body.rule.code, 'nao_aplicavel');
  assert.equal(typeof body.rule.label, 'string');
  assert.equal(typeof body.sentence, 'string');
});

test('AC9/T08: período por data de criação do pedido, extremos incluídos', { skip: !enabled }, async () => {
  // 01/02 00:00 e 28/02 23:59 estão dentro: pedidos 4 (8) e 5 (6) → 14 unidades, n 2, média 7,
  // mediana 7, p90 = 6 + 0,9×(8−6) = 7,8
  const { body } = await get(base, '?from=2023-02-01&to=2023-02-28');
  assert.equal(body.details.orders, 2);
  assert.equal(body.details.units, 14);
  close(body.value, 7);
  close(body.details.p90, 7.8);
});

test('AC10/T09: produto = pedidos que contêm, com todas as linhas desses pedidos', { skip: !enabled }, async () => {
  // P001 está nos pedidos 1 (8), 2 (10) e 7 (2): 20 unidades, n 3, média 20/3, mediana 8, p90 = 8 + 0,8×2 = 9,6
  const { body } = await get(base, '?product=P001');
  assert.equal(body.rule.code, 'pedidos_que_contem');
  assert.match(body.rule.label, /P001/);
  assert.equal(body.details.orders, 3);
  assert.equal(body.details.units, 20);
  close(body.value, 20 / 3);
  close(body.details.median, 8);
  close(body.details.p90, 9.6);
});

test('AC40/T39: classe ABC calculada fixa, pedidos que contêm uma referência da classe', { skip: !enabled }, async () => {
  // ABC: P004 30 (A), P001 16 (A), P003 11 (A, acumulado antes 69,7 %), P002 9 (B, antes 86,4 %).
  // Classe B = P002, nos pedidos 1 (8), 3 (0) e 5 (6): 14 unidades, n 3.
  const { body } = await get(base, '?abcClass=B');
  assert.equal(body.rule.code, 'pedidos_que_contem');
  assert.equal(body.details.orders, 3);
  assert.equal(body.details.units, 14);
});

test('AC12/T10: filtro sem resultados devolve resposta vazia explícita, não erro', { skip: !enabled }, async () => {
  const { res, body } = await get(base, '?product=P999');
  assert.equal(res.status, 200);
  assert.equal(body.empty, true);
  assert.equal(body.value, null);
  assert.equal(body.details.orders, 0);
  assert.match(body.sentence, /sem dados para este filtro/i);
});

test('AC18/T18: frase neutra com menos de 30 pedidos, sem recomendar', { skip: !enabled }, async () => {
  const { body } = await get(base);
  assert.match(body.sentence, /8 pedidos/);
  assert.match(body.sentence, /menos de 30/);
  assert.match(body.sentence, /8,25/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
});

test('AC18/T18: frase calculada dos valores com 30 ou mais pedidos', { skip: !enabled }, async () => {
  const { body } = await get(origins.url);
  assert.equal(body.details.orders, 30);
  close(body.value, 18.5);
  close(body.details.median, 15.5);
  close(body.details.p90, 27.1);
  assert.match(body.sentence, /18,5/);
  assert.match(body.sentence, /15,5/);
  assert.match(body.sentence, /27,1/);
  assert.doesNotMatch(body.sentence, /menos de 30/);
  assert.doesNotMatch(body.sentence, /recomend|deve|devia|reorganiz/i);
  // a frase muda com os filtros
  const filtered = await get(origins.url, '?from=2023-03-11&to=2023-03-12');
  assert.equal(filtered.body.empty, true);
  assert.notEqual(filtered.body.sentence, body.sentence);
});

test('AC29/T28: input inválido devolve 400 genérico', { skip: !enabled }, async () => {
  for (const qs of ['?from=abc', '?to=2023-13-45', '?from=2023-03-01&to=2023-01-01', "?product=x'%3B%20DROP%20TABLE%20a--", '?abcClass=Z', '?desconhecido=1']) {
    const { res, body } = await get(base, qs);
    assert.equal(res.status, 400, qs);
    assert.deepEqual(Object.keys(body).sort(), ['message', 'statusCode']);
    assert.equal(body.statusCode, 400);
    assert.doesNotMatch(JSON.stringify(body), /from|product|abcClass|desconhecido|class-validator|property/i, qs);
  }
});

test('AC29/T28: origem não permitida é bloqueada; a permitida recebe o cabeçalho CORS', { skip: !enabled }, async () => {
  const bad = await get(base, '', { Origin: 'http://evil.example' });
  assert.equal(bad.res.status, 403);
  assert.equal(bad.res.headers.get('access-control-allow-origin'), null);
  const ok = await get(base, '', { Origin: ORIGIN });
  assert.equal(ok.res.status, 200);
  assert.equal(ok.res.headers.get('access-control-allow-origin'), ORIGIN);
});

test('AC29/T28: erro interno devolve mensagem genérica sem stack, SQL, tabelas ou caminhos', { skip: !enabled }, async () => {
  const broken = await start('api_test_inexistente');
  try {
    const { res, body } = await get(broken.url);
    assert.equal(res.status, 500);
    assert.deepEqual(body, { statusCode: 500, message: 'Erro interno' });
    const missing = await fetch(`${broken.url}/nao-existe`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { statusCode: 404, message: 'Não encontrado' });
  } finally {
    await broken.app.close();
  }
});

test('AC28/T27: o documento OpenAPI descreve o endpoint e os parâmetros', { skip: !enabled }, async () => {
  const res = await fetch(`${base}/openapi.json`);
  assert.equal(res.status, 200);
  const doc = await res.json();
  assert.ok(doc.openapi);
  const op = doc.paths['/kpis/units-per-order']?.get;
  assert.ok(op, 'endpoint em falta');
  const names = (op.parameters ?? []).map((p) => p.name).sort();
  assert.deepEqual(names, ['abcClass', 'from', 'product', 'to']);
  assert.ok(op.responses['200']);
  assert.ok(doc.components.schemas.UnitsPerOrderResponse);
});
