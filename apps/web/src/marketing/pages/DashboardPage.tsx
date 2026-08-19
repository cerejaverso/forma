import { ArrowRight, CalendarDays, Megaphone, Shapes, Sparkles, WandSparkles } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { marketingApi, toMessage } from '../api'
import { concreteBrandId, useActiveBrand } from '../activeBrand'
import { Link } from '../routes'
import type { Brand, Campaign, User } from '../types'
import { EmptyState, InlineError, Skeleton } from '../ui'

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function firstName(user: User) {
  const name = user.name.trim().split(/\s+/)[0]
  return name || 'você'
}

function postTimestamp(post: { scheduledAt?: string; date?: string; time?: string }) {
  return Date.parse(post.scheduledAt ?? `${post.date ?? ''}T${post.time ?? '00:00'}`)
}

export function DashboardPage({ user }: { user: User }) {
  const activeBrand = useActiveBrand()
  const scopedBrandId = concreteBrandId(activeBrand)
  const [now] = useState(() => Date.now())
  const [brands, setBrands] = useState<Brand[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([marketingApi.brands(), marketingApi.campaigns()])
      .then(([nextBrands, nextCampaigns]) => {
        setBrands(nextBrands)
        setCampaigns(nextCampaigns)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    document.title = 'Início · Forma'
    let active = true
    Promise.all([marketingApi.brands(), marketingApi.campaigns()])
      .then(([nextBrands, nextCampaigns]) => {
        if (!active) return
        setBrands(nextBrands)
        setCampaigns(nextCampaigns)
      })
      .catch((loadError) => {
        if (active) setError(toMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      document.title = 'Forma'
    }
  }, [])

  const posts = useMemo(() => {
    const scoped = scopedBrandId ? campaigns.filter((campaign) => campaign.brandId === scopedBrandId) : campaigns
    return scoped.flatMap((campaign) => {
      const entries = campaign.plan?.posts ?? campaign.plan?.schedule ?? []
      return entries.map((post) => ({ ...post, campaign }))
    }).filter((post) => {
      const time = postTimestamp(post)
      return Number.isFinite(time) && time >= now
    }).sort((a, b) => postTimestamp(a) - postTimestamp(b)).slice(0, 4)
  }, [campaigns, now, scopedBrandId])

  const primaryHref = brands.length
    ? (scopedBrandId ? `/app/campaigns/new?brand=${scopedBrandId}` : '/app/campaigns/new')
    : '/app/brands/new'
  const primaryLabel = brands.length ? 'Planejar campanha' : 'Criar primeira marca'

  return (
    <div className="mk-page mk-dashboard">
      <section className="mk-dashboard-hero mk-reveal">
        <div>
          <h1>O que sua marca<br />vai dizer agora?</h1>
          <p>{greeting()}, {firstName(user)}. Monte a próxima campanha com a voz da marca — da estratégia ao criativo.</p>
          <div className="mk-dashboard-hero__actions">
            <Link href={primaryHref} className="mk-button mk-button--primary">
              <Megaphone /> <span>{primaryLabel}</span> <ArrowRight />
            </Link>
            <Link href="/app/studio" className="mk-button mk-button--quiet">
              <WandSparkles /><span>Image Studio</span>
            </Link>
          </div>
        </div>
        <div className="mk-dashboard-hero__art" aria-hidden="true">
          <div className="mk-hero-ticket"><Sparkles /><strong>ideia</strong><small>pronta para ganhar forma</small></div>
          <div className="mk-hero-palette"><i /><i /><i /><i /></div>
        </div>
      </section>

      {error ? <InlineError message={error} retry={load} /> : null}

      <div className="mk-dashboard-grid">
        <section className="mk-dashboard-section">
          <div className="mk-section-heading">
            <h2>Na agenda</h2>
            <Link href="/app/campaigns">Campanhas <ArrowRight /></Link>
          </div>
          {loading ? <Skeleton rows={4} /> : posts.length ? (
            <div className="mk-agenda-list">
              {posts.map((post, index) => {
                const date = new Date(postTimestamp(post))
                return (
                  <Link href={`/app/campaigns/${post.campaign.id}`} key={`${post.campaign.id}-${post.id ?? index}`} className="mk-agenda-row">
                    <span className="mk-agenda-date"><strong>{date.getDate()}</strong><small>{date.toLocaleDateString('pt-BR', { month: 'short' })}</small></span>
                    <span><strong>{post.title || post.pillar || post.campaign.name}</strong><small>{post.channel || post.campaign.channels?.[0] || 'Canal a definir'} · {post.time || date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span>
                    <ArrowRight />
                  </Link>
                )
              })}
            </div>
          ) : (
            <EmptyState
              compact
              icon={CalendarDays}
              title="Nada agendado"
              description={brands.length ? 'Crie um plano para a próxima campanha e as publicações aparecem aqui.' : 'Primeiro registre a marca. Depois o plano preenche a agenda.'}
            />
          )}
        </section>

        <section className="mk-dashboard-section mk-brand-queue">
          <div className="mk-section-heading">
            <h2>Marcas</h2>
            <Link href="/app/brands">Ver todas <ArrowRight /></Link>
          </div>
          {loading ? <Skeleton rows={3} /> : brands.length ? (
            <div className="mk-brand-mini-list">
              {brands.slice(0, 4).map((brand, index) => (
                <Link href={`/app/brands/${brand.id}`} key={brand.id}>
                  <span className="mk-brand-monogram" style={{ '--brand-color': brand.palette?.[0] ?? ['#8f6cff', '#f06f5b', '#34aa75'][index % 3] } as CSSProperties}>{brand.name.slice(0, 2).toUpperCase()}</span>
                  <span><strong>{brand.name}</strong><small>{brand.industry || 'Identidade em construção'}</small></span>
                  <ArrowRight />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={Shapes}
              title="Nenhuma marca ainda"
              description="Registre voz, paleta e público para a campanha nascer com contexto."
              action={{ href: '/app/brands/new', label: 'Criar marca' }}
            />
          )}
        </section>
      </div>
    </div>
  )
}
