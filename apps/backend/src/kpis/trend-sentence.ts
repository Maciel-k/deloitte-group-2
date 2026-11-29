import { fmt, MIN_FOR_SENTENCE } from './sentence';

// Frases da subpágina Tendência e qualidade (#15): modelos determinísticos sobre os valores calculados.
// Neutras abaixo de 30 pedidos ou ondas (ADR 0007). Só descrevem; nunca recomendam.

export interface TrendFacts {
  orders: number;
  waves: number;
  /** Pontos completos (não parciais) em ordem cronológica, com o valor por dia com atividade. */
  fullPoints: { label: string; ordersPerActiveDay: number }[];
  partialCount: number;
}

export function trendSentence(f: TrendFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  const neutral =
    Math.min(f.orders, f.waves) < MIN_FOR_SENTENCE
      ? `Com ${f.orders} ${f.orders === 1 ? 'pedido' : 'pedidos'} e ${f.waves} ${f.waves === 1 ? 'onda' : 'ondas'} (menos de ${MIN_FOR_SENTENCE} de cada), a leitura é só indicativa. `
      : '';
  const partial = f.partialCount > 0 ? ` Os pontos parciais (${f.partialCount}) ficam de fora desta comparação.` : '';
  // Abaixo do mínimo a frase é neutra: não descreve variação entre pontos, só a amostra.
  if (neutral) return `${neutral}Não se descreve variação entre pontos.${partial}`;
  const n = f.fullPoints.length;
  if (n === 0) return `${neutral}Não há pontos completos para comparar.${partial}`;
  const last = f.fullPoints[n - 1];
  if (n === 1) return `${neutral}Em ${last.label}, ${fmt(last.ordersPerActiveDay)} pedidos por dia com atividade; não há ponto completo anterior para comparar.${partial}`;
  const prev = f.fullPoints[n - 2];
  const change = prev.ordersPerActiveDay === 0 ? null : ((last.ordersPerActiveDay - prev.ordersPerActiveDay) / prev.ordersPerActiveDay) * 100;
  const tail = change === null ? '' : ` (variação de ${change >= 0 ? '+' : ''}${fmt(change)} %)`;
  return `${neutral}Os pedidos por dia com atividade passaram de ${fmt(prev.ordersPerActiveDay)} em ${prev.label} para ${fmt(last.ordersPerActiveDay)} em ${last.label}${tail}.${partial}`;
}

export interface ReconciliationFacts {
  orderedUnits: number;
  unitsWithoutPicking: number;
  unitsInWavesWithoutPicking: number;
  wavesWithoutPicking: number;
}

export function reconciliationSentence(f: ReconciliationFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${fmt(f.unitsWithoutPicking)} unidades encomendadas não aparecem no picking das ondas que existem nele, ` +
    `e ${fmt(f.unitsInWavesWithoutPicking)} estão em ${f.wavesWithoutPicking} ${f.wavesWithoutPicking === 1 ? 'onda' : 'ondas'} sem picking, ` +
    `de ${fmt(f.orderedUnits)} unidades encomendadas.`
  );
}
