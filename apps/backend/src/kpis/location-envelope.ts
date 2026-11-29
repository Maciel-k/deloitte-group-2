import { ApiProperty } from '@nestjs/swagger';
import { AppliedRule, Comparison, DistributionBucket } from './envelope';

// Respostas dos indicadores de localização (#11), no envelope de ADR 0007. Só usam o layout:
// o balde fora do layout fica de fora e a resposta diz-o (ADR 0005).

export class ReferenceDispersion {
  @ApiProperty() reference: string;

  @ApiProperty({ description: 'Localizações do layout distintas nos picks da referência' })
  locations: number;

  @ApiProperty({ description: 'Corredores (letra da localização) distintos nos picks da referência' })
  aisles: number;

  @ApiProperty({ description: 'Picks da referência no layout' })
  picks: number;
}

export class ReferenceDispersionDetails {
  @ApiProperty({ type: [ReferenceDispersion], description: 'Uma linha por referência com picks no layout, por ordem decrescente de localizações' })
  references: ReferenceDispersion[];

  @ApiProperty({ nullable: true, type: Number, description: 'Mediana, entre referências, das localizações distintas' })
  medianLocations: number | null;

  @ApiProperty({ nullable: true, type: Number, description: 'Mediana, entre referências, dos corredores distintos' })
  medianAisles: number | null;

  @ApiProperty({ description: 'Picks no layout considerados' })
  layoutPicks: number;

  @ApiProperty({ description: 'Picks fora do layout (balde) que ficam de fora deste cálculo' })
  outsideLayoutPicks: number;
}

export class ReferenceDispersionResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Mediana, entre referências, das localizações distintas; null se não há picks no layout' })
  value: number | null;

  @ApiProperty({ example: 'localizações distintas por referência (mediana)' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: o balde fora do layout fica de fora' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 referências' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve picks no layout' })
  empty: boolean;

  @ApiProperty({ type: ReferenceDispersionDetails })
  details: ReferenceDispersionDetails;
}

export class NeverPickedDetails {
  @ApiProperty({ type: [Number], example: [1, 2], description: 'Níveis (z) do layout usados no denominador' })
  levels: number[];

  @ApiProperty({ description: 'Localizações do layout nesses níveis' })
  locations: number;

  @ApiProperty({ description: 'Dessas, as que não têm nenhum pick no filtro' })
  neverPicked: number;

  @ApiProperty({ description: 'Picks no layout considerados' })
  layoutPicks: number;

  @ApiProperty({ description: 'Picks fora do layout (balde) que ficam de fora deste cálculo' })
  outsideLayoutPicks: number;
}

export class NeverPickedResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Localizações dos níveis 1–2 sem picks ÷ localizações dos níveis 1–2, em %; null se não há picks no layout' })
  value: number | null;

  @ApiProperty({ example: '% de localizações dos níveis 1–2 nunca picadas' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: só os níveis 1–2 do layout; o balde fora do layout fica de fora' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 localizações' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve picks no layout' })
  empty: boolean;

  @ApiProperty({ type: NeverPickedDetails })
  details: NeverPickedDetails;
}

// Picks por nível z e % de nunca picadas sobre todas as localizações (E2, AC-E2).

export class LevelPicks {
  @ApiProperty({ description: 'Nível (z) da localização no layout, 1–4' })
  z: number;

  @ApiProperty({ description: 'Picks nesse nível (só localizações do layout)' })
  picks: number;

  @ApiProperty({ description: 'Localizações do layout nesse nível' })
  locations: number;

  @ApiProperty({ description: 'Dessas, as que não têm nenhum pick no filtro' })
  neverPicked: number;
}

export class LevelPicksDetails {
  @ApiProperty({ type: [LevelPicks], description: 'Um registo por nível z do layout (1–4), por ordem crescente, mesmo com 0 picks' })
  levels: LevelPicks[];

  @ApiProperty({ description: 'Localizações do layout em todos os níveis' })
  locations: number;

  @ApiProperty({ description: 'Dessas, as que não têm nenhum pick no filtro' })
  neverPicked: number;

  @ApiProperty({ description: 'Picks no layout considerados' })
  layoutPicks: number;

  @ApiProperty({ description: 'Picks fora do layout (balde) que ficam de fora deste cálculo' })
  outsideLayoutPicks: number;
}

export class LevelPicksResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Localizações sem picks ÷ localizações de todos os níveis do layout, em %; null se não há picks no layout' })
  value: number | null;

  @ApiProperty({ example: '% de localizações de todos os níveis (1–4) nunca picadas' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: usa todos os níveis, ao contrário do indicador da página principal (níveis 1–2); o balde fora do layout fica de fora' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 localizações' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve picks no layout' })
  empty: boolean;

  @ApiProperty({ type: LevelPicksDetails })
  details: LevelPicksDetails;
}

// Pareto de picks por localização (E3, AC-E3).

export class LocationPareto {
  @ApiProperty({ description: 'Localização do layout (ex.: A-01-01)' })
  location: string;

  @ApiProperty({ description: 'Picks nessa localização' })
  picks: number;

  @ApiProperty({ description: 'Percentagem acumulada dos picks do layout até esta localização, inclusive' })
  cumPct: number;
}

export class LocationParetoDetails {
  @ApiProperty({ type: [LocationPareto], description: 'Localizações do layout com picks, por picks decrescentes (empates por nome), com % acumulada; o balde fora do layout fica de fora' })
  locations: LocationPareto[];

  @ApiProperty({ description: 'Localizações do layout com pelo menos um pick no filtro' })
  pickedLocations: number;

  @ApiProperty({ description: 'N.º de localizações, das mais picadas, necessárias para chegar a 80 % dos picks do layout' })
  locationsFor80: number;

  @ApiProperty({ description: 'Picks no layout considerados (base da % acumulada)' })
  layoutPicks: number;

  @ApiProperty({ description: 'Picks fora do layout (balde) que ficam de fora deste cálculo' })
  outsideLayoutPicks: number;
}

export class LocationParetoResponse {
  @ApiProperty({ nullable: true, type: Number, description: '% das localizações picadas necessárias para 80 % dos picks do layout; null se não há picks no layout' })
  value: number | null;

  @ApiProperty({ example: '% das localizações picadas que concentram 80 % dos picks' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: o balde fora do layout fica excluído; localizações nunca picadas não aparecem' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 localizações' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve picks no layout' })
  empty: boolean;

  @ApiProperty({ type: LocationParetoDetails })
  details: LocationParetoDetails;
}

export class MultiAisleWavesDetails {
  @ApiProperty({ description: 'Ondas com pelo menos um pick no layout' })
  waves: number;

  @ApiProperty({ description: 'Dessas, as ondas com mais de um corredor' })
  multiAisleWaves: number;

  @ApiProperty({ description: 'Picks fora do layout (balde) nessas ondas, que ficam de fora deste cálculo' })
  outsideLayoutPicks: number;

  @ApiProperty({
    type: [DistributionBucket],
    description: 'Ondas por n.º de corredores (1, 2, 3, 4 ou mais), só com picks do layout; o balde fora do layout fica de fora',
  })
  distribution: DistributionBucket[];
}

export class MultiAisleWavesResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Ondas com mais de um corredor ÷ ondas com picks no layout, em %; null se não há ondas' })
  value: number | null;

  @ApiProperty({ example: '% de ondas com mais de um corredor' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty({ description: 'Linha de contexto' })
  context: string;

  @ApiProperty({ description: 'Limitação: por onda, nunca por pedido; o balde fora do layout fica de fora' })
  limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores; neutra com menos de 30 ondas' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve ondas com picks no layout' })
  empty: boolean;

  @ApiProperty({ type: MultiAisleWavesDetails })
  details: MultiAisleWavesDetails;
}

// Subpágina Localizações (#14): picks por corredor com o balde fora do layout, e painel de detalhe.

export class AislePicks {
  @ApiProperty({ description: 'Corredor = letra da localização (A–R)' })
  aisle: string;

  @ApiProperty({ description: 'Picks nesse corredor (só localizações do layout)' })
  picks: number;

  @ApiProperty({ description: 'Percentagem sobre todos os picks do filtro, incluindo o balde fora do layout' })
  sharePct: number;
}

export class AislePicksDetails {
  @ApiProperty({ type: [AislePicks], description: 'Corredores com picks no layout, por ordem decrescente de picks' })
  aisles: AislePicks[];

  @ApiProperty({ description: 'Picks no layout' })
  layoutPicks: number;

  @ApiProperty({ description: 'Picks fora do layout (balde), sempre devolvidos' })
  outsideLayoutPicks: number;

  @ApiProperty({ description: 'Percentagem do balde fora do layout sobre todos os picks' })
  outsidePct: number;
}

export class AislePicksResponse {
  @ApiProperty({ nullable: true, type: Number, description: '% de picks fora do layout; null se não há picks' })
  value: number | null;

  @ApiProperty({ example: '% de picks fora do layout' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty() context: string;
  @ApiProperty() limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty({ description: 'Frase de interpretação, gerada dos valores' })
  sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando o filtro não devolve picks' })
  empty: boolean;

  @ApiProperty({ type: AislePicksDetails })
  details: AislePicksDetails;
}

export class DetailReference {
  @ApiProperty() reference: string;
  @ApiProperty({ description: 'Picks da referência na seleção (layout)' }) picks: number;
  @ApiProperty({ description: 'Localizações distintas nesses picks' }) locations: number;
}

export class DetailWave {
  @ApiProperty() wave: string;
  @ApiProperty({ description: 'Picks da onda na seleção (layout)' }) picks: number;
}

export class LocationDetailDetails {
  @ApiProperty({ nullable: true, type: String, description: 'Corredor selecionado, se houver' })
  aisle: string | null;

  @ApiProperty({ type: [DetailReference], description: 'Referências ligadas à seleção (até 20), por picks decrescentes' })
  references: DetailReference[];

  @ApiProperty({ description: 'Total de referências ligadas à seleção' })
  referenceCount: number;

  @ApiProperty({ type: [DetailWave], description: 'Ondas ligadas à seleção (até 20), por picks decrescentes; sem pedidos' })
  waves: DetailWave[];

  @ApiProperty({ description: 'Total de ondas ligadas à seleção' })
  waveCount: number;
}

export class LocationDetailResponse {
  @ApiProperty({ nullable: true, type: Number, description: 'Picks (layout) da seleção; null se não há' })
  value: number | null;

  @ApiProperty({ example: 'picks no layout na seleção' })
  unit: string;

  @ApiProperty({ type: Comparison })
  comparison: Comparison;

  @ApiProperty() context: string;
  @ApiProperty() limitation: string;

  @ApiProperty({ type: AppliedRule })
  rule: AppliedRule;

  @ApiProperty() sentence: string;

  @ApiProperty({ description: 'Verdadeiro quando a seleção não tem picks no layout' })
  empty: boolean;

  @ApiProperty({ type: LocationDetailDetails })
  details: LocationDetailDetails;
}
