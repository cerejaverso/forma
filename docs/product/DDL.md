# DDL — Identity + Meta Connect

Schema SQLite/LibSQL aplicado via `apps/api/src/database.ts` (`migrateDatabase`).

## Version 8 — identity / Meta persistence

Introduz armazenamento para Brand Profile e Meta Connect (sem rotas HTTP nesta wave).

| Tabela | Papel | JSON tipado (contracts) |
| --- | --- | --- |
| `brand_profiles` | Um perfil por `brand_id` (`UNIQUE`) | `BrandProfile` → `profile_json` |
| `meta_connections` | Ligação OAuth brand ↔ user (status + scopes/assets) | scopes/assets em JSON |
| `meta_tokens` | Token da conexão (`connection_id` PK) | plain local; encrypt-at-rest depois |
| `competitor_ads` | Snapshots Ad Library / assisted import | `CompetitorAdSnapshot` → `snapshot_json` |
| `meta_insight_rows` | Linhas Insights owned (Marketing/IG) | `MetaInsightRow` → `row_json` |

### Constraints relevantes

- `brand_profiles.status`: `provisional` \| `validated`
- `meta_connections.status`: `pending` \| `connected` \| `needs_reauth` \| `revoked`
- `meta_tokens.token_type`: `user` \| `long_lived` \| `system`
- `competitor_ads.source`: `ads_archive_api` \| `assisted_import` (assisted nunca marcado como API)
- FKs: `brands` / `users` / `meta_connections` com `ON DELETE CASCADE`

### Índices

- `brand_profiles(brand_id)`
- `meta_connections(brand_id)`, `meta_connections(user_id)`
- `competitor_ads(brand_id, imported_at DESC)`
- `meta_insight_rows(connection_id, date_start)`

Ver também `DOMAIN.md` (mapa de pastas) e `META-CONNECT.md` (produto / escopos read-only).
