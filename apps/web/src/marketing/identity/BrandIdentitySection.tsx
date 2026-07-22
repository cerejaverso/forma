import { useMemo } from 'react'
import { createHttpIdentityClient } from './identityApi'
import { BrandProfilePanel } from './BrandProfilePanel'
import { MetaConnectPanel } from './MetaConnectPanel'
import { CompetitorIntelPanel } from './CompetitorIntelPanel'
import { identityCopy } from './copy'

type Props = {
  brandId: string
}

/**
 * Seção de produção: Perfil + Meta Connect + Intel (local) no Brand Settings / Hub.
 * IdentityWorkbench permanece só para demo in-memory.
 */
export function BrandIdentitySection({ brandId }: Props) {
  const client = useMemo(() => createHttpIdentityClient(), [])
  const hub = identityCopy.hub

  return (
    <div className="mk-stack" data-identity-section={brandId}>
      <header className="mk-brand-settings__panel-heading">
        <p className="mk-eyebrow">{hub.eyebrow}</p>
        <h2>{hub.title}</h2>
        <p className="mk-muted">{hub.lede}</p>
      </header>
      <BrandProfilePanel brandId={brandId} client={client} />
      <MetaConnectPanel brandId={brandId} client={client} />
      <CompetitorIntelPanel brandId={brandId} client={client} />
    </div>
  )
}
