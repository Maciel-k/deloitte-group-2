import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE, picksText } from './layout-picks';
import type { AislePicks, AislePicksResponse } from './location-envelope';
import { aislePicksSentence } from './location-sentence';

// Picks por corredor (#14, AC16, T15, ADR 0002, 0004 e 0005). Fonte: Picking_Wave.
// - Corredores só com localizações do layout; o balde fora do layout é devolvido sempre, com contagem e %.
// - A % é sobre todos os picks do filtro (layout + balde), para o balde ser comparável aos corredores.
// - Filtro de produto e de classe: semântica de linhas (só os picks da referência / classe).
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `WITH ${LAYOUT_PICKS_CTE}
SELECT aisle, count(*)::int AS picks FROM line_picks WHERE in_layout GROUP BY aisle
UNION ALL
SELECT NULL, count(*)::int FROM line_picks WHERE NOT in_layout
ORDER BY picks DESC, aisle NULLS LAST`;

interface Metric {
  aisles: { aisle: string; picks: number }[];
  layoutPicks: number;
  outsideLayoutPicks: number;
}

@Injectable()
export class AislePicksService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<AislePicksResponse> {
    const params = filterParams(f);
    const m = await this.metric(params);
    const total = m.layoutPicks + m.outsideLayoutPicks;
    const empty = total === 0;
    const outsidePct = empty ? 0 : (100 * m.outsideLayoutPicks) / total;
    const aisles: AislePicks[] = m.aisles.map((a) => ({ ...a, sharePct: (100 * a.picks) / total }));

    return {
      value: empty ? null : outsidePct,
      unit: '% de picks fora do layout',
      comparison: await this.compare(f, params),
      context: empty
        ? `Sem picks para este filtro. Período pela data de criação do pedido.`
        : `${picksText(m.layoutPicks)} no layout, em ${aisles.length} corredores, e ${picksText(m.outsideLayoutPicks)} fora do layout. Período pela data de criação do pedido.`,
      limitation: `Os corredores só contam localizações do layout. ${OUTSIDE_LAYOUT_NOTE} Mostram-se à parte, no balde fora do layout, para não distorcerem os corredores. Corredor = letra da localização, não é setor.`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: aislePicksSentence(
        empty
          ? null
          : {
              topAisle: aisles[0]?.aisle ?? null,
              topPicks: aisles[0]?.picks ?? 0,
              topPct: aisles[0]?.sharePct ?? 0,
              layoutPicks: m.layoutPicks,
              outsideLayoutPicks: m.outsideLayoutPicks,
              outsidePct,
            },
      ),
      empty,
      details: { aisles, layoutPicks: m.layoutPicks, outsideLayoutPicks: m.outsideLayoutPicks, outsidePct },
    };
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SQL, params);
    const layout = (rows as { aisle: string | null; picks: number }[]).filter((r) => r.aisle !== null) as { aisle: string; picks: number }[];
    const outside = (rows as { aisle: string | null; picks: number }[]).find((r) => r.aisle === null)?.picks ?? 0;
    return { aisles: layout, layoutPicks: layout.reduce((s, r) => s + r.picks, 0), outsideLayoutPicks: outside };
  }

  private pct(m: Metric): number | null {
    const total = m.layoutPicks + m.outsideLayoutPicks;
    return total === 0 ? null : (100 * m.outsideLayoutPicks) / total;
  }

  /** Mesma percentagem nos dois períodos (rácio, sem normalizar). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    const emptyNoun = 'picks';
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
