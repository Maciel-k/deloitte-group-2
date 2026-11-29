import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.mjs';
import { FILES, colName } from './files.mjs';
import { validateRow } from './validate.mjs';

export const ETL_VERSION = '0.2.0';
const SQL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../sql');
const BATCH = 1000;

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`identificador inválido: ${s}`);
  return `"${s}"`;
};

/** SQL de criação, idempotente. Staging é só texto, mais ficheiro, n.º da linha e importação. */
export function schemaSql(schema) {
  const s = ident(schema);
  const stg = FILES.map(
    (f) => `CREATE TABLE IF NOT EXISTS ${s}.${ident(f.table)} (
  id bigserial PRIMARY KEY,
  import_id integer NOT NULL,
  source_file text NOT NULL,
  line_no integer NOT NULL,
  ${f.columns.map((c) => `${ident(colName(c))} text`).join(',\n  ')}
);`,
  );
  return [
    `CREATE SCHEMA IF NOT EXISTS ${s};`,
    `CREATE TABLE IF NOT EXISTS ${s}.etl_import (
  id serial PRIMARY KEY,
  run_id text NOT NULL,
  source_file text NOT NULL,
  sha256 text NOT NULL,
  rows_read integer,
  rows_loaded integer,
  rows_rejected integer,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  etl_version text NOT NULL
);`,
    `CREATE TABLE IF NOT EXISTS ${s}.etl_rejected (
  id bigserial PRIMARY KEY,
  import_id integer NOT NULL,
  source_file text NOT NULL,
  line_no integer NOT NULL,
  raw_line text NOT NULL,
  reason text NOT NULL
);`,
    ...stg,
  ];
}

/**
 * Carrega os 9 CSV de `dataDir` para staging bruto, numa só transação.
 * Cada corrida recarrega tudo (staging e rejeitados limpam-se; o registo de importações acumula).
 * @param {import('pg').Client} client cliente já ligado
 */
export async function runEtl(client, { dataDir, schema = 'public' }) {
  const s = ident(schema);
  const runId = createHash('sha1').update(String(Date.now()) + Math.random()).digest('hex').slice(0, 12);
  const summary = [];

  await client.query('BEGIN');
  try {
    for (const stmt of schemaSql(schema)) await client.query(stmt);
    await client.query(
      `TRUNCATE ${s}.etl_rejected, ${FILES.map((f) => `${s}.${ident(f.table)}`).join(', ')} RESTART IDENTITY`,
    );

    for (const f of FILES) {
      const startedAt = new Date();
      const filePath = path.join(dataDir, f.file);
      const buf = readFileSync(filePath);
      const sha = createHash('sha256').update(buf).digest('hex');
      const records = parseCsv(buf.toString('utf8'), f.delimiter);
      if (records.length === 0) throw new Error(`${f.file}: ficheiro vazio`);

      const [header, ...rows] = records;
      if (header.cells.length !== f.columns.length) {
        throw new Error(`${f.file}: cabeçalho com ${header.cells.length} colunas, esperadas ${f.columns.length}`);
      }

      const { rows: imp } = await client.query(
        `INSERT INTO ${s}.etl_import (run_id, source_file, sha256, started_at, etl_version)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [runId, f.file, sha, startedAt, ETL_VERSION],
      );
      const importId = imp[0].id;

      const good = [];
      const bad = [];
      for (const r of rows) {
        let reason = null;
        if (r.cells.length !== f.columns.length) {
          reason = `n.º de colunas errado: ${r.cells.length}, esperadas ${f.columns.length}`;
        } else if (f.rule) {
          reason = validateRow(f.rule, Object.fromEntries(f.columns.map((c, i) => [c, r.cells[i]])));
        }
        if (reason) bad.push([importId, f.file, r.lineNo, r.raw, reason]);
        else good.push(r);
      }

      const cols = ['import_id', 'source_file', 'line_no', ...f.columns.map(colName)];
      for (let i = 0; i < good.length; i += BATCH) {
        const chunk = good.slice(i, i + BATCH);
        const params = [];
        const tuples = chunk.map((r, ri) => {
          const vals = [importId, f.file, r.lineNo, ...r.cells];
          params.push(...vals);
          return `(${vals.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(',')})`;
        });
        await client.query(
          `INSERT INTO ${s}.${ident(f.table)} (${cols.map(ident).join(',')}) VALUES ${tuples.join(',')}`,
          params,
        );
      }
      for (let i = 0; i < bad.length; i += BATCH) {
        const chunk = bad.slice(i, i + BATCH);
        const params = chunk.flat();
        const tuples = chunk.map((_, ri) => `($${ri * 5 + 1},$${ri * 5 + 2},$${ri * 5 + 3},$${ri * 5 + 4},$${ri * 5 + 5})`);
        await client.query(
          `INSERT INTO ${s}.etl_rejected (import_id, source_file, line_no, raw_line, reason) VALUES ${tuples.join(',')}`,
          params,
        );
      }

      await client.query(
        `UPDATE ${s}.etl_import SET rows_read=$2, rows_loaded=$3, rows_rejected=$4, finished_at=now() WHERE id=$1`,
        [importId, rows.length, good.length, bad.length],
      );
      summary.push({ file: f.file, sha256: sha, read: rows.length, loaded: good.length, rejected: bad.length });
    }
    // Camada limpa e tabela ABC: SQL versionado em sql/, por ordem do nome, no mesmo esquema.
    await client.query(`SET LOCAL search_path TO ${s}`);
    for (const name of readdirSync(SQL_DIR).filter((n) => n.endsWith('.sql')).sort()) {
      await client.query(readFileSync(path.join(SQL_DIR, name), 'utf8'));
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
  return summary;
}
