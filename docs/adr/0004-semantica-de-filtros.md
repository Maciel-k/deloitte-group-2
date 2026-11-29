# 0004 — Semântica dos filtros

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
Um filtro de produto significa coisas diferentes consoante o indicador mede linhas, pedidos ou ondas.

## Decisão
Três regras fixas, documentadas por visual e indicadas no rótulo ("unidades de A" vs "unidades dos pedidos que contêm A"):
- **Visuais de produto** (ABC, volume, dispersão, picks por localização): filtram as **linhas** do produto.
- **Visuais de pedido** (unidades por pedido, perfil, pedidos partidos): filtram os **pedidos que contêm** o produto, com todas as suas linhas.
- **Visuais por onda** (pedidos por onda, ondas com mais de um corredor): filtram as **ondas que contêm** o produto, com todos os pedidos e picks dessas ondas. O rótulo diz "nas ondas que contêm …".

A mesma lógica vale para os filtros de classe ABC e de cliente. O corredor só se aplica a visuais baseados em localização, e a interface indica a que visuais cada filtro se aplica.

O período filtra por data de criação do pedido (a onda tem um só dia). Todos os filtros estão numa barra no topo, igual em todas as páginas, guardados no URL.

## Consequências
- Caso de teste de referência: P001 A=5, B=10; P002 A=3. Filtrando por A, linhas: 8 unidades; pedidos: 18 unidades e 9 por pedido.
- A resposta de cada endpoint devolve a regra aplicada, para o rótulo vir do servidor.
