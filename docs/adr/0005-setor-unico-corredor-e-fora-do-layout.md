# 0005 — Setor único, corredor e localizações fora do layout

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
`Sector` é `PF` nos 208 produtos, por isso os KPI 4 e 5 dão 100 % e 0 %. 23 609 picks (11 %) estão em 22 localizações que não existem em `Storage_Location`, a principal `RC-01` com 22 979 picks.

## Decisão
- Os KPI 4 e 5 mostram-se como o enunciado pede, numa faixa compacta com o aviso de que não distinguem situações.
- A análise alternativa usa o **corredor** (letra da localização), sempre chamado "corredor", nunca "setor". Mede-se ao nível da onda (ADR 0002).
- As localizações fora do layout ficam num balde separado, sempre visível ("23 609 picks fora do layout, 11 %"). Os KPI de localização usam só o layout como denominador e dizem-no.
- Na página principal, "% de localizações nunca picadas" calcula-se só sobre os níveis 1–2. O valor sobre todas as localizações fica na página Localizações, ao lado dos picks por nível. Os níveis 3–4 têm 1 pick em 215 192, por isso diz-se "praticamente nenhum", não "nenhum".

## Consequências
- Os números mudam com e sem o balde (por exemplo, 87,8 % vs 84,4 % de ondas com mais de um corredor); o rótulo indica qual.
- Não afirmamos o que `RC-01` é. Pergunta ao professor (`docs/data-analysis/perguntas-professor.md`).
