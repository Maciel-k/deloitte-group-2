# 0002 — Fonte de verdade das ondas

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
`Customer_Order` e `Picking_Wave` não reconciliam: 12 258 unidades encomendadas não aparecem no picking das ondas existentes e há 745 unidades em 77 ondas sem picking (cerca de 5 %). Só `Customer_Order` tem data e cliente. Só `Picking_Wave` tem localização.

## Decisão
- `Customer_Order` é a fonte dos pedidos e das ondas: unidades por pedido, pedidos por onda, pedidos partidos por ondas.
- `Picking_Wave` é a fonte só do que depende de localização: picks por localização, corredor e nível, dispersão, ondas com mais de um corredor.
- A reconciliação aparece na página de qualidade dos dados. Não se escolhe uma fonte para "corrigir" a outra.
- O multicorredor mede-se **por onda**. Por pedido não: `Picking_Wave` não tem `orderNumber` e 5,04 % das chaves `(onda, referência, tamanho)` são partilhadas por mais de um pedido.

## Consequências
- O detalhe de localização liga a referências e ondas diretamente pelo `Picking_Wave`. Os pedidos ficam de fora (ver ADR 0001).
- Os valores dos dois ficheiros podem diferir e isso é uma limitação declarada, não um erro de cálculo.
