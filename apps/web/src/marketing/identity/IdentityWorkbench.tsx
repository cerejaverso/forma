import { useEffect, useMemo, useState } from 'react'
import type { BrandProfile, CompetitorAdSnapshot, MetaConnection, MetaInsightSyncResult } from './types'
import { createInMemoryIdentityClient } from './identityApi'
import { BrandProfilePanel } from './BrandProfilePanel'
import { MetaConnectPanel } from './MetaConnectPanel'
import { CompetitorIntelPanel } from './CompetitorIntelPanel'

type SeedState = {
  profile: BrandProfile | null
  connection: MetaConnection | null
  insights: MetaInsightSyncResult | null
  ads: CompetitorAdSnapshot[]
}

/**
 * Shell opcional para checklist manual no browser (não ligado ao App.tsx de produção).
 * Uso: montar em um playground / Story / rota futura documentada.
 */
export function IdentityWorkbench({ brandId = 'brand_identity_demo' }: { brandId?: string }) {
  const client = useMemo(() => createInMemoryIdentityClient(), [])
  const [seed, setSeed] = useState<SeedState | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await client.seedDemo(brandId)
      const [profile, connection, insights, ads] = await Promise.all([
        client.getBrandProfile(brandId),
        client.getMetaConnection(brandId),
        client.getOwnedInsights(brandId),
        client.listCompetitorAds(brandId),
      ])
      if (!cancelled) {
        setSeed({ profile, connection, insights, ads })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [client, brandId])

  if (!seed) {
    return <p className="mk-muted">Carregando mock de identidade…</p>
  }

  return (
    <div className="mk-wizard-fields" data-identity-workbench={brandId}>
      <BrandProfilePanel brandId={brandId} client={client} initial={seed.profile} />
      <MetaConnectPanel
        brandId={brandId}
        client={client}
        initialConnection={seed.connection}
        initialInsights={seed.insights}
      />
      <CompetitorIntelPanel brandId={brandId} client={client} initialAds={seed.ads} />
    </div>
  )
}
