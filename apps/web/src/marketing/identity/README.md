# Identity UI (marca · Meta · intel)

Stubs de UI/client para Perfil de Marca, Meta Connect e Competitor Intel.

Não há rota de produção ligada. Monte `IdentityWorkbench` só em playground/dev quando for validar UX.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `types.ts` | Reexports `@forma/contracts` + badges |
| `copy.ts` | Copy honesta BR |
| `fixtures.ts` | Seed demo |
| `identityApi.ts` | Client mock in-memory |
| `DataSourceBadge.tsx` | Badge owned / público / assistido |
| `BrandProfilePanel.tsx` | Wave 1 |
| `MetaConnectPanel.tsx` | Meta Connect + insights owned |
| `CompetitorIntelPanel.tsx` | Transparência + importação assistida |
| `IdentityWorkbench.tsx` | Shell opcional (seed + três módulos) |
| `index.ts` | Barrel + `IDENTITY_UI_MODULES` |

## Checklist manual

1. Badge owned só em Meta Connect / insights
2. Público → Transparência pública; assistido → Importação assistida
3. `importAssistedAd` força `source: assisted_import`
4. Texto com “ROAS” de concorrente é rejeitado
5. Workbench **não** registrado em `App.tsx` (esperado até o PR de UI)

```ts
import { createInMemoryIdentityClient, IdentityWorkbench } from './marketing/identity'
```
