# Identity UI (marca · Meta · intel)

Painéis de Perfil de Marca, Meta Connect e Competitor Intel.

## Wired vs mock

| Peça | Produção (Settings / Hub) | Workbench demo |
| --- | --- | --- |
| `createHttpIdentityClient` | ✅ cookies + CSRF via `marketingApi` | — |
| `createInMemoryIdentityClient` | — | ✅ seed local |
| Brand Profile GET/PUT + validate | ✅ `/api/brands/:id/profile` | memória |
| Meta Connect GET/DELETE + oauth start/complete | ✅ `/api/brands/:id/meta/*` | memória / simular |
| Owned Insights list | ✅ GET `/api/brands/:id/meta/insights` | fixture no seed |
| Owned Insights sync trigger | ✅ POST `/api/brands/:id/meta/insights/sync` via CTA no Meta Connect | `syncOwnedInsights` grava fixture em memória |
| Competitor Intel API | ✅ GET/POST/DELETE `/api/brands/:id/meta/competitor-ads` | memória + seed |
| `IdentityWorkbench` | ❌ não é rota pública | playground/dev |
| `BrandIdentitySection` | ✅ aba **Meta & perfil** em `BrandSettingsPage` + card no hub | — |

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `types.ts` | Reexports `@forma/contracts` + badges |
| `copy.ts` | Copy honesta BR |
| `fixtures.ts` | Seed demo |
| `identityApi.ts` | `IdentityMarketingClient` — HTTP + in-memory |
| `DataSourceBadge.tsx` | Badge owned / público / assistido |
| `BrandProfilePanel.tsx` | Wave 1 |
| `MetaConnectPanel.tsx` | Meta Connect + insights owned |
| `CompetitorIntelPanel.tsx` | Transparência + importação assistida |
| `BrandIdentitySection.tsx` | Shell de produção (HTTP) |
| `IdentityWorkbench.tsx` | Shell opcional (seed + três módulos) |
| `index.ts` | Barrel + `IDENTITY_UI_MODULES` |

## Onde montar

- **Settings:** aba `Meta & perfil` em `/app/brands/:id/edit`
- **Hub:** card em `BrandDashboardPage` → link para a aba
- **Demo:** `IdentityWorkbench` + `createInMemoryIdentityClient` (não registrar em `App.tsx`)

```ts
import { createHttpIdentityClient, BrandIdentitySection } from './marketing/identity'
import { createInMemoryIdentityClient, IdentityWorkbench } from './marketing/identity'
```

## Checklist manual

1. Badge owned só em Meta Connect / insights
2. Público → Transparência pública; assistido → Importação assistida
3. `importAssistedAd` força `source: assisted_import`
4. Texto com “ROAS” de concorrente é rejeitado
5. Workbench **não** registrado em `App.tsx` (esperado)
6. Settings: salvar perfil chama PUT; validar chama POST `/validate`
7. Meta: “Conectar” chama oauth/start; sandbox complete só em disclosure
8. Meta conectada: “Sincronizar insights” (últimos 30 dias); lista/resumo atualiza; warnings da sync aparecem
9. Não inventar ROAS de concorrente na UI
