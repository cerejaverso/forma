import { ArrowRight, FileText, Megaphone, Pencil, Plus } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { researchStatusLabel } from '../brandHelpers'
import { watchBrandResearch } from '../brandResearchMonitor'
import { brandEditPath, Link } from '../routes'
import type { Brand, Campaign } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton } from '../ui'

export function BrandDashboardPage({ brandId }: { brandId: string }) {
  const [brand, setBrand] = useState<Brand | null>(null)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([marketingApi.brand(brandId), marketingApi.campaigns()])
      .then(([loaded, allCampaigns]) => {
        setActiveBrand({
          id: loaded.id,
          name: loaded.name,
          researchStatus: loaded.research?.status,
          researchReviewStatus: loaded.research?.reviewStatus,
        })
        setBrand(loaded)
        setCampaigns(allCampaigns.filter((campaign) => campaign.brandId === brandId))
        if (loaded.research?.status === 'running') watchBrandResearch(loaded.id, loaded.name)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    let active = true
    Promise.all([marketingApi.brand(brandId), marketingApi.campaigns()])
      .then(([loaded, allCampaigns]) => {
        if (!active) return
        setActiveBrand({
          id: loaded.id,
          name: loaded.name,
          researchStatus: loaded.research?.status,
          researchReviewStatus: loaded.research?.reviewStatus,
        })
        setBrand(loaded)
        setCampaigns(allCampaigns.filter((campaign) => campaign.brandId === brandId))
        if (loaded.research?.status === 'running') watchBrandResearch(loaded.id, loaded.name)
      })
      .catch((loadError) => { if (active) setError(toMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [brandId])

  useEffect(() => {
    if (brand?.research?.status !== 'running') return
    let active = true
    const timer = window.setInterval(() => {
      void marketingApi.brand(brandId).then((loaded) => {
        if (!active) return
        setBrand(loaded)
        setActiveBrand({
          id: loaded.id,
          name: loaded.name,
          researchStatus: loaded.research?.status,
          researchReviewStatus: loaded.research?.reviewStatus,
        })
      }).catch(() => undefined)
    }, 4_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [brand?.research?.status, brandId])

  useEffect(() => {
    if (!brand) return
    document.title = `${brand.name} · Forma`
    return () => {
      document.title = 'Forma'
    }
  }, [brand])

  const palette = useMemo(() => brand?.palette?.length ? brand.palette : ['#8F6CFF', '#F06F5B'], [brand])

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (error) return <div className="mk-page"><InlineError message={error} retry={load} /></div>
  if (!brand) return null

  const research = brand.research
  const dossierReady = research?.status === 'ready' || research?.reviewStatus === 'approved'
  const identityLine = [brand.industry, brand.offer].filter(Boolean).join(' · ')
  const researchAction = research?.status === 'running'
    ? 'Ver progresso'
    : research?.status === 'ready' && research.reviewStatus !== 'approved'
      ? 'Revisar agora'
      : dossierReady
        ? 'Ver relatório'
        : 'Abrir pesquisa'

  return (
    <div className="mk-page mk-brand-dashboard">
      <PageHeader
        title={brand.name}
        description={identityLine || undefined}
        actions={(
          <>
            <Link href={`/app/brands/${brand.id}/edit`} className="mk-button mk-button--quiet"><Pencil /><span>Editar</span></Link>
            <Link href={`/app/campaigns/new?brand=${brand.id}`} className="mk-button mk-button--primary"><Plus /><span>Nova campanha</span></Link>
          </>
        )}
      />

      <section
        className="mk-brand-dashboard__identity mk-reveal"
        style={{ '--brand-a': palette[0], '--brand-b': palette[1] ?? palette[0] } as CSSProperties}
        aria-label="Contexto da marca"
      >
        <div className="mk-brand-dashboard__mark" aria-hidden="true">
          <strong>{brand.name.slice(0, 2).toUpperCase()}</strong>
        </div>
        <div className="mk-brand-dashboard__identity-copy">
          {brand.audience ? <strong>{brand.audience}</strong> : null}
          {brand.voice ? <p>{brand.voice}</p> : null}
          <div className="mk-brand-dashboard__swatches" aria-label="Paleta">
            {palette.slice(0, 6).map((color) => <i key={color} style={{ backgroundColor: color }} />)}
          </div>
        </div>
        <Link href={`/app/brands/${brand.id}/research`} className={`mk-brand-dashboard__dossier${research?.status === 'running' ? ' is-running' : ''}`}>
          <FileText aria-hidden="true" />
          <span>
            <small>Pesquisa</small>
            <strong>{researchStatusLabel(research)}</strong>
            <em>{researchAction}</em>
          </span>
          <ArrowRight aria-hidden="true" />
        </Link>
      </section>

      <p className="mk-brand-dashboard__more">
        <Link href={brandEditPath(brand.id, 'conteudo')}>Conteúdo</Link>
        <Link href={brandEditPath(brand.id, 'conexoes')}>Conexões</Link>
      </p>

      <section className="mk-brand-dashboard__campaigns mk-reveal">
        <div className="mk-section-heading">
          <h2>Campanhas</h2>
        </div>

        {campaigns.length ? (
          <div className="mk-campaign-list">
            {campaigns.map((campaign) => {
              const postCount = campaign.plan?.posts?.length ?? campaign.plan?.schedule?.length ?? campaign.posts?.length ?? 0
              const hasPlan = Boolean(campaign.plan || postCount)
              return (
                <Link href={`/app/campaigns/${campaign.id}`} key={campaign.id} className="mk-campaign-row">
                  <span className="mk-campaign-row__main">
                    <strong>{campaign.name || campaign.title || 'Campanha sem título'}</strong>
                    <small>{campaign.theme || campaign.objective || (postCount ? `${postCount} publicações` : 'Aguardando plano')}</small>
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
            title="Nenhuma campanha ainda"
            description="Planeje o primeiro tema com a voz desta marca."
            action={{ href: `/app/campaigns/new?brand=${brand.id}`, label: 'Planejar campanha' }}
          />
        )}
      </section>
    </div>
  )
}
