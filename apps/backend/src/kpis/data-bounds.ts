import type { Pool } from 'pg';
import type { DataBounds } from './comparison';

// Primeiro e último dia de criação de pedido nos dados (base da comparação temporal, AC15).
const SQL = `
SELECT to_char(min(creation_date), 'YYYY-MM-DD') AS min_day,
       to_char(max(creation_date), 'YYYY-MM-DD') AS max_day
FROM clean_customer_order`;

export async function loadDataBounds(pool: Pool): Promise<DataBounds | null> {
  const { rows } = await pool.query(SQL);
  const r = rows[0] as { min_day: string | null; max_day: string | null };
  return r.min_day && r.max_day ? { minDay: r.min_day, maxDay: r.max_day } : null;
}
