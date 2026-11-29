# 0010 — Segurança básica sem autenticação

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
O dashboard corre localmente e o enunciado não pede autenticação. Mesmo assim, a API recebe parâmetros do utilizador e fala com a base de dados.

## Decisão
Sem autenticação nem perfis, mas:
- **Validação de inputs** no backend: parâmetros tipados, listas permitidas e limites. Nenhum valor chega ao SQL por concatenação (consultas parametrizadas).
- **CORS restrito** à origem do frontend, lida de uma variável de ambiente.
- **Erros sem detalhes internos:** respostas genéricas, sem stack, SQL, nomes de tabelas nem caminhos. O detalhe fica só no registo do servidor.
- Segredos em variáveis de ambiente, nunca no código nem no Git.

## Consequências
- Autenticação, perfis e deploy fora do Compose ficam fora do âmbito da v1. Se o "enunciado geral" os exigir, reabre-se.
- Testes cobrem input inválido, origem não permitida e erro interno sem fuga de detalhe.
