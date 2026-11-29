# 0001 — Design do dashboard (v2)

- **Estado:** aceite (decisão do grupo)
- **Data:** 2026-11-18

## Contexto
O dashboard é apresentado ao Diretor de Operações e à Deloitte, para decidir entre reorganizar localizações e mudar a constituição das ondas. O enunciado deixa a organização visual ao grupo.

## Decisão
Adotar as regras de `docs/design.md`: leitura em 5 segundos (pergunta, conclusão, evidência); narrativa que apresenta as evidências sem escolher a hipótese; tema claro, uma cor de destaque e ABC em três tonalidades de uma só cor sem conotação de bom/mau; títulos em forma de pergunta com frase de interpretação gerada dos dados; filtros no topo guardados no URL, com duas semânticas (linhas vs pedidos) e ABC fixa; comparações só entre períodos equivalentes ou normalizadas; interações por tipo de gráfico; limitações junto do indicador; 1920×1080 sem scroll vertical; sem dados inventados.

## Consequências
- A frase de interpretação é calculada com os dados e os filtros, por isso tem de vir do backend (indicadores e filtros calculam-se no servidor, `docs/enunciado.md`). A forma exata fica por decidir.
- A paleta concreta ainda não está definida e tem de ser validada para WCAG AA.
- O detalhe de localização liga-se a referências e ondas diretamente pelo `Picking_Wave`, sem junção. Os pedidos ficam de fora: `Picking_Wave` não tem `orderNumber`, e a ligação localização → pedido só existe via `(onda, referência, tamanho)` e é ambígua (ronda 1, Q6).
- Complementa, sem substituir, a semântica de filtros decidida na ronda 1 (Q11).
