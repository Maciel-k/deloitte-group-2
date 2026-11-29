# 0007 — Cálculo em SQL, API por visual e contrato OpenAPI

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
Indicadores e filtros têm de ser calculados no servidor e o frontend só acede aos dados pela API (enunciado). O trabalho segue em sequência, um ticket de cada vez, pelo que o contrato tem de existir cedo.

## Decisão
- **Cálculo híbrido:** SQL parametrizado sobre a camada limpa, com índices. A ABC fixa vem de uma tabela calculada no ETL. Só se pré-agrega o que uma medição mostrar lento. [S] Com cerca de 122 mil linhas de encomenda e 215 mil de picking, espera-se que baste, mas ainda não se mediu.
- **Um endpoint por visual**, todos com os mesmos parâmetros dos filtros. A resposta devolve os dados, a **regra aplicada** (linhas, pedidos, ondas que contêm, não aplicável), os dados de apoio da frase e o aviso de limitação.
- **Frases de interpretação** geradas no backend por modelos determinísticos sobre os valores calculados. Só descrevem valores e comparações, nunca recomendam. Ficam neutras com menos de **30 pedidos ou ondas** no filtro (convenção, não derivada dos dados). Sem IA generativa.
- **Comparação temporal:** período anterior com a mesma duração do filtro; sem filtro de datas, o último mês completo contra o anterior. Totais normalizados por dia com atividade; rácios sem normalização. Sem período comparável, diz-se. Janeiro e outubro são parciais.
- O **contrato OpenAPI** (ou tipos partilhados) é gerado a partir do NestJS no ticket 0b, antes das páginas.

## Consequências
- Os testes dos KPI correm contra os endpoints e a base de dados.
- Se uma consulta for lenta depois de medida, reabre-se só esse ponto.
