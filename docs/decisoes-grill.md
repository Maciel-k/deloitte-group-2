# Decisões do grill (rondas 1–3)

Entrada para a spec e para os tickets. O racional de cada decisão está nos ADR 0001–0010; aqui ficam só o resumo, o processo e o plano de tickets. Em caso de conflito, o ADR prevalece.

## Prazo e processo
- **Congelar o dashboard no domingo 22/11/2026 às 13h; apresentação na segunda 23/11.** (Datas calculadas a partir de 18/11/2026; as 13h foram confirmadas pelo grupo.)
- **Docker:** a instalação fica para depois da spec e dos tickets (pode obrigar a reiniciar o PC). Os tickets 0a em diante dependem dele, a spec não.
- **Confirmado pelo grupo:** ticket 0a+; frase simples obrigatória e elaborada como E6; avisos de limitação obrigatórios; ficheiros do lote reescritos.
- Tudo corre numa só máquina, com um só Claude Code e orçamento partilhado. Sem trabalho em paralelo.
- Os tickets fazem-se **em sequência, um branch e um PR por ticket**. Cada PR é revisto no GitHub por outro membro do grupo antes do merge. Condutor e revisor rodam.
- Os **obrigatórios vêm primeiro**, para haver sempre uma versão que cumpre o enunciado.

## Decisões em resumo
- **Utilizador:** Diretor de Operações. Decide entre reorganizar localizações e mudar a constituição das ondas (ADR 0001).
- **Perguntas de negócio:** PN1 ondas (grandes, dispersas, pedidos partidos?), PN2 localizações (volume disperso por muitas localizações e corredores; picking concentrado numa parte do armazém?), PN3 perfil do pedido, PN4 tendência. "Mal posicionadas" não é mensurável: não há distância nem ponto de expedição.
- **KPI:** ver ADR 0002, 0003 e 0005. Denominadores com linhas brutas sem deduplicar; pedidos por onda por contagem **distinta** (a contagem de linhas dá 12,5 e está errada).
- **Fonte das ondas, filtros, ETL, cálculo, verificação, Docker, segurança:** ADR 0002, 0004, 0006, 0007, 0008, 0009 e 0010.
- **Design:** `docs/design.md`.
- **Fora do âmbito da v1:** distância e percurso; ocupação e políticas de armazenamento (18 colunas); comparação com a política atual; produtividade por operador; estimativas de ganho; multicorredor por pedido; deduplicação; autenticação e perfis; deploy fora do Compose; exportação PDF/Excel; outros idiomas.
- **Perguntas pendentes ao professor:** `docs/data-analysis/perguntas-professor.md`.

## Plano de tickets (proposta para o `/to-tickets`)
**Obrigatório** = exigido pelo enunciado. **Extra** = acrescenta valor, corta-se se o prazo apertar.

| Ticket | Conteúdo | Tipo |
|---|---|---|
| 0a | Docker Compose, ETL com staging bruto dos 9 CSV, tabela de rejeitados e registo de importação | Obrigatório |
| 0a+ | Camada limpa tipada (tamanhos, padding) e chave substituta *(não estava na divisão 0a/0b/0c; proponho ticket próprio)* | Obrigatório |
| 0b | Um KPI de ponta a ponta (BD, SQL, API, página) e contrato OpenAPI gerado, com validação de inputs, CORS e erros sem detalhe (ADR 0010) | Obrigatório |
| 0c | Barra de filtros no URL, com período, produto e classe ABC | Obrigatório |
| 1 | KPI 1: ABC calculada, tabela fixa, curva e tooltip | Obrigatório |
| 2 | KPI 2 e 3: unidades por pedido e pedidos por onda | Obrigatório |
| 3 | KPI 4 e 5 com aviso de setor único | Obrigatório |
| 4 | Verificação independente em pandas dos 5 KPI (ADR 0008) | Obrigatório |
| 5 | Página principal | Obrigatório |
| 6 | Subpágina Ondas | Obrigatório |
| 7 | Subpágina Localizações: picks por corredor, balde fora do layout, receção do drill-through da página principal e painel de detalhe de localização | Obrigatório |
| 8 | Subpágina Tendência e qualidade: comparação temporal, drill-down mês, semana, dia, e avisos de limitação | Obrigatório |
| 9 | README com instruções para executar localmente | Obrigatório |
| 10 | Dispersão por referência (localizações e corredores distintos), para a página principal e a subpágina Localizações | Obrigatório |
| 11 | % de ondas com mais de um corredor e % de localizações nunca picadas nos níveis 1–2, para a página principal | Obrigatório |
| E1 | Dispersão por referência e tamanho | Extra |
| E2 | Picks por nível z e % de localizações nunca picadas sobre todas as localizações | Extra |
| E3 | Pareto de picks por localização | Extra |
| E4 | *(sem uso: promovido aos tickets 7 e 11)* | n/a |
| E5 | Filtros de cliente e corredor | Extra |
| E6 | Frases de interpretação elaboradas (a versão simples, valor mais comparação, é obrigatória) | Extra |
| E7 | Testes de resolução (portátil e projetor) e acabamento | Extra |

**A spec (`docs/specs/spec.md`) prevalece sobre esta tabela.** Ao rever a spec, promovemos a obrigatórios a dispersão por referência, a % de ondas com mais de um corredor, a % de localizações nunca picadas nos níveis 1–2 e o filtro de classe ABC. Os testes de browser reduziram-se a um smoke test, e o resto passa para `docs/specs/verificacao-manual.md`.

**A confirmar no `/to-tickets`:** a classificação é minha, a partir do enunciado. Dois pontos são interpretação:
- o `docs/design.md` exige uma frase gerada por gráfico, mas o prazo não permite as elaboradas, por isso fica a simples como obrigatória;
- o enunciado exige limitações explicadas ("justifiquem... a limitação"), por isso os avisos junto dos KPI 4 e 5 e da ABC são obrigatórios.
