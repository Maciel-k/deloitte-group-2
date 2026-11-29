import type { DataBounds, DateWindow } from './comparison';

// Funções puras da série temporal (#15, AC14, AC42). Datas AAAA-MM-DD, inclusivas, aritmética em UTC.

export type TrendLevel = 'month' | 'week' | 'day';

const DAY_MS = 86_400_000;
const toMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const br = (iso: string): string => iso.split('-').reverse().join('/');
const brShort = (iso: string): string => br(iso).slice(0, 5);
const maxIso = (a: string, b: string): string => (a > b ? a : b);
const minIso = (a: string, b: string): string => (a < b ? a : b);

/** Janela natural de um ponto: o mês, a semana (segunda a domingo) ou o dia. `bucket` é o 1.º dia. */
export function bucketWindow(level: TrendLevel, bucket: string): DateWindow {
  if (level === 'day') return { from: bucket, to: bucket };
  if (level === 'week') return { from: bucket, to: toIso(toMs(bucket) + 6 * DAY_MS) };
  const d = new Date(toMs(bucket));
  return { from: bucket, to: toIso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)) };
}

/** Rótulo do ponto: "01/2023", "02/01–08/01" ou "05/01/2023". */
export function bucketLabel(level: TrendLevel, bucket: string): string {
  if (level === 'day') return br(bucket);
  if (level === 'week') return `${brShort(bucket)}–${brShort(bucketWindow('week', bucket).to)}`;
  return `${bucket.slice(5, 7)}/${bucket.slice(0, 4)}`;
}

/** Interseção do filtro de datas com a janela do drill-down; null se ficarem disjuntas. */
export function effectiveWindow(
  filter: { from?: string; to?: string },
  period: { periodFrom?: string; periodTo?: string },
): { from: string | null; to: string | null } | null {
  const lows = [filter.from, period.periodFrom].filter((x): x is string => Boolean(x));
  const highs = [filter.to, period.periodTo].filter((x): x is string => Boolean(x));
  const from = lows.length ? lows.reduce(maxIso) : null;
  const to = highs.length ? highs.reduce(minIso) : null;
  return from && to && from > to ? null : { from, to };
}

/**
 * Um ponto é parcial quando a sua janela natural não cabe inteira no que os dados e os filtros cobrem
 * (janeiro começa a 05/01 e outubro termina a 19/10; um filtro ou a janela do drill-down também cortam).
 */
export function isPartial(natural: DateWindow, bounds: DataBounds, eff: { from: string | null; to: string | null }): boolean {
  const from = eff.from ? maxIso(bounds.minDay, eff.from) : bounds.minDay;
  const to = eff.to ? minIso(bounds.maxDay, eff.to) : bounds.maxDay;
  return natural.from < from || natural.to > to;
}
