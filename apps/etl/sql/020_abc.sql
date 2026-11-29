-- Tabela ABC fixa (ADR 0003): unidades encomendadas por referência, período completo,
-- sem qualquer filtro. A se o acumulado ANTES da referência é < 80 %, B se < 95 %, C no resto.
-- Empate em unidades: Reference ascendente. As comparações usam inteiros (sem arredondamentos).
-- abc_cod é a ABCCOD fornecida, só para comparação. Inclui referências de Product sem
-- encomendas (0 unidades, classe C) e referências encomendadas fora de Product (abc_cod NULL).

CREATE TABLE abc_reference (
  reference text PRIMARY KEY,
  units bigint NOT NULL,
  rank integer NOT NULL,
  cum_units bigint NOT NULL,
  cum_pct numeric(7, 4) NOT NULL,
  abc_class char(1) NOT NULL CHECK (abc_class IN ('A', 'B', 'C')),
  abc_cod text
);

INSERT INTO abc_reference (reference, units, rank, cum_units, cum_pct, abc_class, abc_cod)
WITH units AS (
  SELECT r.reference, COALESCE(SUM(o.quantity), 0)::bigint AS units
  FROM (SELECT reference FROM clean_customer_order UNION SELECT reference FROM clean_product) r
  LEFT JOIN clean_customer_order o ON o.reference = r.reference
  GROUP BY r.reference
),
cum AS (
  SELECT reference, units,
    row_number() OVER w AS rank,
    SUM(units) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_units,
    COALESCE(SUM(units) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS cum_before,
    SUM(units) OVER () AS total
  FROM units
  WINDOW w AS (ORDER BY units DESC, reference ASC)
)
SELECT c.reference, c.units, c.rank, c.cum_units,
  CASE WHEN c.total = 0 THEN 0 ELSE round(c.cum_units * 100.0 / c.total, 4) END,
  CASE
    WHEN c.cum_before * 100 < 80 * c.total THEN 'A'
    WHEN c.cum_before * 100 < 95 * c.total THEN 'B'
    ELSE 'C'
  END,
  (SELECT p.abc_cod FROM clean_product p WHERE p.reference = c.reference ORDER BY p.source_line_no LIMIT 1)
FROM cum c;
