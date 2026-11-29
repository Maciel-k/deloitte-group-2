# Lista de verificação manual

Complementa `docs/specs/spec.md`. Substitui os testes de browser automatizados, exceto o smoke test (T11). Cada verificação usa o mesmo critério de aceitação (AC) da spec. Percorrer a lista inteira antes de congelar (domingo 22/11/2026, 13h) e depois de qualquer alteração a páginas, gráficos ou filtros.

Registo: data, quem verificou, resultado (passou ou falhou), nota. Uma falha abre um issue.

| Teste | AC | Verificação | Resultado |
|---|---|---|---|
| **T03** tooltip ABC | AC3 | Na curva ABC, passar o cursor sobre uma referência mostra: referência, unidades, % acumulada, classe calculada e `ABCCOD`. | |
| **T10** estado vazio | AC12 | Com um filtro sem resultados (por exemplo um intervalo de datas sem pedidos), cada gráfico mostra "sem dados para este filtro". Não há gráfico vazio sem texto nem mensagem de erro. | |
| **T14** drill-down | AC14 | Na série temporal, de mês para semana e de semana para dia. Os filtros globais mantêm-se em cada nível. Há uma forma clara de voltar ao nível anterior. Janeiro e outubro aparecem como parciais. | |
| **T16** drill-through | AC16 | Na página principal, selecionar um corredor ou uma referência leva à subpágina Localizações já filtrada por essa seleção; a referência **abre o separador Referências**, com o chip "Seleção: …" (✕) e "Voltar à Principal". O painel de detalhe dentro de Localizações mostra referências e ondas, **sem pedidos**, e não existe página de detalhe separada. Os filtros globais mantêm-se e voltar devolve à página principal. O balde fora do layout está sempre visível. | |
| **T19** estrutura das páginas | AC19, AC20 | Existem a principal e as 3 subpáginas, com título em forma de pergunta de negócio em cada gráfico e a PN indicada. Em 5 segundos percebe-se a pergunta, a conclusão e a evidência. A principal tem no máximo 5 KPI em destaque, a faixa compacta do KPI 4 e 5 com o aviso de setor único, e não escolhe uma hipótese. | |
| **T33** resolução | AC34 | Em 1920×1080, os elementos essenciais de cada página cabem sem scroll vertical. Em portátil e em resolução menor, a hierarquia, a legibilidade e as funções dos gráficos e dos filtros mantêm-se. | |
| **T34** contraste e cor | AC35 | Contraste WCAG AA (verificar com uma ferramenta, não a olho). As classes ABC distinguem-se pelo rótulo A, B ou C e não só pela cor. Há uma só cor de destaque. | |
| **T35** estados e lente de hipótese | AC35 | Nas 4 páginas, nos dois temas: KPI, colunas, linhas de tabela, botões e navegação mostram hover, clique, seleção e foco de teclado (contorno laranja) como em `docs/design.md` §13; as colunas dão tooltip no hover e no foco. Na Principal, passar o rato numa faixa atenua as outras duas (lente de hipótese). Com `prefers-reduced-motion`, sem translações nem escalas. | |
| **T36** tema Escuro/Claro | AC35 | O seletor Escuro/Claro no rodapé da navegação troca o tema em todas as páginas e a escolha mantém-se ao recarregar. Nos dois temas, o texto, as barras, a chaveta e os contornos laranja passam o contraste AA (ferramenta, não a olho), e as capturas em `docs/design/screens/` coincidem com os mockups. | |
| **T37** separadores | AC13, AC34 | Em Localizações (Corredores e níveis, Referências) e em Tendência e qualidade (Tendência, Qualidade dos dados), trocar de separador mantém os filtros, o corredor ou a referência selecionados e o nível do drill-down; o separador ativo está marcado e o URL leva `tab`. Cada separador, nos dois temas, cabe em 1920×1080 sem scroll vertical. | |
