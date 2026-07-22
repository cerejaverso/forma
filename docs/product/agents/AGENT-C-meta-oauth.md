# Agent C — Meta OAuth & Connection

## Missão

Estado OAuth CSRF-safe, normalização de conexão (Page/IG/Ad Account), token store abstrato, política de escopos read-only.

## Paths permitidos

- `packages/contracts/src/meta-connect.ts` (tipos connection/oauth/scopes)
- `apps/api/src/spike/meta/oauth-state.ts`
- `apps/api/src/spike/meta/connection-service.ts`
- `apps/api/src/spike/meta/token-store.ts`
- `apps/api/src/spike/meta/scopes.ts`
- `apps/api/test/spike/meta-oauth*.test.ts`
- `apps/api/test/spike/meta-connection*.test.ts`
- `apps/api/test/spike/meta-scopes*.test.ts`

## Requisitos

1. Escopos v1 exatamente: `ads_read`, `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`.
2. Rejeitar pedidos que incluam `ads_management` ou publish scopes.
3. `createOAuthState` / `consumeOAuthState` one-time, TTL.
4. Connection status: `pending | connected | needs_reauth | revoked`.
5. Token store interface + in-memory impl para testes (nunca logar access_token).

## Testes mínimos

- state inválido/expirado
- scopes guard
- connect marca assets selecionados
- disconnect limpa tokens

## Fora de escopo

Chamadas HTTP reais à Meta; sync insights (Agent D); Ad Library (Agent E).
