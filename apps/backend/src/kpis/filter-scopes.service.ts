import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import type { FilterScopesResponse } from './filter-scopes.dto';
import { appliedRule, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';

// As três semânticas do filtro (ADR 0004) calculadas sobre o mesmo conjunto de linhas.
//  base    : linhas de encomenda com data de criação do pedido dentro do período (extremos incluídos)
//  matches : linhas de base que casam com o produto e a classe ABC fixa (tabela abc_reference)
//  linhas  → matches; pedidos → todas as linhas dos pedidos que contêm o produto e contêm a classe;
//  ondas   → todas as linhas e picks das ondas que contêm o produto e contêm a classe.
// Todos os valores vão como parâmetros ($n), nunca concatenados (ADR 0010).
const SQL = `
WITH base AS (
  SELECT o.order_number, o.wave_number, o.quantity, o.reference
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
), matches AS (
  SELECT b.* FROM base b
  WHERE ($3::text IS NULL OR b.reference = $3::text)
    AND ($4::text IS NULL OR EXISTS (
          SELECT 1 FROM abc_reference a WHERE a.reference = b.reference AND a.abc_class = $4::text))
), by_product AS (
  SELECT b.order_number, b.wave_number FROM base b WHERE $3::text IS NULL OR b.reference = $3::text
), by_class AS (
  SELECT b.order_number, b.wave_number FROM base b
  WHERE $4::text IS NULL OR EXISTS (
    SELECT 1 FROM abc_reference a WHERE a.reference = b.reference AND a.abc_class = $4::text)
), order_lines AS (
  -- produto e classe são testes independentes de "contém", como em units-per-order
  SELECT b.order_number, b.quantity FROM base b
  WHERE b.order_number IN (SELECT order_number FROM by_product)
    AND b.order_number IN (SELECT order_number FROM by_class)
), wave_set AS (
  SELECT DISTINCT wave_number FROM by_product
  WHERE wave_number IS NOT NULL AND wave_number IN (SELECT wave_number FROM by_class)
), wave_lines AS (
  SELECT b.order_number, b.quantity FROM base b
  WHERE b.wave_number IN (SELECT wave_number FROM wave_set)
)
SELECT
  (SELECT count(*) FROM matches)::int AS line_rows,
  (SELECT coalesce(sum(quantity), 0) FROM matches)::int AS line_units,
  (SELECT count(DISTINCT order_number) FROM order_lines)::int AS order_count,
  (SELECT coalesce(sum(quantity), 0) FROM order_lines)::int AS order_units,
  (SELECT count(*) FROM wave_set)::int AS wave_count,
  (SELECT count(DISTINCT order_number) FROM wave_lines)::int AS wave_orders,
  (SELECT coalesce(sum(quantity), 0) FROM wave_lines)::int AS wave_units,
  (SELECT count(*) FROM clean_picking_wave p WHERE p.wave_number IN (SELECT wave_number FROM wave_set))::int AS wave_picks`;

@Injectable()
export class FilterScopesService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<FilterScopesResponse> {
    const { rows } = await this.pool.query(SQL, filterParams(f));
    const r = rows[0] as Record<string, number>;
    return {
      empty: r.line_rows === 0 && r.order_count === 0 && r.wave_count === 0,
      lines: { rule: appliedRule('lines', f), units: r.line_units },
      orders: {
        rule: appliedRule('orders', f),
        orders: r.order_count,
        units: r.order_units,
        unitsPerOrder: r.order_count === 0 ? null : r.order_units / r.order_count,
      },
      waves: {
        rule: appliedRule('waves', f),
        waves: r.wave_count,
        orders: r.wave_orders,
        units: r.wave_units,
        picks: r.wave_picks,
      },
    };
  }
}
