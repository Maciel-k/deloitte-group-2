import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { runEtl } from './etl.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const need = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Falta a variável de ambiente ${k} (ver .env.example)`);
  return v;
};

const client = new pg.Client({
  host: process.env.POSTGRES_HOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  user: need('POSTGRES_USER'),
  password: need('POSTGRES_PASSWORD'),
  database: need('POSTGRES_DB'),
});

try {
  await client.connect();
  const dataDir = path.resolve(root, process.env.DATA_DIR ?? 'data');
  const summary = await runEtl(client, { dataDir });
  console.table(summary.map(({ sha256, ...r }) => ({ ...r, sha256: sha256.slice(0, 12) + '…' })));
} catch (e) {
  console.error('ETL falhou:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
