import { Pool } from 'pg';
import type { AppOptions } from './config';

export const DB_POOL = Symbol('DB_POOL');

/** Pool de ligações. O esquema vai no search_path; o valor é validado, nunca concatenado de input. */
export function createPool({ db, schema }: Pick<AppOptions, 'db' | 'schema'>): Pool {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Esquema inválido');
  return new Pool({ ...db, options: `-c search_path=${schema}` });
}
