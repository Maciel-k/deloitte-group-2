import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import type { ReconciliationDetails, ReconciliationResponse } from './trend-envelope';
import { reconciliationSentence } from './trend-sentence';

// Reconciliação encomendas vs picking (#15, AC17, T17, ADR 0002). Não se escolhe uma fonte para "corrigir" a outra.
// - Chave: onda, referência e tamanho (comparação numérica; NULL = NULL).
// - Unidades sem picking nas ondas existentes: nas ondas que existem em Picking_Wave, encomendado menos picado, só quando positivo.
// - Unidades em ondas sem picking: encomendadas em ondas que não existem em Picking_Wave.
// - Período: Picking_Wave não tem data; filtra-se pelas encomendas (data de criação do pedido). Produto e classe: linhas.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `
WITH ordered AS (
  SELECT o.wave_number, o.reference, o.size, sum(o.quantity)::int AS units
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
    AND ($3::text IS NULL OR o.reference = $3::text)
    AND ($4::text IS NULL OR o.reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text))
  GROUP BY o.wave_number, o.reference, o.size
), picked AS (
  SELECT wave_number, reference, size, sum(quantity_to_pick)::int AS units
  FROM clean_picking_wave GROUP BY wave_number, reference, size
), picking_waves AS (
  SELECT DISTINCT wave_number FROM clean_picking_wave
), joined AS (
  SELECT d.wave_number, d.units,
         pw.wave_number IS NOT NULL AS has_picking,
         coalesce(k.units, 0) AS picked_units
  FROM ordered d
  LEFT JOIN picking_waves pw ON pw.wave_number = d.wave_number
  LEFT JOIN picked k ON k.wave_number = d.wave_number AND k.reference = d.reference AND k.size IS NOT DISTINCT FROM d.size
)
SELECT coalesce(sum(units), 0)::int AS ordered_units,
       coalesce(sum(units) FILTER (WHERE has_picking), 0)::int AS ordered_in_picking_waves,
       coalesce(sum(units - picked_units) FILTER (WHERE has_picking AND units > picked_units), 0)::int AS units_without_picking,
       (count(*) FILTER (WHERE has_picking AND units > picked_units))::int AS keys_without_picking,
       coalesce(sum(units) FILTER (WHERE NOT has_picking), 0)::int AS units_in_waves_without_picking,
       (count(DISTINCT wave_number) FILTER (WHERE NOT has_picking))::int AS waves_without_picking
FROM joined`;

@Injectable()
export class ReconciliationService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<ReconciliationResponse> {
    const params = filterParams(f);
    const d = await this.metric(params);
    const empty = d.orderedUnits === 0;
    return {
      value: pct(d),
      unit: '% das unidades encomendadas sem picking',
      comparison: await this.compare(f, params),
      context: empty
        ? 'Sem encomendas no filtro. Período pela data de criação do pedido.'
        : `${d.unitsWithoutPicking} unidades sem picking nas ondas existentes e ${d.unitsInWavesWithoutPicking} em ${d.wavesWithoutPicking} ondas sem picking, de ${d.orderedUnits} encomendadas. Período pela data de criação do pedido.`,
      limitation:
        'As duas fontes não reconciliam e nenhuma é corrigida pela outra. Picking_Wave não tem data: o período vem das encomendas. A chave é onda, referência e tamanho.',
      rule: appliedRule('lines', f),
      sentence: reconciliationSentence(empty ? null : d),
      empty,
      details: d,
    };
  }

  private async metric(params: FilterParams): Promise<ReconciliationDetails> {
    const { rows } = await this.pool.query(SQL, params);
    const r = rows[0] as Record<string, number>;
    return {
      orderedUnits: r.ordered_units,
      orderedUnitsInPickingWaves: r.ordered_in_picking_waves,
      unitsWithoutPicking: r.units_without_picking,
      keysWithoutPicking: r.keys_without_picking,
      unitsInWavesWithoutPicking: r.units_in_waves_without_picking,
      wavesWithoutPicking: r.waves_without_picking,
    };
  }

  /** A mesma percentagem nos dois períodos: é um rácio, não se normaliza (AC15). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const emptyNoun = 'encomendas';
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false, emptyNoun });
    const value = async (w: { from: string; to: string }) => pct(await this.metric([w.from, w.to, product, abcClass]));
    return buildComparison({ windows, current: await value(windows.current), previous: await value(windows.previous), normalized: false, emptyNoun });
  }
}

function pct(d: ReconciliationDetails): number | null {
  return d.orderedUnits === 0 ? null : (100 * (d.unitsWithoutPicking + d.unitsInWavesWithoutPicking)) / d.orderedUnits;
}
