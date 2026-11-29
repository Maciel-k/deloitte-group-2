import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { notComparable } from './comparison';
import { appliedRule, filterParams } from './filter-scopes';
import { LAYOUT_PICKS_CTE, OUTSIDE_LAYOUT_NOTE } from './layout-picks';
import type { LocationDetailResponse } from './location-envelope';
import type { LocationDetailDto } from './location-detail.dto';
import { locationDetailSentence } from './location-sentence';

// Painel de detalhe de Localizações (#14, AC16, ADR 0002): referências e ondas ligadas à seleção
// (referência pelo filtro de produto e/ou corredor), direto do Picking_Wave. Nunca devolve pedidos:
// a ligação localização → pedido é ambígua. Só picks do layout; o balde fora do layout fica de fora.
// Todos os valores vão como parâmetros ($n), nunca concatenados ($5 = corredor).
const LIMIT = 20;
const SQL = `WITH ${LAYOUT_PICKS_CTE},
sel AS (
  SELECT reference, wave_number, location FROM line_picks
  WHERE in_layout AND ($5::text IS NULL OR aisle = $5::text)
), refs AS (
  SELECT reference, count(*)::int AS picks, count(DISTINCT location)::int AS locations
  FROM sel GROUP BY reference
), waves AS (
  SELECT wave_number::text AS wave, count(*)::int AS picks FROM sel GROUP BY wave_number
)
SELECT 'ref' AS kind, reference AS key, picks, locations, (SELECT count(*) FROM refs)::int AS total
  FROM (SELECT * FROM refs ORDER BY picks DESC, reference LIMIT ${LIMIT}) r
UNION ALL
SELECT 'wave', wave, picks, NULL, (SELECT count(*) FROM waves)::int
  FROM (SELECT * FROM waves ORDER BY picks DESC, wave::int LIMIT ${LIMIT}) w`;

@Injectable()
export class LocationDetailService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(f: LocationDetailDto): Promise<LocationDetailResponse> {
    const params = filterParams(f);
    const aisle = f.aisle ?? null;
    const { rows } = await this.pool.query(SQL, [...params, aisle]);
    type Row = { kind: 'ref' | 'wave'; key: string; picks: number; locations: number | null; total: number };
    const refRows = (rows as Row[]).filter((r) => r.kind === 'ref');
    const waveRows = (rows as Row[]).filter((r) => r.kind === 'wave');
    const references = refRows.map((r) => ({ reference: r.key, picks: r.picks, locations: r.locations ?? 0 }));
    const waves = waveRows.map((r) => ({ wave: r.key, picks: r.picks }));
    const referenceCount = refRows[0]?.total ?? 0;
    const waveCount = waveRows[0]?.total ?? 0;
    const picks = references.length === 0 ? 0 : await this.totalPicks(params, aisle);
    const empty = references.length === 0;

    return {
      value: empty ? null : picks,
      unit: 'picks no layout na seleção',
      comparison: notComparable(),
      context: empty
        ? 'Sem picks no layout para esta seleção. Período pela data de criação do pedido.'
        : `${referenceCount} referências e ${waveCount} ondas ligadas à seleção, até ${LIMIT} de cada. Período pela data de criação do pedido.`,
      limitation: `Só mostra referências e ondas, sem pedidos: a ligação localização → pedido é ambígua. ${OUTSIDE_LAYOUT_NOTE}`,
      rule: appliedRule('lines', f, 'picks'),
      sentence: locationDetailSentence(empty ? null : { picks, references: referenceCount, waves: waveCount }),
      empty,
      details: { aisle, references, referenceCount, waves, waveCount },
    };
  }

  private async totalPicks(params: ReturnType<typeof filterParams>, aisle: string | null): Promise<number> {
    const { rows } = await this.pool.query(
      `WITH ${LAYOUT_PICKS_CTE}
       SELECT count(*)::int AS n FROM line_picks WHERE in_layout AND ($5::text IS NULL OR aisle = $5::text)`,
      [...params, aisle],
    );
    return (rows[0] as { n: number }).n;
  }
}
