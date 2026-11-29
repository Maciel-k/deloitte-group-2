import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE, picksText } from './layout-picks';
import type { ReferenceDispersion, ReferenceDispersionResponse } from './location-envelope';
import { dispersionSentence } from './location-sentence';

// Dispersão por referência (AC37, ADR 0002, 0004 e 0005). Fonte: Picking_Wave.
// - Só picks do layout; o balde fora do layout fica de fora e conta-se à parte.
// - Filtro de produto e de classe: semântica de linhas (só os picks da referência / classe).
// - Por referência: localizações e corredores distintos; mediana entre as referências com picks no layout.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `WITH ${LAYOUT_PICKS_CTE},
per_ref AS (
  SELECT reference, count(DISTINCT location)::int AS locations, count(DISTINCT aisle)::int AS aisles,
         count(*)::int AS picks
  FROM line_picks WHERE in_layout
  GROUP BY reference
)
SELECT r.reference, r.locations, r.aisles, r.picks,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY locations)::float8 FROM per_ref) AS median_locations,
       (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY aisles)::float8 FROM per_ref) AS median_aisles,
       (SELECT count(*) FROM line_picks WHERE NOT in_layout)::int AS outside
FROM (SELECT 1) x
LEFT JOIN per_ref r ON true
ORDER BY r.locations DESC NULLS LAST, r.aisles DESC, r.reference`;

interface Metric {
  references: ReferenceDispersion[];
  medianLocations: number | null;
  medianAisles: number | null;
  layoutPicks: number;
  outsideLayoutPicks: number;
}

@Injectable()
export class ReferenceDispersionService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<ReferenceDispersionResponse> {
    const params = filterParams(f);
    const m = await this.metric(params);
    const empty = m.references.length === 0;
    const value = empty ? null : m.medianLocations;

    return {
      value,
      unit: 'localizações distintas por referência (mediana)',
      comparison: await this.compare(f, params),
      context: empty
        ? `Sem picks no layout para este filtro. ${OUTSIDE_LAYOUT_NOTE} Período pela data de criação do pedido.`
        : `${m.references.length} referências com picks no layout (${picksText(m.layoutPicks)}); ${picksText(m.outsideLayoutPicks)} fora do layout ficam de fora. Período pela data de criação do pedido.`,
      limitation: `${OUTSIDE_LAYOUT_NOTE} Corredor = letra da localização, não é setor. Só conta localizações e corredores distintos, não o volume por localização.`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: dispersionSentence(
        empty || m.medianLocations === null || m.medianAisles === null
          ? null
          : { references: m.references.length, medianLocations: m.medianLocations, medianAisles: m.medianAisles },
      ),
      empty,
      details: {
        references: m.references,
        medianLocations: m.medianLocations,
        medianAisles: m.medianAisles,
        layoutPicks: m.layoutPicks,
        outsideLayoutPicks: m.outsideLayoutPicks,
      },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SQL, params);
    const first = rows[0] as { median_locations: number | null; median_aisles: number | null; outside: number };
    const references: ReferenceDispersion[] = rows
      .filter((r) => r.reference !== null)
      .map((r) => ({ reference: r.reference, locations: r.locations, aisles: r.aisles, picks: r.picks }));
    return {
      references,
      medianLocations: first.median_locations,
      medianAisles: first.median_aisles,
      layoutPicks: references.reduce((s, r) => s + r.picks, 0),
      outsideLayoutPicks: first.outside,
    };
  }

  /** Mesma mediana nos dois períodos (rácio, sem normalizar). Sem picks num período não há valor. */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    const emptyNoun = 'picks no layout';
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false, emptyNoun });
    const value = async (w: { from: string; to: string }): Promise<number | null> => {
      const m = await this.metric([w.from, w.to, product, abcClass]);
      return m.references.length === 0 ? null : m.medianLocations;
    };
    return buildComparison({
      windows,
      current: await value(windows.current),
      previous: await value(windows.previous),
      normalized: false,
      emptyNoun,
    });
  }
}
