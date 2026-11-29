# 0003 — Classificação ABC

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
O enunciado pede ABC por volume encomendado. A `ABCCOD` fornecida não corresponde a esse volume (112 de 208 referências coincidem).

## Decisão
- Volume = soma de `quantity (units)` por `Reference`, linhas brutas sem deduplicar. O tamanho não entra.
- Ordem decrescente por unidades, com a percentagem acumulada.
- **80 % e 95 % são uma convenção de Pareto, não derivam dos dados.** Classe A se a percentagem acumulada **antes** da referência é inferior a 80 %, B se é inferior a 95 %, C no resto. A referência que atravessa um limite fica na classe desse limite.
- Empate em unidades: ordem ascendente por `Reference`, para o resultado ser determinístico.
- A classificação é **fixa para o período completo** e nunca é recalculada pelos filtros. Fica numa tabela calculada no ETL.
- A `ABCCOD` fornecida é só comparação (no tooltip). A curva ABC mostra-se sempre, para se ver a forma real da concentração.
- A classe não tem conotação de bom/mau: representa concentração de volume.

## Consequências
- Um filtro de período não muda a classe de um produto. Os rótulos dizem que a classe é do período completo.
- Há empates reais nos limites; a regra acima é a que os testes e a verificação em pandas usam.
