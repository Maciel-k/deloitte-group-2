// Seam principal: ETL sobre um PostgreSQL real (Docker Compose). Precisa das variáveis
// POSTGRES_* no ambiente e da base a correr; sem isso os testes são ignorados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { runEtl } from '../src/etl.mjs';
import { FILES } from '../src/files.mjs';

const enabled = process.env.POSTGRES_USER && process.env.POSTGRES_PASSWORD && process.env.POSTGRES_DB;
const SCHEMA = 'etl_test';

const header = {
  'Customer_Order.csv': 'codCustomer;orderNumber;orderToCollect;Reference;Size (US);quantity (units);creationDate;waveNumber;operator',
  'Picking_Wave.csv': 'waveNumber;reference;Size (US);quantityToPick (units);locations;operator',
  'Product.csv': 'Reference;ABCCOD;Sector',
  'Storage_Location.csv': 'originalLocation,position,x,y,z',
  'Support_Points_Navigation.csv': 'points_specified;labels',
};
const body = {
  'Customer_Order.csv': [
    'C0000016            ;1;1;REF1;9;6;19/10/2023 07:18;10;Operator_1',
    'C0000016            ;1;2;REF2;105;0;19/10/2023 07:18;10;Operator_1',
    'C0000017            ;2;1;REF1;;1;20/10/2023 08:00;11;Operator_2',
  ],
  'Picking_Wave.csv': ['10;REF1;9;1;H-06-13     ;Operator_1', '10;REF1;9.5;1;RC-01       ;Operator_1'],
  'Product.csv': ['REF1;A;PF      ', 'REF2;B;PF      '],
  'Storage_Location.csv': ['H-06-13,"1, 2, 3",1,2,3'],
  'Support_Points_Navigation.csv': ['(1, 2, 3);LC-01'],
};

function makeDir(extraOrderLines = [], overrides = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'etl-'));
  for (const f of FILES) {
    const h = header[f.file] ?? ['location', 'class', ...Array.from({ length: 18 }, (_, i) => i + 1)].join(f.delimiter);
    const lines = overrides[f.file] ?? body[f.file] ?? [];
    const all = f.file === 'Customer_Order.csv' ? [...lines, ...extraOrderLines] : lines;
    writeFileSync(path.join(dir, f.file), '﻿' + [h, ...all].join('\r\n') + '\r\n');
  }
  return dir;
}

// Os ficheiros de política têm 20 (ou 19) colunas no cabeçalho; ajusta-se o cabeçalho de teste.
function fixHeaders(dir) {
  for (const f of FILES.filter((x) => !header[x.file])) {
    writeFileSync(path.join(dir, f.file), f.columns.join(f.delimiter) + '\r\n');
  }
}

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

async function withClient(fn) {
  const client = new pg.Client({
    host: process.env.POSTGRES_HOST ?? 'localhost',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
  });
  await client.connect();
  try {
    await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    return await fn(client);
  } finally {
    await client.end();
  }
}

const count = async (c, t) => Number((await c.query(`SELECT count(*) FROM ${SCHEMA}.${t}`)).rows[0].count);

// Sequencial: um cliente pg não deve ter várias queries em simultâneo.
const countAll = async (c) => {
  const out = [];
  for (const f of FILES) out.push(await count(c, f.table));
  return out;
};

test('AC21/AC22: carrega os 9 ficheiros, originais intactos, recarga idempotente', { skip: !enabled }, async () => {
  const dir = makeDir();
  fixHeaders(dir);
  const before = FILES.map((f) => sha(path.join(dir, f.file)));
  await withClient(async (c) => {
    const first = await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const counts1 = await countAll(c);
    await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const counts2 = await countAll(c);
    assert.deepEqual(counts1, counts2);
    assert.equal(counts1[0], 3);
    assert.equal(first.length, 9);
    // nome do ficheiro e n.º da linha (cabeçalho = linha 1)
    const r = await c.query(`SELECT source_file, line_no, cod_customer FROM ${SCHEMA}.stg_customer_order ORDER BY line_no`);
    assert.deepEqual(r.rows.map((x) => [x.source_file, x.line_no]), [['Customer_Order.csv', 2], ['Customer_Order.csv', 3], ['Customer_Order.csv', 4]]);
    assert.equal(r.rows[0].cod_customer, 'C0000016            '); // sem alterar o padding
  });
  assert.deepEqual(FILES.map((f) => sha(path.join(dir, f.file))), before);
});

test('AC23/AC24: linhas inválidas vão para rejeitados; lidas = carregadas + rejeitadas; registo de importação', { skip: !enabled }, async () => {
  const dir = makeDir([
    'C1;3;1;REF1;9;1;31/02/2023 07:18;12;Operator_1', // data
    'C1;4;1;REF1;9;1.5;19/10/2023 07:18;12;Operator_1', // número
    'C1;5;1;REF1;999;1;19/10/2023 07:18;12;Operator_1', // tamanho
    'C1;6;1;REF1;9', // n.º de colunas
  ]);
  fixHeaders(dir);
  await withClient(async (c) => {
    const summary = await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const co = summary.find((s) => s.file === 'Customer_Order.csv');
    assert.equal(co.read, 7);
    assert.equal(co.loaded, 3);
    assert.equal(co.rejected, 4);
    assert.equal(co.read, co.loaded + co.rejected);
    const rej = await c.query(`SELECT line_no, raw_line, reason FROM ${SCHEMA}.etl_rejected ORDER BY line_no`);
    assert.equal(rej.rows.length, 4);
    assert.equal(rej.rows[3].raw_line, 'C1;6;1;REF1;9');
    assert.ok(rej.rows.every((r) => r.reason));
    const imp = (await c.query(`SELECT * FROM ${SCHEMA}.etl_import WHERE source_file='Customer_Order.csv'`)).rows[0];
    assert.equal(imp.sha256, sha(path.join(dir, 'Customer_Order.csv')));
    assert.equal(imp.rows_read, 7);
    assert.equal(imp.rows_loaded, 3);
    assert.equal(imp.rows_rejected, 4);
    assert.ok(imp.id && imp.started_at && imp.finished_at && imp.etl_version);
  });
});

const q = async (c, sql) => (await c.query(sql)).rows;

test('AC25/T24: tamanhos na camada limpa, numéricos e com marca "escala não-US"', { skip: !enabled }, async () => {
  const dir = makeDir([], {
    'Customer_Order.csv': [
      'C1                  ;1;1;REF1;9;1;19/10/2023 07:18;10;Operator_1',
      'C1                  ;1;2;REF1;105;1;19/10/2023 07:18;10;Operator_1',
      'C1                  ;1;3;REF1;35;1;19/10/2023 07:18;10;Operator_1',
      'C1                  ;1;4;REF1;260;1;19/10/2023 07:18;10;Operator_1',
      'C1                  ;1;5;REF1;;1;19/10/2023 07:18;10;Operator_1',
      'C1                  ;1;6;REF1;10;1;19/10/2023 07:18;10;Operator_1',
    ],
    'Picking_Wave.csv': ['10;REF1;10.0;1;H-06-13     ;Operator_1', '10;REF1;3.5;1;H-06-13     ;Operator_1'],
  });
  fixHeaders(dir);
  await withClient(async (c) => {
    await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const o = await q(c, `SELECT size::text AS size, size_non_us FROM ${SCHEMA}.clean_customer_order ORDER BY source_line_no`);
    assert.deepEqual(o.map((r) => [r.size, r.size_non_us]), [['9', false], ['10.5', false], ['3.5', false], ['260', true], [null, false], ['10', false]]);
    // 10 (encomendas) e 10.0 (picking) são o mesmo tamanho, comparado numericamente
    const j = await q(c, `SELECT count(*)::int AS n FROM ${SCHEMA}.clean_customer_order o JOIN ${SCHEMA}.clean_picking_wave p ON p.size = o.size`);
    assert.equal(j[0].n, 2); // 10 = 10.0 e 3.5 = 3.5
  });
});

test('AC26/T25: sem deduplicação, com chave substituta e sem padding', { skip: !enabled }, async () => {
  const dup = 'C1                  ;1;1;REF1;9;0;19/10/2023 07:18;10;Operator_1';
  const dir = makeDir([], { 'Customer_Order.csv': [dup, dup, dup, 'C1;7;1;REF1;9;1;31/02/2023 07:18;10;Operator_1'] });
  fixHeaders(dir);
  await withClient(async (c) => {
    const s = await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const co = s.find((x) => x.file === 'Customer_Order.csv');
    const rows = await q(c, `SELECT id, cod_customer, quantity FROM ${SCHEMA}.clean_customer_order ORDER BY id`);
    assert.equal(rows.length, co.read - co.rejected);
    assert.equal(rows.length, 3);
    assert.equal(new Set(rows.map((r) => String(r.id))).size, 3);
    assert.ok(rows.every((r) => r.cod_customer === 'C1' && r.quantity === 0));
  });
});

test('AC1/T01: tabela ABC (empate, travessia dos 80 %, ABCCOD, idempotente)', { skip: !enabled }, async () => {
  const line = (ref, qty, n) => `C1;${n};1;${ref};9;${qty};19/10/2023 07:18;10;Operator_1`;
  const dir = makeDir([], {
    'Customer_Order.csv': [
      line('P1', 30, 1), line('P1', 20, 2), line('P2', 34, 3), line('P3', 6, 4), line('P3', 0, 5),
      line('P4', 4, 6), line('P6', 3, 7), line('P5', 3, 8), // P5 e P6 empatam; P5 vem primeiro
    ],
    'Product.csv': ['P1;A;PF', 'P2;A;PF', 'P3;B;PF', 'P4;C;PF', 'P5;C;PF', 'P6;C;PF', 'P7;C;PF'],
  });
  fixHeaders(dir);
  await withClient(async (c) => {
    const abc = () => q(c, `SELECT reference, units::int AS units, cum_pct::float AS cum_pct, abc_class, abc_cod FROM ${SCHEMA}.abc_reference ORDER BY rank`);
    await runEtl(c, { dataDir: dir, schema: SCHEMA });
    const first = await abc();
    assert.deepEqual(first.map((r) => [r.reference, r.units, r.cum_pct, r.abc_class, r.abc_cod]), [
      ['P1', 50, 50, 'A', 'A'],
      ['P2', 34, 84, 'A', 'A'], // atravessa os 80 %: fica A
      ['P3', 6, 90, 'B', 'B'],
      ['P4', 4, 94, 'B', 'C'],
      ['P5', 3, 97, 'B', 'C'], // antes = 94 % < 95 %
      ['P6', 3, 100, 'C', 'C'], // empate com P5: Reference ascendente
      ['P7', 0, 100, 'C', 'C'],
    ]);
    await runEtl(c, { dataDir: dir, schema: SCHEMA });
    assert.deepEqual(await abc(), first);
  });
});

const realDir = path.resolve(import.meta.dirname, '../../../data');
test('AC25/AC26 nos dados reais: nada rejeitado e linhas limpas = linhas do CSV', { skip: !enabled }, async () => {
  await withClient(async (c) => {
    const s = await runEtl(c, { dataDir: realDir, schema: SCHEMA });
    for (const f of ['Customer_Order.csv', 'Picking_Wave.csv', 'Product.csv', 'Storage_Location.csv']) {
      assert.equal(s.find((x) => x.file === f).rejected, 0, f);
    }
    const co = s.find((x) => x.file === 'Customer_Order.csv');
    assert.equal(await count(c, 'clean_customer_order'), co.read - co.rejected);
    assert.equal(await count(c, 'clean_picking_wave'), s.find((x) => x.file === 'Picking_Wave.csv').loaded);
    assert.equal(await count(c, 'abc_reference'), 208);
    // 0 não classificados: só os tamanhos vazios ficam NULL
    for (const [clean, stg] of [['clean_customer_order', 'stg_customer_order'], ['clean_picking_wave', 'stg_picking_wave']]) {
      const nulls = (await q(c, `SELECT count(*)::int AS n FROM ${SCHEMA}.${clean} WHERE size IS NULL`))[0].n;
      const empties = (await q(c, `SELECT count(*)::int AS n FROM ${SCHEMA}.${stg} WHERE btrim(size) = ''`))[0].n;
      assert.equal(nulls, empties, clean);
    }
  });
});
