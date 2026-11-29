import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison, MultiSectorOrdersResponse } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { SECTOR_REF_CTE, loadSectors, sectorWarning } from './sector-ref';
import { multiSectorSentence } from './sentence';

// Pedidos multissetor (KPI 5, ADR 0004 e 0005). Fonte: Customer_Order com Product para o setor.
// - Filtro de produto e de classe: "pedidos que contêm" (todas as linhas desses pedidos), como o KPI 2.
// - Multissetor = pedidos com mais de um Sector distinto nas suas linhas, sobre os pedidos distintos do filtro.
//   Linhas sem setor (vazio em Product ou fora de Product) não contam como setor.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SUMMARY_SQL = `WITH ${SECTOR_REF_CTE},
base AS (
  SELECT o.order_number, o.reference
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
), selected AS (
  SELECT DISTINCT b.order_number
  FROM base b
  WHERE ($3::text IS NULL OR b.order_number IN (
          SELECT order_number FROM clean_customer_order WHERE reference = $3::text))
    AND ($4::text IS NULL OR b.order_number IN (
          SELECT c.order_number FROM clean_customer_order c
          JOIN abc_reference a ON a.reference = c.reference
          WHERE a.abc_class = $4::text))
), per_order AS (
  SELECT b.order_number, count(DISTINCT s.sector) AS sectors
  FROM base b
  LEFT JOIN sector_ref s ON s.reference = b.reference
  WHERE b.order_number IN (SELECT order_number FROM selected)
  GROUP BY b.order_number
)
SELECT count(*)::int AS orders,
       (count(*) FILTER (WHERE sectors > 1))::int AS multi_orders
FROM per_order`;

interface Metric {
  orders: number;
  multiOrders: number;
}

@Injectable()
export class MultiSectorOrdersService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<MultiSectorOrdersResponse> {
    const params = filterParams(f);
    const [m, sectors] = await Promise.all([this.metric(params), loadSectors(this.pool)]);
    const empty = m.orders === 0;
    const value = empty ? null : (100 * m.multiOrders) / m.orders;
    const warning = sectorWarning(sectors);

    return {
      value,
      unit: '% de pedidos multissetor',
      comparison: await this.compare(f, params, value),
      context: empty
        ? 'Sem pedidos no filtro. Data de criação do pedido.'
        : `${m.orders} pedidos distintos, dos quais ${m.multiOrders} com mais de um setor. Período pela data de criação do pedido.`,
      limitation: `${warning ?? 'Pedido multissetor = mais de um Sector distinto nas suas linhas. Linhas sem setor não contam como setor.'} Pedidos que contêm o filtro trazem todas as suas linhas.`,
      rule: appliedRule('orders', f, 'pedidos'),
      sentence: multiSectorSentence(
        empty || value === null ? null : { orders: m.orders, multiOrders: m.multiOrders, pct: value, sectorCount: sectors.length },
      ),
      empty,
      details: { orders: m.orders, multiOrders: m.multiOrders },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SUMMARY_SQL, params);
    const s = rows[0] as { orders: number; multi_orders: number };
    return { orders: s.orders, multiOrders: s.multi_orders };
  }

  /** Mesma percentagem no período anterior (rácio, sem normalizar). Sem pedidos nesse período não há valor. */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams, current: number | null): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false });
    const prev = await this.metric([windows.previous.from, windows.previous.to, product, abcClass]);
    const previous = prev.orders === 0 ? null : (100 * prev.multiOrders) / prev.orders;
    return buildComparison({ windows, current, previous, normalized: false });
  }
}
