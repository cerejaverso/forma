# Campaign lifecycle UI — measured → Brand Profile

Proposta de update de Brand Profile a partir de campanha `measured` (sem overwrite silencioso).

## API

| Método | Path | Papel |
| --- | --- | --- |
| `marketingApi.measuredProfileUpdate` | `POST …/measured-profile-update` | Proposta (`persist` omitido/`false`) |
| `marketingApi.measuredProfileUpdate({ persist: true })` | mesmo path | Persiste nova versão **provisional** |

## Onde montar

Painel só quando `lifecycle === 'measured'`.

```tsx
import { MeasuredProfileProposal } from '../campaign-lifecycle'

<MeasuredProfileProposal
  campaignId={campaign.id}
  brandId={campaign.brandId}
  lifecycle={campaign.lifecycle}
  notify={notify}
/>
```

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `MeasuredProfileProposal.tsx` | Proposta + persistência explícita via API |
| `copy.ts` | Copy honesta — proposta, sem ROAS de concorrente |
| `index.ts` | Barrel |
