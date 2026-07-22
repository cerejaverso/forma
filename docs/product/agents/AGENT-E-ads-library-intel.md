# Agent E — Ads Library Intel + Assisted Import

## Missão

Cliente Ad Library stub, política de cobertura BR, parser de importação assistida, sinais de “escala proxy” (honestos).

## Paths permitidos

- `packages/contracts/src/meta-connect.ts` (tipos competitor ad / coverage — coordenar)
- `apps/api/src/spike/meta/ads-library-client.ts`
- `apps/api/src/spike/meta/coverage-policy.ts`
- `apps/api/src/spike/meta/assisted-import.ts`
- `apps/api/src/spike/meta/scale-signals.ts`
- `apps/api/test/spike/meta-ads-library*.test.ts`
- `apps/api/test/spike/meta-coverage*.test.ts`
- `apps/api/test/spike/meta-assisted*.test.ts`
- `apps/api/test/spike/meta-scale*.test.ts`

## Requisitos

1. `resolveAdLibraryCoverage(country)` → `eu_commercial | political_issue | assisted_recommended | unsupported`.
2. BR → `assisted_recommended` (não fingir cobertura comercial API plena).
3. Assisted import: URL Ad Library ou JSON mínimo → `CompetitorAdSnapshot` com `source: assisted_import`.
4. Scale signals: contagem de ads ativos, duração, variações — rotulados `proxy`, nunca `confirmed_spend`.
5. Cliente API: interface + fake; rate-limit helper (200/h).

## Testes mínimos

- BR coverage = assisted_recommended
- DE/FR = eu_commercial
- assisted URL parse
- scale signal não usa palavra ROAS

## Fora de escopo

Scraping, insights de conta própria (D), OAuth (C).
