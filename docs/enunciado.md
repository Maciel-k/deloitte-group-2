# Trabalho prático 3: Prioridades de operação num armazém de calçado

**ANDEC / PROPL 2026/2027**
**Dataset:** BDs 2025-2026/3-Warehouse of a Footwear Manufacturing

> Este enunciado complementa o enunciado geral do trabalho prático.

## Contexto

Um fabricante de calçado prepara no seu armazém as encomendas dos clientes. A equipa de operações sente que a preparação se tornou mais exigente: há quem defenda uma reorganização das localizações e há quem prefira mudar a forma como as ondas de picking são constituídas. O diretor de operações quer decidir com base em evidência e não em opiniões.

A empresa ponderou adquirir licenças de Power BI, mas o CTO informou que não há orçamento disponível este ano. O dashboard terá de ser uma aplicação web desenvolvida internamente, com a stack que a equipa de engenharia já utiliza.

## Desafio

Desenvolvam uma aplicação web com um dashboard interativo que permita compreender a operação do armazém e fundamentar uma proposta de melhoria ou um teste operacional.

Definam o utilizador principal e pelo menos três perguntas de negócio que apoiem decisões concretas. Escolham indicadores adicionais aos mínimos e justifiquem a sua utilidade. O grupo decide o foco da análise, os critérios de prioridade e a organização visual do dashboard.

## Indicadores mínimos

- **Classificação ABC de produtos** por volume encomendado, em classes A, B e C.
- **Tamanho médio da encomenda:** unidades por pedido.
- **Pedidos médios por onda:** número de pedidos por wave.
- **Participação por setor:** percentagem de unidades por Sector.
- **Pedidos multissetor:** percentagem de pedidos com referências de setores distintos.

Justifiquem os critérios de cálculo, a classificação ABC e o tratamento dos dados. Se algum indicador não permitir distinguir situações relevantes, expliquem essa limitação. Não apresentem estimativas de desempenho como medições reais.

## Stack tecnológica

A aplicação deve utilizar a stack adotada pela equipa de engenharia:

- **Frontend:** Next.js.
- **Backend:** NestJS.
- **Base de dados:** PostgreSQL.

Os detalhes sobre versões e ambiente de execução serão comunicados posteriormente. Bibliotecas de visualização, componentes de interface, ORM e organização do código ficam à escolha do grupo.

## Requisitos funcionais mínimos

- Página principal e até três subpáginas, com navegação entre elas.
- Indicadores mínimos e indicadores adicionais escolhidos pelo grupo.
- Filtros dinâmicos por produto, período e outras variáveis relevantes, aplicados de forma consistente aos elementos da página.
- Comparação de indicadores ao longo do tempo.
- Pelo menos um exemplo de tooltip, drill-down e drill-through.

O layout, as visualizações e a narrativa entre páginas ficam à escolha do grupo.

## Requisitos técnicos mínimos

- Carregamento dos CSV para PostgreSQL através de um processo ETL reprodutível, sem alterar manualmente os ficheiros originais.
- Acesso do frontend aos dados exclusivamente através da API do backend.
- Indicadores e filtros calculados no servidor, no backend ou na base de dados.
- Testes automatizados para os indicadores mínimos.
- Credenciais e configurações em variáveis de ambiente, nunca no código.
- Repositório Git com instruções para executar a aplicação localmente.

## Desenvolvimento com agentes de IA

Utilizem Agentic Development e sigam a prática de Spec-driven Development, ambos abordados na aula teórica. Escrevam as especificações antes da implementação, mantenham-nas no repositório e usem-nas para orientar as tarefas dos agentes. Na aula prática, o Spec-driven Development será aplicado com o workflow de Matt Pocock. Validem os cálculos e as interações de forma independente. A escolha das ferramentas de IA é livre; a responsabilidade pelas decisões e pelos resultados é do grupo.
