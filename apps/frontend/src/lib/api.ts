// Cliente da API. Os tipos espelham o contrato OpenAPI (docs/openapi.json).
export interface Rule {
  code: 'linhas' | 'pedidos_que_contem' | 'ondas_que_contem' | 'nao_aplicavel';
  label: string;
}

/**
 * Comparação temporal devolvida pela API (apps/backend/src/kpis/comparison.ts). `previous` é o valor do período
 * anterior, `previousPeriod` a sua janela e `changePct` a variação relativa (%) do período atual face a ele;
 * `label` é o texto completo. Sem comparação, só `available: false` e o `label`.
 */
export interface Comparison {
  available: boolean;
  label: string;
  normalized?: boolean;
  previous?: number | null;
  previousPeriod?: { from: string; to: string } | null;
  changePct?: number | null;
}

export interface Envelope {
  value: number | null;
  unit: string;
  comparison: Comparison;
  context: string;
  limitation: string;
  rule: Rule;
  sentence: string;
  empty: boolean;
  details: { orders: number; units: number; median: number | null; p90: number | null; distribution: Bucket[] };
}

export interface FilterScopes {
  empty: boolean;
  lines: { rule: Rule; units: number };
  orders: { rule: Rule; orders: number; units: number; unitsPerOrder: number | null };
  waves: { rule: Rule; waves: number; orders: number; units: number; picks: number };
}

export type AbcClass = 'A' | 'B' | 'C';

export interface AbcEnvelope {
  value: number | null;
  unit: string;
  comparison: Comparison;
  context: string;
  limitation: string;
  rule: Rule;
  sentence: string;
  empty: boolean;
  details: {
    references: number;
    withAbcCod: number;
    matches: number;
    classes: { abcClass: AbcClass; references: number; units: number; sharePct: number }[];
    curve: { reference: string; rank: number; units: number; cumPct: number; abcClass: AbcClass; abcCod: AbcClass | null }[];
  };
}

/** Envelope comum dos indicadores (ADR 0007); `details` varia por indicador. */
export interface KpiEnvelope<D> {
  value: number | null;
  unit: string;
  comparison: Comparison;
  context: string;
  limitation: string;
  rule: Rule;
  sentence: string;
  empty: boolean;
  details: D;
}

export interface Bucket {
  label: string;
  count: number;
  sharePct: number;
}

export type OrdersPerWaveEnvelope = KpiEnvelope<{
  waves: number;
  orders: number;
  splitOrders: number;
  splitPct: number | null;
  distribution: Bucket[];
}>;

export type MultiSectorEnvelope = KpiEnvelope<{ orders: number; multiOrders: number }>;

export type SectorShareEnvelope = KpiEnvelope<{
  orders: number;
  totalUnits: number;
  topSector: string | null;
  sectors: { sector: string; units: number; sharePct: number }[];
}>;

export type ReferenceDispersionEnvelope = KpiEnvelope<{
  references: { reference: string; locations: number; aisles: number; picks: number }[];
  medianLocations: number | null;
  medianAisles: number | null;
  layoutPicks: number;
  outsideLayoutPicks: number;
}>;

export type NeverPickedEnvelope = KpiEnvelope<{
  levels: number[];
  locations: number;
  neverPicked: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
}>;

export type LevelPicksEnvelope = KpiEnvelope<{
  levels: { z: number; picks: number; locations: number; neverPicked: number }[];
  locations: number;
  neverPicked: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
}>;

export type LocationParetoEnvelope = KpiEnvelope<{
  locations: { location: string; picks: number; cumPct: number }[];
  pickedLocations: number;
  locationsFor80: number;
  layoutPicks: number;
  outsideLayoutPicks: number;
}>;

export type MultiAisleEnvelope =KpiEnvelope<{
  waves: number;
  multiAisleWaves: number;
  outsideLayoutPicks: number;
  distribution: Bucket[];
}>;

export type AislePicksEnvelope = KpiEnvelope<{
  aisles: { aisle: string; picks: number; sharePct: number }[];
  layoutPicks: number;
  outsideLayoutPicks: number;
  outsidePct: number;
}>;

export type LocationDetailEnvelope = KpiEnvelope<{
  aisle: string | null;
  references: { reference: string; picks: number; locations: number }[];
  referenceCount: number;
  waves: { wave: string; picks: number }[];
  waveCount: number;
}>;

export type SearchParams = Record<string, string | string[] | undefined>;

/** Filtros guardados no URL (ADR 0004), os mesmos em todas as páginas e em todos os endpoints. */
export const FILTERS = ['from', 'to', 'product', 'abcClass'] as const;

/** URL da API (variável de ambiente do servidor Next; nunca credenciais da base de dados). */
const apiUrl = () => process.env.API_URL ?? 'http://localhost:3001';

/** Só os filtros conhecidos, só strings não vazias. */
export function filtersFrom(params: SearchParams): URLSearchParams {
  const qs = new URLSearchParams();
  for (const k of FILTERS) {
    const v = params[k];
    if (typeof v === 'string' && v !== '') qs.set(k, v);
  }
  return qs;
}

async function getJson<T>(path: string, params: SearchParams, extra?: Record<string, string>): Promise<T> {
  const qs = filtersFrom(params);
  for (const [k, v] of Object.entries(extra ?? {})) qs.set(k, v);
  const res = await fetch(`${apiUrl()}${path}?${qs}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Drill-through (AC16, história 34): da página principal para Localizações já filtrada pela seleção.
 * - referência: usa o filtro global de produto (obrigatório);
 * - corredor: parâmetro próprio `aisle` da subpágina Localizações, não o filtro global de corredor (E5).
 * `back` guarda os filtros globais de origem, para voltar exatamente ao contexto anterior.
 */
export type Selection = { reference: string } | { aisle: string };

export function localizacoesHref(params: SearchParams, selection: Selection): string {
  const origin = filtersFrom(params);
  const qs = new URLSearchParams(origin);
  // A referência abre o separador Referências; o corredor, o separador por omissão (Corredores e níveis).
  if ('reference' in selection) {
    qs.set('product', selection.reference);
    qs.set('tab', 'referencias');
  } else qs.set('aisle', selection.aisle);
  qs.set('back', origin.toString());
  return `/localizacoes?${qs}`;
}

/** Link de regresso à página principal com os filtros de origem; aceita só filtros conhecidos. */
export function backHref(params: SearchParams): string | null {
  const back = params.back;
  if (typeof back !== 'string') return null;
  const src = new URLSearchParams(back);
  const qs = new URLSearchParams();
  for (const k of FILTERS) {
    const v = src.get(k);
    if (v) qs.set(k, v);
  }
  const s = qs.toString();
  return s ? `/?${s}` : '/';
}

/** Corredor selecionado: uma letra A–R (glossário); qualquer outro valor é ignorado. */
export function selectedAisle(params: SearchParams): string | null {
  const a = params.aisle;
  return typeof a === 'string' && /^[A-R]$/.test(a) ? a : null;
}

export const fetchUnitsPerOrder = (params: SearchParams) => getJson<Envelope>('/kpis/units-per-order', params);
export const fetchFilterScopes = (params: SearchParams) => getJson<FilterScopes>('/filters/scopes', params);
export const fetchAbc = (params: SearchParams) => getJson<AbcEnvelope>('/kpis/abc', params);
export const fetchOrdersPerWave = (params: SearchParams) => getJson<OrdersPerWaveEnvelope>('/kpis/orders-per-wave', params);
export const fetchSectorShare = (params: SearchParams) => getJson<SectorShareEnvelope>('/kpis/sector-share', params);
export const fetchMultiSector = (params: SearchParams) => getJson<MultiSectorEnvelope>('/kpis/multi-sector-orders', params);
export const fetchReferenceDispersion = (params: SearchParams) => getJson<ReferenceDispersionEnvelope>('/kpis/reference-dispersion', params);
export const fetchNeverPicked = (params: SearchParams) => getJson<NeverPickedEnvelope>('/kpis/never-picked', params);
export const fetchLevelPicks = (params: SearchParams) => getJson<LevelPicksEnvelope>('/kpis/level-picks', params);
export const fetchLocationPareto = (params: SearchParams) => getJson<LocationParetoEnvelope>('/kpis/location-pareto', params);
export const fetchAislePicks =(params: SearchParams) => getJson<AislePicksEnvelope>('/kpis/aisle-picks', params);
/** Detalhe da seleção; o corredor é o parâmetro próprio de Localizações, não o filtro global. */
export const fetchLocationDetail = (params: SearchParams) => {
  const aisle = selectedAisle(params);
  return getJson<LocationDetailEnvelope>('/kpis/location-detail', params, aisle ? { aisle } : undefined);
};

/** Selecionar um corredor no gráfico: mesmo parâmetro `aisle`, filtros globais e `back` preservados. */
export function aisleHref(params: SearchParams, aisle: string): string {
  const qs = filtersFrom(params);
  qs.set('aisle', aisle);
  const back = backParam(params);
  if (back) qs.set('back', back);
  return `/localizacoes?${qs}`;
}

function backParam(params: SearchParams): string | null {
  return typeof params.back === 'string' && params.back !== '' ? params.back : null;
}
export const fetchMultiAisle = (params: SearchParams) => getJson<MultiAisleEnvelope>('/kpis/multi-aisle-waves', params);

// Tendência e qualidade (#15). A comparação traz o período anterior e a variação, já calculados pela API.
export type TrendComparison = Comparison;

export interface TrendPoint {
  bucket: string;
  label: string;
  window: { from: string; to: string };
  partial: boolean;
  activeDays: number;
  orders: number;
  units: number;
  ordersPerActiveDay: number | null;
  unitsPerActiveDay: number | null;
  unitsPerOrder: number | null;
  ordersPerWave: number | null;
}

export type TrendLevel = 'month' | 'week' | 'day';

export type TrendEnvelope = KpiEnvelope<{
  level: TrendLevel;
  points: TrendPoint[];
  comparisons: {
    ordersPerActiveDay: TrendComparison;
    unitsPerActiveDay: TrendComparison;
    unitsPerOrder: TrendComparison;
    ordersPerWave: TrendComparison;
  };
  orders: number;
  waves: number;
  activeDays: number;
}>;

export type ReconciliationEnvelope = KpiEnvelope<{
  orderedUnits: number;
  orderedUnitsInPickingWaves: number;
  unitsWithoutPicking: number;
  keysWithoutPicking: number;
  unitsInWavesWithoutPicking: number;
  wavesWithoutPicking: number;
}>;

/**
 * Drill-down mês → semana → dia (AC14). O estado fica no URL: `mFrom`/`mTo` é o mês escolhido (nível semana)
 * e `wFrom`/`wTo` a semana escolhida (nível dia). Os filtros globais seguem sempre junto.
 */
export interface DrillState {
  level: TrendLevel;
  month: { from: string; to: string } | null;
  week: { from: string; to: string } | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function pair(params: SearchParams, a: string, b: string): { from: string; to: string } | null {
  const from = params[a];
  const to = params[b];
  return typeof from === 'string' && typeof to === 'string' && ISO.test(from) && ISO.test(to) ? { from, to } : null;
}

/** Estado do drill-down a partir do URL; um nível sem a janela de que precisa volta ao nível anterior. */
export function drillState(params: SearchParams): DrillState {
  const month = pair(params, 'mFrom', 'mTo');
  const week = pair(params, 'wFrom', 'wTo');
  if (params.level === 'day' && month && week) return { level: 'day', month, week };
  if (params.level === 'week' && month) return { level: 'week', month, week: null };
  return { level: 'month', month: null, week: null };
}

/** Link para um nível do drill-down, com os filtros globais preservados. */
export function trendHref(params: SearchParams, drill: DrillState): string {
  const qs = filtersFrom(params);
  if (drill.level !== 'month') qs.set('level', drill.level);
  if (drill.month) {
    qs.set('mFrom', drill.month.from);
    qs.set('mTo', drill.month.to);
  }
  if (drill.week) {
    qs.set('wFrom', drill.week.from);
    qs.set('wTo', drill.week.to);
  }
  const s = qs.toString();
  return s ? `/tendencia?${s}` : '/tendencia';
}

export const fetchTrend = (params: SearchParams) => {
  const d = drillState(params);
  const win = d.level === 'day' ? d.week : d.level === 'week' ? d.month : null;
  const extra: Record<string, string> = { level: d.level };
  if (win) {
    extra.periodFrom = win.from;
    extra.periodTo = win.to;
  }
  return getJson<TrendEnvelope>('/kpis/trend', params, extra);
};
export const fetchReconciliation = (params: SearchParams) => getJson<ReconciliationEnvelope>('/kpis/reconciliation', params);
