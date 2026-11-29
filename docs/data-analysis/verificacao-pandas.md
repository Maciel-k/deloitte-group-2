# Verificação independente em pandas dos 5 KPI

Gerado por `scripts/data-analysis/verify_kpis.py` (ADR 0008, ticket #10). Lê os CSV originais, calcula os 5 KPI com pandas e compara com a API, filtro a filtro. Inteiros exatos; rácios com diferença absoluta ≤ 1e-9.

## Entrada

- Linhas de encomenda válidas: 122370 (rejeitadas pelas regras do ADR 0006: 0).
- Pedidos distintos: 32634; ondas distintas: 9784; referências classificadas: 208.
- Período dos dados: 2023-01-05 a 2023-10-19.
- Pedidos com mais de uma data de criação: 0.
- Os CSV só são abertos para leitura.

## Resultado por combinação e KPI

| Combinação | KPI | Campos comparados | Diferenças |
|---|---|---:|---:|
| sem filtro | KPI 1 ABC | 1264 | 0 |
| sem filtro | KPI 2 unidades por pedido | 26 | 0 |
| sem filtro | KPI 3 pedidos por onda | 23 | 0 |
| sem filtro | KPI 4 participação por setor | 10 | 0 |
| sem filtro | KPI 5 pedidos multissetor | 3 | 0 |
| mês completo (2023-02) | KPI 1 ABC | 1264 | 0 |
| mês completo (2023-02) | KPI 2 unidades por pedido | 26 | 0 |
| mês completo (2023-02) | KPI 3 pedidos por onda | 23 | 0 |
| mês completo (2023-02) | KPI 4 participação por setor | 10 | 0 |
| mês completo (2023-02) | KPI 5 pedidos multissetor | 3 | 0 |
| produto top 1 (8N10W9) | KPI 1 ABC | 1264 | 0 |
| produto top 1 (8N10W9) | KPI 2 unidades por pedido | 26 | 0 |
| produto top 1 (8N10W9) | KPI 3 pedidos por onda | 23 | 0 |
| produto top 1 (8N10W9) | KPI 4 participação por setor | 10 | 0 |
| produto top 1 (8N10W9) | KPI 5 pedidos multissetor | 3 | 0 |
| classe A | KPI 1 ABC | 1264 | 0 |
| classe A | KPI 2 unidades por pedido | 26 | 0 |
| classe A | KPI 3 pedidos por onda | 23 | 0 |
| classe A | KPI 4 participação por setor | 10 | 0 |
| classe A | KPI 5 pedidos multissetor | 3 | 0 |
| período + produto (2023-02, 8N10W9) | KPI 1 ABC | 1264 | 0 |
| período + produto (2023-02, 8N10W9) | KPI 2 unidades por pedido | 26 | 0 |
| período + produto (2023-02, 8N10W9) | KPI 3 pedidos por onda | 23 | 0 |
| período + produto (2023-02, 8N10W9) | KPI 4 participação por setor | 10 | 0 |
| período + produto (2023-02, 8N10W9) | KPI 5 pedidos multissetor | 3 | 0 |
| classe B | KPI 1 ABC | 1264 | 0 |
| classe B | KPI 2 unidades por pedido | 26 | 0 |
| classe B | KPI 3 pedidos por onda | 23 | 0 |
| classe B | KPI 4 participação por setor | 10 | 0 |
| classe B | KPI 5 pedidos multissetor | 3 | 0 |
| classe C | KPI 1 ABC | 1264 | 0 |
| classe C | KPI 2 unidades por pedido | 26 | 0 |
| classe C | KPI 3 pedidos por onda | 23 | 0 |
| classe C | KPI 4 participação por setor | 10 | 0 |
| classe C | KPI 5 pedidos multissetor | 3 | 0 |
| mês completo + classe A (2023-02) | KPI 1 ABC | 1264 | 0 |
| mês completo + classe A (2023-02) | KPI 2 unidades por pedido | 26 | 0 |
| mês completo + classe A (2023-02) | KPI 3 pedidos por onda | 23 | 0 |
| mês completo + classe A (2023-02) | KPI 4 participação por setor | 10 | 0 |
| mês completo + classe A (2023-02) | KPI 5 pedidos multissetor | 3 | 0 |
| filtro sem resultados (produto inexistente) | KPI 1 ABC | 1264 | 0 |
| filtro sem resultados (produto inexistente) | KPI 2 unidades por pedido | 26 | 0 |
| filtro sem resultados (produto inexistente) | KPI 3 pedidos por onda | 23 | 0 |
| filtro sem resultados (produto inexistente) | KPI 4 participação por setor | 7 | 0 |
| filtro sem resultados (produto inexistente) | KPI 5 pedidos multissetor | 3 | 0 |

**Total: 11931 campos comparados, 0 diferenças.**

## Diferenças

Nenhuma. Diferença nula nos inteiros e ≤ 1e-9 nos rácios, em todas as combinações.

## Riscos verificados

- **Produto/classe em "pedidos que contêm" vs data.** O SQL procura o produto em todo o período, a regra escrita procura-o dentro do período. Só coincidem se cada pedido tiver uma única data de criação. Nos dados reais há 0 pedidos com mais de uma data, por isso as duas leituras dão o mesmo resultado e não há diferença a explicar. Se uma recarga trouxer pedidos com várias datas, este número deixa de ser 0 e o KPI 2, 3 e 5 com produto e período têm de ser revistos.
- **Arredondamento de `cum_pct`.** A tabela ABC guarda 4 casas (`numeric(7,4)`). O script arredonda em decimal exato, meio para cima, e compara as 208 referências da curva com tolerância 1e-9: ver o KPI 1 acima.

## Âmbito e limites

- Verificam-se os campos `value` e `details` de cada KPI. A comparação temporal, as frases e o texto de contexto não entram aqui (têm testes próprios na suite da API).
- Combinações obrigatórias: sem filtro, um mês completo, produto top 1, classe A, período + produto. As restantes são extras.
- As combinações cliente C0000555 e corredor H dependem dos filtros extra do ticket E5 e verificam-se aí.
- Os KPI 1 a 5 não usam o corredor, por isso o corredor não afeta nenhum destes resultados.
