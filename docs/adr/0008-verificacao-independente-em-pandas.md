# 0008 — Verificação independente em pandas

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
O enunciado pede validação independente dos cálculos. A aplicação é toda em TypeScript.

## Decisão
- Python + pandas em `.venv` (`.venv/Scripts/python.exe`), **só** para análise e verificação dos KPI, nunca dentro da aplicação.
- Os scripts vivem em `scripts/data-analysis/`, recebem a pasta dos dados como argumento e não têm caminhos absolutos. Correm com `python -I`.
- Os 5 KPI calculam-se sobre os CSV originais e comparam-se com a API por filtro: exatos nos inteiros, 1e-9 nos rácios. Combinações obrigatórias: sem filtro, um mês completo, produto top 1, classe A, e período + produto. As combinações cliente C0000555 e corredor H dependem dos filtros extra de cliente e corredor (ticket E5) e verificam-se nesse ticket. As diferenças ficam num relatório.
- Testes unitários com um conjunto manual pequeno, com valores calculados à mão **antes** da implementação. Os valores distintos reais de tamanho são teste de unidade da regra.

## Consequências
- O cliente C0000555 (2 590 linhas repetidas) é o caso mais difícil e prova que não deduplicar está certo. Só se verifica se o E5 for feito; sem ele, a ausência de deduplicação fica provada pelo AC26 (T25) e pelas combinações obrigatórias.
- A verificação não partilha código com a API.
