export interface DbConfig {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
}

export interface AppOptions {
  db: DbConfig;
  /** Esquema PostgreSQL onde estão as tabelas limpas (os testes usam um esquema próprio). */
  schema: string;
  /** Única origem (frontend) autorizada pelo CORS. */
  frontendOrigin: string;
  /** Silencia o registo de erros do servidor (testes). */
  quiet?: boolean;
}

/** Lê a configuração das variáveis de ambiente. Nada de segredos no código. */
export function configFromEnv(env: NodeJS.ProcessEnv = process.env): AppOptions {
  return {
    db: {
      host: env.POSTGRES_HOST ?? 'localhost',
      port: Number(env.POSTGRES_PORT ?? 5432),
      user: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
      database: env.POSTGRES_DB,
    },
    schema: env.DB_SCHEMA ?? 'public',
    frontendOrigin: env.FRONTEND_ORIGIN ?? 'http://localhost:3000',
  };
}
