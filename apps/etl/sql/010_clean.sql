-- Camada limpa tipada (ADR 0006). Corre dentro da transação do ETL, com o search_path
-- já no esquema alvo. Parte do staging bruto (só linhas válidas) e recria tudo em cada corrida.
-- Padding removido; sem deduplicação; chave substituta `id` em cada linha, atribuída pela
-- ordem do ficheiro de origem (line_no), para a recarga dar sempre as mesmas chaves.

DROP TABLE IF EXISTS abc_reference;
DROP TABLE IF EXISTS clean_customer_order;
DROP TABLE IF EXISTS clean_picking_wave;
DROP TABLE IF EXISTS clean_product;
DROP TABLE IF EXISTS clean_storage_location;

-- Tamanho (ADR 0006), a partir do texto já sem padding:
--   inteiros 1–16 ficam; terminados em 5 entre 35 e 125, sem ponto, passam a ÷10;
--   215–305 ficam sem conversão e com a marca size_non_us; vazio fica NULL;
--   decimais com ponto (picking) ficam como estão. Comparação sempre numérica.
CREATE OR REPLACE FUNCTION clean_size(raw text) RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN btrim(raw) = '' THEN NULL
    WHEN btrim(raw) ~ '^\d+$' AND btrim(raw)::numeric BETWEEN 35 AND 125 AND btrim(raw)::int % 10 = 5
      THEN round(btrim(raw)::numeric / 10, 1)
    ELSE btrim(raw)::numeric
  END
$$;

CREATE OR REPLACE FUNCTION is_size_non_us(raw text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN btrim(COALESCE(raw, '')) ~ '^\d+(\.\d+)?$' THEN btrim(raw)::numeric BETWEEN 215 AND 305
    ELSE false
  END
$$;

CREATE TABLE clean_customer_order (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_line_no integer NOT NULL,
  cod_customer text NOT NULL,
  order_number integer NOT NULL,
  reference text NOT NULL,
  size numeric,
  size_non_us boolean NOT NULL,
  quantity integer NOT NULL,
  creation_date timestamp NOT NULL,
  wave_number integer NOT NULL,
  operator text
);

INSERT INTO clean_customer_order
  (source_line_no, cod_customer, order_number, reference, size, size_non_us, quantity, creation_date, wave_number, operator)
SELECT
  line_no,
  btrim(cod_customer),
  btrim(order_number)::integer,
  btrim(reference),
  clean_size(size),
  is_size_non_us(size),
  btrim(quantity)::integer,
  make_timestamp(
    substr(btrim(creation_date), 7, 4)::int, substr(btrim(creation_date), 4, 2)::int,
    substr(btrim(creation_date), 1, 2)::int, substr(btrim(creation_date), 12, 2)::int,
    substr(btrim(creation_date), 15, 2)::int, 0),
  btrim(wave_number)::integer,
  btrim(operator)
FROM stg_customer_order
ORDER BY line_no;

CREATE TABLE clean_picking_wave (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_line_no integer NOT NULL,
  wave_number integer NOT NULL,
  reference text NOT NULL,
  size numeric,
  size_non_us boolean NOT NULL,
  quantity_to_pick integer NOT NULL,
  location text,
  operator text
);

INSERT INTO clean_picking_wave
  (source_line_no, wave_number, reference, size, size_non_us, quantity_to_pick, location, operator)
SELECT
  line_no,
  btrim(wave_number)::integer,
  btrim(reference),
  clean_size(size),
  is_size_non_us(size),
  btrim(quantity_to_pick)::integer,
  btrim(locations),
  btrim(operator)
FROM stg_picking_wave
ORDER BY line_no;

CREATE TABLE clean_product (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_line_no integer NOT NULL,
  reference text NOT NULL,
  abc_cod text,
  sector text
);

INSERT INTO clean_product (source_line_no, reference, abc_cod, sector)
SELECT line_no, btrim(reference), btrim(abc_cod), btrim(sector)
FROM stg_product
ORDER BY line_no;

CREATE TABLE clean_storage_location (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_line_no integer NOT NULL,
  original_location text NOT NULL,
  position text,
  x numeric NOT NULL,
  y numeric NOT NULL,
  z numeric NOT NULL
);

INSERT INTO clean_storage_location (source_line_no, original_location, position, x, y, z)
SELECT line_no, btrim(original_location), btrim("position"), btrim(x)::numeric, btrim(y)::numeric, btrim(z)::numeric
FROM stg_storage_location
ORDER BY line_no;
