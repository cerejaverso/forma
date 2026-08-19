import { ArrowRight, Megaphone, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { concreteBrandId, useActiveBrand } from '../activeBrand'
import { Link } from '../routes'
import type { Campaign } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton } from '../ui'

function campaignLine(campaign: Campaign, postCount: number, showBrand: boolean) {
  const parts = [
    showBrand ? campaign.brand?.name ?? null : null,
    campaign.theme || campaign.objective,
    campaign.channels?.length ? campaign.channels.join(' · ') : null,
    postCount ? `${postCount} ${postCount === 1 ? 'publicação' : 'publicações'}` : null,
  ].filter(Boolean)
  return parts.join(' · ') || 'Aguardando plano'
}

export function CampaignsPage() {
  const activeBrand = useActiveBrand()
  const scopedBrandId = concreteBrandId(activeBrand)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    setLoading(true)
    marketingApi.campaigns()
      .then(setCampaigns)
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    let active = true
    marketingApi.campaigns()
      .then((next) => { if (active) setCampaigns(next) })
      .catch((loadError) => { if (active) setError(toMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    document.title = 'Campanhas · Forma'
    return () => {
      document.title = 'Forma'
    }
  }, [])

  const visible = useMemo(
    () => scopedBrandId ? campaigns.filter((campaign) => campaign.brandId === scopedBrandId) : campaigns,
    [campaigns, scopedBrandId],
  )
  const newHref = scopedBrandId ? `/app/campaigns/new?brand=${scopedBrandId}` : '/app/campaigns/new'
  const emptyTitle = scopedBrandId && campaigns.length
    ? `Nenhuma campanha em ${activeBrand?.name}`
    : 'Nenhuma campanha ainda'
  const emptyDescription = scopedBrandId
    ? 'Planeje o primeiro tema com a voz desta marca.'
    : 'Planeje o primeiro tema com a voz da marca.'

  return (
    <div className="mk-page">
      <PageHeader
        title="Campanhas"
        description={scopedBrandId ? `Da estratégia ao calendário, com a voz de ${activeBrand?.name}.` : 'Da estratégia ao calendário, com a voz da marca.'}
        actions={<Link href={newHref} className="mk-button mk-button--primary"><Plus /><span>Nova campanha</span></Link>}
      />
      {error ? <InlineError message={error} retry={load} /> : null}
      {loading ? <Skeleton rows={5} /> : visible.length ? (
        <div className="mk-campaign-list mk-reveal">
          {visible.map((campaign) => {
            const postCount = campaign.plan?.posts?.length ?? campaign.plan?.schedule?.length ?? campaign.posts?.length ?? 0
            const hasPlan = Boolean(campaign.plan || postCount)
            return (
              <Link href={`/app/campaigns/${campaign.id}`} key={campaign.id} className="mk-campaign-row">
                <span className="mk-campaign-row__main">
                  <strong>{campaign.name || campaign.title || 'Campanha sem título'}</strong>
                  <small>{campaignLine(campaign, postCount, !scopedBrandId)}</small>
                </span>
                <span className={`mk-status ${hasPlan ? 'is-ready' : ''}`}>{hasPlan ? 'Plano pronto' : 'Briefing'}</span>
                <ArrowRight />
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon={Megaphone}
          title={emptyTitle}
          description={emptyDescription}
          action={{ href: newHref, label: 'Planejar campanha' }}
        />
      )}
    </div>
  )
}
