import { fmt, MIN_FOR_SENTENCE } from './sentence';

// Frases dos indicadores de localização (#11): modelos determinísticos sobre os valores calculados.
// Neutras abaixo de 30 unidades de análise (ADR 0007). Só descrevem; nunca recomendam.

const neutral = (n: number, noun: string): string =>
  n < MIN_FOR_SENTENCE ? `Com ${n} ${noun} (menos de ${MIN_FOR_SENTENCE}), a leitura é só indicativa. ` : '';

export interface DispersionFacts {
  references: number;
  medianLocations: number;
  medianAisles: number;
}

export function dispersionSentence(f: DispersionFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${neutral(f.references, f.references === 1 ? 'referência' : 'referências')}` +
    `Metade das referências é picada em ${fmt(f.medianLocations)} localizações distintas ou menos e em ${fmt(f.medianAisles)} corredores ou menos (só localizações do layout).`
  );
}

export interface NeverPickedFacts {
  locations: number;
  neverPicked: number;
  pct: number;
}

export function neverPickedSentence(f: NeverPickedFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${neutral(f.locations, 'localizações')}` +
    `${f.neverPicked} de ${f.locations} localizações dos níveis 1–2 (${fmt(f.pct)} %) não têm nenhum pick.`
  );
}

export interface LevelPicksFacts {
  locations: number;
  neverPicked: number;
  pct: number;
  /** Picks nos níveis 3–4 e no total do layout, para mostrar o efeito desses níveis. */
  upperPicks: number;
  layoutPicks: number;
}

export function levelPicksSentence(f: LevelPicksFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${neutral(f.locations, 'localizações')}` +
    `Contando todos os níveis (1–4), ${f.neverPicked} de ${f.locations} localizações (${fmt(f.pct)} %) não têm nenhum pick; ` +
    `os níveis 3–4 recebem ${f.upperPicks} de ${f.layoutPicks} ${f.layoutPicks === 1 ? 'pick' : 'picks'} no layout.`
  );
}

export interface LocationParetoFacts {
  pickedLocations: number;
  locationsFor80: number;
  pct: number;
  layoutPicks: number;
}

export function locationParetoSentence(f: LocationParetoFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${neutral(f.pickedLocations, f.pickedLocations === 1 ? 'localização picada' : 'localizações picadas')}` +
    `${f.locationsFor80} de ${f.pickedLocations} localizações picadas (${fmt(f.pct)} %) concentram 80 % dos ${f.layoutPicks} picks do layout.`
  );
}

export interface MultiAisleFacts {
  waves: number;
  multiAisleWaves: number;
  pct: number;
}

export function multiAisleSentence(f: MultiAisleFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return (
    `${neutral(f.waves, f.waves === 1 ? 'onda' : 'ondas')}` +
    `${fmt(f.pct)} % das ondas têm picks em mais de um corredor (${f.multiAisleWaves} de ${f.waves}, só picks do layout).`
  );
}

export interface AislePicksFacts {
  topAisle: string | null;
  topPicks: number;
  topPct: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
  outsidePct: number;
}

export function aislePicksSentence(f: AislePicksFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  const top =
    f.topAisle === null || f.layoutPicks === 0
      ? 'Nenhum pick cai no layout'
      : `O corredor ${f.topAisle} concentra ${fmt(f.topPct)} % de todos os picks (${f.topPicks} no layout)`;
  return `${top}; ${f.outsideLayoutPicks} ${f.outsideLayoutPicks === 1 ? 'pick' : 'picks'} (${fmt(f.outsidePct)} %) caem fora do layout.`;
}

export interface LocationDetailFacts {
  picks: number;
  references: number;
  waves: number;
}

export function locationDetailSentence(f: LocationDetailFacts | null): string {
  if (!f) return 'Sem dados para este filtro.';
  return `A seleção tem ${f.picks} ${f.picks === 1 ? 'pick' : 'picks'} no layout, em ${f.references} ${f.references === 1 ? 'referência' : 'referências'} e ${f.waves} ${f.waves === 1 ? 'onda' : 'ondas'}.`;
}
