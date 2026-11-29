import { ApiProperty } from '@nestjs/swagger';
import { AppliedRule, Comparison, PeriodWindow } from './envelope';

// Subpágina Tendência e qualidade (#15): série temporal e reconciliação, no envelope de ADR 0007.

export class TrendPoint {
  @ApiProperty({ example: '2023-02-01', description: 'Primeiro dia do ponto (mês, segunda-feira da semana ou dia)' })
  bucket: string;

  @ApiProperty({ example: '02/2023' })
  label: string;

  @ApiProperty({ type: PeriodWindow, description: 'Janela natural do ponto; é a janela do drill-down para o nível seguinte' })
  window: PeriodWindow;

  @ApiProperty({ description: 'Verdadeiro se os dados ou os filtros só cobrem parte da janela (janeiro e outubro)' })
  partial: boolean;

  @ApiProperty({ description: 'Dias com atividade: dias distintos com pedidos no ponto' })
  activeDays: number;

  @ApiProperty({ description: 'Pedidos distintos no ponto (total bruto, só para contexto)' })
  orders: number;

  @ApiProperty({ description: 'Unidades encomendadas no ponto (total bruto, só para contexto)' })
  units: number;

  @ApiProperty({ nullable: true, type: Number, description: 'Total de pedidos ÷ dias com atividade (AC42)' })
  ordersPerActiveDay: number | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Total de unidades ÷ dias com atividade (AC42)' })
  unitsPerActiveDay: number | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Unidades por pedido: rácio, sem normalização (AC42)' })
  unitsPerOrder: number | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Pedidos por onda: rácio, sem normalização (AC42)' })
  ordersPerWave: number | null;
}

export class TrendComparisons {
  @ApiProperty({ type: Comparison, description: 'Pedidos por dia com atividade (total normalizado)' })
  ordersPerActiveDay: Comparison;

  @ApiProperty({ type: Comparison, description: 'Unidades por dia com atividade (total normalizado)' })
  unitsPerActiveDay: Comparison;

  @ApiProperty({ type: Comparison, description: 'Unidades por pedido (rácio)' })
  unitsPerOrder: Comparison;

  @ApiProperty({ type: Comparison, description: 'Pedidos por onda (rácio)' })
  ordersPerWave: Comparison;
}

export class TrendDetails {
  @ApiProperty({ enum: ['month', 'week', 'day'] })
  level: 'month' | 'week' | 'day';

  @ApiProperty({ type: [TrendPoint], description: 'Pontos por ordem cronológica' })
  points: TrendPoint[];

  @ApiProperty({ type: TrendComparisons })
  comparisons: TrendComparisons;

  @ApiProperty({ description: 'Pedidos distintos em todo o período do filtro' })
  orders: number;

  @ApiProperty({ description: 'Ondas em todo o período do filtro' })
  waves: number;

  @ApiProperty({ description: 'Dias com atividade em todo o período do filtro' })
  activeDays: number;
}

export class TrendResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Pedidos por dia com atividade no período do filtro; null se não há pedidos' })
  value: number | null;

  @ApiProperty({ example: 'pedidos por dia com atividade' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: totais por dia com atividade, rácios sem normalização, meses parciais' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 pedidos ou ondas' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve pedidos' })
  empty: boolean;

  @ApiProperty({ type: TrendDetails })
  details: TrendDetails;
}

export class ReconciliationDetails {
  @ApiProperty({ description: 'Unidades encomendadas no filtro' })
  orderedUnits: number;

  @ApiProperty({ description: 'Unidades encomendadas em ondas que existem no picking' })
  orderedUnitsInPickingWaves: number;

  @ApiProperty({ description: 'Unidades encomendadas sem picking nas ondas existentes: por onda, referência e tamanho, encomendado menos picado, só quando positivo' })
  unitsWithoutPicking: number;

  @ApiProperty({ description: 'Chaves onda/referência/tamanho com unidades sem picking' })
  keysWithoutPicking: number;

  @ApiProperty({ description: 'Unidades encomendadas em ondas que não existem no picking' })
  unitsInWavesWithoutPicking: number;

  @ApiProperty({ description: 'Ondas encomendadas que não existem no picking' })
  wavesWithoutPicking: number;
}

export class ReconciliationResponse {
  @ApiProperty({ nullable: true, type: Number, description: '(Unidades sem picking + unidades em ondas sem picking) ÷ unidades encomendadas, em %; null se não há encomendas' })
  value: number | null;

  @ApiProperty({ example: '% das unidades encomendadas sem picking' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty() context: string;
  @ApiProperty() limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve encomendas' })
  empty: boolean;

  @ApiProperty({ type: ReconciliationDetails })
  details: ReconciliationDetails;
}
