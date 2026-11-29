# Etapa A — Discovery e análise dos dados

Estado: **rascunho para validação da equipa**. Nada foi alterado em `data/` nem no código.

Legenda: **[F]** facto verificado (medido nos ficheiros) · **[I]** inferência · **[S]** suposição a confirmar.

Como foi medido: scripts Node 24 (`profile.mjs`, `deep.mjs`, `recon.mjs`) a correr sobre `data/*.csv`, só leitura. Estão por agora numa pasta temporária fora do repositório (ver decisão D-A6). Python não está instalado nesta máquina (só o atalho da Microsoft Store), por isso a verificação independente futura em pandas precisa de ambiente Python (ver D-A7).

---

## 1. Resumo executivo

- **Problema [F]:** dashboard web interno (Next.js + NestJS + PostgreSQL) para o Diretor de Operações de um armazém de calçado decidir entre *reorganizar localizações* ou *mudar a constituição das ondas de picking* (`docs/enunciado.md`).
- **Dados [F]:** 122 370 linhas de encomenda (32 634 pedidos, 588 clientes, 9 784 ondas, 05/01/2023 a 19/10/2023), 215 192 linhas de picking, 208 produtos, 2 292 localizações e 4 cenários de armazenamento.
- **Os dados têm problemas que mudam o desenho dos KPIs. Os quatro mais graves:**
  1. **`Sector` tem um único valor (`PF`) nos 208 produtos.** Os KPI 04 (participação por setor) e 05 (pedidos multissetor) dão trivialmente 100 % e 0 %, e não distinguem nada. O próprio enunciado prevê esta situação ("se algum indicador não permitir distinguir situações relevantes, expliquem essa limitação").
  2. **A `ABCCOD` fornecida não corresponde ao volume encomendado.** Só 112 de 208 produtos têm a mesma classe que o cálculo por unidades encomendadas (80/95).
  3. **O picking não reconcilia com as encomendas:** 12 258 unidades encomendadas nunca aparecem no picking das ondas existentes, mais 745 unidades em 77 ondas que não existem no picking.
  4. **O cenário de armazenamento "real" (as-is) não é identificável.** Nenhum dos 4 ficheiros de política coincide com as localizações onde se fez picking (melhor caso: 18 % de acerto ref+tamanho).
- **Data/hora utilizável [F]:** só existe `creationDate` em `Customer_Order` (dd/mm/aaaa hh:mm). `Picking_Wave` não tem data; a data de uma onda obtém-se via encomendas (cada onda tem um único dia). É a data de criação do pedido, **não** a data de picking.

---

## 2. Inventário de ficheiros

| Ficheiro | Tamanho | Estado |
|---|---|---|
| `docs/enunciado.md` | 3,9 KB | Único documento do enunciado no repositório |
| `data/Customer_Order.csv` | 9,5 MB | Dataset |
| `data/Picking_Wave.csv` | 9,7 MB | Dataset |
| `data/Product.csv` | 4,0 KB | Dataset |
| `data/Storage_Location.csv` | 75 KB | Dataset |
| `data/Support_Points_Navigation.csv` | 1,2 KB | Dataset |
| `data/Class_Based_Storage.csv`, `Dedicated_Storage.csv`, `Hybrid_Storage.csv` | ~0,57 MB cada | Datasets |
| `data/Random_Storage.csv` | 0,45 MB | Dataset |
| `README.md`, `CLAUDE.md`, `docs/agents/*.md`, `docs/index.md`, `data/index.md`, `apps/*/src/index.md` | pequenos | Configuração do workshop; `apps/` só tem placeholders |
| `.claude/settings.json` + `hooks/block-foundry-credentials.mjs`, `skills/budget/` | pequenos | Hook PreToolUse (Bash/PowerShell) que bloqueia credenciais Foundry; skill de orçamento |
| `.claude/settings.local.json` | n/d | Existe, **não está no Git** (correto). Não foi lido. |
| `practice_class.html` | 57 KB | Guia da aula prática (não analisado em detalhe) |

**[F] O que o prompt menciona e não existe:** `Enunciado_03_Armazem_Calcado.pdf` e `Enunciado_3_Armazem_Calcado.zip` **não estão no repositório**. O conteúdo equivalente está em `docs/enunciado.md` e nos CSV já extraídos. Não há ficheiros adicionais nem em falta face à lista esperada (9 CSV, todos presentes).

**[F] Nada implementado:** não há frontend, backend, migrations, testes, `GLOSSARY.md`, `docs/adr/` nem `package.json`.

**[F] Ferramentas no ambiente:** Node v24.22.0. **Não há** `psql`/PostgreSQL, Docker nem Python. Versões de Next.js/NestJS/PostgreSQL não estão definidas (o enunciado diz que "serão comunicadas posteriormente").

---

## 3. Análise dos documentos e lacunas

- **Enunciado (`docs/enunciado.md`) [F]:** 5 indicadores mínimos, 6 requisitos funcionais, 6 técnicos, regra de Spec-driven Development. Não define: fórmulas, limites ABC, período de análise, nem o que é "setor".
- **Lacuna 1 — "enunciado geral do trabalho prático" [F]:** referido na 1.ª linha, **não existe no repositório**. Pode conter critérios de avaliação, entregáveis, prazos, formato de apresentação. Não foi reconstruído. → pergunta P-A1.
- **Lacuna 2 — "Master Building Software with AI Agents" [F]:** não existe no repositório. → pergunta P-A1.
- **Lacuna 3 — "detalhes sobre versões e ambiente" [F]:** serão comunicados depois (enunciado). O README fala em Node 24 LTS ou superior.
- **Conflito entre fontes [F]:** o prompt propõe `docs/GLOSSARY.md` e `docs/decisions/`; o `CLAUDE.md` do repositório e `docs/agents/domain.md` (configuração das skills de Matt Pocock) esperam `GLOSSARY.md` na raiz e `docs/adr/`. O prompt propõe `frontend/`, `backend/`; o repositório já tem `apps/frontend` e `apps/backend`. → decisão D-A2 (recomendo seguir o repositório).
- **Conflito README vs Git [F]:** o README diz que `data/` "fica fora do Git", mas os 9 CSV (≈21 MB) **estão tracked** (`.gitignore` tem `!data/*.csv` a reincluí-los). → decisão D-A3.
- **Skills [F]:** estão disponíveis `mattpocock-skills:grilling`, `domain-modeling`, `tdd`, `code-review`, `research`, `prototype`, entre outras, e a skill local `real-engineer-workflow`. **Não existem** com esses nomes: `grill-with-docs`, `to-spec`, `to-tickets`, `implement`, `implement-spec`, `handoff`, `improve-codebase-architecture`. A avaliação completa fica para a Etapa C, depois de consultar o README oficial.

---

## 4. Análise individual dos datasets

Convenções comuns [F]: nenhum tem campos nulos "reais" exceto onde indicado; todos têm cabeçalho; nenhum tem separador dentro de valores, exceto onde indicado.

### 4.1 `Customer_Order.csv` — linhas de encomenda
- **Formato [F]:** `;`, UTF-8 com BOM, CRLF. 122 370 linhas × 9 colunas.
- **Colunas:** `codCustomer` (texto, **padded** com espaços à direita em 100 % das linhas, ex. `C0000016            `), `orderNumber` (int), `orderToCollect` (int), `Reference` (texto), `Size (US)` (ver abaixo), `quantity (units)` (int), `creationDate` (`dd/mm/aaaa hh:mm`, sem fuso), `waveNumber` (int), `operator` (`Operator_N`).
- **Identificação do pedido [F]:** `orderNumber` identifica o pedido. 32 634 distintos, cada um com um único cliente e uma única `creationDate`. `(codCustomer, orderNumber)` tem o mesmo número de distintos.
- **`orderToCollect` [I]:** parece ser um número de linha dentro do pedido (máximo = nº de linhas em 31 080 de 32 634 pedidos; normalmente decrescente), mas **não é chave** (6 215 repetições de `(orderNumber, orderToCollect)`). Significado exato por confirmar (P-A5).
- **Datas [F]:** todas no formato esperado; há dias >12 no 1.º campo e nenhum >12 no 2.º, logo **dd/mm** (não ambíguo). Intervalo 05/01/2023 07:42 a 19/10/2023 07:18; 178 dias distintos; outubro está incompleto (termina a 19).
- **Quantidades [F]:** soma 228 195 unidades; mínimo 0, máximo 120; **33 linhas com quantidade 0** (3 pedidos; 2 pedidos com total 0). 1 unidade em 68 % das linhas.
- **`Size (US)` [F]:** 16 linhas vazias (12 pedidos, 2 referências). Dois problemas de codificação:
  - meios tamanhos sem ponto decimal (`105` = 10,5; `95` = 9,5);
  - 2 703 linhas com valores 215…305 que **não são tamanhos US** (parecem escala em cm/mondopoint, 21,5–30,5). Não há valores entre 16 e 20, por isso a separação por regra é possível, mas a interpretação é [S].
- **Duplicados [F]:** 2 559 linhas exatamente repetidas (788 grupos, 509 em grupos de 5). Concentram-se em **20 pedidos de 3 clientes** (C0000555: 2 590 linhas). **Não são erros [I]:** removê-las faz o picking exceder as encomendas em 782 chaves (onda, ref, tamanho); sem remover, o picking nunca excede (ver 5.3). Decisão: **não deduplicar**; tratar como linhas legítimas repetidas.
- **Relações [F]:** `Reference` → `Product` (208/208 presentes, 0 órfãs). `waveNumber` → `Picking_Wave` (9 707 de 9 784 ondas existem; 77 não).
- **Pedido em várias ondas [F]:** 4 024 pedidos (12,3 %) aparecem em mais de uma onda (até 100 ondas). Concentram-se nos pedidos grandes (ex.: 384 linhas/1 920 unidades repetidos pelo cliente C0000555).
- **Dimensão dos pedidos [F]:** média 6,99 unidades/pedido (mediana 2; p90 13; p99 78; máx. 2 400). Média 3,75 linhas/pedido (máx. 408). 59 % dos pedidos têm 1 linha; 45 % têm 1 unidade. Distribuição muito enviesada: a média não representa o pedido típico.
- **Chave candidata:** nenhuma chave natural de linha (não há nº de linha único). Para a BD será preciso chave substituta.

### 4.2 `Picking_Wave.csv` — linhas de picking
- **Formato [F]:** `;`, UTF-8 com BOM, CRLF. 215 192 linhas × 6 colunas: `waveNumber`, `reference`, `Size (US)`, `quantityToPick (units)`, `locations`, `operator`.
- **Granularidade [F]:** `quantityToPick` é **sempre 1** → uma linha = uma unidade picada. As 102 201 linhas "duplicadas" são picks repetidos da mesma unidade na mesma localização e **são legítimas**, não podem ser deduplicadas.
- **`locations` [F]:** padded a 13 caracteres em 100 % das linhas (`H-06-13     `). Formatos: `A-99-99` (rack, 191 633 linhas), `RC-NN` (23 459), `EX-NN` (9), `A-999` (76), `ZN-COR` (15).
- **22 localizações (23 609 picks, 11 %) não existem em `Storage_Location` [F].** Principal: **`RC-01` com 22 979 picks (10,7 % do total e a 1.ª localização mais picada)**. `RC-xx` são rótulos de `Support_Points_Navigation`, mas `RC-01`, `RC-04` e `RC-05` **não constam** desse ficheiro (só `RC-08` a `RC-17`).
- **Tamanhos [F]:** mesma questão de escala (215…305 = 13 380 linhas; no ficheiro de picking os meios tamanhos já vêm como `9.5`, ao contrário do ficheiro de encomendas).
- **Operador [F]:** 88 ondas têm mais de um operador em `Picking_Wave`; em `Customer_Order` só 1. Os operadores nas duas fontes não coincidem sempre [I].
- **Concentração [F]:** só aparecem picks em corredores H–R (E e G: 20 picks; A–D: 0). Top-10 localizações = 16 % dos picks; top-100 = 35 %. 1 221 localizações com picks de 2 292 → **1 093 localizações (48 %) nunca foram picadas**.
- **Sem data [F]:** a data de uma onda tem de vir de `Customer_Order`.

### 4.3 `Product.csv`
- **Formato [F]:** `;`, ASCII, CRLF, 208 linhas × 3 (`Reference`, `ABCCOD`, `Sector`). Sem duplicados, sem nulos.
- **`Sector` [F]:** **208/208 = `PF`**, com 6 espaços de padding (`PF      `). Único setor.
- **`ABCCOD` [F]:** A=44, B=70, C=94. Quota de unidades encomendadas por classe: A 39 %, B 29 %, C 32 %. **Não parece uma classificação ABC de Pareto por volume.** Comparada com o cálculo 80/95 sobre unidades encomendadas: 112 concordam, 96 divergem (ex.: 19 produtos `C` dados são `A` no cálculo).
- Todas as 208 referências são encomendadas pelo menos uma vez (não há produtos sem movimento neste período).
- Só a coluna `Sector` tem padding (`PF` + 6 espaços); `Reference` e `ABCCOD` vêm limpas.

### 4.4 `Storage_Location.csv`
- **Formato [F]:** `,` (**diferente dos outros**), ASCII, sem BOM, LF. 2 292 linhas: `originalLocation`, `position` (texto `"x, y, z"` redundante com `x`,`y`,`z`), `x`, `y`, `z`.
- **Chave [F]:** `originalLocation` única (2 292). Formato `L-NN-NN`, corredores A–R, z∈{1,2,3,4}.
- **Qualidade [F]:** `position` coincide com x,y,z em 100 %. **1 posição duplicada**: `K-23-30` e `K-23-40` têm ambos (102, 810, 3) — provável erro de z em `K-23-40` [I].
- É só layout (não diz o que está armazenado em cada local).

### 4.5 `Support_Points_Navigation.csv`
- **Formato [F]:** `;`, ASCII, **terminadores CR isolados** (o `wc -l` conta 1 linha). Cabeçalho `points_specified;labels` e 44 pontos `(x, y, z);LABEL`. Rótulos `LC-01…17` (17), `CC-01…17` (17), `RC-08…17` (10). Mistura `61` e `61.0`.
- **[I]** Pontos de navegação do corredor para cálculo de distâncias; a finalidade não está documentada. Só útil se se calcular distância/percurso (fora do âmbito mínimo, a decidir).

### 4.6 Ficheiros de política de armazenamento (4 cenários)
Todos têm 18 colunas numeradas `1…18`, cada célula no formato `"REF;tamanho"` (o `;` está **dentro** do valor, entre aspas, em ficheiros separados por `;`; um parser ingénuo parte as células ao meio).

| | `Class_Based` | `Dedicated` | `Hybrid` | `Random` |
|---|---|---|---|---|
| Separador / BOM / fim de linha | `;` / BOM / CRLF | `;` / BOM / CRLF | `;` / BOM / CRLF | **`,` / sem BOM / LF** |
| Coluna chave | `Location` | `Location` | `Location` | `originalLocation` |
| Coluna de classe | `ABCCOD` (A/B/C) | `XYZCOD` (X/Y/Z/C) | `XYZCOD` (idem) | **nenhuma** |
| Linhas | 2 341 | 2 340 | 2 340 | 2 292 |
| Localizações fora de `Storage_Location` | 49 | 48 | 48 | 0 |
| Refs distintas | **317** (109 ∉ Product) | 208 | 208 | 208 |
| Refs distintas por localização (média) | 16,3 | 5,2 | 14,4 | 8,8 |

- **[F]** As localizações extra (`R-01-NN`, `K-26-NN`, `H-25-NN`, …) existem nos cenários mas não no layout.
- **[F]** `Class_Based` tem 16 % de células com referências que **não existem em `Product`** (ex. `8551FLX`, `VF002`).
- **[F]** `Dedicated`: em 1 741 de 2 340 localizações as 18 células são idênticas; nas restantes diferem.
- **[I/S] Significado das 18 colunas desconhecido:** podem ser 18 posições/slots físicos por localização ou 18 períodos/instantes. Muda o modelo de dados e que KPIs de ocupação são possíveis. → P-A4.
- Os ficheiros `Dedicated` e `Hybrid` partilham a mesma coluna de classe (X/Y/Z/C), com a mesma distribuição (264/662/814/600) [F].

---

## 5. Problemas e riscos (com evidência)

### 5.1 Críticos (alteram KPIs ou arquitetura)
| # | Problema | Evidência | Impacto |
|---|---|---|---|
| R1 | Um único setor | `Product.Sector` = `PF` em 208/208 | KPI 04 = 100 % PF; KPI 05 = 0 % (0 pedidos com >1 setor, nem com nulos) |
| R2 | `ABCCOD` fornecida ≠ ABC por volume | 112/208 coincidem; quotas A/B/C = 39/29/32 % | KPI 01 tem de ser calculado e a coluna fornecida tratada à parte (possível critério alternativo) |
| R3 | Picking não reconcilia com encomendas | 227 450 un. (ondas comuns) vs 215 192 picks; faltam 12 258 un. em 4 989 chaves onda/ref/tamanho; +745 un. em 77 ondas sem picking | Não se pode assumir que "encomendado = picado"; KPIs de onda dependem da fonte escolhida |
| R4 | Política as-is desconhecida | Acerto ref+tamanho picks vs localização: Random 18 %, Hybrid 2,7 %, Class 0,6 %, Dedicated 0,04 % | Comparação entre políticas não tem linha de base real |
| R5 | `RC-01` e outras localizações fora do layout | 23 609 picks (11 %), 22 locais; `RC-01` = 22 979 | Análise de picking por localização/setor/corredor tem de decidir o que fazer com 11 % dos picks |
| R6 | Data = criação do pedido | `Picking_Wave` sem data; ondas 1 dia cada | Comparações temporais são sobre a criação de pedidos, não sobre execução de picking |

### 5.2 Importantes
| # | Problema | Evidência |
|---|---|---|
| R7 | Pedidos em várias ondas | 4 024 (12,3 %); contagem naïve de linhas por onda daria 12,5 pedidos/onda contra 4,07 com contagem distinta |
| R8 | Tamanhos com duas escalas e codificação ×10 | 2 703 linhas 215…305 nas encomendas (13 380 no picking); `105` vs `10.5` entre ficheiros; 16 vazios |
| R9 | Quantidade 0 | 33 linhas, 3 pedidos (2 sem unidades) |
| R10 | Duplicados legítimos | 2 559 linhas idênticas (20 pedidos, 3 clientes); `Picking_Wave` 102 201 |
| R11 | Pedidos extremos | máx. 2 400 un. e 408 linhas; p50=2 vs média 6,99 |
| R12 | 18 colunas de significado desconhecido | ver 4.6 |
| R13 | Cenários inconsistentes com Product/Storage_Location | `Class_Based`: 109 refs ∉ Product; 48–49 localizações ∉ layout |
| R14 | Outubro incompleto | termina a 19/10/2023 → comparar meses completos vs parcial exige cuidado |

### 5.3 Qualidade técnica (ETL)
- Separadores mistos (`;` vs `,`), BOM presente em 5 de 9 (`Customer_Order`, `Picking_Wave`, `Class_Based`, `Dedicated`, `Hybrid`), CRLF/LF/CR misturados.
- Padding de espaços em `Product.Sector`, `Customer_Order.codCustomer` e `Picking_Wave.locations`.
- Células com `;` dentro de aspas em ficheiros delimitados por `;`.
- Ficheiro de navegação só com CR.
- Datas `dd/mm/aaaa hh:mm` sem fuso; tamanhos em texto com 3 formas.
- Posição duplicada em `Storage_Location` (K-23-30 / K-23-40).
- `*.csv -text` em `.gitattributes` evita conversão de fins de linha pelo Git (bom, preserva os originais).

### 5.4 Segurança [F]
- Sem instruções embutidas nos CSV nem no enunciado (cabeçalhos e células são só dados). Não foi detetado nenhum conteúdo a tentar alterar regras.
- Sem segredos no Git; `settings.local.json` fora do Git.

---

## 6. Pré-visualização (só para orientar a Etapa B, não são resultados validados)

Medidos com o script exploratório, **sem** testes nem verificação independente. Não usar em apresentações.

- Tamanho médio de pedido: 6,99 un./pedido (linhas brutas) ou 6,60 se se removessem duplicados (não recomendado).
- Pedidos por onda (contagem distinta): 4,07 (contagem ingénua de linhas: 12,51, errado).
- ABC 80/95 sobre unidades: 51 A / 49 B / 108 C (produtos). Os 44 produtos mais encomendados somam 75,8 % das unidades; 114 produtos, 96,8 %. Empates reais nos limites (ex. 1 650 vs 1 638 unidades).
- Sectores: PF 100 %.

---

## 7. Decisões e perguntas pendentes (para a Etapa B)

Decisões sobre repositório (preciso da vossa resposta):
- **D-A1** Rever a lacuna do "enunciado geral" e do "Master Building Software with AI Agents": têm os ficheiros? Se sim, onde os colocamos? (P-A1)
- **D-A2** Estrutura/nomes: seguir o repositório (`apps/`, `GLOSSARY.md` na raiz, `docs/adr/`), que é o que as skills de Matt Pocock esperam — **recomendado** — ou o do prompt (`frontend/`, `docs/decisions/`)?
- **D-A3** Os CSV estão tracked no Git, contrariamente ao README. Manter (reproduzível mas 21 MB no histórico) ou passar a ignorar e distribuir por fora? Sem apagar histórico sem aprovação.
- **D-A6** Guardar os scripts de análise no repositório (ex.: `scripts/data-analysis/`) para reprodutibilidade? **Recomendado**; hoje estão em pasta temporária.
- **D-A7** Instalar Python/pandas para a verificação independente dos KPIs, ou verificar em Node/SQL separado do código da API? (A instalação precisa de justificação e da vossa aprovação.)

Perguntas que mudam KPIs ou modelo (detalhadas na Etapa B):
- **P-A2** Sector: único valor `PF`? Aceitam redefinir "setor" (ex. corredor/zona derivada da localização) como análise alternativa, mantendo KPI 04/05 conforme o enunciado e explicando a limitação?
- **P-A3** O que são `RC-01`/`RC-04`/`RC-05`/`EX-xx`/`ZN-COR`/`C-0NN` (localizações fora do layout)?
- **P-A4** O que significam as 18 colunas dos ficheiros de política?
- **P-A5** O que é `orderToCollect`? E a escala 215–305 de `Size (US)`?
- **P-A6** Qual a política de armazenamento atual (as-is)?
- **P-A7** Usamos `Picking_Wave` ou `Customer_Order` como fonte de verdade para unidades por onda? (As unidades diferem 5 %.)
