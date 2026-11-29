import type { Comparison } from './envelope';
import { fmt } from './sentence';

// Motor de comparação temporal (ADR 0007, AC15), reutilizado por todos os KPI.
// - Período anterior com a mesma duração do filtro, imediatamente antes.
// - Sem filtro de datas: o último mês completo contra o anterior.
// - Comparável só se o período anterior está inteiro dentro dos dados; senão, "sem período comparável".
// - Totais normalizam-se por dia com atividade (normalizePerActiveDay); rácios não.
// Datas são AAAA-MM-DD, inclusivas. A aritmética é em UTC para não depender do fuso do servidor.

const DAY_MS = 86_400_000;

export interface DateWindow {
  from: string;
  to: string;
}

export interface DataBounds {
  minDay: string;
  maxDay: string;
}

export interface ComparisonWindows {
  current: DateWindow;
  previous: DateWindow;
}

const toMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const br = (iso: string): string => iso.split('-').reverse().join('/');

/** Último mês completo nos dados: o próprio mês se o último dia com dados é o último dia do mês; senão, o anterior. */
function lastFullMonth(maxDay: string): DateWindow {
  const max = new Date(toMs(maxDay));
  const y = max.getUTCFullYear();
  const m = max.getUTCMonth();
  const endsMonth = new Date(Date.UTC(y, m, max.getUTCDate() + 1)).getUTCDate() === 1;
  const month = endsMonth ? m : m - 1;
  return { from: toIso(Date.UTC(y, month, 1)), to: toIso(Date.UTC(y, month + 1, 0)) };
}

/** Mês completo imediatamente anterior ao dado. */
function monthBefore(w: DateWindow): DateWindow {
  const d = new Date(toMs(w.from));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  return { from: toIso(Date.UTC(y, m - 1, 1)), to: toIso(Date.UTC(y, m, 0)) };
}

/**
 * Janelas a comparar, ou null se não há período equivalente nos dados (sem período comparável).
 * Sem filtro de datas: último mês completo contra o mês anterior. Com datas: o período anterior tem a
 * mesma duração e fica imediatamente antes.
 */
export function comparisonWindows(f: { from?: string; to?: string }, bounds: DataBounds | null): ComparisonWindows | null {
  if (!bounds) return null;
  let current: DateWindow;
  let previous: DateWindow;
  if (!f.from && !f.to) {
    current = lastFullMonth(bounds.maxDay);
    previous = monthBefore(current);
  } else {
    current = { from: f.from ?? bounds.minDay, to: f.to ?? bounds.maxDay };
    const days = (toMs(current.to) - toMs(current.from)) / DAY_MS + 1;
    if (days < 1) return null;
    previous = { from: toIso(toMs(current.from) - days * DAY_MS), to: toIso(toMs(current.from) - DAY_MS) };
  }
  const inside = previous.from >= bounds.minDay && previous.to <= bounds.maxDay;
  return inside ? { current, previous } : null;
}

/** Total normalizado por dia com atividade (AC15). Sem dias com atividade não há valor. */
export function normalizePerActiveDay(total: number, activeDays: number): number | null {
  return activeDays > 0 ? total / activeDays : null;
}

/** Sem período equivalente nos dados: só o texto, sem valores. */
export function notComparable(): Comparison {
  return { available: false, label: 'sem período comparável' };
}

export interface ComparisonInput {
  windows: ComparisonWindows | null;
  /** Valor do período atual (já normalizado se for um total). */
  current: number | null;
  /** Valor do período anterior (já normalizado se for um total). */
  previous: number | null;
  normalized: boolean;
  /** O que falta quando um lado não tem valor: "pedidos" por defeito; o KPI 4 mede unidades. */
  emptyNoun?: string;
}

export function buildComparison({ windows, current, previous, normalized, emptyNoun = 'pedidos' }: ComparisonInput): Comparison {
  if (!windows) {
    return { ...notComparable(), normalized, previous: null, previousPeriod: null, changePct: null };
  }
  if (current === null || previous === null) {
    // Há período equivalente, mas um dos lados não tem pedidos: o valor não existe. Não é "sem período".
    const side = previous === null ? 'anterior' : 'atual';
    return {
      available: false,
      label: `sem valor comparável: sem ${emptyNoun} no período ${side}`,
      normalized,
      previous: null,
      previousPeriod: { from: windows.previous.from, to: windows.previous.to },
      changePct: null,
    };
  }
  const changePct = previous === 0 ? null : ((current - previous) / previous) * 100;
  const p = windows.previous;
  const basis = normalized ? 'por dia com atividade' : 'rácio, sem normalização';
  const change =
    changePct === null ? 'sem variação percentual (anterior a 0)' : `variação de ${changePct >= 0 ? '+' : ''}${fmt(changePct)} %`;
  return {
    available: true,
    label: `Período anterior, de ${br(p.from)} a ${br(p.to)}: ${fmt(previous)} (${basis}); ${change}.`,
    normalized,
    previous,
    previousPeriod: { from: p.from, to: p.to },
    changePct,
  };
}
