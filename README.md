# Dashboard de prioridades de operação: armazém de calçado

Dashboard web para o Diretor de Operações de um fabricante de calçado decidir, com evidência, entre **reorganizar as localizações** do armazém e **mudar a constituição das ondas de picking**. Mostra a evidência das duas hipóteses lado a lado, com filtros por período, produto e classe ABC, e não escolhe por ele.

Trabalho prático 3 de ANDEC/PROPL (ISEP), apresentado à Deloitte. Stack: **Next.js** (frontend), **NestJS** (API), **PostgreSQL** em Docker e um **ETL** em Node que carrega os 9 CSV do armazém.

![Página principal do dashboard](docs/design/screens/principal-dark.png)

## Executar localmente

São precisos três programas. Os comandos são para PowerShell (Windows) e correm todos a partir da **raiz do repositório**; onde o comando muda em macOS/Linux, está indicado.

| Programa | Versão | Para quê |
| --- | --- | --- |
| [Git](https://git-scm.com/downloads) | recente | Obter o código |
| [Node.js](https://nodejs.org/) (inclui o npm) | 24 LTS ou mais recente | ETL, API e frontend |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | recente | Base de dados PostgreSQL (ADR 0009) |

Confirme que cada um mostra uma versão: `git --version`, `node --version` e `docker --version`. Se acabou de instalar o Docker, abra uma janela nova do terminal.

### 1. Obter o código

```powershell
git clone https://github.com/ElidioCorreia/Delloitte-s-Project-Group-2.git
cd Delloitte-s-Project-Group-2
```

### 2. Criar o `.env`

```powershell
Copy-Item .env.example .env      # macOS/Linux: cp .env.example .env
```

Os valores do exemplo funcionam tal como estão. O `.env` não vai para o Git. Se quiser outra password, mude `POSTGRES_PASSWORD` **antes** do passo 3.

### 3. Arrancar a base de dados e carregar os dados

Abra o **Docker Desktop** e espere por "Engine running". Depois:

```powershell
npm --prefix apps/etl install
npm --prefix apps/etl run etl
```

O `run etl` arranca o PostgreSQL (`docker compose up -d --wait`) e carrega os 9 CSV de `data/`. Pode repetir-se sem duplicar dados, e os CSV nunca são alterados.

### 4. Terminal 1: a API (porta 3001)

```powershell
npm --prefix apps/backend install
npm --prefix apps/backend start
```

Espere por `Nest application successfully started`. **Este terminal fica ocupado a servir a API: deixe-o aberto.**

### 5. Terminal 2: o frontend (porta 3000)

Abra um **segundo terminal**, também na raiz do repositório:

```powershell
npm --prefix apps/frontend install
npm --prefix apps/frontend run dev
```

Espere por `✓ Ready`.

### 6. Abrir o dashboard

Abra **http://localhost:3000**. Se a página principal mostrar "4,07" em "Pedidos por onda", os dados, a API e o frontend estão a funcionar.

As páginas são a Principal (`/`), Ondas (`/ondas`), Localizações (`/localizacoes`) e Tendência e qualidade (`/tendencia`). Os filtros ficam no URL e mantêm-se ao mudar de página. O tema Escuro/Claro troca-se no fundo da navegação.

### Parar e voltar a abrir

- **Parar:** `Ctrl+C` nos dois terminais e `docker compose stop`. Os dados ficam guardados.
- **Voltar a abrir:**
  1. Docker Desktop aberto.
  2. `docker compose up -d --wait`
  3. Terminal 1: `npm --prefix apps/backend start`
  4. Terminal 2: `npm --prefix apps/frontend run dev`

  Não é preciso voltar a correr o ETL.
- **Depois de `git pull` ou de mudar de branch:** volte a correr os `install` se algum `package.json` mudou, e **reinicie sempre a API** (o `start` só compila o código ao arrancar).

### Problemas comuns

| Sintoma | Solução |
| --- | --- |
| `docker` não é reconhecido | Abra uma janela nova do terminal. No Windows, também pode correr `$env:Path += ";C:\Program Files\Docker\Docker\resources\bin"` |
| O ETL ou a API não ligam à base ("connection refused") | Abra o Docker Desktop, espere por "Engine running" e repita |
| `500 Internal Server Error` em `dockerDesktopLinuxEngine` | O motor do Docker ainda não arrancou: espere por "Engine running" ou reinicie o Docker Desktop (botão direito na baleia da bandeja → Restart) e repita |
| "password authentication failed" | A password do `.env` mudou depois de a base existir: `docker compose down -v` (apaga só a base local) e repita o passo 3 |
| "port is already allocated" na 5432 | Já existe outro PostgreSQL no computador: pare-o, ou mude `POSTGRES_PORT` no `.env` (por exemplo, `5433`) |
| `EADDRINUSE` na porta 3000 ou 3001 | Já há um frontend ou uma API a correr: feche esse terminal |
| Gráficos com "Não foi possível obter os dados" | A API está desligada ou desatualizada: reinicie-a (passo 4) |
| "npm.ps1 não pode ser carregado" (Windows) | `Set-ExecutionPolicy -Scope Process Bypass -Force` nessa janela |

## Configuração (variáveis de ambiente)

A configuração e os segredos ficam em `.env` na raiz (passo 2). O ETL, a API, os testes e o Docker Compose leem este ficheiro; o frontend não, porque só fala com a API e não tem acesso à base de dados nem às credenciais dela.

| Variável | Usada por | Por omissão | Notas |
| --- | --- | --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Compose, ETL, API, testes | (obrigatórias) | Credenciais da base de dados. Nunca no código. |
| `POSTGRES_PORT` | Compose (porta em `127.0.0.1`), ETL, API, testes | `5432` | |
| `POSTGRES_HOST` | ETL, API, testes | `localhost` | |
| `DATA_DIR` | ETL | `data` | Pasta com os 9 CSV, relativa à raiz. |
| `DB_SCHEMA` | API | `public` | Esquema com as tabelas limpas. |
| `API_PORT` | API | `3001` | |
| `FRONTEND_ORIGIN` | API (CORS) | `http://localhost:3000` | Única origem permitida. |
| `API_URL` | Frontend (servidor Next) | `http://localhost:3001` | Para a mudar, defina-a no ambiente ou em `apps/frontend/.env.local` (não vai para o Git). |

A API serve o contrato OpenAPI em `/openapi.json` e `/docs`. Para regenerar `docs/openapi.json` a partir do código: `npm --prefix apps/backend run openapi`.

## Testes

Com a base a correr (passo 3), a partir da raiz:

| Comando | O que verifica |
| --- | --- |
| `npm --prefix apps/etl test` | ETL sobre PostgreSQL real: contagens, rejeitados, registo de importação, CSV inalterados |
| `npm --prefix apps/backend test` | API sobre PostgreSQL real com o conjunto manual: os 5 KPI mínimos e os restantes visuais |
| `npm --prefix apps/frontend run typecheck` | Tipos do frontend |
| `npm --prefix apps/frontend run test:e2e` | Smoke test no browser: navegação, filtros no URL e separadores. Arranca o seu próprio frontend na porta 3100; feche antes o `run dev`. Da primeira vez, corra antes `npm --prefix apps/frontend exec -- playwright install chromium` |

As verificações de interface que não são automáticas (tooltip, drill-down, drill-through, resolução, contraste) estão em `docs/specs/verificacao-manual.md`.

## Verificação independente em pandas (ADR 0008)

Os 5 KPI mínimos são recalculados em pandas a partir dos CSV originais e comparados com a API, filtro a filtro. Precisa de Python 3 e da API a correr (passo 4). Só é usado para esta verificação; a aplicação não usa Python.

Uma vez, na raiz:

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install pandas
```

Depois, com a API a correr:

```powershell
.venv\Scripts\python.exe -I scripts\data-analysis\verify_kpis.py data docs\data-analysis\verificacao-pandas.md --api http://localhost:3001
```

O comando só lê os CSV e escreve o relatório em `docs/data-analysis/verificacao-pandas.md`, por cima do relatório versionado. Os inteiros têm de dar diferença nula e os rácios diferença ≤ 1e-9. O script não partilha código com a API.

## Documentação do projeto

- `docs/specs/spec.md`: a especificação (histórias, critérios de aceitação AC e testes T).
- `docs/adr/`: as decisões de arquitetura (ADR 0001 a 0011).
- `docs/design.md`: as regras de design do dashboard (tema, cores, arquitetura da informação); mockups em `docs/design/mockups/` e capturas em `docs/design/screens/`.
- `GLOSSARY.md`: os termos do domínio, usados no código, nos tickets e na interface.
- `docs/specs/verificacao-manual.md`: a lista de verificação manual.

## Estrutura do repositório

- `apps/frontend`: frontend (Next.js).
- `apps/backend`: API (NestJS) e geração do contrato OpenAPI.
- `apps/etl`: ETL (Node.js) que carrega os 9 CSV para o PostgreSQL.
- `scripts/data-analysis`: verificação independente em pandas (ADR 0008).
- `docs`: especificação, ADR, design, listas de verificação, relatório da verificação em pandas e `openapi.json`.
- `data`: os 9 CSV originais, versionados no Git; o ETL só os lê.
- `GLOSSARY.md`: vocabulário do domínio.
- `CLAUDE.md`: instruções que o Claude Code lê automaticamente.

## Desenvolvimento com Claude Code (opcional)

O projeto foi desenvolvido com o Claude Code, seguindo um workflow spec-driven, a partir do guia `practice_class.html` do workshop ISEP x Deloitte. Nada disto é preciso para correr o dashboard.

1. Instale o [Claude Code CLI](https://code.claude.com/docs/en/setup) e o plugin de skills do Matt Pocock:

    ```bash
    claude plugin install mattpocock-skills@claude-plugins-official
    ```

2. Ligue o Claude Code à API do workshop: em `.claude/settings.local.json`, ponha `ANTHROPIC_FOUNDRY_BASE_URL` e `ANTHROPIC_FOUNDRY_API_KEY` dentro de `env`, com o URL e a chave fornecidos pela Deloitte. Se o ficheiro não existir, use esta estrutura:

    ```json
    {
      "env": {
        "ANTHROPIC_FOUNDRY_BASE_URL": "",
        "ANTHROPIC_FOUNDRY_API_KEY": "",
        "ANTHROPIC_MODEL": "claude-sonnet-5-5",
        "ANTHROPIC_DEFAULT_SONNET_MODEL": "claude-sonnet-5-5",
        "ANTHROPIC_DEFAULT_HAIKU_MODEL": "claude-haiku-5-5",
        "DISABLE_NON_ESSENTIAL_MODEL_CALLS": "1",
        "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
        "CLAUDE_CODE_USE_FOUNDRY": "1"
      }
    }
    ```

3. Na raiz, corra `claude`, confirme a ligação com `/status` e corra `/setup-matt-pocock-skills` uma vez.

> **O URL e a chave ficam só em `.claude/settings.local.json`**, que está excluído do Git. Nunca os ponha em `.claude/settings.json`. O hook em `.claude/settings.json` bloqueia commits feitos pelo Claude Code com valores reais destas variáveis, mas não protege commits feitos fora dele. Não partilhe a chave; uma fuga reporta-se de imediato aos facilitadores da Deloitte.
