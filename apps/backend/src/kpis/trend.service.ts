import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, normalizePerActiveDay, notComparable, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, filterParams } from './filter-scopes';
import type { TrendComparisons, TrendPoint, TrendResponse } from './trend-envelope';
import { trendSentence } from './trend-sentence';
import { bucketLabel, bucketWindow, effectiveWindow, isPartial, type TrendLevel } from './trend';
import type { TrendDto } from './trend.dto';

// Série temporal (#15, AC14, AC15, AC42, ADR 0004 e 0007). Fonte: Customer_Order, pela data de criação do pedido.
// - Pedidos e unidades: semântica "pedidos que contêm" (todas as linhas dos pedidos com o produto / a classe), como o KPI 2.
// - Pedidos por onda: semântica "ondas que contêm", como o KPI 3. Cada onda tem um só dia.
// - Totais (pedidos, unidades) saem divididos pelos dias com atividade do ponto; rácios saem como estão (AC42).
// $1 from, $2 to, $3 produto, $4 classe, $5 nível ('month' | 'week' | 'day' | 'all' = um só ponto).
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `
WITH base AS (
  SELECT o.order_number, o.wave_number, o.reference, o.quantity, o.creation_date::date AS day,
         CASE WHEN $5::text = 'all' THEN DATE '1900-01-01'
              ELSE date_trunc($5::text, o.creation_date)::date END AS bucket
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
), sel_orders AS (
  SELECT DISTINCT order_number FROM base
  WHERE ($3::text IS NULL OR order_number IN (SELECT order_number FROM base WHERE reference = $3::text))
    AND ($4::text IS NULL OR order_number IN (
          SELECT order_number FROM base
          WHERE reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text)))
), totals AS (
  SELECT bucket, count(DISTINCT order_number)::int AS orders, sum(quantity)::int AS units, count(DISTINCT day)::int AS active_days
  FROM base WHERE order_number IN (SELECT order_number FROM sel_orders)
  GROUP BY bucket
), sel_waves AS (
  SELECT DISTINCT wave_number FROM base
  WHERE ($3::text IS NULL OR wave_number IN (SELECT wave_number FROM base WHERE reference = $3::text))
    AND ($4::text IS NULL OR wave_number IN (
          SELECT wave_number FROM base
          WHERE reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text)))
), per_wave AS (
  SELECT bucket, wave_number, count(DISTINCT order_number)::int AS orders
  FROM base WHERE wave_number IN (SELECT wave_number FROM sel_waves)
  GROUP BY bucket, wave_number
), waves AS (
  SELECT bucket, count(*)::int AS waves, avg(orders)::float8 AS avg_orders FROM per_wave GROUP BY bucket
)
SELECT to_char(t.bucket, 'YYYY-MM-DD') AS bucket, t.orders, t.units, t.active_days,
       coalesce(w.waves, 0) AS waves, w.avg_orders
FROM totals t LEFT JOIN waves w ON w.bucket = t.bucket
ORDER BY t.bucket`;

interface Row {
  bucket: string;
  orders: number;
  units: number;
  active_days: number;
  waves: number;
  avg_orders: number | null;
}

interface Summary {
  orders: number;
  units: number;
  activeDays: number;
  waves: number;
  avgOrders: number | null;
}

type Params = [string | null, string | null, string | null, string | null];

@Injectable()
export class TrendService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: TrendDto): Promise<TrendResponse> {
    const [from, to, product, abcClass] = filterParams(f);
    const level: TrendLevel = f.level ?? 'month';
    const bounds = await loadDataBounds(this.pool);
    const eff = effectiveWindow(f, f);

    const rows: Row[] = eff && bounds ? await this.query([eff.from, eff.to, product, abcClass], level) : [];
    const points: TrendPoint[] = rows.map((r) => {
      const natural = bucketWindow(level, r.bucket);
      return {
        bucket: r.bucket,
        label: bucketLabel(level, r.bucket),
        window: natural,
        partial: bounds && eff ? isPartial(natural, bounds, eff) : false,
        activeDays: r.active_days,
        orders: r.orders,
        units: r.units,
        ordersPerActiveDay: normalizePerActiveDay(r.orders, r.active_days),
        unitsPerActiveDay: normalizePerActiveDay(r.units, r.active_days),
        unitsPerOrder: r.orders === 0 ? null : r.units / r.orders,
        ordersPerWave: r.avg_orders,
      };
    });

    // Período inteiro do filtro (sem drill-down): é o valor de topo e a base da comparação.
    const whole = await this.summary([from, to, product, abcClass]);
    const empty = whole.orders === 0;
    const value = normalizePerActiveDay(whole.orders, whole.activeDays);
    const comparisons = await this.compare(f, [from, to, product, abcClass], whole);

    const full = points.filter((p) => !p.partial && p.ordersPerActiveDay !== null);
    return {
      value,
      unit: 'pedidos por dia com atividade',
      comparison: comparisons.ordersPerActiveDay,
      context: empty
        ? 'Sem pedidos no filtro. Data de criação do pedido.'
        : `${whole.orders} pedidos em ${whole.activeDays} dias com atividade e ${whole.waves} ondas. Período pela data de criação do pedido.`,
      limitation:
        'Os totais mostram-se por dia com atividade porque os meses têm entre 13 e 21 dias com atividade; os rácios (unidades por pedido, pedidos por onda) ficam como estão. Janeiro começa a 05/01 e outubro termina a 19/10: são parciais.',
      rule: appliedRule('orders', f),
      sentence: trendSentence(
        empty
          ? null
          : {
              orders: whole.orders,
              waves: whole.waves,
              fullPoints: full.map((p) => ({ label: p.label, ordersPerActiveDay: p.ordersPerActiveDay as number })),
              partialCount: points.filter((p) => p.partial).length,
            },
      ),
      empty,
      details: { level, points, comparisons, orders: whole.orders, waves: whole.waves, activeDays: whole.activeDays },
    };
  }

  private async query(params: Params, level: TrendLevel | 'all'): Promise<Row[]> {
    const { rows } = await this.pool.query(SQL, [...params, level]);
    return rows as Row[];
  }

  private async summary(params: Params): Promise<Summary> {
    const rows = await this.query(params, 'all');
    const r = rows[0];
    return r
      ? { orders: r.orders, units: r.units, activeDays: r.active_days, waves: r.waves, avgOrders: r.avg_orders }
      : { orders: 0, units: 0, activeDays: 0, waves: 0, avgOrders: null };
  }

  /** Período anterior de igual duração: totais por dia com atividade, rácios sem normalizar (AC15). */
  private async compare(f: TrendDto, [, , product, abcClass]: Params, current: Summary): Promise<TrendComparisons> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) {
      const none = (normalized: boolean): Comparison => ({ ...notComparable(), normalized, previous: null, previousPeriod: null, changePct: null });
      return { ordersPerActiveDay: none(true), unitsPerActiveDay: none(true), unitsPerOrder: none(false), ordersPerWave: none(false) };
    }
    // Com a janela do filtro, o "atual" é o período da comparação (por defeito, o último mês completo), não o filtro inteiro.
    const cur = f.from || f.to ? current : await this.summary([windows.current.from, windows.current.to, product, abcClass]);
    const prev = await this.summary([windows.previous.from, windows.previous.to, product, abcClass]);
    const build = (c: number | null, p: number | null, normalized: boolean) => buildComparison({ windows, current: c, previous: p, normalized });
    return {
      ordersPerActiveDay: build(normalizePerActiveDay(cur.orders, cur.activeDays), normalizePerActiveDay(prev.orders, prev.activeDays), true),
      unitsPerActiveDay: build(normalizePerActiveDay(cur.units, cur.activeDays), normalizePerActiveDay(prev.units, prev.activeDays), true),
      unitsPerOrder: build(cur.orders === 0 ? null : cur.units / cur.orders, prev.orders === 0 ? null : prev.units / prev.orders, false),
      ordersPerWave: build(cur.avgOrders, prev.avgOrders, false),
    };
  }
}
