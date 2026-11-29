import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import { toDistribution } from './distribution';
import type { Comparison, DistributionBucket, OrdersPerWaveResponse } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { ordersPerWaveSentence } from './sentence';

// Pedidos por onda (KPI 3, ADR 0002 e 0004). Fonte: Customer_Order (clean_customer_order).
// - Filtro de produto e de classe: "ondas que contêm" (todas as linhas e pedidos dessas ondas).
//   Produto e classe são independentes, como no KPI 2: a onda tem de conter cada um.
// - Pedidos por onda = média, sobre as ondas, dos pedidos DISTINTOS de cada onda (AC5). Não se contam linhas.
// - % de pedidos partidos: pedidos distintos com mais de uma onda no período (contam-se todas as ondas do
//   pedido no período, mesmo fora do filtro de ondas), sobre os pedidos distintos do filtro.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const PREFIX = `
WITH base AS (
  SELECT o.order_number, o.wave_number, o.reference
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
), selected AS (
  SELECT w.wave_number
  FROM (SELECT DISTINCT wave_number FROM base) w
  WHERE ($3::text IS NULL OR w.wave_number IN (
          SELECT wave_number FROM base WHERE reference = $3::text))
    AND ($4::text IS NULL OR w.wave_number IN (
          SELECT wave_number FROM base
          WHERE reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text)))
), in_waves AS (
  SELECT b.order_number, b.wave_number FROM base b
  WHERE b.wave_number IN (SELECT wave_number FROM selected)
), per_wave AS (
  SELECT wave_number, count(DISTINCT order_number)::int AS orders FROM in_waves GROUP BY wave_number
)`;

const SUMMARY_SQL = `${PREFIX},
order_waves AS (
  SELECT order_number, count(DISTINCT wave_number)::int AS waves FROM base GROUP BY order_number
), sel_orders AS (
  SELECT DISTINCT i.order_number, ow.waves
  FROM in_waves i JOIN order_waves ow ON ow.order_number = i.order_number
)
SELECT (SELECT count(*) FROM per_wave)::int AS waves,
       (SELECT count(*) FROM sel_orders)::int AS orders,
       (SELECT avg(orders)::float8 FROM per_wave) AS avg_orders,
       (SELECT count(*) FILTER (WHERE waves > 1)::int FROM sel_orders) AS split_orders`;

// Faixas: 1 | 2 | 3 a 5 | 6 a 10 | 11 a 20 | mais de 20 pedidos (índices 0..5).
const DISTRIBUTION_SQL = `${PREFIX}
SELECT CASE WHEN orders = 1 THEN 0 WHEN orders = 2 THEN 1 WHEN orders <= 5 THEN 2
            WHEN orders <= 10 THEN 3 WHEN orders <= 20 THEN 4 ELSE 5 END AS bucket,
       count(*)::int AS count
FROM per_wave
GROUP BY bucket`;

const DISTRIBUTION_LABELS = ['1', '2', '3 a 5', '6 a 10', '11 a 20', 'mais de 20'];

interface Metric {
  waves: number;
  orders: number;
  avgOrders: number | null;
  splitOrders: number;
  distribution: DistributionBucket[];
}

@Injectable()
export class OrdersPerWaveService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<OrdersPerWaveResponse> {
    const params = filterParams(f);
    const m = await this.metric(params);
    const empty = m.waves === 0;
    const splitPct = m.orders === 0 ? null : (100 * m.splitOrders) / m.orders;

    return {
      value: m.avgOrders,
      unit: 'pedidos por onda',
      comparison: await this.compare(f, params),
      context: empty
        ? 'Sem ondas no filtro. Data de criação do pedido; cada onda tem um só dia.'
        : `${m.waves} ondas e ${m.orders} pedidos distintos. Ondas com todos os pedidos que lhes pertencem.`,
      limitation:
        'Um pedido em duas ondas conta uma vez em cada. A % de pedidos partidos conta todas as ondas do pedido no período, mesmo fora do filtro de ondas.',
      rule: appliedRule('waves', f, 'pedidos'),
      sentence: ordersPerWaveSentence(
        empty || m.avgOrders === null || splitPct === null
          ? null
          : { waves: m.waves, orders: m.orders, avg: m.avgOrders, splitPct },
      ),
      empty,
      details: {
        waves: m.waves,
        orders: m.orders,
        splitOrders: m.splitOrders,
        splitPct,
        distribution: m.distribution,
      },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SUMMARY_SQL, params);
    const s = rows[0] as { waves: number; orders: number; avg_orders: number | null; split_orders: number };
    const { rows: dist } = await this.pool.query(DISTRIBUTION_SQL, params);
    return {
      waves: s.waves,
      orders: s.orders,
      avgOrders: s.avg_orders,
      splitOrders: s.split_orders,
      distribution: toDistribution(dist as { bucket: number; count: number }[], DISTRIBUTION_LABELS),
    };
  }

  /** Mesma métrica nos dois períodos da comparação. É um rácio (média por onda): não se normaliza (AC15). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false });
    const cur = await this.metric([windows.current.from, windows.current.to, product, abcClass]);
    const prev = await this.metric([windows.previous.from, windows.previous.to, product, abcClass]);
    return buildComparison({
      windows,
      current: cur.avgOrders,
      previous: prev.avgOrders,
      normalized: false,
    });
  }
}
