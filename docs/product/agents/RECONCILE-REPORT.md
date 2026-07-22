# RECONCILE REPORT — multi-agente (2026-07-22)

## Status: GREEN

Todos os workstreams A–F concluíram. Reconciliador aplicou reexports + 1 fix de conflito F↔E.

| Agent | Status | ID |
| --- | --- | --- |
| A Brand Profile | DONE | e6a64599-9f49-4610-bab4-f35e73fb4e44 |
| B Content Studio | DONE | 1f1350ac-0789-4e00-8096-aa35fa6decf6 |
| C Meta OAuth | DONE | 091bb267-5b29-4dd0-a98c-e62fc11fe01c |
| D Insights Sync | DONE | 8a5e6e58-5ab5-407e-88ca-e08ba1814bbd |
| E Ads Library | DONE | 53cab801-d0bf-4f29-abc9-836e9bd28876 |
| F Web UI stubs | DONE | 12f2c808-9bec-4e78-8cc5-5799eafd0dc0 |

## Merges / fixes do reconciliador

1. **`apps/api/src/spike/index.ts`** — barrel completo (A–E): `mergeBrandProfileEvidence`, persona/*, insights sync client, oauth helpers, ads library helpers, coverage honest copy, etc.
2. **`spikeApi.importAssistedAd`** — removido remap `eu_commercial` → `assisted_recommended` (conflito F vs E). `source` e `coverage` continuam ortogonais.
3. **`META-CONNECT.md`** — badges alinhados aos enums (`assisted_recommended` / `unsupported`).

## Verificação

```text
npm run build:contracts  OK
npm run typecheck        OK (api + web + contracts)
npm test --workspace @forma/api
→ 118 tests / 28 suites / fail 0
```

## Invariantes de produto

- [x] Nenhum scope `ads_management` no default
- [x] BR coverage ≠ `eu_commercial` (`assisted_recommended`)
- [x] Assisted snapshots têm `source: 'assisted_import'`
- [x] Insights rows usam `accountScope: 'owned'`
- [x] Voice linter usado pelo content studio
- [x] Copy UI / scale signals não reivindicam ROAS de concorrente
- [x] `markNeedsReauth` async — callers de teste usam `await`

## Schema notes

- `BrandProfileDraft`: listas opcionais (A)
- `contentPiece` / `personaMap`: `voiceBrief`, `sourcePersonaId`, `evidenceNote`, `researchSegmentIds` (B)
- `META_CONNECT_FORBIDDEN_SCOPES` exportado (C)
- Bastidor: `raw → used` direto rejeitado (precisa `usable`) — regressão intencional B

## Débitos / próximo PR produção

1. Rotas HTTP OAuth + DDL (`brand_profiles`, `meta_connections`, `competitor_ads`, …)
2. Business Verification + App Review screencast (`ads_read` only)
3. Ligar `IdentityWorkbench` em UI real de marca/settings (sem pasta `spike`; ver `DOMAIN.md`)
4. Job sync Insights + storage de tokens (não in-memory)
5. Unit tests web (hoje checklist manual)

## Conclusão

Spike Identity + Meta Connect **pronta para o próximo PR de produção**. Agentes A–F podem ser arquivados; novos trabalhos partem deste reconcile.
