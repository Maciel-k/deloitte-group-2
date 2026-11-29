# Project context
The assignment brief is in `docs/enunciado.md`. Read it before planning or implementing anything.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `ElidioCorreia/Delloitte-s-Project-Group-2` (via `gh`). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Design

Regras de design do dashboard em `docs/design.md` (decisão em `docs/adr/0001-design-do-dashboard.md`). Ler antes de criar ou alterar qualquer página, gráfico ou cor.

- Edit files only with the Edit/Write tools, never with sed, awk or scripts.
- Tests: Docker Desktop must be running; start the DB with `docker compose up -d --wait`, then run `npm --prefix apps/etl test` from the repo root. Avoid `cd` in shell commands.
- When a ticket's tests pass, commit as "feat: <ticket title> (#N)", blank line, "Closes #N". Never push.
