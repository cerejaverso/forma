import { ArrowRight, CalendarDays, Megaphone, Plus, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Link } from '../routes'
import type { Campaign } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton } from '../ui'

function dateRange(campaign: Campaign) {
  if (!campaign.startDate && !campaign.endDate) return 'Período em aberto'
  const format = (value?: string) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—'
  return `${format(campaign.startDate)} → ${format(campaign.endDate)}`
}

export function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    marketingApi.campaigns().then(setCampaigns).catch((loadError) => setError(toMessage(loadError))).finally(() => setLoading(false))
  }

  useEffect(() => {
    marketingApi.campaigns().then(setCampaigns).catch((loadError) => setError(toMessage(loadError))).finally(() => setLoading(false))
  }, [])

  return (
    <div className="mk-page">
      <PageHeader
        eyebrow="Estratégia que vira cadência"
        title="Campanhas"
        description="Briefings, planos e publicações em uma visão contínua — sem perder o fio da ideia."
        actions={<Link href="/app/campaigns/new" className="mk-button mk-button--primary"><Plus /><span>Nova campanha</span></Link>}
      />
      {error ? <InlineError message={error} retry={load} /> : null}
      {loading ? <Skeleton rows={5} /> : campaigns.length ? (
        <div className="mk-campaign-list mk-reveal mk-reveal--delay">
          {campaigns.map((campaign, index) => {
            const postCount = campaign.plan?.posts?.length ?? campaign.plan?.schedule?.length ?? campaign.posts?.length ?? 0
            const hasPlan = Boolean(campaign.plan || postCount)
            return (
              <Link href={`/app/campaigns/${campaign.id}`} key={campaign.id} className="mk-campaign-row">
                <span className="mk-campaign-row__number">{String(index + 1).padStart(2, '0')}</span>
                <span className="mk-campaign-row__main"><strong>{campaign.name || campaign.title || 'Campanha sem título'}</strong><small>{campaign.theme || campaign.objective || 'Tema em definição'}</small></span>
                <span className="mk-campaign-row__meta"><CalendarDays /><span><strong>{dateRange(campaign)}</strong><small>{campaign.frequency || 'Frequência a definir'}</small></span></span>
                <span className="mk-campaign-row__meta"><Target /><span><strong>{campaign.channels?.join(' · ') || 'Canal aberto'}</strong><small>{postCount ? `${postCount} publicações` : 'Aguardando plano'}</small></span></span>
                <span className={`mk-status ${hasPlan ? 'is-ready' : ''}`}>{hasPlan ? 'Plano pronto' : 'Briefing'}</span>
                <ArrowRight />
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState icon={Megaphone} title="Uma campanha é uma ideia com ritmo" description="Escolha o objetivo, traga produtos e referências; a Forma organiza narrativa, formatos e agenda." action={{ href: '/app/campaigns/new', label: 'Planejar campanha' }} />
      )}
    </div>
  )
}
