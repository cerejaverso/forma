import { useMemo } from 'react'
import { createHttpIdentityClient } from './identityApi'
import { BrandProfilePanel } from './BrandProfilePanel'
import { MetaConnectPanel } from './MetaConnectPanel'
import { CompetitorIntelPanel } from './CompetitorIntelPanel'
import { ResearchCompetitorsPanel } from './ResearchCompetitorsPanel'
import { identityCopy } from './copy'
import './identity.css'

type Props = {
  brandId: string
}

/**
 * Conexões: Meta + contexto da pesquisa + concorrentes da pesquisa.
 * Anúncios Meta ficam opcionais no fim.
 */
export function BrandIdentitySection({ brandId }: Props) {
  const client = useMemo(() => createHttpIdentityClient(), [])
  const hub = identityCopy.hub

  return (
    <div className="mk-identity-section" data-identity-section={brandId}>
      <header className="mk-brand-settings__panel-heading">
        <h2>{hub.title}</h2>
        <p className="mk-muted">{hub.lede}</p>
      </header>
      <MetaConnectPanel brandId={brandId} client={client} />
      <BrandProfilePanel brandId={brandId} client={client} />
      <ResearchCompetitorsPanel brandId={brandId} />
      <details className="mk-identity-meta-ads">
        <summary>{identityCopy.competitorIntel.title}</summary>
        <p className="mk-muted">{identityCopy.competitorIntel.lede}</p>
        <CompetitorIntelPanel brandId={brandId} client={client} embedded />
      </details>
    </div>
  )
}
