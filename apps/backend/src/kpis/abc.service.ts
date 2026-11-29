import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DB_POOL } from '../db';
import { notComparable } from './comparison';
import type { AbcClassRow, AbcPoint, AbcResponse } from './envelope';
import type { FiltersDto } from './filters.dto';
import { abcSentence } from './sentence';

// ABC calculada (KPI 1, ADR 0003). Lê a tabela fixa calculada no ETL: a classe é do período completo
// e nunca muda com os filtros (AC2). Por isso as consultas não usam os filtros; o DTO valida-os
// só para o contrato ser igual em todos os visuais (ADR 0007).
// Todos os valores são calculados em SQL; a JS só junta as linhas no envelope.
const CURVE_SQL = `
SELECT reference, units::int AS units, rank::int AS rank, cum_pct::float8 AS cum_pct,
       abc_class, abc_cod
FROM abc_reference
ORDER BY rank`;

const SUMMARY_SQL = `
SELECT count(*)::int AS references,
       count(abc_cod)::int AS with_abc_cod,
       count(*) FILTER (WHERE abc_cod = abc_class)::int AS matches
FROM abc_reference`;

const CLASSES_SQL = `
SELECT abc_class, count(*)::int AS references, sum(units)::int AS units,
       (100.0 * sum(units) / NULLIF(sum(sum(units)) OVER (), 0))::float8 AS share_pct
FROM abc_reference
GROUP BY abc_class`;

const CLASS_KEYS = ['A', 'B', 'C'] as const;

@Injectable()
export class AbcService {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async get(_filters: FiltersDto): Promise<AbcResponse> {
    const { rows: curveRows } = await this.pool.query(CURVE_SQL);
    const { rows: summaryRows } = await this.pool.query(SUMMARY_SQL);
    const { rows: classRows } = await this.pool.query(CLASSES_SQL);

    const s = summaryRows[0] as { references: number; with_abc_cod: number; matches: number };
    const empty = s.references === 0;

    const classes: AbcClassRow[] = CLASS_KEYS.map((k) => {
      const r = classRows.find((x) => x.abc_class === k) as { references: number; units: number; share_pct: number } | undefined;
      return { abcClass: k, references: r?.references ?? 0, units: r?.units ?? 0, sharePct: r?.share_pct ?? 0 };
    });

    const curve: AbcPoint[] = curveRows.map((r) => ({
      reference: r.reference,
      rank: r.rank,
      units: r.units,
      cumPct: r.cum_pct,
      abcClass: r.abc_class,
      abcCod: r.abc_cod,
    }));

    return {
      value: empty ? null : s.matches,
      unit: 'referências com ABCCOD igual à classe calculada',
      comparison: notComparable(),
      context: empty
        ? 'Sem referências classificadas.'
        : `Classe pelas unidades encomendadas do período completo, por referência: ${s.references} referências, ${s.with_abc_cod} com ABCCOD fornecida.`,
      limitation:
        s.matches === s.with_abc_cod
          ? `A ABCCOD fornecida coincide com a classe calculada em todas as referências com ABCCOD. A classe é do período completo; a convenção 80/95 é de Pareto e não deriva dos dados.`
          : `A ABCCOD fornecida diverge do volume encomendado: coincide em ${s.matches} de ${s.with_abc_cod} referências. A classe é do período completo; a convenção 80/95 é de Pareto e não deriva dos dados.`,
      rule: { code: 'nao_aplicavel', label: 'Período completo, fixo: os filtros não alteram a classe' },
      sentence: abcSentence(
        empty ? null : { references: s.references, withAbcCod: s.with_abc_cod, matches: s.matches, classes },
      ),
      empty,
      details: {
        references: s.references,
        withAbcCod: s.with_abc_cod,
        matches: s.matches,
        classes,
        curve,
      },
    };
  }
}
