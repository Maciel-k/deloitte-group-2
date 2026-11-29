import { ApiProperty } from '@nestjs/swagger';
import { AppliedRule } from './envelope';

export class LinesScope {
  @ApiProperty({ type: AppliedRule }) rule: AppliedRule;
  @ApiProperty({ description: 'Unidades das linhas que casam com o filtro' }) units: number;
}

export class OrdersScope {
  @ApiProperty({ type: AppliedRule }) rule: AppliedRule;
  @ApiProperty({ description: 'Pedidos distintos que contêm o produto/classe' }) orders: number;
  @ApiProperty({ description: 'Unidades de todas as linhas desses pedidos' }) units: number;
  @ApiProperty({ nullable: true, type: Number, description: 'Unidades ÷ pedidos; null sem pedidos' }) unitsPerOrder: number | null;
}

export class WavesScope {
  @ApiProperty({ type: AppliedRule }) rule: AppliedRule;
  @ApiProperty({ description: 'Ondas que contêm o produto/classe' }) waves: number;
  @ApiProperty({ description: 'Pedidos distintos dessas ondas (todos, não só os que contêm)' }) orders: number;
  @ApiProperty({ description: 'Unidades encomendadas dessas ondas' }) units: number;
  @ApiProperty({ description: 'Picks (linhas de Picking_Wave) dessas ondas' }) picks: number;
}

/** Os mesmos filtros aplicados com as três semânticas (ADR 0004), para a barra de filtros mostrar o efeito de cada regra. */
export class FilterScopesResponse {
  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve dados (sem dados para este filtro)' }) empty: boolean;
  @ApiProperty({ type: LinesScope, description: 'Visuais de produto: filtram as linhas' }) lines: LinesScope;
  @ApiProperty({ type: OrdersScope, description: 'Visuais de pedido: pedidos que contêm' }) orders: OrdersScope;
  @ApiProperty({ type: WavesScope, description: 'Visuais por onda: ondas que contêm' }) waves: WavesScope;
}
