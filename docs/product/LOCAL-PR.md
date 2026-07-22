# Local delivery workflow (sem remote / sem merge circus)

Repo é **local-only**. Auto-review do Cursor bloqueia `git merge` em `main` e pede Allow — evitar isso.

## Protocolo atual (obrigatório)

1. Trabalhar **direto em `main`** (sem worktree de feature, sem `merge --no-ff`).
2. Um subagente = um workstream com **paths exclusivos** (não invadir `app.ts` a menos que seja o dono do HTTP).
3. Subagente **não faz commit** (evita corrida). Orquestrador revisa, roda testes, **um commit em `main`**.
4. Se dois workstreams precisam de rota HTTP: um cria `*-routes.ts` / repository; o dono de `app.ts` (ou o orquestrador) registra as rotas numa passada só.

## Já entregue (Wave identity + Meta)

| # | Escopo | Status |
| --- | --- | --- |
| 01 | DDL migration 8 | ✅ |
| 02 | Brand Profile HTTP | ✅ |
| 03 | Meta Connect OAuth HTTP | ✅ |
| 04 | Identity UI Settings/Hub | ✅ |
| 05 | Insights sync + persist | ✅ |

## Backlog imediato (próxima fatia)

| ID | Workstream | Paths exclusivos | Depende |
| --- | --- | --- | --- |
| 06 | Competitor Ads HTTP (repo + rotas) | ✅ | 01 |
| 07 | Insights sync CTA na UI | ✅ | 05+04 |
| 08 | Competitor Intel client HTTP | ✅ | 06 |

## Backlog seguinte (Wave 2+)

- Content Studio HTTP (personas / bastidores / pieces) — domínio já existe, sem rotas.
- Gate de campanha: copy “final” exige perfil `validated` ou opt-in.
- Atualizar `DOMAIN.md` (UI já ligada em produção).
- Ad Library job real (ainda stub + coverage policy).

## Histórico (branches antigas)

Branches `feat/01`…`feat/05` e worktrees `image-studio-wt-*` são legado desta wave; não abrir novas assim.
