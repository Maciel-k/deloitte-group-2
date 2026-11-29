# 0006 — ETL em camadas, rejeitados e tamanhos

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
O enunciado pede carregamento reprodutível dos CSV para PostgreSQL, sem alterar os originais. Os ficheiros têm separadores, BOM e fins de linha mistos, padding, células com `;` entre aspas e um ficheiro com CR isolado.

## Decisão
- **Staging bruto:** os 9 CSV carregam-se para tabelas de texto, com o nome do ficheiro e o n.º da linha. Os originais nunca são alterados.
- **Camada limpa:** só para os ficheiros que entram em KPIs (`Customer_Order`, `Picking_Wave`, `Product`, `Storage_Location`), feita em SQL versionado.
- **Rejeitadas:** linhas que não se convertem (data inválida, número não inteiro, tamanho não classificado, n.º de colunas errado) vão para uma tabela com a linha original e o motivo. Nada é descartado em silêncio.
- **Carregadas com aviso:** quantidade 0, tamanho vazio, fora do layout, referência fora de `Product`, onda sem picking, posição duplicada (`K-23-30` / `K-23-40`).
- **Registo de importação** por corrida: ID, ficheiro com SHA-256, linhas lidas, carregadas e rejeitadas, início, fim e versão do ETL. Cada corrida recarrega tudo numa transação.
- **Sem deduplicação.** Quantidade 0 mantém-se e vale 0 unidades. Remove-se o padding. Chave substituta nas linhas.
- **Tamanhos** (regra testada contra os 46 valores distintos das encomendas e os 45 do picking, 0 não classificados):
  - inteiros 1–16 ficam como estão;
  - valores terminados em 5 entre 35 e 125, sem ponto (encomendas), passam a ÷10 (`35` → 3,5);
  - 215–305 ficam com a marca "escala não-US", sem conversão;
  - vazio fica `NULL`;
  - o picking já traz o ponto (`3.5`, `10.0`). A comparação entre ficheiros é numérica, nunca por texto.
- As 4 políticas, a navegação e `orderToCollect` ficam só em staging na v1: não entram em nenhum KPI.

## Consequências
- [I] Pelos dados da Etapa A, a tabela de rejeitados deve ficar vazia. Testa-se com linhas inválidas fabricadas.
- O significado da escala 215–305 está por esclarecer (pergunta ao professor).
