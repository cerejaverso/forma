# Local delivery workflow

Repo **local-only**. Trabalhar **direto em `main`**.

## Protocolo (Mac)

1. **No máximo 2 subagentes em paralelo.**
2. Paths exclusivos; subagente **não commit**.
3. Orquestrador concilia → testa → **um commit em `main`** → próximo par.

## Entregue

| ID | Escopo | Status |
| --- | --- | --- |
| 01–13 | Identity + Meta + Content Studio API + Ad Library + voice gate | ✅ |
| 14 | Content Studio UI (Settings aba) | ✅ |
| 15 | Campaign lifecycle + profile-from-measured | ✅ |

## Fila

| ID | Workstream | Status |
| --- | --- | --- |
| 16 | Prompt Coach interno | próximo |
| 17 | Auditoria IG manual (Wave 3.0) | próximo |
| 18 | Wire lifecycle HTTP em app.ts | depois |
