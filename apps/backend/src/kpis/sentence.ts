/** Convenção (ADR 0007): abaixo deste n.º de pedidos ou ondas a frase fica neutra. */
export const MIN_FOR_SENTENCE = 30;

/** Número em português: vírgula decimal, até 2 casas, sem zeros à direita. */
export function fmt(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

export interface UnitsPerOrderFacts {
  orders: number;
  value: number;
  median: number;
  p90: number;
}

/**
 * Frase de interpretação: modelos determinísticos sobre os valores calculados.
 * Só descreve valores e comparações entre eles; nunca recomenda.
 */
export function unitsPerOrderSentence(f: UnitsPerOrderFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  if (f.orders < MIN_FOR_SENTENCE) {
    return `Com ${f.orders} pedidos (menos de ${MIN_FOR_SENTENCE}), a leitura é só indicativa: média de ${fmt(f.value)} unidades por pedido, mediana de ${fmt(f.median)} e p90 de ${fmt(f.p90)}.`;
  }
  const base = `Em média, cada pedido tem ${fmt(f.value)} unidades; metade dos pedidos tem ${fmt(f.median)} unidades ou menos e 90 % tem ${fmt(f.p90)} ou menos.`;
  const gap = f.value - f.median;
  if (Math.abs(gap) <= 0.05 * f.median) return `${base} A média e a mediana são próximas.`;
  return gap > 0
    ? `${base} A média está acima da mediana: alguns pedidos grandes puxam a média.`
    : `${base} A média está abaixo da mediana.`;
}

export interface OrdersPerWaveFacts {
  waves: number;
  orders: number;
  avg: number;
  splitPct: number;
}

/**
 * Frase do KPI 3: descreve a média de pedidos por onda e a % de pedidos partidos. Neutra se há
 * menos de 30 ondas ou menos de 30 pedidos (convenção, ADR 0007). Nunca recomenda.
 */
export function ordersPerWaveSentence(f: OrdersPerWaveFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  if (Math.min(f.waves, f.orders) < MIN_FOR_SENTENCE) {
    const ondas = f.waves === 1 ? 'onda' : 'ondas';
    const pedidos = f.orders === 1 ? 'pedido' : 'pedidos';
    return `Com ${f.waves} ${ondas} e ${f.orders} ${pedidos} (menos de ${MIN_FOR_SENTENCE}), a leitura é só indicativa: média de ${fmt(f.avg)} pedidos por onda e ${fmt(f.splitPct)} % de pedidos partidos por várias ondas.`;
  }
  return `Em média, cada onda tem ${fmt(f.avg)} pedidos distintos; ${fmt(f.splitPct)} % dos pedidos estão partidos por várias ondas.`;
}

export interface SectorShareFacts {
  /** Pedidos distintos no filtro: é a unidade da regra de frase neutra (ADR 0007). */
  orders: number;
  topSector: string;
  topSharePct: number;
  sectorCount: number;
}

/**
 * Frase do KPI 4: participação do setor principal. Neutra com menos de 30 pedidos (ADR 0007), também
 * quando só existe um setor; nesse caso diz ainda que o indicador não distingue situações. Nunca recomenda.
 */
export function sectorShareSentence(f: SectorShareFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  const neutral =
    f.orders < MIN_FOR_SENTENCE
      ? `Com ${f.orders} ${f.orders === 1 ? 'pedido' : 'pedidos'} (menos de ${MIN_FOR_SENTENCE}), a leitura é só indicativa. `
      : '';
  const share =
    f.sectorCount === 1
      ? `Só existe o setor ${f.topSector}: ${fmt(f.topSharePct)} % das unidades estão nele. Este indicador não distingue situações.`
      : `O setor ${f.topSector} tem ${fmt(f.topSharePct)} % das unidades.`;
  return `${neutral}${share}`;
}

export interface MultiSectorFacts {
  orders: number;
  multiOrders: number;
  pct: number;
  sectorCount: number;
}

/** Frase do KPI 5: percentagem de pedidos com mais de um setor. Neutra com menos de 30 pedidos. Nunca recomenda. */
export function multiSectorSentence(f: MultiSectorFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  const neutral = f.orders < MIN_FOR_SENTENCE ? `Com ${f.orders} pedidos (menos de ${MIN_FOR_SENTENCE}), a leitura é só indicativa. ` : '';
  const single = f.sectorCount === 1 ? ' Só existe um setor, por isso este indicador não distingue situações.' : '';
  return `${neutral}${fmt(f.pct)} % dos pedidos têm mais de um setor (${f.multiOrders} de ${f.orders}).${single}`;
}

export interface AbcFacts {
  references: number;
  withAbcCod: number;
  matches: number;
  classes: { abcClass: 'A' | 'B' | 'C'; references: number; sharePct: number }[];
}

/**
 * Frase da ABC: descreve a participação de cada classe e a coincidência com a ABCCOD fornecida.
 * Não recomenda nada. A classe é fixa para o período completo (ADR 0003).
 */
export function abcSentence(f: AbcFacts | null): string {
  if (!f || f.references === 0) return 'Sem dados para este filtro.';
  const byClass = (k: 'A' | 'B' | 'C') => f.classes.find((x) => x.abcClass === k) ?? { abcClass: k, references: 0, sharePct: 0 };
  const classA = byClass('A');
  const classB = byClass('B');
  const classC = byClass('C');
  return (
    `A classe A reúne ${classA.references} referências e ${fmt(classA.sharePct)} % das unidades; ` +
    `a B, ${classB.references} referências e ${fmt(classB.sharePct)} %; a C, ${classC.references} referências e ${fmt(classC.sharePct)} %. ` +
    `A ABCCOD fornecida coincide com a classe calculada em ${f.matches} de ${f.withAbcCod} referências.`
  );
}
