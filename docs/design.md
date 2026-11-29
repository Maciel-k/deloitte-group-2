# Design do dashboard (v3.1)

Decisão do grupo. Racional e estado em `docs/adr/0001-design-do-dashboard.md` (v2) e `docs/adr/0011-tema-escuro-e-sistema-visual.md` (v3, substitui o tema claro). Em caso de conflito, este ficheiro é a regra e os ADR são o registo da decisão.

**Referência visual:** `docs/design/mockups/v2/*.html` e `.png` para a **arquitetura da informação (v3.1, prevalece)**; `docs/design/mockups/*.html` para tokens, componentes e estados (v3). Abrir no browser: hover e clique funcionam. Os mockups usam valores reais do dataset completo, sem filtros, calculados em pandas; na aplicação **todos os valores vêm da API**. Onde um mockup mostra um gráfico ou um valor que a API ainda não devolve, mantém-se o que a API dá, com o estilo novo: o redesign não cria endpoints.

## 1. Público e leitura
- Utilizador principal: Diretor de Operações. O dashboard é apresentado à Deloitte (5 minutos, em projetor).
- Em 5 segundos, cada página deixa claro: **a pergunta de negócio** a que responde, **a principal conclusão** e **o indicador ou evidência** que a sustenta. Isto define a hierarquia; não limita a quantidade de informação.

## 2. Narrativa
- A página principal mostra as principais evidências para avaliar cada hipótese (**reorganizar localizações** / **mudar a constituição das ondas**), sem escolher por nós.
- A principal organiza-se em três faixas: **Mudar a constituição das ondas** (esquerda), **Serve as duas hipóteses** (centro) e **Reorganizar as localizações** (direita). Cada faixa tem os seus KPI em cima e o gráfico de evidência em baixo.
- As subpáginas aprofundam cada hipótese e cada evidência.
- A conclusão é do grupo, não do dashboard.

## 3. Visual
- **Tema escuro por omissão** (cinzentos frios quase pretos) e **variante clara pronta**, trocada pelo atributo `data-theme="light"` no `<html>` e por um seletor Escuro/Claro no rodapé da navegação. A variante clara existe para o caso de o projetor lavar o escuro; decide-se no ensaio de domingo (E7).
- Uma só família tipográfica: **Geist** (pacote npm `geist`, servido localmente, sem depender de rede no dia da apresentação). Números com algarismos tabulares (`font-feature-settings: "tnum"`).
- Escala fixa: valor de KPI 36/600; pergunta da página 24/600; pergunta do gráfico 15/600; texto 14/400; frase de interpretação 13/400; rótulos, regras e limitações 12/400.
- Navegação lateral fixa (232 px) com as 4 páginas, a PN de cada uma e, no rodapé, o período dos dados, as linhas carregadas e a verificação em pandas.
- Cantos 10 px nos painéis e 7 px nos controlos. Linhas de 1 px.
- **Proibido:** gradientes, brilho/neon, sombras pesadas (só a sombra suave do hover), 3D, ícones decorativos (ícones só na navegação e em controlos, traço de 1,75), etiquetas pequenas por cima de títulos, bordas coloridas laterais com mais de 1 px, emoji, qualquer elemento sem função analítica.
- Pie charts evitados: só quando a comparação de proporções for simples e mais clara do que as alternativas, e nunca com mais de 3 fatias.

## 4. Cor
Tokens em CSS variables (`apps/frontend/src/app/globals.css`); nunca hexadecimais soltos nos componentes. Contraste medido sobre `--surface`.

| Token | Escuro | Claro | Uso |
|---|---|---|---|
| `--bg` | `#0D0F12` | `#F6F7F9` | Fundo da página |
| `--surface` | `#15181D` | `#FFFFFF` | Painéis, KPI, navegação |
| `--surface-2` | `#1C2026` | `#F0F2F5` | Hover, inputs |
| `--surface-3` | `#242A31` | `#E6E9EE` | Clique, tooltip |
| `--line` / `--line-strong` | `#262B33` / `#363C46` | `#E3E6EB` / `#CDD2D9` | Linhas e contornos |
| `--text` | `#ECEEF2` (15,3:1) | `#14171C` | Texto principal e valores |
| `--text-2` | `#AEB5BF` (8,6:1) | `#4A525E` | Texto secundário, frases |
| `--text-3` | `#8A929E` (5,7:1) | `#636B77` | Rótulos, regras, limitações |
| `--accent` | `#FF8A3D` (7,6:1) | `#C2410C` | **A única cor de destaque** |
| `--accent-soft` / `--accent-line` | laranja a 14 % / 50 % | laranja a 10 % / 45 % | Fundo e contorno de seleção |
| `--bar` / `--bar-hover` | `#5F6773` / `#7C8592` | `#7A828E` / `#5C6470` | Barras neutras |
| `--abc-a` / `--abc-b` / `--abc-c` | `#C9D1FF` / `#8E9BF0` / `#6573CF` | `#26318A` / `#4D5BC2` / `#7884D6` | Classes ABC |

- Predominam os cinzentos. O **laranja** marca só: informação prioritária (a barra ou o valor que a frase de interpretação destaca), seleções, o botão principal e o foco de teclado.
- **Classes ABC**: três tons de anil (uma só cor, diferente do destaque), validados como rampa ordinal (monótona, passos visíveis, extremo claro ≥ 3:1). **Sem conotação de bom/mau**: nada de vermelho/verde. A classe representa concentração de volume, não desempenho. A é o tom mais proeminente (o mais claro no escuro, o mais escuro no claro).
- Variações (▲▼) em texto neutro, sem verde/vermelho: subir não é bom nem mau.
- Meses parciais: barra tracejada (padrão diagonal), não outra cor.
- Cores consistentes em todas as páginas; nenhuma cor só para decorar.
- Nunca depender só da cor: rótulo A/B/C nas etiquetas, legendas, valores escritos.
- Contraste WCAG AA nos dois temas.

## 5. Títulos e interpretação
- Título de cada gráfico = a pergunta de negócio a que responde, com a PN num badge e um botão ⓘ ao lado.
- **Logo abaixo do título**, a resposta: a frase de interpretação **gerada a partir dos dados efetivamente calculados**, atualizada com os filtros, com o número-chave a negrito (no máximo 2 linhas; texto completo no `title`). Nunca texto fixo. Não há frase repetida no fundo do painel.
- A regra em uso, o contexto e as limitações ficam no **ⓘ** (popover no hover e no foco de teclado), junto do título.
- Sem evidência clara, a frase é neutra.

## 6. KPIs
- Página principal: no máximo 5 KPIs em destaque, distribuídos pelas três faixas (2 + 1 + 2). Os KPI 4 e 5 (setor) e o KPI 2 (unidades por pedido, com mediana e p90) ficam numa faixa compacta no fundo, com o aviso de setor único.
- Cada KPI mostra: rótulo curto + ⓘ, valor com unidade e comparação (seta ▲▼, variação a negrito, "set 3,75 vs ago 4,34"; ou "Sem comparação para este indicador"). No máximo uma linha de contexto visível; o resto vai para o ⓘ.
- O destaque vai para os indicadores que distinguem as duas hipóteses.

## 7. Comparações temporais
- Só entre períodos de duração equivalente, ou normalizadas por dia com atividade.
- Períodos incompletos sempre identificados: janeiro começa a 05/01 e outubro termina a 19/10.
- A data é a data de criação do pedido, não a do picking.

## 8. Filtros
- Uma barra no topo, igual em todas as páginas, guardada no URL: período, produto (pesquisa), classe ABC (controlo segmentado Todas/A/B/C com a amostra de cor), botão principal "Aplicar filtros", "Limpar" e o botão "A que gráficos se aplica cada filtro?".
- Com filtro de produto:
  - indicadores ao nível do **produto** consideram só as **linhas** do produto;
  - indicadores ao nível do **pedido** consideram os **pedidos que contêm** o produto e, quando medem o pedido completo, **todas as linhas** desses pedidos.
- A classificação ABC é fixa para o período completo e nunca é recalculada pelos filtros.
- Os rótulos indicam a regra em uso (por exemplo "unidades de A" vs "unidades dos pedidos que contêm A").
- O filtro de corredor só se aplica a visuais baseados em localização, e a UI indica a que visuais cada filtro se aplica.

## 9. Interações
| Gráfico | Interação |
|---|---|
| Evolução temporal | Drill-down mês → semana → dia, com o nível em "migalhas" (Mês › Semana › Dia) no cabeçalho |
| ABC | Tooltip: referência, unidades, % acumulada, classe calculada e `ABCCOD`, com aviso quando divergem |
| Página principal (corredor ou referência) | Seleção e drill-through para a subpágina Localizações, já filtrada por essa seleção |
| Detalhe de localização | Painel dentro de Localizações (não há página separada), com contorno laranja, produtos e ondas associados, respeitando as relações validadas entre tabelas |

- Drill-down só onde existe hierarquia de dados válida.
- Todas as interações preservam os filtros globais e permitem regressar ao contexto anterior ("Voltar à Principal" e chip "Seleção: …" com ✕ em Localizações).
- Tooltips com informação contextual adequada a cada gráfico. Percentagens só quando têm significado analítico.

## 10. Limitações
- As que podem alterar a interpretação de um indicador aparecem **junto desse indicador**, no ⓘ ao lado do título. Exceções **sempre visíveis** em texto: setor único (KPI 4 e 5) e picks fora do layout (Localizações).
- As limitações gerais ficam na página de qualidade dos dados, sem retirar visibilidade aos avisos mais importantes.

## 11. Resolução
- Referência 1920×1080, com os elementos essenciais de cada página visíveis **sem scroll vertical**.
- A interface adapta-se a resoluções inferiores, preservando hierarquia, legibilidade e funcionalidade dos gráficos e filtros (a navegação passa para cima e as faixas empilham abaixo de ~1280 px).
- Testar em portátil e em projetor, nos dois temas.

## 12. Dados e estados vazios
- Não inventar, estimar nem substituir dados reais por valores ilustrativos na versão final.
- Estados vazios explícitos: "sem dados para este filtro". Erros: "Não foi possível obter os dados." Carregamento: esqueleto do painel, nunca um spinner a meio do conteúdo.

## 13. Estados e movimento
| Elemento | Repouso | Hover | Clique | Seleção | Foco |
|---|---|---|---|---|---|
| KPI | `--surface`, linha `--line` | `--surface-2`, linha forte, sobe 2 px, sombra suave, seta laranja aparece | afunda (escala 0,995), `--surface-3` | contorno `--accent-line` | contorno laranja 2 px |
| Barra | `--bar` | `--bar-hover` + tooltip | drill-down / drill-through | `--accent` | contorno laranja |
| Linha de tabela | transparente | `--surface-2`, seta laranja desliza | drill-through | `--accent-soft`, barra laranja | contorno laranja |
| Botão principal | `--accent` | `--accent-strong` | desce 1 px | — | contorno laranja |
| Navegação | `--text-2` | `--surface-2` | `--surface-3` | `--surface-2`, ícone laranja | contorno laranja |

- **Lente de hipótese (assinatura da Principal):** passar o rato numa faixa atenua as outras duas (opacidade 0,42, saturação 0,5). Serve para o apresentador apontar uma hipótese de cada vez. CSS puro: `.lanes:has(.lane:hover) .lane:not(:hover)`.
- Transições de 150–220 ms com `cubic-bezier(.16,1,.3,1)`; só para estado, nunca decoração; sem animações de entrada da página.
- `prefers-reduced-motion: reduce`: sem translações nem escalas, só cor.
- Superfícies do browser também seguem a paleta: `::selection`, `accent-color`, `caret-color`, `:focus-visible`.

## 14. Arquitetura da informação (v3.1)
Mockups: `docs/design/mockups/v2/`. Objetivo: menos texto, informação separada, sempre claro onde ir a seguir.

1. **Mesma anatomia em todas as páginas:** pergunta da página (H1) + resposta numa linha → faixa de números-chave → secções de gráficos.
2. **Gráfico = pergunta + resposta + gráfico.** Regra, contexto e limitações no ⓘ (ver §5 e §10).
3. **Números-chave numa só faixa** (`.keyrow`): um painel com células separadas por filetes, não cartões soltos.
4. **Principal = painel de decisão com duas "portas":**
   - dois cartões grandes lado a lado, **Mudar a constituição das ondas** (PN1) e **Reorganizar as localizações** (PN2), cada um com 2 números, 1 gráfico de evidência e um botão laranja "Analisar ondas →" / "Analisar localizações →";
   - por baixo, a faixa **Serve as duas hipóteses** (% de ondas com mais de um corredor + mini distribuição por n.º de corredores + "Ver por corredor →");
   - no fim, **Perfil da operação** (indicadores mínimos): ABC (curva compacta com o tooltip do AC3 + barra A/B/C), unidades por pedido (mediana, média, p90) e setor/multissetor com o aviso sempre visível.
   - "Lente de hipótese": passar o rato num cartão atenua o outro.
5. **Separadores nas páginas densas** (parâmetro `tab` no URL, que preserva os filtros):
   - Localizações: **Corredores e níveis** | **Referências** (dispersão, ABC, painel de detalhe);
   - Tendência e qualidade: **Tendência** | **Qualidade dos dados** (reconciliação, limitações gerais).
   Cada separador cabe em 1920×1080 sem scroll.
6. **Navegação lateral com a pergunta de cada página** por baixo do nome (12 px, `--text-3`).
7. **Barra de filtros compacta:** uma linha, sem rótulos visíveis por cima dos campos (ficam em `aria-label`), botão "Aplicar", "Limpar" e, à direita, "Os filtros aplicam-se a todas as páginas · a que gráficos se aplicam?".
