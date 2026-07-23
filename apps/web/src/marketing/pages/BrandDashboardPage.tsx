import { ArrowRight, CalendarDays, Clapperboard, FileText, Link2, Megaphone, Pencil, Plus, Target } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { researchStatusLabel } from '../brandHelpers'
import { watchBrandResearch } from '../brandResearchMonitor'
import { contentStudioCopy } from '../content-studio'
import { identityCopy } from '../identity/copy'
import { Link } from '../routes'
import type { Brand, Campaign } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton, type Notify } from '../ui'

function dateRange(campaign: Campaign) {
  if (!campaign.startDate && !campaign.endDate) return 'Período em aberto'
  const format = (value?: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—'
  return `${format(campaign.startDate)} → ${format(campaign.endDate)}`
}

export function BrandDashboardPage({ brandId, notify: _notify }: { brandId: string; notify?: Notify }) {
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

  const palette = useMemo(() => brand?.palette?.length ? brand.palette : ['#8F6CFF', '#F06F5B'], [brand])

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (error) return <div className="mk-page"><InlineError message={error} retry={load} /></div>
  if (!brand) return null

  const research = brand.research
  const dossierReady = research?.status === 'ready' || research?.reviewStatus === 'approved'

  return (
    <div className="mk-page mk-brand-dashboard">
      <PageHeader
        eyebrow="Marca"
        title={brand.name}
        description={[brand.industry, brand.offer].filter(Boolean).join(' · ') || brand.description || 'Contexto pronto para orientar campanhas e criativos.'}
        actions={(
          <>
            <Link href={`/app/brands/${brand.id}/edit`} className="mk-button mk-button--secondary"><Pencil /><span>Editar marca</span></Link>
            <Link href={`/app/campaigns/new?brand=${brand.id}`} className="mk-button mk-button--primary"><Plus /><span>Nova campanha</span></Link>
          </>
        )}
      />

      <section
        className="mk-brand-dashboard__identity mk-reveal"
        style={{ '--brand-a': palette[0], '--brand-b': palette[1] ?? palette[0] } as CSSProperties}
        aria-label="Identidade da marca"
      >
        <div className="mk-brand-dashboard__mark" aria-hidden="true">
          <strong>{brand.name.slice(0, 2).toUpperCase()}</strong>
        </div>
        <div className="mk-brand-dashboard__identity-copy">
          <p className="mk-eyebrow">Identidade</p>
          <strong>{brand.audience || 'Público em evolução'}</strong>
          <p>{brand.voice || 'Voz ainda em construção — ajuste quando quiser em Editar marca.'}</p>
          <div className="mk-brand-dashboard__swatches" aria-label="Paleta">
            {palette.slice(0, 6).map((color) => <i key={color} style={{ backgroundColor: color }} />)}
          </div>
        </div>
        <Link href={`/app/brands/${brand.id}/research`} className={`mk-brand-dashboard__dossier${research?.status === 'running' ? ' is-running' : ''}`}>
          <FileText aria-hidden="true" />
          <span>
            <small>Pesquisa</small>
            <strong>{researchStatusLabel(research)}</strong>
            <em>
              {research?.status === 'running'
                ? 'Ver progresso'
                : research?.status === 'ready' && research.reviewStatus !== 'approved'
                  ? 'Revisar agora'
                  : dossierReady
                    ? 'Ver relatório'
                    : 'Abrir pesquisa'}
            </em>
          </span>
          <ArrowRight aria-hidden="true" />
        </Link>
      </section>

      <section className="mk-brand-dashboard__campaigns mk-reveal" aria-label={identityCopy.hub.title}>
        <div className="mk-section-heading">
          <div>
            <p className="mk-eyebrow">{identityCopy.hub.eyebrow}</p>
            <h2>{identityCopy.hub.title}</h2>
          </div>
          <Link href={`/app/brands/${brand.id}/edit#conexoes`}>
            {identityCopy.hub.cta} <ArrowRight />
          </Link>
        </div>
        <Link href={`/app/brands/${brand.id}/edit#conexoes`} className="mk-campaign-row">
          <span className="mk-campaign-row__number" aria-hidden="true"><Link2 size={18} /></span>
          <span className="mk-campaign-row__main">
            <strong>{identityCopy.hub.title}</strong>
            <small>{identityCopy.hub.lede}</small>
          </span>
          <span className="mk-status">{identityCopy.hub.metaDisconnected}</span>
          <ArrowRight />
        </Link>
        <Link href={`/app/brands/${brand.id}/edit#conteudo`} className="mk-campaign-row">
          <span className="mk-campaign-row__number" aria-hidden="true"><Clapperboard size={18} /></span>
          <span className="mk-campaign-row__main">
            <strong>{contentStudioCopy.hub.title}</strong>
            <small>{contentStudioCopy.hub.lede}</small>
          </span>
          <span className="mk-status">{contentStudioCopy.hub.eyebrow}</span>
          <ArrowRight />
        </Link>
      </section>

      <section className="mk-brand-dashboard__campaigns mk-reveal mk-reveal--delay">
        <div className="mk-section-heading">
          <div>
            <p className="mk-eyebrow">Operação</p>
            <h2>Campanhas</h2>
          </div>
          {campaigns.length ? (
            <Link href={`/app/campaigns/new?brand=${brand.id}`}>Nova campanha <ArrowRight /></Link>
          ) : null}
        </div>

        {campaigns.length ? (
          <div className="mk-campaign-list">
            {campaigns.map((campaign, index) => {
              const postCount = campaign.plan?.posts?.length ?? campaign.plan?.schedule?.length ?? campaign.posts?.length ?? 0
              const hasPlan = Boolean(campaign.plan || postCount)
              return (
                <Link href={`/app/campaigns/${campaign.id}`} key={campaign.id} className="mk-campaign-row">
                  <span className="mk-campaign-row__number">{String(index + 1).padStart(2, '0')}</span>
                  <span className="mk-campaign-row__main">
                    <strong>{campaign.name || campaign.title || 'Campanha sem título'}</strong>
                    <small>{campaign.theme || campaign.objective || 'Tema em definição'}</small>
                  </span>
                  <span className="mk-campaign-row__meta">
                    <CalendarDays />
                    <span>
                      <strong>{dateRange(campaign)}</strong>
                      <small>{campaign.frequency || 'Frequência a definir'}</small>
                    </span>
                  </span>
                  <span className="mk-campaign-row__meta">
                    <Target />
                    <span>
                      <strong>{campaign.channels?.join(' · ') || 'Canal aberto'}</strong>
                      <small>{postCount ? `${postCount} publicações` : 'Aguardando plano'}</small>
                    </span>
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
            title="A próxima campanha começa aqui"
            description="Com o brief aprovado, planeje o primeiro tema — narrativa, canais e agenda no mesmo fluxo."
            action={{ href: `/app/campaigns/new?brand=${brand.id}`, label: 'Planejar campanha' }}
          />
        )}
      </section>
    </div>
  )
}
