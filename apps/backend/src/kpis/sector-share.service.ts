import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison, SectorShare, SectorShareResponse } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { SECTOR_REF_CTE, loadSectors, sectorWarning } from './sector-ref';
import { sectorShareSentence } from './sentence';

// Participação por setor (KPI 4, ADR 0004 e 0005). Fonte: Customer_Order com Product para o setor.
// - Filtro de produto e de classe: "linhas" (visual de produto). O período filtra pela data de criação do pedido.
// - Participação = unidades por setor ÷ unidades totais do filtro (com e sem setor). Sem setor fica fora dos setores.
// - Valor = participação do setor principal (o que tem mais unidades). Comparação: a mesma participação no período anterior.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const FILTERED_SQL = `WITH ${SECTOR_REF_CTE},
filtered AS (
  SELECT o.order_number, o.quantity, s.sector
  FROM clean_customer_order o
  LEFT JOIN sector_ref s ON s.reference = o.reference
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
    AND ($3::text IS NULL OR o.reference = $3::text)
    AND ($4::text IS NULL OR o.reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text))
)`;

const BY_SECTOR_SQL = `${FILTERED_SQL}
SELECT sector, count(*)::int AS lines, coalesce(sum(quantity), 0)::int AS units
FROM filtered
GROUP BY sector`;

// Pedidos distintos do filtro: a frase fica neutra com menos de 30 pedidos (ADR 0007), não com menos de 30 linhas.
const ORDERS_SQL = `${FILTERED_SQL}
SELECT count(DISTINCT order_number)::int AS orders FROM filtered`;

interface Metric {
  lines: number;
  orders: number;
  totalUnits: number;
  unassignedUnits: number;
  sectors: SectorShare[];
}

@Injectable()
export class SectorShareService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<SectorShareResponse> {
    const params = filterParams(f);
    const [m, sectors] = await Promise.all([this.metric(params), loadSectors(this.pool)]);
    const empty = m.lines === 0;
    const top = m.totalUnits > 0 ? (m.sectors[0] ?? null) : null;
    const value = top ? top.sharePct : null;
    const topSector = top ? top.sector : null;
    const unassignedPct = m.totalUnits === 0 ? 0 : (100 * m.unassignedUnits) / m.totalUnits;
    const warning = sectorWarning(sectors);

    return {
      value,
      unit: topSector ? `% das unidades no setor ${topSector}` : '% das unidades por setor',
      comparison: await this.compare(f, params, value, topSector),
      context: empty
        ? 'Sem linhas no filtro. Data de criação do pedido.'
        : `${m.lines} linhas de ${m.orders} pedidos e ${m.totalUnits} unidades; ${m.unassignedUnits} unidades sem setor. Período pela data de criação do pedido.`,
      limitation: `${warning ?? 'Setores tal como em Product, sem espaços.'} Unidades sem setor (Sector vazio em Product ou referência fora de Product) ficam fora dos setores, mas contam no total.`,
      rule: appliedRule('lines', f, 'unidades'),
      sentence: sectorShareSentence(
        empty || value === null || topSector === null ? null : { orders: m.orders, topSector, topSharePct: value, sectorCount: sectors.length },
      ),
      empty,
      details: {
        lines: m.lines,
        orders: m.orders,
        totalUnits: m.totalUnits,
        topSector,
        unassignedUnits: m.unassignedUnits,
        unassignedPct,
        sectors: m.sectors,
      },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(BY_SECTOR_SQL, params);
    let lines = 0;
    let totalUnits = 0;
    let unassignedUnits = 0;
    const units: { sector: string; units: number }[] = [];
    for (const r of rows as { sector: string | null; lines: number; units: number }[]) {
      lines += r.lines;
      totalUnits += r.units;
      if (r.sector === null) unassignedUnits += r.units;
      else units.push({ sector: r.sector, units: r.units });
    }
    units.sort((a, b) => b.units - a.units || a.sector.localeCompare(b.sector));
    const sectors = units.map((s) => ({
      sector: s.sector,
      units: s.units,
      sharePct: totalUnits === 0 ? 0 : (100 * s.units) / totalUnits,
    }));
    const { rows: orderRows } = await this.pool.query(ORDERS_SQL, params);
    const orders = (orderRows[0] as { orders: number }).orders;
    return { lines, orders, totalUnits, unassignedUnits, sectors };
  }

  /**
   * Mesma participação do setor principal no período anterior (rácio, sem normalizar). Se o setor não tem
   * unidades no período anterior, a participação é 0; se não há unidades nesse período, não há valor.
   */
  private async compare(
    f: FiltersDto,
    [, , product, abcClass]: FilterParams,
    current: number | null,
    topSector: string | null,
  ): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false });
    const prev = await this.metric([windows.previous.from, windows.previous.to, product, abcClass]);
    const previous = topSector === null || prev.totalUnits === 0
      ? null
      : (prev.sectors.find((s) => s.sector === topSector)?.sharePct ?? 0);
    return buildComparison({ windows, current, previous, normalized: false, emptyNoun: 'unidades' });
  }
}
