import type { Pool } from 'pg';

// Setor por referência para os KPI 4 e 5 (ADR 0005). Usa a camada limpa (clean_product, já com btrim).
// Como a ABCCOD (020_abc.sql): se a referência está em Product mais de uma vez, vale a primeira linha.
// Sector vazio conta como sem setor. Referências fora de Product ficam sem setor (LEFT JOIN).
// Definição de CTE (sem WITH), para entrar na mesma cláusula WITH de cada consulta.
export const SECTOR_REF_CTE = `sector_ref AS (
  SELECT DISTINCT ON (reference) reference, nullif(sector, '') AS sector
  FROM clean_product
  ORDER BY reference, source_line_no
)`;

const SECTORS_SQL = `
SELECT DISTINCT nullif(sector, '') AS sector
FROM clean_product
WHERE nullif(sector, '') IS NOT NULL
ORDER BY sector`;

/** Setores distintos e não vazios em Product (ordenados). Com um só, o aviso de setor único aplica-se. */
export async function loadSectors(pool: Pool): Promise<string[]> {
  const { rows } = await pool.query(SECTORS_SQL);
  return rows.map((r) => r.sector as string);
}

/** Aviso de setor único (ADR 0005), ou null se há vários setores. Vale para os dois KPI. */
export function sectorWarning(sectors: string[]): string | null {
  if (sectors.length === 0) return 'Product não tem setores: nenhuma unidade tem setor.';
  if (sectors.length === 1) return `Só existe o setor ${sectors[0]} nos dados: este indicador não distingue situações.`;
  return null;
}
