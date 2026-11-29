// CTE partilhadas pelos indicadores de localização (#11, ADR 0002, 0004 e 0005).
// Parâmetros: $1 from, $2 to, $3 produto, $4 classe ABC (iguais a FilterParams).
// - Layout = Storage_Location (clean_storage_location). Um pick está "no layout" se a localização lá existe;
//   o resto é o balde fora do layout, que nunca entra nos cálculos (só é contado à parte).
// - Corredor = letra da localização (antes do primeiro "-").
// - Período: Picking_Wave não tem data; usa-se a data de criação dos pedidos da onda (a onda tem um só dia).
//   Sem filtro de datas entram todos os picks, mesmo de ondas sem encomendas.
// - line_picks: visuais de produto, semântica de linhas (só os picks da referência / da classe).
// - wave_picks: visuais por onda, semântica "ondas que contêm" (todos os picks das ondas que contêm
//   a referência e/ou a classe; produto e classe são independentes, como no KPI 3).
// Definições de CTE (sem WITH), para entrar na mesma cláusula WITH de cada consulta.
export const LAYOUT_PICKS_CTE = `
layout AS (
  SELECT DISTINCT ON (original_location) original_location AS location, z
  FROM clean_storage_location
  ORDER BY original_location, source_line_no
), base AS (
  SELECT o.wave_number, o.reference
  FROM clean_customer_order o
  WHERE ($1::date IS NULL OR o.creation_date::date >= $1::date)
    AND ($2::date IS NULL OR o.creation_date::date <= $2::date)
), picks AS (
  SELECT p.wave_number, p.reference, p.location, l.location IS NOT NULL AS in_layout,
         split_part(p.location, '-', 1) AS aisle, l.z
  FROM clean_picking_wave p
  LEFT JOIN layout l ON l.location = p.location
  WHERE ($1::date IS NULL AND $2::date IS NULL)
     OR p.wave_number IN (SELECT wave_number FROM base)
), line_picks AS (
  SELECT * FROM picks
  WHERE ($3::text IS NULL OR reference = $3::text)
    AND ($4::text IS NULL OR reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text))
), selected_waves AS (
  SELECT DISTINCT b.wave_number
  FROM base b
  WHERE ($3::text IS NULL OR b.wave_number IN (
          SELECT wave_number FROM base WHERE reference = $3::text))
    AND ($4::text IS NULL OR b.wave_number IN (
          SELECT wave_number FROM base
          WHERE reference IN (SELECT reference FROM abc_reference WHERE abc_class = $4::text)))
), wave_picks AS (
  SELECT * FROM picks
  WHERE ($3::text IS NULL AND $4::text IS NULL)
     OR wave_number IN (SELECT wave_number FROM selected_waves)
)`;

/** Texto comum a todos os rótulos: o que fica de fora (ADR 0005). */
export const OUTSIDE_LAYOUT_NOTE = 'As localizações fora do layout (por exemplo RC-01) ficam de fora deste cálculo.';

/** "1 pick" / "5 picks". */
export const picksText = (n: number): string => `${n} ${n === 1 ? 'pick' : 'picks'}`;
