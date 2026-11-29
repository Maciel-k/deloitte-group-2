import type { DistributionBucket } from './envelope';

/**
 * Converte as contagens por faixa (índice 0..n-1, calculado em SQL) em faixas com as 0 incluídas,
 * para o gráfico ter sempre as mesmas barras. A percentagem é sobre o total de unidades da distribuição.
 */
export function toDistribution(rows: { bucket: number; count: number }[], labels: string[]): DistributionBucket[] {
  const total = rows.reduce((s, r) => s + r.count, 0);
  return labels.map((label, i) => {
    const count = rows.find((r) => r.bucket === i)?.count ?? 0;
    return { label, count, sharePct: total === 0 ? 0 : (100 * count) / total };
  });
}
