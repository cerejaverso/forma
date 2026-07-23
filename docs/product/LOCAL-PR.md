# Local delivery workflow

Repo **local-only**. Trabalhar **direto em `main`**. Orquestrador implementa **um item por vez** (sem paralelizar agentes).

## Entregue

| ID | Escopo | Status |
| --- | --- | --- |
| 01–22 | Waves 1–3 core + Coach interno + lifecycle UI | ✅ |
| 23 | Real Marketing API Insights client + wire server | ✅ |
| 24 | OAuth code→token exchange (+ asset discovery) | ✅ |
| 25 | Real Ad Library HTTP client + wire server | ✅ |
| 26 | Ad Library search UI + coverage badges | ✅ |
| 27 | Brand Profile full block editor | ✅ |
| 28 | Profile version history + diff | ✅ |
| 29 | Instagram Graph Insights (organic owned) | ✅ |
| 30 | Business Discovery public-@ benchmark | ✅ |
| 31 | Graph-based IG audit (auto) | ✅ |
| 32 | Auto-persist measured→profile proposal | ⏳ |
| 33 | Prompt Coach soft-warnings no Image Studio | ⏳ |
| 34 | Token encrypt-at-rest | ⏳ |

## Regras

- Sem feature branches / merge circus.
- Um escopo por vez; commit em `main` ao fechar.
- Preferir módulos `register*Routes` / clients injetáveis.
- Meta v1 = read-only; nunca ROAS de concorrente.
