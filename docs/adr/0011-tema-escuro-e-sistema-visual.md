# 0011 — Tema escuro e sistema visual (design v3)

- **Estado:** aceite (proposta do Rafael, 20/11; confirmar com o grupo)
- **Data:** 2026-11-20
- **Substitui:** a regra "tema claro" do ADR 0001 / `docs/design.md` v2. O resto do ADR 0001 mantém-se.

## Contexto
A primeira versão das páginas cumpre os requisitos, mas usa estilos inline, `system-ui` e uma cor de destaque azul sobre branco, sem estados de hover nem hierarquia visual forte. A apresentação à Deloitte dura 5 minutos e o ecrã é o que fica.

## Decisão
- Tema escuro (cinzentos frios) com uma só cor de destaque laranja `#FF8A3D` e classes ABC em três tons de anil; tokens em CSS variables, com variante clara pronta (`data-theme="light"`).
- Geist como única família, servida localmente pelo pacote `geist`.
- Principal em três faixas (ondas · comum · localizações) com a "lente de hipótese" no hover.
- Estados de hover, clique, seleção e foco definidos para KPI, barras, tabelas, botões e navegação (`docs/design.md` §13).
- Mockups de referência em `docs/design/mockups/`.

## Consequências
- **Risco de projetor:** projetores lavam fundos escuros. Mitigação: a variante clara troca-se com um clique, sem tocar no código; decide-se no ensaio E7 (#22).
- O redesign é só frontend: nenhum endpoint, cálculo ou teste de API muda.
- Paleta validada: texto e destaque ≥ 4,5:1 sobre `--surface`; barras e ABC ≥ 3:1; ABC como rampa ordinal monótona.
