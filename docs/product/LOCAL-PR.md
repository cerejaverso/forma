# Local PR workflow (sem remote)

Repo é **local-only**. Em vez de `gh pr create`, cada feature:

1. Branch a partir de `main`: `feat/<n>-<slug>`
2. Agente implementa e commit na branch
3. Orquestrador revisa o diff (`git diff main...HEAD`)
4. Merge com `--no-ff` e corpo estilo PR (Summary + Test plan)
5. Só então a próxima branch dependente parte do `main` atualizado

## Ordem desta wave

| # | Branch | Escopo | Depende |
| --- | --- | --- | --- |
| 1 | `feat/01-ddl-identity-meta` | Migrations SQL: brand_profiles, meta_connections, competitor_ads, meta_insights | — |
| 2 | `feat/02-brand-profile-api` | HTTP CRUD perfil + repository | 01 |
| 3 | `feat/03-meta-connect-api` | OAuth read-only + tokens + connection API | 01 |
| 4 | `feat/04-identity-ui` | Ligar painéis identity no Brand Hub/Settings | 02 (ideal) |
| 5 | `feat/05-insights-sync` | Sync Insights owned + persistência | 03 |

Quando houver remote GitHub: trocar o passo 4 por `gh pr create` + merge via PR.
