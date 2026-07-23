# Campaign lifecycle UI — measured → Brand Profile

Proposta de update de Brand Profile a partir de campanha `measured` (sem overwrite silencioso).

## API

| Método | Path | Papel |
| --- | --- | --- |
| `marketingApi.measuredProfileUpdate` | `POST /api/campaigns/:id/lifecycle/measured-profile-update` | Só proposta (`persisted: false`) |
| `marketingApi.upsertBrandProfile` | `PUT /api/brands/:id/profile` | Aplica rascunho **após** review |

## Onde montar

Painel só quando `lifecycle === 'measured'`.

1. **Preferido (produção):** `CampaignDetailPage` — após o header / bloco W20 de avanço de lifecycle:

```tsx
import { MeasuredProfileProposal } from '../campaign-lifecycle'

{/* TODO(W20/W21): ao lado do painel de lifecycle */}
<MeasuredProfileProposal
  campaignId={campaign.id}
  brandId={campaign.brandId}
  lifecycle={campaign.lifecycle}
  notify={notify}
/>
```

2. **`CampaignEditorPage`:** wizard de criação não tem lifecycle; montar só se a página passar a editar campanha measured (ver TODO no final do arquivo).

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `MeasuredProfileProposal.tsx` | Busca proposta, mostra evidências/notas, aplica rascunho provisório |
| `copy.ts` | Copy honesta — proposta, sem ROAS de concorrente |
| `index.ts` | Barrel |
