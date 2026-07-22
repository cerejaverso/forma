# Agent D — Insights Sync

## Missão

Normalizar insights da Marketing API / Instagram Insights para o schema Forma; mapear criativos Forma ↔ ads Meta; agregar por campanha.

## Paths permitidos

- `packages/contracts/src/meta-connect.ts` (tipos insight/metric — coordenar com C via RECONCILE se conflitar)
- `apps/api/src/spike/meta/insights-normalizer.ts`
- `apps/api/src/spike/meta/insights-sync.ts`
- `apps/api/src/spike/meta/creative-mapper.ts`
- `apps/api/test/spike/meta-insights*.test.ts`
- `apps/api/test/spike/meta-creative-mapper*.test.ts`

## Requisitos

1. Aceitar payload “Graph-like” fake e normalizar para `MetaInsightRow`.
2. Métricas: impressions, reach, clicks, spend, cpc, cpm, ctr, purchases (opcional).
3. Mapper: `formaCreativeAssetId` ↔ `metaAdId` via UTM ou mapa explícito.
4. Sync result: `{ syncedAt, rows, warnings[] }` sem throw em métrica ausente (warning).
5. Não chamar rede; receber client injetável.

## Testes mínimos

- normaliza spend string → number
- warning se faltar spend
- agrega por campaign
- mapper bidirecional

## Fora de escopo

OAuth UI, Ad Library, Brand Profile.
