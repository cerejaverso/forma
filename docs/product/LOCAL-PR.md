# Local delivery workflow

Repo **local-only**. Trabalhar **direto em `main`** (sem merge circus).

## Protocolo (Mac)

1. **No máximo 2 subagentes em paralelo.**
2. Paths exclusivos; subagente **não commit**.
3. Orquestrador concilia → testa → **um commit em `main`** → dispara o próximo par.
4. Rotas: preferir `register*Routes`; orquestrador liga em `app.ts`.

## Entregue

| ID | Escopo | Status |
| --- | --- | --- |
| 01–08 | Identity + Meta Connect + Competitor + Insights UI | ✅ |
| 11 | Campaign voice gate (módulo + testes) | ✅ (wire app.ts pendente) |

## Fila

| ID | Workstream | Status |
| --- | --- | --- |
| 09 | Content Studio DDL migration 9 | WIP / conciliar |
| 10 | Content Studio repo + register routes | WIP |
| 12 | Ad Library search module | WIP |
| 13 | Wire app.ts (gate + content studio + ads library) + commit | pendente |
| 14+ | Wave 3 (auditoria IG, lifecycle measured, prompt coach, UI content) | depois |
