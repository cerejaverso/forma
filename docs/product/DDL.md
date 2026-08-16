# DDL — Identity + Meta Connect + Content Studio

Schema SQLite/LibSQL aplicado via `apps/api/src/database.ts` (`migrateDatabase`).

## Version 8 — identity / Meta persistence

Introduz armazenamento para Brand Profile e Meta Connect (sem rotas HTTP nesta wave).

| Tabela | Papel | JSON tipado (contracts) |
| --- | --- | --- |
| `brand_profiles` | Um perfil por `brand_id` (`UNIQUE`) | `BrandProfile` → `profile_json` |
| `meta_connections` | Ligação OAuth brand ↔ user (status + scopes/assets) | scopes/assets em JSON |
| `meta_tokens` | Token da conexão (`connection_id` PK) | AES-256-GCM at rest (`enc:v1:…`; plaintext legado ainda lê) |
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

## Version 9 — Content Studio persistence

Introduz armazenamento para Personas, Bastidores e peças de conteúdo (JSON tipado nos contracts; sem rotas HTTP nesta wave).

| Tabela | Papel | JSON tipado (contracts) |
| --- | --- | --- |
| `persona_maps` | Mapas de persona por brand | `PersonaMap` → `map_json` |
| `bastidor_items` | Itens de bastidor (fila raw → usable → used) | `BastidorItem` → `item_json` |
| `content_pieces` | Peças geradas (argument + format denormalizados) | `ContentPiece` → `piece_json` |

### Constraints relevantes

- `bastidor_items.status`: `raw` \| `usable` \| `used`
- FKs: `brand_id` → `brands(id)` com `ON DELETE CASCADE`
- Colunas denormalizadas para query: `persona_maps.name`, `bastidor_items.status` / `score`, `content_pieces.argument_id` / `format`

### Índices

- `persona_maps(brand_id)`
- `bastidor_items(brand_id, status)`
- `content_pieces(brand_id, argument_id)`

## Version 10 — IG Audit (manual Wave 3.0)

Introduz armazenamento para auditorias manuais de perfil Instagram (checklist scores; Graph automático fica na Wave 4).

| Tabela | Papel | JSON tipado (contracts) |
| --- | --- | --- |
| `ig_audits` | Auditorias por brand (`draft` \| `completed`) | `IgAudit` → `audit_json` |

### Constraints relevantes

- `ig_audits.status`: `draft` \| `completed`
- FK: `brand_id` → `brands(id)` com `ON DELETE CASCADE`
- Colunas denormalizadas: `status`, `overall_score` (média 0–10 ou NULL)

### Índices

- `ig_audits(brand_id, status)`

## Version 11 — Forma campaign lifecycle

Adiciona coluna `lifecycle` em `campaigns` para o ciclo de performance Forma
(`draft → exported → published → measured`). Ortogonal a `campaigns.status`
(estados de planejamento / engine).

| Coluna | Papel | Contrato |
| --- | --- | --- |
| `campaigns.lifecycle` | Status do ciclo Forma (default `draft`) | `FormaCampaignLifecycle` |

### Constraints relevantes

- `campaigns.lifecycle`: `draft` \| `exported` \| `published` \| `measured`
- Não reutiliza `campaigns.status` (planejamento) — lifecycle é coluna dedicada

### Índices

- `campaigns(lifecycle)`

## Version 12 — Brand Profile version history

Arquiva snapshots anteriores em `brand_profile_versions` quando `version` sobe
(overwrite em `brand_profiles` continua sendo a linha “current”).

| Tabela | Papel |
| --- | --- |
| `brand_profile_versions` | Snapshot por `(brand_id, version)` |

### Índices

- `brand_profile_versions(brand_id, version DESC)`

## Version 13 — Business Discovery snapshots

Benchmark leve de @ públicos (seguidores/mídia). Nunca ads spend/ROAS.

| Tabela | Papel |
| --- | --- |
| `business_discovery_snapshots` | Snapshot por fetch (`username` + `fetched_at`) |

### Índices

- `business_discovery_snapshots(brand_id, fetched_at DESC)`

## Version 14 — Marketing skills surfaces

| Tabela | Papel |
| --- | --- |
| `editorial_slots` | Calendário editorial da marca (mix pillar + formato) |
| `brand_aesthetic_guides` | Aesthetic Guide versionado |
| `hook_library_items` | Biblioteca de hooks/ângulos |
| `reel_scripts` | Roteiros Reel/TikTok |
| `creative_test_cells` | Board de testes criativos |
| `next_content_ideas` | Fila “próximo conteúdo” a partir de insights |

### Índices

- `editorial_slots(brand_id, date)`
- `brand_aesthetic_guides(brand_id, version DESC)`
- `hook_library_items(brand_id, status)`
- `reel_scripts(brand_id, updated_at DESC)`
- `creative_test_cells(brand_id, updated_at DESC)`
- `next_content_ideas(brand_id, status)`
