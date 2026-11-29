import 'reflect-metadata';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildDocument, createApp } from './app';
import { configFromEnv } from './config';

// Gera docs/openapi.json a partir do código (não precisa da base de dados: o pool é lazy).
async function main() {
  const app = await createApp({ ...configFromEnv(), quiet: true });
  const out = path.resolve(__dirname, '../../../docs/openapi.json');
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(buildDocument(app), null, 2) + '\n');
  await app.close();
  console.log(`OpenAPI escrito em ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
