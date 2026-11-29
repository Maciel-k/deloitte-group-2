import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import type { Comparison } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE, picksText } from './layout-picks';
import type { NeverPickedResponse } from './location-envelope';
import { neverPickedSentence } from './location-sentence';

// % de localizações nunca picadas (AC38, ADR 0005). Fonte: Storage_Location (denominador) e Picking_Wave.
// - Denominador: localizações do layout nos níveis 1–2 (z). Os níveis 3–4 ficam de fora (têm 1 pick em 215 192).
// - Nunca picada = existe em Storage_Location (níveis 1–2) e não tem nenhum pick no filtro.
// - Filtros de período, produto e classe: semântica de linhas (só os picks que passam o filtro contam como picados).
// - O balde fora do layout fica de fora e conta-se à parte.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
const LEVELS = [1, 2];

const SQL = `WITH ${LAYOUT_PICKS_CTE}
SELECT (SELECT count(*) FROM layout WHERE z = ANY($5::int[]))::int AS locations,
       (SELECT count(DISTINCT location) FROM line_picks WHERE in_layout AND z = ANY($5::int[]))::int AS picked,
       (SELECT count(*) FROM line_picks WHERE in_layout)::int AS layout_picks,
       (SELECT count(*) FROM line_picks WHERE NOT in_layout)::int AS outside`;

interface Metric {
  locations: number;
  neverPicked: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
}

@Injectable()
export class NeverPickedService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<NeverPickedResponse> {
    const params = filterParams(f);
    const m = await this.metric(params);
    const value = this.pct(m);
    const empty = value === null;

    return {
      value,
      unit: '% de localizações dos níveis 1–2 nunca picadas',
      comparison: await this.compare(f, params),
      context: empty
        ? `Sem picks no layout para este filtro. ${OUTSIDE_LAYOUT_NOTE} Período pela data de criação do pedido.`
        : `${m.neverPicked} de ${m.locations} localizações dos níveis 1–2 sem nenhum pick (${picksText(m.layoutPicks)} no layout; ${picksText(m.outsideLayoutPicks)} fora do layout ficam de fora). Período pela data de criação do pedido.`,
      limitation: `Só as localizações dos níveis 1–2 do layout (z = 1 e 2); os níveis 3–4 ficam de fora. ${OUTSIDE_LAYOUT_NOTE} O denominador é sempre o layout completo dos níveis 1–2; o filtro só decide que picks contam como picados.`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: neverPickedSentence(empty ? null : { locations: m.locations, neverPicked: m.neverPicked, pct: value }),
      empty,
      details: {
        levels: LEVELS,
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
    const { rows } = await this.pool.query(SQL, [...params, LEVELS]);
    const s = rows[0] as { locations: number; picked: number; layout_picks: number; outside: number };
    return {
      locations: s.locations,
      neverPicked: s.locations - s.picked,
      layoutPicks: s.layout_picks,
      outsideLayoutPicks: s.outside,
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
