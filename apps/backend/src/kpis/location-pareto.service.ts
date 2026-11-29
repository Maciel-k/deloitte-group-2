import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE, picksText } from './layout-picks';
import type { LocationPareto, LocationParetoResponse } from './location-envelope';
import { locationParetoSentence } from './location-sentence';

// Pareto de picks por localização (E3, AC-E3, T-E3, ADR 0005). Fonte: Picking_Wave.
// - Só localizações do layout; o balde fora do layout fica excluído e é contado à parte.
// - A % acumulada é sobre os picks do layout (a soma das localizações), por isso termina em 100 %.
// - Ordem: picks decrescentes, empates pelo nome da localização (determinística).
// - Filtros: semântica de linhas (só os picks da referência / classe / período).
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `WITH ${LAYOUT_PICKS_CTE}
SELECT location, count(*)::int AS picks FROM line_picks WHERE in_layout GROUP BY location
UNION ALL
SELECT NULL, count(*)::int FROM line_picks WHERE NOT in_layout
ORDER BY picks DESC, location NULLS LAST`;

interface Metric {
  locations: LocationPareto[];
  layoutPicks: number;
  outsideLayoutPicks: number;
  locationsFor80: number;
}

@Injectable()
export class LocationParetoService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<LocationParetoResponse> {
    const m = await this.metric(filterParams(f));
    const value = this.pct(m);
    const empty = value === null;
    const picked = m.locations.length;

    return {
      value,
      unit: '% das localizações picadas que concentram 80 % dos picks',
      comparison: await this.compare(f, filterParams(f)),
      context: empty
        ? `Sem picks no layout para este filtro. ${OUTSIDE_LAYOUT_NOTE} Período pela data de criação do pedido.`
        : `${picksText(m.layoutPicks)} em ${picked} localizações do layout; ${picksText(m.outsideLayoutPicks)} fora do layout ficam excluídos (balde). Período pela data de criação do pedido.`,
      limitation: `Só localizações do layout. ${OUTSIDE_LAYOUT_NOTE} A % acumulada é sobre os picks do layout. Localizações sem picks no filtro não aparecem no Pareto.`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: locationParetoSentence(
        empty ? null : { pickedLocations: picked, locationsFor80: m.locationsFor80, pct: value, layoutPicks: m.layoutPicks },
      ),
      empty,
      details: {
        locations: m.locations,
        pickedLocations: picked,
        locationsFor80: m.locationsFor80,
        layoutPicks: m.layoutPicks,
        outsideLayoutPicks: m.outsideLayoutPicks,
      },
    };
  }

  /** Sem picks no layout não há Pareto: null (estado vazio). */
  private pct(m: Metric): number | null {
    return m.layoutPicks === 0 ? null : (100 * m.locationsFor80) / m.locations.length;
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SQL, params);
    const r = rows as { location: string | null; picks: number }[];
    const layout = r.filter((x): x is { location: string; picks: number } => x.location !== null);
    const layoutPicks = layout.reduce((s, x) => s + x.picks, 0);
    let run = 0;
    const locations = layout.map((x) => {
      run += x.picks;
      return { location: x.location, picks: x.picks, cumPct: (100 * run) / layoutPicks };
    });
    // 80 % em aritmética inteira (acumulado × 5 ≥ total × 4): sem erros de vírgula flutuante nos limites.
    let acc = 0;
    const locationsFor80 = layout.findIndex((x) => (acc += x.picks) * 5 >= layoutPicks * 4) + 1;
    return {
      locations,
      layoutPicks,
      outsideLayoutPicks: r.find((x) => x.location === null)?.picks ?? 0,
      locationsFor80,
    };
  }

  /** Mesma percentagem nos dois períodos (rácio, sem normalizar). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    const emptyNoun = 'picks no layout';
    if (!windows) return buildComparison({ windows: null, current: null, previous: null, normalized: false, emptyNoun });
    const value = async (w: { from: string; to: string }): Promise<number | null> =>
      this.pct(await this.metric([w.from, w.to, product, abcClass]));
    return buildComparison({
      windows,
      current: await value(windows.current),
      previous: await value(windows.previous),
      normalized: false,
      emptyNoun,
    });
  }
}
