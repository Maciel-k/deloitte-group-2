// Formatação de números da interface (pt-PT). `useGrouping: 'always'`: o pt-PT não agrupa milhares de 4 algarismos
// por omissão (3 751 → 3751), os mockups agrupam. As frases que vêm da API não passam por aqui.
const make = (min: number, max: number) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' });

const nfAny = make(0, 2);
const nfPct = make(1, 1);
const nfRatio = make(2, 2);

/** Contagens e valores sem regra própria: até 2 casas. */
export const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nfAny.format(n));

/** Percentagens: sempre 1 casa (12,3; 87,8; 21,0). Sem o símbolo: quem chama acrescenta " %". */
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nfPct.format(n));

/** Rácios (pedidos por onda, unidades por pedido): 2 casas. */
export const ratio = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nfRatio.format(n));

export type Kind = 'pct' | 'ratio' | 'count';

/** Tipo de um indicador pela unidade: "% …" é percentagem; "pedidos por onda" e "unidades por pedido" são rácios. */
export function kindOf(unit: string): Kind {
  if (unit.trimStart().startsWith('%')) return 'pct';
  if (/^(pedidos por onda|unidades por pedido)/.test(unit.trim())) return 'ratio';
  return 'count';
}

export const fmtKind = (n: number | null | undefined, kind: Kind) => (kind === 'pct' ? pct(n) : kind === 'ratio' ? ratio(n) : fmt(n));
