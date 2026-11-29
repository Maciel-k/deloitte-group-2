import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE, picksText } from './layout-picks';
import type { LevelPicks, LevelPicksResponse } from './location-envelope';
import { levelPicksSentence } from './location-sentence';

// Picks por nível z e % de localizações nunca picadas sobre todas as localizações (E2, AC-E2, T-E2, ADR 0005).
// Complementa o indicador da página principal (never-picked), que só conta os níveis 1–2.
// - Denominador: todas as localizações do layout (Storage_Location, níveis z = 1–4).
// - Nunca picada = existe no layout e não tem nenhum pick no filtro.
// - Filtros: semântica de linhas (só os picks que passam o filtro contam como picados), como no never-picked.
// - O balde fora do layout fica de fora e conta-se à parte.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const SQL = `WITH ${LAYOUT_PICKS_CTE},
level_counts AS (
  SELECT z, count(*)::int AS picks, count(DISTINCT location)::int AS picked
  FROM line_picks WHERE in_layout GROUP BY z
)
SELECT l.z::int AS z, count(*)::int AS locations,
       coalesce(max(c.picks), 0)::int AS picks, coalesce(max(c.picked), 0)::int AS picked,
       (SELECT count(*) FROM line_picks WHERE NOT in_layout)::int AS outside
FROM layout l LEFT JOIN level_counts c ON c.z = l.z
GROUP BY l.z ORDER BY l.z::int`;

interface Metric {
  levels: LevelPicks[];
  locations: number;
  neverPicked: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
}

@Injectable()
export class LevelPicksService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<LevelPicksResponse> {
    const params = filterParams(f);
    const m = await this.metric(params);
    const value = this.pct(m);
    const empty = value === null;
    const upperPicks = m.levels.filter((l) => l.z >= 3).reduce((s, l) => s + l.picks, 0);

    return {
      value,
      unit: '% de localizações de todos os níveis (1–4) nunca picadas',
      comparison: await this.compare(f, params),
      context: empty
        ? `Sem picks no layout para este filtro. ${OUTSIDE_LAYOUT_NOTE} Período pela data de criação do pedido.`
        : `${m.neverPicked} de ${m.locations} localizações (níveis 1–4) sem nenhum pick (${picksText(m.layoutPicks)} no layout; ${picksText(m.outsideLayoutPicks)} fora do layout ficam de fora). Período pela data de criação do pedido.`,
      limitation: `Usa todos os níveis do layout (z = 1 a 4), ao contrário do indicador da página principal, que só conta os níveis 1–2. ${OUTSIDE_LAYOUT_NOTE} O denominador é sempre o layout completo; o filtro só decide que picks contam como picados.`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: levelPicksSentence(
        empty ? null : { locations: m.locations, neverPicked: m.neverPicked, pct: value, upperPicks, layoutPicks: m.layoutPicks },
      ),
      empty,
      details: {
        levels: m.levels,
        locations: m.locations,
        neverPicked: m.neverPicked,
        layoutPicks: m.layoutPicks,
        outsideLayoutPicks: m.outsideLayoutPicks,
      },
    };
  }

  /** Sem picks no layout o filtro não tem dados: não se afirma "100 % nunca picadas". */
  private pct(m: Metric): number | null {
    return m.layoutPicks === 0 || m.locations === 0 ? null : (100 * m.neverPicked) / m.locations;
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SQL, params);
    const r = rows as { z: number; locations: number; picks: number; picked: number; outside: number }[];
    const levels = r.map((x) => ({ z: x.z, picks: x.picks, locations: x.locations, neverPicked: x.locations - x.picked }));
    return {
      levels,
      locations: levels.reduce((s, l) => s + l.locations, 0),
      neverPicked: levels.reduce((s, l) => s + l.neverPicked, 0),
      layoutPicks: levels.reduce((s, l) => s + l.picks, 0),
      outsideLayoutPicks: r[0]?.outside ?? 0,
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
