# Domain map — Identity + Meta

A spike experimental foi **promovida** para pastas de domínio. Não use mais `src/spike`.

## API (`apps/api`)

| Pasta | Responsabilidade |
| --- | --- |
| `src/brand-profile/` | Perfil de marca, validação, voice linter |
| `src/content-studio/` | Bastidores, personas, peças, stories |
| `src/meta/` | OAuth, connection, insights, Ad Library, assisted import |
| `src/domain/index.ts` | Barrel que reexporta os três domínios |

Testes:

- `test/brand-profile/`
- `test/content-studio/`
- `test/meta/`
- `test/domain/` (fixtures + integration + contracts)

## Web (`apps/web`)

| Pasta | Responsabilidade |
| --- | --- |
| `src/marketing/identity/` | Perfil, Meta Connect, competitor intel |

Produção: aba **Meta & perfil** em Brand Settings + card no Hub (`BrandIdentitySection`). Workbench demo: `IdentityWorkbench` (não é rota pública).

## Contratos

`packages/contracts/src/{brand-profile,content-studio,meta-connect}.ts`

## Persistence

DDL LibSQL/SQLite em `apps/api/src/database.ts`. A partir da **migration 8**:

- `brand_profiles` — perfil serializado (`BrandProfile`) por marca
- `meta_connections` + `meta_tokens` — OAuth read-only e tokens
- `competitor_ads` — snapshots (`CompetitorAdSnapshot`)
- `meta_insight_rows` — insights owned (`MetaInsightRow`)

Detalhe de colunas/índices: `docs/product/DDL.md`.

## Docs históricas

`docs/product/SPIKE.md` e `docs/product/agents/*` descrevem o processo multi-agente; paths antigos `spike/` foram substituídos por este mapa.
