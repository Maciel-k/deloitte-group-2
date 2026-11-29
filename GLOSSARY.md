# Glossário

Termos do domínio, em português europeu. Usar sempre estes nomes (código, tickets, interface). Contexto: armazém de calçado, dados 05/01/2023 a 19/10/2023.

| Termo | Definição | Evitar |
|---|---|---|
| **Pedido** | Encomenda de um cliente, identificada por `orderNumber`. Tem um cliente e uma data de criação. | "ordem", "order" |
| **Linha de encomenda** | Uma linha de `Customer_Order`: referência, tamanho, quantidade. Não há chave natural; as linhas repetidas são legítimas e não se deduplicam. | |
| **Onda** | Conjunto de pedidos preparados em conjunto (`waveNumber`). Tem um só dia. Um pedido pode estar em mais de uma onda. | "wave" |
| **Pick** | Uma linha de `Picking_Wave`. Vale sempre uma unidade (`quantityToPick` = 1). | "picagem" |
| **Referência** | Código de produto (`Reference`). Os produtos são as 208 referências de `Product`. | "SKU" |
| **Tamanho** | `Size (US)` normalizado (ver ADR 0006). Os valores 215–305 têm a marca "escala não-US" e não se convertem. | |
| **Localização** | Posição do armazém (`originalLocation`), com `x`, `y`, `z`. | |
| **Corredor** | Letra da localização (A–R). É um proxy de zona, **não** é setor. | "setor" |
| **Nível** | Coordenada `z` da localização (1–4). | |
| **Fora do layout** | Localização de picking que não existe em `Storage_Location` (por exemplo `RC-01`). Tratada à parte e nunca fundida com os corredores. | |
| **Setor** | Coluna `Sector` de `Product`. Só existe um valor, `PF`. | "corredor", "zona" |
| **Classe ABC calculada** | Classe A/B/C por unidades encomendadas por referência, fixa para o período completo (ADR 0003). | |
| **`ABCCOD`** | Classe A/B/C fornecida em `Product`. Só serve de comparação: coincide com a calculada em 112 de 208 referências. | "classe ABC" sem qualificar |
| **Data de criação do pedido** | `creationDate`. É a única data. Não é a data de picking. | "data da onda", "data de picking" |
| **Dia com atividade** | Dia com pelo menos um pedido criado. 178 dias nos dados. | |
| **Período parcial** | Mês incompleto nos dados: janeiro (começa a 05/01) e outubro (termina a 19/10). | |
| **Rejeitada** | Linha que o ETL não consegue converter. Vai para a tabela de rejeitados com a linha original e o motivo (ADR 0006). | |
| **Carregada com aviso** | Linha carregada e marcada (quantidade 0, tamanho vazio, fora do layout, referência fora de `Product`). | |
