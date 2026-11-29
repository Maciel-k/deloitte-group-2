import 'reflect-metadata';
import { configFromEnv } from './config';
import { createApp } from './app';

async function main() {
  const app = await createApp(configFromEnv());
  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
}

main().catch((e) => {
  // Detalhe só no registo do servidor.
  console.error(e);
  process.exit(1);
});
