# 0009 — PostgreSQL só com Docker Compose

- **Estado:** aceite
- **Data:** 2026-11-18

## Contexto
A máquina de desenvolvimento tinha Node v24.22.0 e npm 12.2.2, sem PostgreSQL nem Docker. Os detalhes de versões "serão comunicados posteriormente" (enunciado).

## Decisão
- A base de dados corre só em Docker Compose. O Docker Desktop é instalado nesta máquina pelo Rafael, para o testarmos aqui.
- As versões de Next.js, NestJS, PostgreSQL e das imagens confirmam-se no ambiente (`npm`, `docker`), nunca de memória, e fixam-se com lockfile ou tag.
- Credenciais e configurações em variáveis de ambiente, nunca no código. Existe um `.env.example` sem segredos.
- O README só documenta o Compose depois de o testarmos.

## Consequências
- Sem alternativa portátil. Se o Docker não correr numa máquina de avaliação, o grupo reabre este ADR.
- Se o professor comunicar outras versões, atualizam-se.
