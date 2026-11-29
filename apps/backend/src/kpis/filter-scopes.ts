import { BadRequestException } from '@nestjs/common';
import type { AppliedRule } from './envelope';
import type { FiltersDto } from './filters.dto';

/** As três semânticas do filtro de produto e de classe ABC (ADR 0004). */
export type Scope = 'lines' | 'orders' | 'waves';

/** Parâmetros $1..$4 das consultas: from, to, product, abcClass. */
export type FilterParams = [string | null, string | null, string | null, string | null];

/** Valida o intervalo e devolve os parâmetros $1..$4 (from, to, product, abcClass). Nunca se concatena SQL. */
export function filterParams(f: FiltersDto): FilterParams {
  if (f.from && f.to && f.from > f.to) throw new BadRequestException();
  return [f.from ?? null, f.to ?? null, f.product ?? null, f.abcClass ?? null];
}

/** Descrição do filtro de produto/classe para o rótulo ("contém"), ou null se não há. */
export function filterSubject(f: FiltersDto): string | null {
  const parts = [f.product && `a referência ${f.product}`, f.abcClass && `uma referência da classe ${f.abcClass}`].filter(Boolean);
  return parts.length ? parts.join(' e ') : null;
}

/** O mesmo filtro para as linhas: "unidades da referência A", "unidades das referências da classe B". */
function linesSubject(f: FiltersDto): string {
  return [f.product && `da referência ${f.product}`, f.abcClass && `das referências da classe ${f.abcClass}`].filter(Boolean).join(' e ');
}

const SCOPE_NOUN: Record<Scope, string> = { lines: 'unidades', orders: 'unidades dos pedidos', waves: 'unidades' };
// O substantivo muda conforme o indicador (KPI 3 conta pedidos nas ondas); por defeito é o de SCOPE_NOUN.
const SCOPE_NONE: Record<Scope, (noun: string) => string> = {
  lines: (n) => `${n} de todas as linhas (sem filtro de produto nem de classe)`,
  orders: (n) => `${n} de todos os pedidos (sem filtro de produto nem de classe)`,
  waves: (n) => `${n} de todas as ondas (sem filtro de produto nem de classe)`,
};

/** Regra aplicada, com o rótulo vindo do servidor (AC11): "unidades de A" vs "unidades dos pedidos que contêm A". */
export function appliedRule(scope: Scope, f: FiltersDto, noun: string = SCOPE_NOUN[scope]): AppliedRule {
  const what = filterSubject(f);
  if (!what) return { code: 'nao_aplicavel', label: SCOPE_NONE[scope](noun) };
  if (scope === 'lines') return { code: 'linhas', label: `${noun} ${linesSubject(f)}` };
  if (scope === 'orders') return { code: 'pedidos_que_contem', label: `${noun} que contêm ${what}` };
  return { code: 'ondas_que_contem', label: `${noun} nas ondas que contêm ${what}` };
}
