import { ApiProperty } from '@nestjs/swagger';

export class PeriodWindow {
  @ApiProperty({ example: '2023-02-28', description: 'Primeiro dia, AAAA-MM-DD, inclusivo' })
  from: string;

  @ApiProperty({ example: '2023-02-28', description: 'Último dia, AAAA-MM-DD, inclusivo' })
  to: string;
}

/**
 * Envelope de resposta que todos os visuais seguem (ADR 0007): valor, unidade, comparação,
 * linha de contexto, limitação, regra aplicada e frase de interpretação.
 */
export class Comparison {
  @ApiProperty({ description: 'Há período comparável?' })
  available: boolean;

  @ApiProperty({ description: 'Texto da comparação, ou "sem período comparável"', example: 'sem período comparável' })
  label: string;

  @ApiProperty({ required: false, nullable: true, type: Number, description: 'Valor do período anterior (normalizado se normalized = true); null se não comparável' })
  previous?: number | null;

  @ApiProperty({ required: false, nullable: true, type: PeriodWindow, description: 'Período anterior usado; null se não comparável' })
  previousPeriod?: PeriodWindow | null;

  @ApiProperty({ required: false, description: 'Verdadeiro se o valor é um total normalizado por dia com atividade; falso para rácios' })
  normalized?: boolean;

  @ApiProperty({ required: false, nullable: true, type: Number, description: 'Variação percentual face ao período anterior; null se o anterior é 0 ou não comparável' })
  changePct?: number | null;
}

export class DistributionBucket {
  @ApiProperty({ example: '6 a 10', description: 'Faixa' })
  label: string;

  @ApiProperty({ description: 'Entidades na faixa (pedidos no KPI 2, ondas no KPI 3)' })
  count: number;

  @ApiProperty({ description: 'Percentagem das entidades da distribuição, em %' })
  sharePct: number;
}

export class AppliedRule {
  @ApiProperty({ enum: ['linhas', 'pedidos_que_contem', 'ondas_que_contem', 'nao_aplicavel'] })
  code: 'linhas' | 'pedidos_que_contem' | 'ondas_que_contem' | 'nao_aplicavel';

  @ApiProperty({ description: 'Rótulo da regra, para mostrar na interface' })
  label: string;
}

export class UnitsPerOrderDetails {
  @ApiProperty({ description: 'Pedidos distintos no filtro' })
  orders: number;

  @ApiProperty({ description: 'Soma de quantity (unidades encomendadas)' })
  units: number;

  @ApiProperty({ nullable: true, type: Number, description: 'Mediana das unidades por pedido' })
  median: number | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Percentil 90 (interpolação linear) das unidades por pedido' })
  p90: number | null;

  @ApiProperty({ type: [DistributionBucket], description: 'Pedidos por faixa de unidades, com todas as faixas (0 incluído)' })
  distribution: DistributionBucket[];
}

export class OrdersPerWaveDetails {
  @ApiProperty({ description: 'Ondas no filtro (com pelo menos um pedido)' })
  waves: number;

  @ApiProperty({ description: 'Pedidos distintos nessas ondas' })
  orders: number;

  @ApiProperty({ description: 'Pedidos distintos que estão em mais de uma onda do período' })
  splitOrders: number;

  @ApiProperty({ nullable: true, type: Number, description: 'Pedidos partidos ÷ pedidos distintos, em %; null se não há pedidos' })
  splitPct: number | null;

  @ApiProperty({ type: [DistributionBucket], description: 'Ondas por faixa de pedidos, com todas as faixas' })
  distribution: DistributionBucket[];
}

export class OrdersPerWaveResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Média, sobre as ondas, dos pedidos distintos de cada onda; null se não há dados' })
  value: number | null;

  @ApiProperty({ example: 'pedidos por onda' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação que afeta a leitura do indicador' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 pedidos ou ondas' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve dados' })
  empty: boolean;

  @ApiProperty({ type: OrdersPerWaveDetails })
  details: OrdersPerWaveDetails;
}

export class UnitsPerOrderResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Soma de quantity ÷ pedidos distintos; null se não há dados' })
  value: number | null;

  @ApiProperty({ example: 'unidades por pedido' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação que afeta a leitura do indicador' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 pedidos' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve dados' })
  empty: boolean;

  @ApiProperty({ type: UnitsPerOrderDetails })
  details: UnitsPerOrderDetails;
}

export class AbcClassRow {
  @ApiProperty({ enum: ['A', 'B', 'C'] })
  abcClass: 'A' | 'B' | 'C';

  @ApiProperty({ description: 'Referências da classe' })
  references: number;

  @ApiProperty({ description: 'Unidades encomendadas da classe' })
  units: number;

  @ApiProperty({ description: 'Participação da classe nas unidades totais, em %' })
  sharePct: number;
}

export class AbcPoint {
  @ApiProperty() reference: string;

  @ApiProperty({ description: 'Posição na ordem decrescente de unidades (empate: Reference ascendente)' })
  rank: number;

  @ApiProperty({ description: 'Unidades encomendadas da referência' })
  units: number;

  @ApiProperty({ description: 'Percentagem acumulada até esta referência (inclusive), em %' })
  cumPct: number;

  @ApiProperty({ enum: ['A', 'B', 'C'], description: 'Classe calculada (ADR 0003)' })
  abcClass: 'A' | 'B' | 'C';

  @ApiProperty({ nullable: true, type: String, enum: ['A', 'B', 'C', null], description: 'ABCCOD fornecida em Product; null se a referência não está em Product' })
  abcCod: 'A' | 'B' | 'C' | null;
}

export class AbcDetails {
  @ApiProperty({ description: 'Referências classificadas (com ou sem encomendas)' })
  references: number;

  @ApiProperty({ description: 'Referências com ABCCOD fornecida' })
  withAbcCod: number;

  @ApiProperty({ description: 'Referências em que a ABCCOD coincide com a classe calculada' })
  matches: number;

  @ApiProperty({ type: [AbcClassRow] })
  classes: AbcClassRow[];

  @ApiProperty({ type: [AbcPoint], description: 'Curva ABC: uma linha por referência, por ordem de rank' })
  curve: AbcPoint[];
}

export class AbcResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Referências em que a ABCCOD coincide com a classe calculada; null se não há dados' })
  value: number | null;

  @ApiProperty({ example: 'referências com ABCCOD igual à classe calculada' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: a ABCCOD fornecida diverge do volume encomendado' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores calculados' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando não há referências classificadas' })
  empty: boolean;

  @ApiProperty({ type: AbcDetails })
  details: AbcDetails;
}

export class SectorShare {
  @ApiProperty({ example: 'PF', description: 'Setor (Sector de Product, sem espaços)' })
  sector: string;

  @ApiProperty({ description: 'Unidades encomendadas do setor' })
  units: number;

  @ApiProperty({ description: 'Unidades do setor ÷ unidades totais do filtro, em %' })
  sharePct: number;
}

export class SectorShareDetails {
  @ApiProperty({ description: 'Linhas de encomenda no filtro' })
  lines: number;

  @ApiProperty({ description: 'Pedidos distintos no filtro; a frase fica neutra com menos de 30 (ADR 0007)' })
  orders: number;

  @ApiProperty({ description: 'Soma de quantity no filtro (com e sem setor)' })
  totalUnits: number;

  @ApiProperty({ nullable: true, type: String, description: 'Setor com mais unidades; null se não há unidades' })
  topSector: string | null;

  @ApiProperty({ description: 'Unidades sem setor (Sector vazio em Product ou referência fora de Product)' })
  unassignedUnits: number;

  @ApiProperty({ description: 'Unidades sem setor ÷ unidades totais, em %' })
  unassignedPct: number;

  @ApiProperty({ type: [SectorShare], description: 'Um item por setor, por ordem decrescente de unidades' })
  sectors: SectorShare[];
}

export class SectorShareResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Participação do setor principal, em %; null se não há unidades' })
  value: number | null;

  @ApiProperty({ example: '% das unidades no setor PF' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: aviso de setor único quando só existe o setor PF' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 pedidos' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve linhas' })
  empty: boolean;

  @ApiProperty({ type: SectorShareDetails })
  details: SectorShareDetails;
}

export class MultiSectorOrdersDetails {
  @ApiProperty({ description: 'Pedidos distintos no filtro' })
  orders: number;

  @ApiProperty({ description: 'Pedidos com mais de um Sector distinto' })
  multiOrders: number;
}

export class MultiSectorOrdersResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Pedidos com mais de um setor ÷ pedidos distintos, em %; null se não há pedidos' })
  value: number | null;

  @ApiProperty({ example: '% de pedidos multissetor' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: aviso de setor único quando só existe o setor PF' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 pedidos' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve pedidos' })
  empty: boolean;

  @ApiProperty({ type: MultiSectorOrdersDetails })
  details: MultiSectorOrdersDetails;
}
