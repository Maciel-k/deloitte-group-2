import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { buildComparison, comparisonWindows, type ComparisonWindows } from './comparison';
import { loadDataBounds } from './data-bounds';
import { toDistribution } from './distribution';
import type { Comparison, DistributionBucket } from './envelope';
import { appliedRule, type FilterParams, filterParams } from './filter-scopes';
import type { FiltersDto } from './filters.dto';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE } from './layout-picks';
import type { MultiAisleWavesResponse } from './location-envelope';
import { multiAisleSentence } from './location-sentence';

// % de ondas com mais de um corredor (AC39, ADR 0002, 0004 e 0005). Fonte: Picking_Wave.
// - Por onda, nunca por pedido (Picking_Wave não tem orderNumber). Só picks do layout.
// - Uma onda conta se tem pelo menos um pick no layout; mais de um corredor = 2 ou mais letras distintas.
// - Filtro de produto e de classe: "ondas que contêm", com todos os picks dessas ondas.
// - O balde fora do layout fica de fora e conta-se à parte.
// Todos os valores vão como parâmetros ($n), nunca concatenados.
// O gráfico da subpágina Ondas (#13) usa o mesmo per_wave: faixas 1 | 2 | 3 | 4 ou mais corredores.
const PER_WAVE = `WITH ${LAYOUT_PICKS_CTE},
per_wave AS (
  SELECT wave_number, count(DISTINCT aisle)::int AS aisles
  FROM wave_picks WHERE in_layout
  GROUP BY wave_number
)`;

const SQL = `${PER_WAVE}
SELECT (SELECT count(*) FROM per_wave)::int AS waves,
       (SELECT count(*) FROM per_wave WHERE aisles > 1)::int AS multi,
       (SELECT count(*) FROM wave_picks WHERE NOT in_layout)::int AS outside`;

const DISTRIBUTION_SQL = `${PER_WAVE}
SELECT least(aisles, 4) - 1 AS bucket, count(*)::int AS count FROM per_wave GROUP BY bucket`;

const DISTRIBUTION_LABELS = ['1', '2', '3', '4 ou mais'];

interface Metric {
  waves: number;
  multiAisleWaves: number;
  outsideLayoutPicks: number;
}

@Injectable()
export class MultiAisleWavesService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: FiltersDto): Promise<MultiAisleWavesResponse> {
    const params = filterParams(f);
    const [m, distribution] = await Promise.all([this.metric(params), this.distribution(params)]);
    const value = this.pct(m);
    const empty = value === null;

    return {
      value,
      unit: '% de ondas com mais de um corredor',
      comparison: await this.compare(f, params),
      context: empty
        ? `Sem ondas com picks no layout para este filtro. ${OUTSIDE_LAYOUT_NOTE} Período pela data de criação do pedido.`
        : `${m.multiAisleWaves} de ${m.waves} ondas com picks no layout têm mais de um corredor. ${m.outsideLayoutPicks} ${m.outsideLayoutPicks === 1 ? 'pick' : 'picks'} fora do layout ficam de fora. Período pela data de criação do pedido.`,
      limitation: `Calculado por onda, nunca por pedido: Picking_Wave não tem número de pedido. ${OUTSIDE_LAYOUT_NOTE} Corredor = letra da localização, não é setor.`,
      rule: appliedRule('waves', f, 'picks'),
      sentence: multiAisleSentence(empty ? null : { waves: m.waves, multiAisleWaves: m.multiAisleWaves, pct: value }),
      empty,
      details: {
        waves: m.waves,
        multiAisleWaves: m.multiAisleWaves,
        outsideLayoutPicks: m.outsideLayoutPicks,
        distribution,
      },
    };
  }

  private async distribution(params: FilterParams): Promise<DistributionBucket[]> {
    const { rows } = await this.pool.query(DISTRIBUTION_SQL, params);
    return toDistribution(rows as { bucket: number; count: number }[], DISTRIBUTION_LABELS);
  }

  private pct(m: Metric): number | null {
    return m.waves === 0 ? null : (100 * m.multiAisleWaves) / m.waves;
  }

  private async metric(params: FilterParams): Promise<Metric> {
    const { rows } = await this.pool.query(SQL, params);
    const s = rows[0] as { waves: number; multi: number; outside: number };
    return { waves: s.waves, multiAisleWaves: s.multi, outsideLayoutPicks: s.outside };
  }

  /** Mesma percentagem nos dois períodos (rácio, sem normalizar). */
  private async compare(f: FiltersDto, [, , product, abcClass]: FilterParams): Promise<Comparison> {
    const windows: ComparisonWindows | null = comparisonWindows(f, await loadDataBounds(this.pool));
    const emptyNoun = 'ondas com picks no layout';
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
