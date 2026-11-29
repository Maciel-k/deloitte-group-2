# Spec: dashboard de prioridades de operação no armazém de calçado (v1)

Fontes: `docs/enunciado.md`, `docs/decisoes-grill.md`, `docs/design.md`, `GLOSSARY.md` e ADR 0001–0010. Em caso de conflito, o ADR prevalece. Esta spec usa os termos do `GLOSSARY.md`.

Legenda: **[O]** obrigatório (exigido pelo enunciado ou necessário para o cumprir) · **[E]** extra (corta-se se o prazo apertar). Prazo: congelar no domingo 22/11/2026 às 13h.

## Problem Statement — Problema

O Diretor de Operações de um fabricante de calçado sente que a preparação das encomendas se tornou mais exigente. Há quem defenda reorganizar as localizações e quem prefira mudar a constituição das ondas de picking. Precisa de decidir com evidência e não com opiniões, e a empresa não tem orçamento para licenças de Power BI.

Os dados têm limitações que um dashboard ingénuo esconderia: o `Sector` tem um único valor (`PF`), a `ABCCOD` fornecida não corresponde ao volume encomendado, o picking não reconcilia com as encomendas, 11 % dos picks estão em localizações fora do layout e a única data é a de criação do pedido.

## Solution — Solução

Uma aplicação web interna (Next.js, NestJS, PostgreSQL) com um dashboard interativo, apresentado ao Diretor e à Deloitte:

- **Página principal** com as evidências que permitem avaliar cada hipótese, sem o dashboard escolher por nós, e os 5 indicadores mínimos.
- **Três subpáginas:** Ondas, Localizações e Tendência e qualidade dos dados.
- **Filtros** no topo, iguais em todas as páginas, guardados no URL, com semântica explícita por visual.
- **Cada gráfico** responde a uma pergunta de negócio (PN1 ondas, PN2 localizações, PN3 perfil do pedido, PN4 tendência) e traz uma frase de interpretação gerada dos dados.
- **Limitações** à vista, junto de cada indicador que afetam.
- **Dados** carregados por um ETL reprodutível, sem alterar os CSV originais, e cálculos verificados de forma independente em pandas.

A conclusão sobre a decisão é do grupo, não do dashboard.

## User Stories — Histórias de utilizador

**Narrativa e leitura**
1. [O] Como Diretor de Operações, quero ver na página principal as evidências de cada hipótese (reorganizar localizações e mudar as ondas), sem o dashboard escolher uma, para decidir com base em factos.
2. [O] Como Diretor, quero que cada página deixe claro em 5 segundos a pergunta de negócio, a principal conclusão e a evidência que a sustenta, para a ler em reunião.
3. [O] Como Diretor, quero que cada gráfico indique a pergunta de negócio (PN1 a PN4) a que responde, para saber que decisão apoia.
4. [O] Como Diretor, quero navegar entre a página principal e as três subpáginas, para aprofundar cada hipótese.
5. [O] Como Diretor, quero uma frase de interpretação por gráfico, gerada a partir dos valores calculados e atualizada com os filtros, para não ter de a deduzir sozinho.
6. [E] Como Diretor, quero frases de interpretação mais elaboradas (comparações e destaques), para ler os resultados mais depressa.

**Indicadores mínimos**
7. [O] Como Diretor, quero a classificação ABC calculada por unidades encomendadas por referência, com a convenção 80/95 registada como convenção, para ver a concentração do volume.
8. [O] Como Diretor, quero ver a curva ABC, para perceber a forma real da concentração e não só as classes.
9. [O] Como Diretor, quero um tooltip na curva ABC com referência, unidades, percentagem acumulada, classe calculada e `ABCCOD`, para ver onde a classe fornecida diverge.
10. [O] Como Diretor, quero saber quantas referências têm a `ABCCOD` coincidente com a classe calculada, para saber se posso confiar na coluna fornecida.
11. [O] Como Diretor, quero a classificação ABC fixa para o período completo, para as referências não mudarem de classe ao filtrar.
12. [O] Como Diretor, quero as unidades por pedido com mediana e p90, para não ser enganado por uma média de uma distribuição enviesada.
13. [O] Como Diretor, quero os pedidos por onda contados por pedidos distintos, para não ter um valor inflacionado pelas linhas.
14. [O] Como Diretor, quero a participação por setor, com o aviso de que só existe o setor `PF`, para não ler 100 % como informação.
15. [O] Como Diretor, quero a percentagem de pedidos multissetor, com o mesmo aviso, para saber que este indicador não distingue situações.
16. [O] Como Diretor, quero que cada indicador mostre valor, unidade, comparação e uma linha de contexto ou limitação, para o interpretar sem ir a outro sítio.

**Filtros**
17. [O] Como Diretor, quero filtrar por período (data de criação do pedido), para ver só uma parte do ano.
18. [O] Como Diretor, quero filtrar por produto, para ver como se comporta uma referência.
19. [O] Como Diretor, quero que o filtro de produto tenha regras fixas por visual (linhas, pedidos que contêm, ondas que contêm), para saber sempre o que estou a ver.
20. [O] Como Diretor, quero que os rótulos indiquem a regra em uso ("unidades de A" vs "unidades dos pedidos que contêm A"), para não confundir as medidas.
21. [O] Como Diretor, quero que os filtros fiquem no URL e se apliquem a todas as páginas, para partilhar e reproduzir uma vista.
22. [O] Como Diretor, quero um estado vazio explícito ("sem dados para este filtro"), para não confundir ausência de dados com um erro.
23. [O] Como Diretor, quero filtrar por classe ABC, para ver só as referências que concentram o volume ou só as de cauda.
23b. [E] Como Diretor, quero filtrar também por cliente e por corredor, para isolar casos (por exemplo o cliente com linhas repetidas).
24. [O] Como Diretor, quero ver a que visuais cada filtro se aplica, para não esperar que um filtro de corredor mude um gráfico de pedidos.

**Tendência**
25. [O] Como Diretor, quero a evolução mensal dos pedidos e dos indicadores, para saber se a situação está a agravar-se.
26. [O] Como Diretor, quero fazer drill-down de mês para semana e de semana para dia, para localizar quando mudou.
27. [O] Como Diretor, quero comparar um período com o anterior de igual duração, normalizando totais por dia com atividade, para uma comparação justa.
28. [O] Como Diretor, quero os períodos parciais (janeiro e outubro) identificados, para não ler uma falsa queda.
29. [O] Como Diretor, quero que a data seja sempre chamada "data de criação do pedido", para não a confundir com a execução do picking.

**Ondas e pedidos**
30. [O] Como Diretor, quero a distribuição de pedidos por onda, para saber se as ondas são grandes ou pequenas.
31. [O] Como Diretor, quero a percentagem de pedidos partidos por várias ondas, para avaliar a constituição das ondas.
32. [O] Como Diretor, quero a distribuição de unidades por pedido, para ver o perfil do pedido típico.
32b. [O] Como Diretor, quero a distribuição das ondas por n.º de corredores (só picks do layout), para ver se as ondas atravessam muitos corredores.

**Localizações**
33. [O] Como Diretor, quero os picks por corredor, para ver onde o picking se concentra.
34. [O] Como Diretor, quero selecionar um corredor ou uma referência na página principal e seguir (drill-through) para a subpágina Localizações já filtrada por essa seleção, com um painel de detalhe (referências e ondas) dentro dessa subpágina, mantendo os filtros e podendo voltar à página principal, para investigar uma concentração.
35. [O] Como Diretor, quero ver sempre as localizações fora do layout num balde separado, para não perder 11 % dos picks nem os misturar com corredores reais.
36. [O] Como Diretor, quero a dispersão por referência (localizações e corredores distintos por referência), para saber se o volume está espalhado.
36b. [E] Como Diretor, quero também a dispersão por referência e tamanho, para ver se o tamanho muda a dispersão.
37. [O] Como Diretor, quero a percentagem de localizações nunca picadas, calculada só sobre os níveis 1–2, na página principal, para ver que parte do armazém utilizável não é usada.
37b. [E] Como Diretor, quero os picks por nível z e a percentagem de localizações nunca picadas sobre todas as localizações, na página Localizações, ao lado dos picks por nível, para ver o efeito dos níveis 3–4.
38. [E] Como Diretor, quero o Pareto de picks por localização, para ver a concentração.
39. [O] Como Diretor, quero a percentagem de ondas com mais de um corredor, para avaliar a dispersão das ondas.

**Qualidade dos dados**
40. [O] Como Diretor, quero ver a reconciliação entre encomendas e picking (unidades sem picking, ondas sem picking), para saber a diferença entre as duas fontes.
41. [O] Como Diretor, quero as limitações gerais numa página de qualidade dos dados, sem esconder os avisos mais importantes junto dos indicadores.

**ETL e dados**
42. [O] Como engenheiro, quero um processo ETL que, com um só comando, carregue os 9 CSV para staging bruto sem os alterar, para ter reprodutibilidade.
43. [O] Como engenheiro, quero uma tabela de rejeitados com a linha original e o motivo, para que nada seja descartado em silêncio.
44. [O] Como engenheiro, quero um registo por importação (ficheiro, SHA-256, linhas lidas, carregadas e rejeitadas, início, fim, versão), para auditar cada carga.
45. [O] Como engenheiro, quero a camada limpa com padding removido, tamanhos normalizados e chave substituta, sem deduplicar, para os KPI usarem linhas fiéis aos dados.
46. [O] Como engenheiro, quero que recarregar não duplique dados, para repetir a carga sem estragar nada.

**Técnica e qualidade**
47. [O] Como engenheiro, quero que o frontend aceda aos dados só pela API e que os indicadores e filtros se calculem no servidor, para cumprir o enunciado.
48. [O] Como engenheiro, quero o contrato OpenAPI gerado a partir do NestJS, para as páginas se construírem sobre um contrato estável.
49. [O] Como engenheiro, quero validação de inputs, CORS restrito e erros sem detalhes internos, para uma API segura sem autenticação.
50. [O] Como engenheiro, quero credenciais e configuração em variáveis de ambiente, para nunca haver segredos no código.
51. [O] Como engenheiro, quero testes automatizados dos 5 indicadores mínimos com um conjunto manual de valores calculados à mão, para provar as fórmulas.
52. [O] Como engenheiro, quero a verificação independente em pandas dos 5 KPI contra os CSV originais, para provar que ETL e SQL aplicam as fórmulas a dados reais.
53. [O] Como avaliador, quero um README com instruções para executar localmente, para reproduzir a aplicação a partir de um clone limpo.

**Design e apresentação**
54. [O] Como Diretor, quero os elementos essenciais de cada página visíveis em 1920×1080 sem scroll vertical, e a interface adaptada a resoluções menores, para apresentar sem fricção.
55. [O] Como Diretor, quero contraste WCAG AA e classes ABC identificáveis também por rótulo, para a leitura não depender só da cor.
56. [O] Como Diretor, quero que nenhum valor ilustrativo ou estimado apareça na versão final, para só ver medições reais.
57. [E] Como Diretor, quero a interface testada em portátil e em projetor, para a apresentação correr bem.

## Implementation Decisions — Decisões de implementação

**Módulos**
- **ETL:** carrega os 9 CSV para staging bruto, aplica a camada limpa só aos 4 ficheiros que entram em KPI, grava rejeitados e o registo de importação (ADR 0006).
- **Base de dados (PostgreSQL):** staging bruto, camada limpa, tabelas de rejeitados e de importações, e uma tabela de ABC fixa calculada no ETL (ADR 0003).
- **Indicadores (SQL parametrizado):** um conjunto de consultas por visual, com os filtros como parâmetros e índices. Só se pré-agrega o que uma medição mostrar lento (ADR 0007).
- **API (NestJS):** um endpoint por visual, todos com os mesmos parâmetros de filtro. A resposta traz os dados, a **regra aplicada**, os dados de apoio da frase e o aviso de limitação (ADR 0007).
- **Gerador de frases (backend):** modelos determinísticos sobre os valores calculados, sem recomendar. Neutra com menos de 30 pedidos ou ondas (ADR 0007).
- **Contrato OpenAPI:** gerado a partir da API antes das páginas.
- **Frontend (Next.js):** página principal e três subpáginas, barra de filtros guardada no URL. Só chama a API.
- **Verificação independente:** scripts Python + pandas fora da aplicação (ADR 0008).

**Decisões de domínio**
- **Fonte de verdade (ADR 0002):** `Customer_Order` para pedidos e ondas; `Picking_Wave` só para localização. Multicorredor só por onda.
- **ABC (ADR 0003):** unidades encomendadas por `Reference`; A se o acumulado antes da referência é inferior a 80 %, B se inferior a 95 %, C no resto; empate por `Reference` ascendente; fixa para o período completo; 80/95 é convenção.
- **Filtros (ADR 0004):** três semânticas (linhas, pedidos que contêm, ondas que contêm). O corredor só filtra visuais baseados em localização. O período filtra por data de criação do pedido.
- **KPI:** unidades por pedido = soma de `quantity` ÷ pedidos distintos, com mediana e p90. Pedidos por onda = média, sobre as ondas, dos pedidos distintos de cada onda (um pedido em duas ondas conta uma vez em cada). Participação por setor = unidades por `Sector` limpo ÷ unidades totais. Multissetor = pedidos com mais de um `Sector` distinto ÷ pedidos totais. Linhas brutas, sem deduplicar; quantidade 0 vale 0 unidades.
- **Setor e corredor (ADR 0005):** KPI 4 e 5 em faixa compacta com aviso. A análise alternativa usa "corredor" (letra da localização) e nunca lhe chama setor. Localizações fora do layout num balde separado; os KPI de localização usam só o layout como denominador. A "% nunca picadas" da página principal só conta os níveis 1–2.
- **Comparação temporal (ADR 0007):** período anterior com a mesma duração do filtro; sem filtro de datas, o último mês completo contra o anterior; totais normalizados por dia com atividade; rácios não; sem período equivalente, diz-se. Janeiro e outubro são parciais.
- **Detalhe de localização (ADR 0001):** é um painel dentro da subpágina Localizações (não há página de detalhe separada) e liga a referências e ondas diretamente pelo `Picking_Wave`, sem junção. Os pedidos ficam de fora, porque a ligação localização → pedido só existe via (onda, referência, tamanho) e é ambígua.

**Design (`docs/design.md`):** tema claro, uma só família tipográfica, uma única cor de destaque, classes ABC em três tonalidades de uma só cor sem conotação de bom/mau, sem gradientes, sombras pesadas, 3D ou ícones decorativos, pie charts evitados. Os valores da paleta fixam-se na implementação, validados para WCAG AA.

**Segurança (ADR 0010) e ambiente (ADR 0009):** sem autenticação; validação de inputs, CORS restrito, erros sem detalhes internos. PostgreSQL só em Docker Compose; configuração em variáveis de ambiente.

## Testing Decisions — Decisões de teste

**O que é um bom teste:** só testa comportamento externo (o que a API devolve, o que fica na base de dados depois do ETL, o que o utilizador vê), nunca a implementação. Os valores esperados são calculados à mão **antes** de se implementar.

**Seams (propostos; ajustem se discordarem):**
1. **API HTTP sobre um PostgreSQL real**, carregado pelo ETL com ficheiros CSV de teste pequenos. Um só seam cobre o ETL, o SQL, a API e as frases. É o seam principal.
2. **Browser, um só smoke test automatizado** (por causa do prazo): navegação entre as páginas e filtros no URL. As restantes verificações de interface (tooltip, drill-down, drill-through, estados vazios, estrutura das páginas, resolução e acessibilidade) fazem-se por **lista de verificação manual** em `docs/specs/verificacao-manual.md`, com o mesmo critério de aceitação de cada AC.

**Fora do seam, verificação independente:** scripts pandas sobre os CSV reais, comparados com a API por filtro. Exatos nos inteiros, 1e-9 nos rácios. Combinações obrigatórias: sem filtro, um mês completo, produto top 1, classe A, e período + produto (ADR 0008). As combinações cliente C0000555 e corredor H dependem dos filtros extra de cliente e corredor (AC-E5) e verificam-se no E5.

**Conjunto manual de teste** (cerca de 6 produtos, 8 pedidos, algumas ondas e picks) cobre: ABC com empate no limite e referência que atravessa os 80 %; quantidade 0; pedido em duas ondas; `Sector` com espaços; linhas repetidas mantidas; o caso P001 A=5, B=10 / P002 A=3 (linhas: 8 unidades; pedidos: 18 unidades e 9 por pedido); picks fora do layout; localizações nunca picadas nos níveis 1–2; mês parcial; período anterior sem equivalente; frase neutra com menos de 30 pedidos; filtro sem resultados; e os valores distintos reais de tamanho (46 nas encomendas, 45 no picking).

**Prior art:** ainda não há código da aplicação. Existem os scripts de análise da Etapa A (Node) e as verificações em pandas, que servem de base à verificação independente.

## Out of Scope — Fora do âmbito

Distância e percurso; ocupação e políticas de armazenamento (as 18 colunas); comparação com a política atual; produtividade por operador; estimativas de ganho; multicorredor por pedido; deduplicação; autenticação e perfis; deploy fora do Compose; exportação (PDF ou Excel); outros idiomas além de português europeu. `orderToCollect`, os 4 ficheiros de política e a navegação ficam só em staging.

## Further Notes — Notas adicionais

- **Processo:** tickets em sequência, um branch e um PR por ticket, revistos por outro membro do grupo no GitHub. Os obrigatórios primeiro.
- **Perguntas pendentes ao professor** (não bloqueiam os KPI mínimos): `docs/data-analysis/perguntas-professor.md`. Incluem o "enunciado geral" referido no enunciado e não disponível, que pode acrescentar requisitos.
- **Docker:** a instalação fica para depois da spec e dos tickets (pode exigir reiniciar o PC). Nada do que vem a seguir ao ticket 0a se testa sem ele.
- **Risco assumido:** as interações (tooltip, drill-down, drill-through) e a resolução só têm verificação manual, não automatizada. Uma regressão nelas só se apanha ao percorrer a lista antes de congelar.
- **Risco assumido [S]:** o desempenho das consultas SQL por pedido não foi medido; reabre-se o ADR 0007 se alguma for lenta.
- **Risco assumido [S]:** a convenção de 30 pedidos ou ondas para a frase neutra e o uso de 80/95 não derivam dos dados.

---

# Matriz de rastreabilidade

Requisito do enunciado → história → critério de aceitação (AC) → teste (T). Os critérios e os testes estão definidos a seguir à matriz.

| # | Requisito do enunciado | Histórias | AC | Testes |
|---|---|---|---|---|
| R1 | ABC por volume encomendado, classes A, B e C | 7, 8, 9, 10, 11 | AC1, AC2, AC3 | T01, T02, T03 |
| R2 | Tamanho médio da encomenda (unidades por pedido) | 12 | AC4 | T04 |
| R3 | Pedidos médios por onda | 13 | AC5 | T05 |
| R4 | Participação por setor | 14 | AC6 | T06 |
| R5 | Pedidos multissetor | 15 | AC7 | T06 |
| R6 | Justificar critérios, ABC e tratamento; explicar limitações; não apresentar estimativas como medições | 14, 15, 16, 41, 56 | AC8, AC17, AC36 | T07, T17, T35 |
| R7 | Utilizador principal e pelo menos 3 perguntas de negócio ligadas a decisões | 1, 2, 3 | AC19 | T19 |
| R8 | Indicadores adicionais, com utilidade justificada | 30, 31, 32, 32b, 33, 36, 37, 39 (obrigatórios); 36b, 37b, 38 (extra) | AC20, AC37, AC38, AC39, AC41, AC-E1 a AC-E3 | T19, T36, T37, T38, T-E1 a T-E3 |
| R9 | Stack Next.js, NestJS e PostgreSQL | 47 | AC27 | T26 |
| R10 | Página principal e até 3 subpáginas, com navegação | 4 | AC19 | T11 (smoke), T19 |
| R11 | Filtros dinâmicos por produto, período e outras variáveis relevantes, consistentes | 17, 18, 19, 20, 21, 22, 23, 24 (obrigatórios); 23b (extra) | AC9, AC10, AC11, AC12, AC13, AC40, AC-E5 | T08, T09, T10, T11, T39, T-E5 |
| R12 | Comparação de indicadores ao longo do tempo | 25, 27, 28, 29 | AC14, AC15, AC42 | T12, T13 |
| R13 | Pelo menos um tooltip, um drill-down e um drill-through | 9, 26, 34 | AC3, AC14, AC16 | T03, T14, T16 |
| R14 | ETL reprodutível para PostgreSQL, sem alterar os CSV | 42, 43, 44, 45, 46 | AC21, AC22, AC23, AC24, AC25, AC26 | T20, T21, T22, T23, T24, T25 |
| R15 | Frontend acede aos dados só pela API | 47, 48 | AC27, AC28 | T26, T27 |
| R16 | Indicadores e filtros calculados no servidor | 47 | AC27 | T26 |
| R17 | Testes automatizados dos indicadores mínimos | 51 | AC32 | T31 |
| R18 | Credenciais e configuração em variáveis de ambiente | 49, 50 | AC29, AC30 | T28, T29 |
| R19 | Repositório Git com instruções para executar localmente | 53 | AC31 | T30 |
| R20 | Spec-driven e validação independente dos cálculos | 52 | AC33 | T32 |
| G1 | (Grupo) Frases de interpretação geradas dos dados | 5 (obrigatório); 6 (extra) | AC18, AC-E6 | T18, T-E6 |
| G2 | (Grupo) Resolução, acessibilidade e cor | 54, 55 (obrigatórios); 57 (extra) | AC34, AC35, AC-E7 | T33, T34, T-E7 |

## Critérios de aceitação

- **AC1** Dado o conjunto de teste, a API devolve por referência as unidades, a percentagem acumulada e a classe. A é a classe se o acumulado **antes** da referência é inferior a 80 %, B se inferior a 95 %, C no resto. A referência que atravessa os 80 % é A. Com empate em unidades, ordena-se por `Reference` ascendente.
- **AC2** Mudar qualquer filtro não altera a classe de nenhuma referência.
- **AC3** A resposta da ABC inclui a `ABCCOD` de cada referência e a contagem das que coincidem com a classe calculada. O tooltip da curva mostra referência, unidades, percentagem acumulada, classe calculada e `ABCCOD`.
- **AC4** Unidades por pedido = soma de `quantity` ÷ pedidos distintos, com mediana e p90. Uma linha com quantidade 0 vale 0 unidades. Um pedido com total 0 fica no denominador.
- **AC5** Pedidos por onda = média, sobre as ondas, dos pedidos distintos de cada onda. Um pedido em duas ondas conta uma vez em cada. Não se contam linhas.
- **AC6** Participação por setor = unidades por `Sector` (sem espaços) ÷ unidades totais. Com dados de um só setor mostra 100 % `PF` e o aviso de setor único.
- **AC7** Pedidos multissetor = pedidos com mais de um `Sector` distinto ÷ pedidos totais. Com dados de um só setor mostra 0 % e o aviso.
- **AC8** Cada KPI devolve valor, unidade, comparação (ou "sem período comparável") e uma linha de contexto ou limitação.
- **AC9** O filtro de período seleciona só o que tem data de criação do pedido dentro do intervalo, extremos incluídos.
- **AC10** No caso P001 (A=5, B=10) e P002 (A=3), filtrando por A: visuais de produto dão 8 unidades; visuais de pedido dão 18 unidades e 9 unidades por pedido; visuais por onda usam as ondas que contêm A com todos os seus pedidos e picks.
- **AC11** Cada resposta devolve a regra aplicada (linhas, pedidos, ondas que contêm, ou não aplicável) e a interface mostra-a no rótulo.
- **AC12** Um filtro sem resultados devolve uma resposta vazia explícita (não um erro) e a interface mostra "sem dados para este filtro".
- **AC13** Abrir ou recarregar um URL restaura filtros e vista. A barra de filtros é igual em todas as páginas.
- **AC14** A série mensal marca janeiro e outubro como parciais. O drill-down vai de mês para semana e de semana para dia, preserva os filtros e permite voltar ao nível anterior.
- **AC15** A comparação usa o período anterior com a mesma duração do filtro. Os totais são normalizados por dia com atividade e os rácios não. Sem período equivalente, mostra "sem período comparável".
- **AC16** Os picks por corredor usam só localizações do layout. O balde fora do layout aparece sempre, com a contagem de picks e a percentagem. O drill-through leva da página principal à subpágina Localizações, já filtrada pela seleção feita, mantém os filtros globais e permite voltar à página principal. A seleção de referência usa o filtro de produto (obrigatório). A seleção de corredor é um parâmetro próprio da subpágina Localizações, guardado no URL, e não o filtro global de corredor (extra, AC-E5). O detalhe (referências e ondas, sem pedidos) é um painel dentro de Localizações, não uma página separada: o enunciado permite a página principal e até 3 subpáginas, e já existem 3.
- **AC17** A página de qualidade mostra a reconciliação: unidades encomendadas sem picking nas ondas existentes e unidades em ondas sem picking, ambas calculadas pela API.
- **AC18** A frase vem do backend, é calculada dos valores e muda com os filtros. Com menos de 30 pedidos ou ondas é neutra. Nunca recomenda uma hipótese.
- **AC19** Existem a página principal e três subpáginas (Ondas, Localizações, Tendência e qualidade), com navegação entre todas. Cada página mostra a pergunta de negócio, a principal conclusão e a evidência. Cada gráfico indica a PN que serve.
- **AC20** A página principal tem no máximo 5 KPI em destaque, uma faixa compacta com o KPI 4 e 5 e o aviso de setor único, e não escolhe uma hipótese. Os destaques trazem evidência dos dois lados: ondas (pedidos por onda, % de pedidos partidos) e localizações (dispersão por referência, % de localizações nunca picadas nos níveis 1–2), mais a % de ondas com mais de um corredor, que serve as duas hipóteses.
- **AC21** Um só comando carrega os dados. Os CSV originais ficam com o mesmo SHA-256 antes e depois. Duas corridas seguidas dão as mesmas contagens.
- **AC22** Cada um dos 9 CSV tem uma tabela de staging com o nome do ficheiro e o n.º da linha, e o número de linhas iguala o do CSV.
- **AC23** Uma linha inválida fabricada (data, número, tamanho ou n.º de colunas) vai para os rejeitados com a linha original e o motivo. Linhas lidas = carregadas + rejeitadas.
- **AC24** Cada importação deixa um registo com ID, ficheiro, SHA-256, linhas lidas, carregadas e rejeitadas, início, fim e versão do ETL.
- **AC25** A regra de tamanhos classifica os 46 valores distintos das encomendas e os 45 do picking, com 0 não classificados. A comparação entre ficheiros é numérica (`10` e `10.0` são o mesmo tamanho).
- **AC26** Não se deduplica: o n.º de linhas de encomenda na camada limpa iguala o do CSV menos as rejeitadas. As linhas têm chave substituta.
- **AC27** O frontend não tem acesso à base de dados nem credenciais dela. Os indicadores e filtros calculam-se no servidor.
- **AC28** O contrato OpenAPI é gerado a partir do código e descreve os endpoints dos indicadores e os seus parâmetros.
- **AC29** Um input inválido devolve 400 sem detalhes internos. Uma origem não permitida é bloqueada. Um erro interno devolve uma mensagem genérica sem stack, SQL, tabelas ou caminhos.
- **AC30** A configuração vem de variáveis de ambiente. Existe um `.env.example` sem segredos e não há segredos no Git.
- **AC31** Seguindo só o README, a partir de um clone limpo, a aplicação corre localmente.
- **AC32** Os 5 KPI mínimos têm testes automatizados sobre o conjunto manual, com valores calculados à mão antes da implementação, e todos passam.
- **AC33** O relatório da verificação em pandas mostra diferença nula nos inteiros e inferior ou igual a 1e-9 nos rácios, em todas as combinações de filtros definidas.
- **AC34** Em 1920×1080, os elementos essenciais de cada página ficam visíveis sem scroll vertical. Em resoluções menores, a hierarquia, a legibilidade e as funções dos gráficos e filtros mantêm-se.
- **AC35** Contraste WCAG AA. As classes ABC são identificáveis pelo rótulo A, B ou C, não só pela cor. Há uma única cor de destaque.
- **AC36** Nenhum valor estimado ou ilustrativo aparece na versão final. As limitações estão declaradas junto dos indicadores que afetam.
- **AC37** A API devolve, por referência, o número de localizações distintas e de corredores distintos nos picks (só localizações do layout) e a mediana entre referências. O rótulo diz que o balde fora do layout fica de fora.
- **AC38** A % de localizações nunca picadas calcula-se só sobre as localizações dos níveis 1–2 do layout, ou seja, as que existem em `Storage_Location` e não têm nenhum pick. O rótulo indica os níveis usados.
- **AC39** A % de ondas com mais de um corredor calcula-se por onda, só com picks do layout, e o rótulo diz que o balde fora do layout fica de fora. Não se calcula por pedido.
- **AC40** O filtro de classe ABC usa a classe calculada fixa (AC2) e segue as três semânticas: visuais de produto filtram as linhas das referências dessa classe; visuais de pedido, os pedidos que contêm uma referência dessa classe; visuais por onda, as ondas que as contêm, com todos os seus pedidos e picks.
- **AC41** A subpágina Ondas mostra a distribuição das ondas por n.º de corredores, calculada por onda só com picks do layout, com o mesmo cálculo do AC39. O rótulo diz que o balde fora do layout fica de fora. A soma das ondas da distribuição iguala o n.º de ondas com picks no layout, e a % de ondas com mais de um corredor do AC39 é a soma dos grupos com 2 ou mais corredores.
- **AC42** Na série mensal, os totais (pedidos, unidades) são devolvidos por dia com atividade e cada ponto traz o n.º de dias com atividade do mês, mostrado no tooltip; os rácios (unidades por pedido, pedidos por onda) são devolvidos sem normalização. O rótulo diz que o total é por dia com atividade. Razão: os meses têm entre 13 e 21 dias com atividade (setembro 15, agosto 21), e os totais por mês criariam falsas quedas. É a regra do AC15 aplicada à própria série.
- **Extras:** **AC-E1** dispersão por referência e tamanho; **AC-E2** picks por nível z e % de localizações nunca picadas sobre todas as localizações, na página Localizações; **AC-E3** Pareto de picks por localização; **AC-E5** filtros de cliente e corredor; **AC-E6** frases elaboradas; **AC-E7** teste em portátil e projetor. (O AC-E4 deixou de existir: a % de ondas com mais de um corredor passou a obrigatória, AC39.)

## Testes

Nível: **API** = seam 1 (API sobre PostgreSQL real com o conjunto manual); **ETL** = seam 1 aplicado à carga; **Smoke** = o único teste de browser automatizado (seam 2); **Pandas** = verificação independente; **Manual** = lista de verificação em `docs/specs/verificacao-manual.md` (ou verificação simples, nos testes que já eram manuais), com o mesmo critério de aceitação do AC.

| Teste | Nível | O que verifica |
|---|---|---|
| T01 | API | ABC com empate no limite e referência que atravessa os 80 % |
| T02 | API | ABC igual com e sem filtros |
| T03 | API + Manual | ABC vs `ABCCOD` (API); tooltip da curva (manual) |
| T04 | API | Unidades por pedido, mediana, p90, quantidade 0 |
| T05 | API | Pedidos por onda com um pedido em duas ondas |
| T06 | API | KPI 4 e 5 com `Sector` com espaços e aviso de setor único |
| T07 | API | Cada KPI traz valor, unidade, comparação e contexto |
| T08 | API | Filtro de período, extremos incluídos |
| T09 | API | Filtro de produto com P001 e P002 nas três semânticas |
| T10 | API + Manual | Filtro sem resultados (API); estado vazio na interface (manual) |
| T11 | Smoke | Navegação entre as 4 páginas e filtros no URL, iguais em todas as páginas e restaurados ao recarregar |
| T12 | API | Série mensal, meses parciais, níveis de drill-down e normalização dos totais por dia com atividade (AC42), com dois meses de n.º de dias com atividade diferente e um rácio não dividido |
| T13 | API | Comparação com o período anterior, normalização e "sem período comparável" |
| T14 | Manual | Drill-down mês, semana, dia e voltar |
| T15 | API | Picks por corredor e balde fora do layout |
| T16 | Manual | Drill-through da página principal para Localizações já filtrada, painel de detalhe, filtros mantidos e voltar |
| T17 | API | Reconciliação encomendas vs picking |
| T18 | API | Frase determinística, atualizada com os filtros, neutra com menos de 30 |
| T19 | Manual | Estrutura das páginas, pergunta de negócio por gráfico, máximo de 5 KPI (a navegação entre páginas está no T11) |
| T20 | ETL | Originais com o mesmo SHA-256, recarga idempotente |
| T21 | ETL | Contagens de staging dos 9 CSV |
| T22 | ETL | Linhas inválidas fabricadas vão para os rejeitados com motivo |
| T23 | ETL | Registo de importação completo |
| T24 | ETL | Regra de tamanhos sobre os valores distintos reais |
| T25 | ETL | Sem deduplicação e com chave substituta |
| T26 | Manual | O frontend não acede à base de dados; cálculos no servidor |
| T27 | API | O documento OpenAPI gerado descreve os endpoints |
| T28 | API | Input inválido, origem não permitida e erro interno genérico |
| T29 | Manual | Sem segredos no Git, `.env.example` presente |
| T30 | Manual | README seguido a partir de um clone limpo |
| T31 | API | Suite dos 5 KPI mínimos passa |
| T32 | Pandas | Relatório com diferença nula nos inteiros e inferior ou igual a 1e-9 nos rácios |
| T33 | Manual | 1920×1080 sem scroll vertical, e resolução menor |
| T34 | Manual | Contraste AA e ABC identificável sem cor |
| T35 | Manual | Nenhum valor ilustrativo ou estimado na versão final |
| T36 | API | Dispersão por referência (localizações e corredores distintos, mediana) |
| T37 | API | % de localizações nunca picadas nos níveis 1–2 |
| T38 | API | % de ondas com mais de um corredor, por onda, e distribuição das ondas por n.º de corredores (AC41) |
| T39 | API | Filtro de classe ABC nas três semânticas |
| T-E1 a T-E7 | API ou Manual | Os extras (dispersão por referência e tamanho, picks por nível z, Pareto, filtros de cliente e corredor, frases elaboradas, projetor). Não há T-E4: foi promovido a T38. |
