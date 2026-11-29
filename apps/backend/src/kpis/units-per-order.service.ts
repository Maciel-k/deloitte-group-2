import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import { toDistribution } from './distribution';
import type { Comparison, DistributionBucket, UnitsPerOrderResponse } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { unitsPerOrderSentence } from './sentence';

// Unidades por pedido (KPI 2): soma de quantity ÷ pedidos distintos, sem deduplicar linhas.
// Filtro de produto e de classe: "pedidos que contêm" (todas as linhas desses pedidos).
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const PER_ORDER = `
WITH filtered AS (
  SELECT o.order_number, o.quantity
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
    AND ($3::text IS NULL OR o.order_number IN (
          SELECT order_number FROM clean_customer_order WHERE reference = $3::text))
    AND ($4::text IS NULL OR o.order_number IN (
          SELECT c.order_number FROM clean_customer_order c
          JOIN abc_reference a ON a.reference = c.reference
          WHERE a.abc_class = $4::text))
), per_order AS (
  SELECT order_number, sum(quantity)::int AS units FROM filtered GROUP BY order_number
)`;

const SUMMARY_SQL = `${PER_ORDER}
SELECT count(*)::int AS orders,
       coalesce(sum(units), 0)::int AS units,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY units)::float8 AS median,
       percentile_cont(0.9) WITHIN GROUP (ORDER BY units)::float8 AS p90
FROM per_order`;

// Faixas: 0 | 1 | 2 | 3 a 5 | 6 a 10 | 11 a 20 | mais de 20 unidades (índices 0..6).
const DISTRIBUTION_SQL = `${PER_ORDER}
SELECT CASE WHEN units = 0 THEN 0 WHEN units = 1 THEN 1 WHEN units = 2 THEN 2
            WHEN units <= 5 THEN 3 WHEN units <= 10 THEN 4 WHEN units <= 20 THEN 5 ELSE 6 END AS bucket,
       count(*)::int AS count
FROM per_order
GROUP BY bucket`;

const DISTRIBUTION_LABELS = ['0', '1', '2', '3 a 5', '6 a 10', '11 a 20', 'mais de 20'];

interface Metric {
  orders: number;
  units: number;
  median: number | null;
  p90: number | null;
  distribution: DistributionBucket[];
}

@Injectable()
export class UnitsPerOrderService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<UnitsPerOrderResponse> {
    const params = filterParams(f);
    const { orders, units, median, p90, distribution } = await this.metric(params);
    const empty = orders === 0;
    const value = empty ? null : units / orders;

    return {
      value,
      unit: 'unidades por pedido',
      comparison: await this.compare(f, params),
      context: empty
        ? 'Sem pedidos no filtro. Data de criação do pedido.'
        : `${orders} pedidos e ${units} unidades encomendadas. Período pela data de criação do pedido.`,
      limitation:
        'Unidades encomendadas, não preparadas. Linhas repetidas mantêm-se, a quantidade 0 vale 0 unidades e um pedido com total 0 conta no denominador.',
      rule: appliedRule('orders', f),
      sentence: unitsPerOrderSentence(empty ? null : { orders, value: value as number, median: median as number, p90: p90 as number }),
      empty,
      details: { orders, units, median, p90, distribution },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SUMMARY_SQL, params);
    const s = rows[0] as { orders: number; units: number; median: number | null; p90: number | null };
    const { rows: dist } = await this.pool.query(DISTRIBUTION_SQL, params);
    return {
      ...s,
      distribution: toDistribution(dist as { bucket: number; count: number }[], DISTRIBUTION_LABELS),
    };
  }

  /** Mesma métrica nos dois períodos da comparação. É um rácio: não se normaliza (AC15). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false });
    const cur = await this.metric([windows.current.from, windows.current.to, product, abcClass]);
    const prev = await this.metric([windows.previous.from, windows.previous.to, product, abcClass]);
    return buildComparison({
      windows,
      current: ratio(cur),
      previous: ratio(prev),
      normalized: false,
    });
  }
}

function ratio(m: Metric): number | null {
  return m.orders === 0 ? null : m.units / m.orders;
}
