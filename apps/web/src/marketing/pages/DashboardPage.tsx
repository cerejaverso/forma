import { ArrowRight, CalendarDays, Images, Megaphone, Shapes, Sparkles, WandSparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Link } from '../routes'
import type { Brand, Campaign, User } from '../types'
import { EmptyState, InlineError, Skeleton } from '../ui'

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

async function loadDashboardData() {
  const [brands, campaigns] = await Promise.all([marketingApi.brands(), marketingApi.campaigns()])
  const libraries = await Promise.all(brands.map((brand) => marketingApi.assets(brand.id)))
  return {
    brands,
    campaigns,
    assetCount: libraries.reduce((total, assets) => total + assets.length, 0),
  }
}

export function DashboardPage({ user }: { user: User }) {
  const [brands, setBrands] = useState<Brand[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [assetCount, setAssetCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    loadDashboardData()
      .then((data) => {
        setBrands(data.brands)
        setCampaigns(data.campaigns)
        setAssetCount(data.assetCount)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadDashboardData()
      .then((data) => {
        setBrands(data.brands)
        setCampaigns(data.campaigns)
        setAssetCount(data.assetCount)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [])

  const posts = useMemo(() => campaigns.flatMap((campaign) => {
    const entries = campaign.plan?.posts ?? campaign.plan?.schedule ?? []
    return entries.map((post) => ({ ...post, campaign }))
  }).filter((post) => post.scheduledAt || post.date).sort((a, b) => {
    const dateA = a.scheduledAt ?? `${a.date ?? ''}T${a.time ?? '00:00'}`
    const dateB = b.scheduledAt ?? `${b.date ?? ''}T${b.time ?? '00:00'}`
    return dateA.localeCompare(dateB)
  }).slice(0, 4), [campaigns])

  return (
    <div className="mk-page mk-dashboard">
      <section className="mk-dashboard-hero mk-reveal">
        <div>
          <p className="mk-eyebrow">{greeting()}, {user.name.split(' ')[0] || 'creator'}</p>
          <h1>O que sua marca<br />vai dizer agora?</h1>
          <p>Transforme o próximo tema em uma narrativa completa — da estratégia ao criativo.</p>
          <div className="mk-dashboard-hero__actions">
            <Link href={brands.length ? '/app/campaigns/new' : '/app/brands/new'} className="mk-button mk-button--primary">
              <Megaphone /> <span>{brands.length ? 'Planejar campanha' : 'Criar primeira marca'}</span> <ArrowRight />
            </Link>
            <Link href="/app/studio" className="mk-button mk-button--secondary"><WandSparkles /><span>Criar imagem</span></Link>
          </div>
        </div>
        <div className="mk-dashboard-hero__art" aria-hidden="true">
          <span className="mk-orbit mk-orbit--one" />
          <span className="mk-orbit mk-orbit--two" />
          <div className="mk-hero-ticket"><Sparkles /><strong>ideia</strong><small>pronta para ganhar forma</small></div>
          <div className="mk-hero-palette"><i /><i /><i /><i /></div>
        </div>
      </section>

      {error ? <InlineError message={error} retry={load} /> : null}

      <section className="mk-overview mk-reveal mk-reveal--delay">
        <div className="mk-section-heading">
          <div><p className="mk-eyebrow">Visão de hoje</p><h2>Seu estúdio em movimento</h2></div>
        </div>
        {loading ? <Skeleton rows={3} /> : (
          <div className="mk-stat-strip">
            <Link href="/app/brands"><Shapes /><span><strong>{brands.length}</strong><small>{brands.length === 1 ? 'marca pronta' : 'marcas prontas'}</small></span><ArrowRight /></Link>
            <Link href="/app/campaigns"><Megaphone /><span><strong>{campaigns.length}</strong><small>{campaigns.length === 1 ? 'campanha' : 'campanhas'}</small></span><ArrowRight /></Link>
            <Link href="/app/library"><Images /><span><strong>{assetCount}</strong><small>{assetCount === 1 ? 'ativo organizado' : 'ativos organizados'}</small></span><ArrowRight /></Link>
          </div>
        )}
      </section>

      <div className="mk-dashboard-grid">
        <section className="mk-dashboard-section">
          <div className="mk-section-heading">
            <div><p className="mk-eyebrow">Próximas publicações</p><h2>Na agenda</h2></div>
            <Link href="/app/campaigns">Ver campanhas <ArrowRight /></Link>
          </div>
          {loading ? <Skeleton rows={4} /> : posts.length ? (
            <div className="mk-agenda-list">
              {posts.map((post, index) => {
                const dateValue = post.scheduledAt ?? `${post.date ?? ''}T${post.time ?? '12:00'}`
                const date = new Date(dateValue)
                return (
                  <Link href={`/app/campaigns/${post.campaign.id}`} key={`${post.campaign.id}-${post.id ?? index}`} className="mk-agenda-row">
                    <span className="mk-agenda-date"><strong>{Number.isNaN(date.getTime()) ? '—' : date.getDate()}</strong><small>{Number.isNaN(date.getTime()) ? 'sem data' : date.toLocaleDateString('pt-BR', { month: 'short' })}</small></span>
                    <span><strong>{post.title || post.pillar || post.campaign.name}</strong><small>{post.channel || post.campaign.channels?.[0] || 'Canal a definir'} · {post.time || (!Number.isNaN(date.getTime()) ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'horário livre')}</small></span>
                    <ArrowRight />
                  </Link>
                )
              })}
            </div>
          ) : (
            <EmptyState compact icon={CalendarDays} title="Sua agenda ainda respira" description="Crie um plano para transformar ideias em uma cadência consistente." action={{ href: brands.length ? '/app/campaigns/new' : '/app/brands/new', label: brands.length ? 'Planejar campanha' : 'Criar marca' }} />
          )}
        </section>

        <section className="mk-dashboard-section mk-brand-queue">
          <div className="mk-section-heading">
            <div><p className="mk-eyebrow">Contextos</p><h2>Marcas recentes</h2></div>
            <Link href="/app/brands">Ver todas <ArrowRight /></Link>
          </div>
          {loading ? <Skeleton rows={3} /> : brands.length ? (
            <div className="mk-brand-mini-list">
              {brands.slice(0, 4).map((brand, index) => (
                <Link href={`/app/brands/${brand.id}`} key={brand.id}>
                  <span className="mk-brand-monogram" style={{ '--brand-color': brand.palette?.[0] ?? ['#8f6cff', '#f06f5b', '#34aa75'][index % 3] } as React.CSSProperties}>{brand.name.slice(0, 2).toUpperCase()}</span>
                  <span><strong>{brand.name}</strong><small>{brand.industry || 'Identidade em construção'}</small></span>
                  <ArrowRight />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState compact icon={Shapes} title="Uma marca dá o tom" description="Registre voz, paleta e público para a IA criar com contexto." action={{ href: '/app/brands/new', label: 'Criar marca' }} />
          )}
        </section>
      </div>
    </div>
  )
}
