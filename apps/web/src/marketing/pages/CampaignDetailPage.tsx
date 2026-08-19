import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Copy, Download, ImagePlus, ListFilter, Megaphone, Plus, Search, ShieldCheck, Sparkles, Target, WandSparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { marketingApi, ApiError, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { CampaignLifecyclePanel, CreativeTestBoardPanel, MeasuredProfileProposal } from '../campaign-lifecycle'
import { Link } from '../routes'
import type { Campaign, CampaignCreativeVariant, CampaignPlacement, CampaignPlan, CampaignPost, CampaignPlacementPreset, GenerationAspectRatio } from '../types'
import { Button, InlineError, PageHeader, Segmented, Skeleton, type Notify } from '../ui'

const generationSteps = [
  ['Analisando a marca', 'Reunindo voz, público, oferta e diretrizes.'],
  ['Definindo os temas', 'Organizando os assuntos que sustentam a campanha.'],
  ['Distribuindo as publicações', 'Escolhendo datas, horários, canais e formatos.'],
  ['Escrevendo as publicações', 'Preparando texto, chamada para ação e direção criativa.'],
] as const

const MAX_BULK_CREATIVE_CALLS = 4

const sleep = (ms: number) => new Promise<void>((resolve) => {
  window.setTimeout(resolve, ms)
})

async function recoverCampaignAfterDrop(campaignId: string) {
  // Cloudflare/tunnel often cancels long requests while the origin keeps
  // persisting. Give the in-flight work a moment, then read the latest state.
  for (const delay of [1_200, 2_400, 4_000]) {
    await sleep(delay)
    try {
      return await marketingApi.campaign(campaignId)
    } catch {
      // keep polling briefly
    }
  }
  return marketingApi.campaign(campaignId)
}

function isTransientRequestError(error: unknown) {
  if (!(error instanceof Error)) return true
  if (error instanceof ApiError) {
    return error.status === 0 || error.status >= 500 || error.status === 408 || error.status === 409 || error.status === 524
  }
  return /failed to fetch|network|abort|timeout|context canceled|ended abruptly/i.test(error.message)
}

const placementLabels: Record<CampaignPlacement, string> = {
  'instagram-feed': 'Instagram feed',
  'instagram-story': 'Instagram story',
  'instagram-reels': 'Instagram reels',
  'linkedin-feed-square': 'LinkedIn quadrado',
  'linkedin-feed-landscape': 'LinkedIn horizontal',
  'tiktok-video': 'TikTok vertical',
  'facebook-feed': 'Facebook feed',
  'facebook-story': 'Facebook story',
  'pinterest-pin': 'Pinterest pin',
  'youtube-video': 'YouTube vídeo',
  'youtube-shorts': 'YouTube shorts',
  'social-feed': 'Feed social',
  custom: 'Formato personalizado',
}

const channelPlacementFallback: Record<string, Array<[CampaignPlacement, GenerationAspectRatio]>> = {
  instagram: [['instagram-feed', '4:5'], ['instagram-story', '9:16'], ['instagram-reels', '9:16']],
  linkedin: [['linkedin-feed-square', '1:1'], ['linkedin-feed-landscape', '16:9']],
  tiktok: [['tiktok-video', '9:16']],
  facebook: [['facebook-feed', '1:1'], ['facebook-story', '9:16']],
  pinterest: [['pinterest-pin', '2:3']],
  youtube: [['youtube-video', '16:9'], ['youtube-shorts', '9:16']],
}

function inferredAspectRatio(post: CampaignPost): GenerationAspectRatio {
  const value = `${post.channel ?? ''} ${post.format ?? ''}`.toLocaleLowerCase('pt-BR')
  if (/story|stories|reels|tiktok|short|vertical/.test(value)) return '9:16'
  if (/youtube|banner|widescreen|horizontal/.test(value)) return '16:9'
  if (/pin|pinterest/.test(value)) return '2:3'
  if (/instagram/.test(value)) return '4:5'
  return '1:1'
}

function fallbackPlacements(post: CampaignPost): CampaignPlacementPreset[] {
  const channel = (post.channel ?? '').toLocaleLowerCase('pt-BR')
  const presets = Object.entries(channelPlacementFallback).find(([key]) => channel.includes(key))?.[1]
    ?? [['social-feed', inferredAspectRatio(post)] as [CampaignPlacement, GenerationAspectRatio]]
  return presets.map(([placement, aspectRatio]) => ({
    placement,
    aspectRatio,
    channel: post.channel ?? 'Social',
    label: placementLabels[placement],
    width: aspectRatio === '16:9' ? 1920 : aspectRatio === '9:16' ? 1080 : aspectRatio === '4:5' ? 1080 : aspectRatio === '2:3' ? 1000 : 1080,
    height: aspectRatio === '16:9' ? 1080 : aspectRatio === '9:16' ? 1920 : aspectRatio === '4:5' ? 1350 : aspectRatio === '2:3' ? 1500 : 1080,
  }))
}

function placementsForPost(post: CampaignPost) {
  return post.suggestedPlacements?.length ? post.suggestedPlacements : fallbackPlacements(post)
}

function creativeVariantsForPost(post: CampaignPost): CampaignCreativeVariant[] {
  if (post.creativeVariants?.length) return post.creativeVariants
  const source = post.creativeUrl ?? post.creativeAsset?.url ?? post.creativeAsset?.contentUrl ?? post.creativeAsset?.dataUrl
  const assetId = post.creativeAssetId ?? post.creativeAsset?.id
  if (!source || !assetId) return []
  return [{
    id: `legacy-${assetId}`,
    assetId,
    placement: 'custom',
    aspectRatio: inferredAspectRatio(post),
    url: source,
    includeLogo: false,
  }]
}

function missingPlacementsForPost(post: CampaignPost) {
  const existing = new Set(creativeVariantsForPost(post).map((variant) => `${variant.placement}:${variant.aspectRatio}`))
  return placementsForPost(post).filter((placement) => !existing.has(`${placement.placement}:${placement.aspectRatio}`))
}

function postDate(post?: CampaignPost) {
  if (!post) return ''
  return post.scheduledAt ?? (post.date ? `${post.date}T${post.time ?? '12:00'}` : '')
}

function dateKey(value: Date | string) {
  if (typeof value === 'string') return value.slice(0, 10)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function readableDate(post: CampaignPost) {
  const value = postDate(post)
  if (!value) return 'Data não definida'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

function readableTime(post: CampaignPost) {
  if (post.time) return post.time
  const value = postDate(post)
  if (!value) return 'Horário não definido'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Horário não definido' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function fullDate(value: string) {
  const date = new Date(`${value}T12:00`)
  if (Number.isNaN(date.getTime())) return value
  const label = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return `${label.charAt(0).toLocaleUpperCase('pt-BR')}${label.slice(1)}`
}

function statusLabel(value?: string) {
  const normalized = value?.toLocaleLowerCase('pt-BR')
  if (normalized === 'ready') return 'Criativo pronto'
  if (normalized === 'scheduled') return 'Agendada'
  if (normalized === 'published') return 'Publicada'
  if (normalized === 'draft') return 'Planejada'
  return value || 'Planejada'
}

function campaignStatusLabel(value: string | undefined, hasPlan: boolean) {
  if (value?.toLocaleLowerCase('pt-BR') === 'draft') return 'Briefing'
  if (value?.toLocaleLowerCase('pt-BR') === 'ready') return 'Plano pronto'
  return value || (hasPlan ? 'Plano pronto' : 'Briefing')
}

function chronologicalPosts(posts: CampaignPost[]) {
  return [...posts].sort((left, right) => {
    const leftDate = postDate(left)
    const rightDate = postDate(right)
    if (!leftDate) return rightDate ? 1 : 0
    if (!rightDate) return -1
    return leftDate.localeCompare(rightDate)
  })
}

function postsForCampaign(campaign: Campaign) {
  return campaign.posts ?? campaign.plan?.posts ?? campaign.plan?.schedule ?? []
}

function preferredPost(posts: CampaignPost[]) {
  const sorted = chronologicalPosts(posts)
  const dated = sorted.filter((post) => Boolean(postDate(post)))
  const today = dateKey(new Date())
  return dated.find((post) => dateKey(postDate(post)) >= today) ?? dated.at(-1) ?? sorted[0]
}

function hashtagText(value?: string[] | string) {
  if (Array.isArray(value)) return value.map((tag) => tag.startsWith('#') ? tag : `#${tag}`).join(' ')
  return value ?? ''
}

function utmText(value?: string | Record<string, string>) {
  if (!value) return ''
  if (typeof value === 'string') return value
  return Object.entries(value).map(([key, entry]) => `${key}=${entry}`).join(' · ')
}

function kpiText(value?: string[] | Record<string, string> | string) {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.join(' · ')
  return Object.entries(value).map(([key, entry]) => `${key}: ${entry}`).join(' · ')
}

function CalendarView({ posts, initialDate, campaignId, brandId, selectedPostId, creativeLoadingId, onSelectPost, onGenerateCreative, onCopy }: {
  posts: CampaignPost[]
  initialDate?: string
  campaignId: string
  brandId: string
  selectedPostId: string
  creativeLoadingId: string
  onSelectPost: (postId: string) => void
  onGenerateCreative: (postId: string) => void
  onCopy: (text: string) => void
}) {
  const [month, setMonth] = useState(() => {
    const date = initialDate ? new Date(`${initialDate.slice(0, 10)}T12:00`) : new Date()
    return Number.isNaN(date.getTime()) ? new Date() : date
  })
  const [selectedDate, setSelectedDate] = useState(() => initialDate?.slice(0, 10) ?? '')

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const start = new Date(first)
    start.setDate(first.getDate() - first.getDay())
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      return date
    })
  }, [month])

  const postsByDay = useMemo(() => posts.reduce<Record<string, CampaignPost[]>>((map, post) => {
    const key = dateKey(postDate(post))
    if (key) (map[key] ??= []).push(post)
    return map
  }, {}), [posts])

  const selectedDayPosts = selectedDate ? postsByDay[selectedDate] ?? [] : posts.filter((post) => !postDate(post))
  const selectedPost = selectedDayPosts.find((post) => post.id === selectedPostId) ?? selectedDayPosts[0]
  const undatedPosts = posts.filter((post) => !postDate(post))
  const rawMonthLabel = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const monthLabel = `${rawMonthLabel.charAt(0).toLocaleUpperCase('pt-BR')}${rawMonthLabel.slice(1)}`

  const chooseDay = (key: string, entries: CampaignPost[]) => {
    const chosenDate = new Date(`${key}T12:00`)
    if (!Number.isNaN(chosenDate.getTime()) && (chosenDate.getMonth() !== month.getMonth() || chosenDate.getFullYear() !== month.getFullYear())) {
      setMonth(new Date(chosenDate.getFullYear(), chosenDate.getMonth(), 1))
    }
    setSelectedDate(key)
    if (entries[0]) onSelectPost(entries[0].id)
  }

  const choosePost = (post: CampaignPost) => {
    setSelectedDate(dateKey(postDate(post)))
    onSelectPost(post.id)
  }

  const showMonth = (nextMonth: Date) => {
    const normalized = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), 1)
    setMonth(normalized)
    const prefix = `${normalized.getFullYear()}-${String(normalized.getMonth() + 1).padStart(2, '0')}`
    const firstPost = chronologicalPosts(posts).find((post) => dateKey(postDate(post)).startsWith(prefix))
    const nextDate = firstPost ? dateKey(postDate(firstPost)) : dateKey(normalized)
    setSelectedDate(nextDate)
    if (firstPost) onSelectPost(firstPost.id)
  }

  const goToToday = () => {
    const today = new Date()
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    chooseDay(dateKey(today), postsByDay[dateKey(today)] ?? [])
  }

  return (
    <section className="mk-calendar-section mk-reveal">
      <div className="mk-calendar-layout">
        <div className="mk-calendar-board">
          <div className="mk-calendar-toolbar">
            <h2 aria-live="polite">{monthLabel}</h2>
            <div><button type="button" onClick={() => showMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Ver mês anterior"><ChevronLeft /></button><button type="button" onClick={goToToday} aria-label="Ir para hoje">Hoje</button><button type="button" onClick={() => showMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Ver próximo mês"><ChevronRight /></button></div>
          </div>
          <div className="mk-calendar-scroll">
            <table className="mk-calendar-table">
              <caption className="visually-hidden">Calendário de publicações de {monthLabel}</caption>
              <thead><tr>{['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead>
              <tbody>{Array.from({ length: 6 }, (_, week) => (
                <tr key={week}>{days.slice(week * 7, week * 7 + 7).map((day) => {
                  const key = dateKey(day)
                  const entries = postsByDay[key] ?? []
                  const outside = day.getMonth() !== month.getMonth()
                  const today = key === dateKey(new Date())
                  const selected = key === selectedDate
                  return (
                    <td key={key} className={`${outside ? 'is-outside' : ''} ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}>
                      <button className="mk-calendar-date" type="button" onClick={() => chooseDay(key, entries)} aria-label={`${fullDate(key)}${entries.length ? `, ${entries.length} ${entries.length === 1 ? 'publicação' : 'publicações'}` : ', nenhuma publicação'}`} aria-current={today ? 'date' : undefined}>
                        <time dateTime={key}>{day.getDate()}</time>{entries.length ? <span>{entries.length}</span> : null}
                      </button>
                      <div className="mk-calendar-events">
                        {entries.slice(0, 3).map((post) => <button type="button" className={`mk-calendar-event ${post.id === selectedPostId ? 'is-active' : ''}`} key={post.id} onClick={() => choosePost(post)} aria-label={`${fullDate(key)}, ${readableTime(post)}, ${post.channel || 'canal não definido'}, ${post.title || post.pillar || 'publicação sem título'}`}><small>{readableTime(post)}</small><strong>{post.title || post.pillar || 'Publicação sem título'}</strong><em>{post.channel || 'Canal não definido'}</em></button>)}
                        {entries.length > 3 ? <button type="button" className="mk-calendar-more" onClick={() => chooseDay(key, entries)}>Ver mais {entries.length - 3}</button> : null}
                      </div>
                    </td>
                  )
                })}</tr>
              ))}</tbody>
            </table>
          </div>
          {undatedPosts.length ? <button type="button" className={`mk-calendar-undated ${selectedDate === '' ? 'is-active' : ''}`} onClick={() => { setSelectedDate(''); onSelectPost(undatedPosts[0].id) }}><CalendarDays /><span><strong>Sem data definida</strong><small>{undatedPosts.length} {undatedPosts.length === 1 ? 'publicação precisa' : 'publicações precisam'} ser agendada{undatedPosts.length === 1 ? '' : 's'}.</small></span><ChevronRight /></button> : null}
        </div>

        <aside className="mk-calendar-inspector" aria-live="polite">
          <header><span><small>{selectedDate ? fullDate(selectedDate) : 'Sem data definida'}</small><strong>{selectedDayPosts.length} {selectedDayPosts.length === 1 ? 'publicação' : 'publicações'}</strong></span></header>
          {selectedDayPosts.length > 1 ? <div className="mk-day-publications">{selectedDayPosts.map((post) => <button type="button" key={post.id} className={post.id === selectedPost?.id ? 'is-active' : ''} onClick={() => onSelectPost(post.id)}><span><strong>{post.title || post.pillar || 'Publicação sem título'}</strong><small>{readableTime(post)} · {post.channel || 'Canal não definido'}</small></span><ChevronRight /></button>)}</div> : null}
          {selectedPost ? <PostDetail post={selectedPost} campaignId={campaignId} brandId={brandId} generatingCreative={creativeLoadingId === selectedPost.id} onGenerateCreative={onGenerateCreative} onCopy={onCopy} /> : <div className="mk-calendar-empty"><CalendarDays /><strong>Nenhuma publicação neste dia</strong><p>Escolha um dia com conteúdo para conferir o texto e os criativos.</p></div>}
        </aside>
      </div>
    </section>
  )
}

function PostDetail({ post, campaignId, brandId, generatingCreative, onGenerateCreative, onCopy }: {
  post: CampaignPost
  campaignId?: string
  brandId?: string
  generatingCreative?: boolean
  onGenerateCreative?: (postId: string) => void
  onCopy?: (text: string) => void
}) {
  const copy = post.copy ?? post.caption ?? ''
  const creative = post.creativeBrief ?? post.briefing ?? ''
  const variants = creativeVariantsForPost(post)
  const missingFormats = missingPlacementsForPost(post).length
  const content = (
    <>
      <div className="mk-post-card__copy"><p>{copy || 'Texto ainda não definido.'}</p>{copy && onCopy ? <button type="button" onClick={() => onCopy(copy)}><Copy /> Copiar texto</button> : null}</div>
      <div className="mk-post-card__details">
        {post.hook ? <span><small>Abertura</small><strong>{post.hook}</strong></span> : null}
        {post.cta ? <span><small>Chamada para ação</small><strong>{post.cta}</strong></span> : null}
        {hashtagText(post.hashtags) ? <span><small>Hashtags</small><strong>{hashtagText(post.hashtags)}</strong></span> : null}
        {creative ? <span><small>Direção criativa</small><strong>{creative}</strong></span> : null}
      </div>
      {(post.altText || post.utm) ? <details className="mk-post-advanced"><summary>Acessibilidade e rastreamento <ChevronRight /></summary><div>{post.altText ? <span><small>Texto alternativo</small><strong>{post.altText}</strong></span> : null}{post.utm ? <span><small>Parâmetros UTM</small><strong>{utmText(post.utm)}</strong></span> : null}</div></details> : null}
      {variants.length ? (
        <section className="mk-creative-variants">
          <header>
            <span><strong>Criativos · {variants.length} de {placementsForPost(post).length} {placementsForPost(post).length === 1 ? 'formato pronto' : 'formatos prontos'}</strong><small>Selecione uma imagem para ampliar, editar ou baixar.</small></span>
            {missingFormats > 0 && onGenerateCreative ? <Button type="button" variant="secondary" loading={generatingCreative} onClick={() => onGenerateCreative(post.id)}><Sparkles /><span>Gerar {missingFormats} {missingFormats === 1 ? 'formato restante' : 'formatos restantes'}</span></Button> : null}
          </header>
          <div className="mk-creative-variants__grid">
            {variants.map((variant) => {
              const label = placementLabels[variant.placement] ?? variant.placement
              const studioUrl = campaignId
                ? `/app/studio?${new URLSearchParams({
                    ...(brandId ? { brand: brandId } : {}),
                    campaign: campaignId,
                    post: post.id,
                    creative: variant.assetId,
                  }).toString()}`
                : undefined
              return (
                <article className="mk-creative-variant" key={variant.id}>
                  <button
                    type="button"
                    className="mk-creative-variant__image"
                    aria-label={`Ampliar ${label}`}
                    data-previewable="true"
                    data-preview-src={variant.url}
                    data-preview-name={`${post.title || 'Criativo'} · ${label}`}
                    data-preview-meta={`${variant.aspectRatio}${variant.includeLogo ? ' · logo aplicada' : ''}`}
                    data-download-url={variant.url}
                    data-studio-url={studioUrl}
                  >
                    <img
                      src={variant.url}
                      alt={post.altText || `${label} de ${post.title || 'campanha'}`}
                      loading="lazy"
                    />
                    {variant.includeLogo ? <span className="mk-creative-variant__logo"><ShieldCheck /> Logo original aplicada</span> : null}
                  </button>
                  <div className="mk-creative-variant__meta"><span><strong>{label}</strong><small>{variant.aspectRatio}{variant.width && variant.height ? ` · ${variant.width} × ${variant.height}` : ''}</small></span><div>{studioUrl ? <Link href={studioUrl}><WandSparkles /> Editar no Studio</Link> : null}<a href={variant.url} download={`${post.title || 'criativo'}-${variant.aspectRatio}`}><Download /> Baixar</a></div></div>
                </article>
              )
            })}
          </div>
        </section>
      ) : onGenerateCreative ? <div className="mk-post-generate"><span><ImagePlus /><span><strong>Criativos ainda não gerados</strong><small>Vamos usar os produtos, as referências e a logo original da marca.</small></span></span><Button type="button" variant="secondary" loading={generatingCreative} onClick={() => onGenerateCreative(post.id)}><Sparkles /><span>Gerar criativos ({placementsForPost(post).length})</span></Button></div> : null}
    </>
  )

  return (
    <article className="mk-post-card">
      <header><span className="mk-post-card__number">{postDate(post) ? new Date(postDate(post)).getDate() : '•'}</span><span><small>{readableDate(post)} · {readableTime(post)}</small><h3>{post.title || post.pillar || 'Publicação sem título'}</h3><p>{post.channel || 'Canal não definido'} {post.format ? `· ${post.format}` : ''}</p></span><span className="mk-status is-ready">{statusLabel(post.status)}</span></header>
      {content}
    </article>
  )
}

function OverviewView({ campaign, plan, posts, pillars, existingCreativeCount, missingCreativeCount, selectedPostId, onSelectPost, onViewPosts }: {
  campaign: Campaign
  plan?: CampaignPlan | null
  posts: CampaignPost[]
  pillars: NonNullable<CampaignPlan['pillars']>
  existingCreativeCount: number
  missingCreativeCount: number
  selectedPostId: string
  onSelectPost: (postId: string) => void
  onViewPosts: () => void
}) {
  const sortedPosts = chronologicalPosts(posts)
  const nextPosts = [
    ...sortedPosts.filter((post) => postDate(post) && dateKey(postDate(post)) >= dateKey(new Date())),
    ...sortedPosts.filter((post) => !postDate(post) || dateKey(postDate(post)) < dateKey(new Date())),
  ].slice(0, 3)
  const period = campaign.startDate
    ? `${new Date(`${campaign.startDate.slice(0, 10)}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}${campaign.endDate ? ` — ${new Date(`${campaign.endDate.slice(0, 10)}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}` : ''}`
    : 'Não informado'
  const strategyBody = plan?.strategy || plan?.rationale || 'O plano reúne a voz da marca, o objetivo e a frequência adequada para cada canal.'
  const strategyNotes = [
    ['Público', plan?.audienceInsight],
    ['Conversão', plan?.conversionStrategy],
    ['Direção criativa', plan?.creativeDirection],
    ['Frequência', plan?.cadenceRationale],
    ['Por que este plano', plan?.rationale && plan.rationale !== plan.strategy && plan.rationale !== strategyBody ? plan.rationale : undefined],
    ['Métricas de sucesso', kpiText(plan?.kpis)],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]))
    .filter(([label, value]) => !(label === 'Conversão' && value === strategyBody))
  const totalCreatives = existingCreativeCount + missingCreativeCount
  const metaParts = [
    period !== 'Não informado' ? period : null,
    campaign.frequency || null,
    campaign.channels?.length ? campaign.channels.join(', ') : null,
    posts.length ? `${posts.length} ${posts.length === 1 ? 'publicação' : 'publicações'}` : null,
    totalCreatives
      ? `${existingCreativeCount} de ${totalCreatives} ${totalCreatives === 1 ? 'criativo' : 'criativos'}`
      : null,
  ].filter((part): part is string => Boolean(part))

  const visiblePillars = pillars.slice(0, 4)
  const extraPillars = pillars.slice(4)
  const renderPillar = (pillar: (typeof pillars)[number], index: number) => {
    const item = typeof pillar === 'string' ? { name: pillar, description: '' } : pillar
    return (
      <article key={`${item.name ?? item.title}-${index}`}>
        <h3>{item.name ?? item.title ?? `Tema ${index + 1}`}</h3>
      </article>
    )
  }

  return (
    <div className="mk-overview mk-reveal">
      <section className="mk-ficha mk-strategy-lead">
        <h2>{plan?.bigIdea || plan?.summary || 'Direção da campanha'}</h2>
        <p>{strategyBody}</p>
        {metaParts.length ? <p className="mk-campaign-meta">{metaParts.join(' · ')}</p> : null}
      </section>

      {pillars.length ? (
        <section className="mk-ficha mk-pillars">
          <div className="mk-section-heading">
            <div>
              <h2>{pillars.length === 1 ? 'Tema da campanha' : 'Temas da campanha'}</h2>
            </div>
          </div>
          <div className="mk-ficha__list">
            {visiblePillars.map((pillar, index) => renderPillar(pillar, index))}
          </div>
          {extraPillars.length ? (
            <details className="mk-ficha__more">
              <summary>Mais {extraPillars.length} {extraPillars.length === 1 ? 'tema' : 'temas'}</summary>
              <div className="mk-ficha__list">
                {extraPillars.map((pillar, index) => renderPillar(pillar, index + visiblePillars.length))}
              </div>
            </details>
          ) : null}
        </section>
      ) : null}

      {strategyNotes.length ? (
        <section className="mk-ficha mk-strategy-disclosures">
          <div className="mk-section-heading">
            <div><h2>Contexto</h2></div>
          </div>
          <div>
            {strategyNotes.map(([label, value]) => (
              <details key={label}>
                <summary><strong>{label}</strong><ChevronRight /></summary>
                <p>{value}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      {nextPosts.length ? (
        <section className="mk-ficha mk-next-publications">
          <div className="mk-section-heading">
            <div><h2>Próximas publicações</h2></div>
            <button type="button" onClick={onViewPosts}>Ver todas <ArrowRight /></button>
          </div>
          <div>
            {nextPosts.map((post) => (
              <button type="button" key={post.id} className={post.id === selectedPostId ? 'is-active' : ''} onClick={() => { onSelectPost(post.id); onViewPosts() }}>
                <span className="mk-publication-date">
                  <strong>{postDate(post) ? new Date(postDate(post)).getDate() : '—'}</strong>
                  <small>{postDate(post) ? new Date(postDate(post)).toLocaleDateString('pt-BR', { month: 'short' }) : 'sem data'}</small>
                </span>
                <span>
                  <strong>{post.title || post.pillar || 'Publicação sem título'}</strong>
                  <small>{readableTime(post)} · {post.channel || 'Canal não definido'}</small>
                </span>
                <span className="mk-status is-ready">{statusLabel(post.status)}</span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function PublicationsView({ posts, selectedPostId, campaignId, brandId, creativeLoadingId, onSelectPost, onGenerateCreative, onCopy }: {
  posts: CampaignPost[]
  selectedPostId: string
  campaignId: string
  brandId: string
  creativeLoadingId: string
  onSelectPost: (postId: string) => void
  onGenerateCreative: (postId: string) => void
  onCopy: (text: string) => void
}) {
  const [query, setQuery] = useState('')
  const [channel, setChannel] = useState('all')
  const [creative, setCreative] = useState('all')
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const channels = useMemo(() => Array.from(new Set(posts.map((post) => post.channel).filter((value): value is string => Boolean(value)))).sort(), [posts])
  const filteredPosts = useMemo(() => chronologicalPosts(posts).filter((post) => {
    const haystack = `${post.title ?? ''} ${post.pillar ?? ''} ${post.channel ?? ''} ${post.copy ?? post.caption ?? ''}`.toLocaleLowerCase('pt-BR')
    const matchesQuery = !query.trim() || haystack.includes(query.trim().toLocaleLowerCase('pt-BR'))
    const matchesChannel = channel === 'all' || post.channel === channel
    const missing = missingPlacementsForPost(post).length
    const matchesCreative = creative === 'all' || (creative === 'ready' ? missing === 0 : missing > 0)
    return matchesQuery && matchesChannel && matchesCreative
  }), [channel, creative, posts, query])
  const selectedPost = posts.find((post) => post.id === selectedPostId) ?? filteredPosts[0]

  const choosePost = (postId: string) => {
    onSelectPost(postId)
    setMobileDetailOpen(true)
  }

  const clearFilters = () => {
    setQuery('')
    setChannel('all')
    setCreative('all')
  }

  return (
    <section className={`mk-posts-workspace mk-reveal ${mobileDetailOpen ? 'is-detail-open' : ''}`}>
      <div className="mk-publication-list">
        <header><h2>{posts.length} {posts.length === 1 ? 'publicação' : 'publicações'}</h2><small>{filteredPosts.length} {filteredPosts.length === 1 ? 'resultado' : 'resultados'}</small></header>
        <div className="mk-publication-filters">
          <label><span className="visually-hidden">Buscar publicações</span><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por título, canal ou tema" /></label>
          <div><label><span className="visually-hidden">Filtrar por canal</span><select value={channel} onChange={(event) => setChannel(event.target.value)}><option value="all">Todos os canais</option>{channels.map((entry) => <option key={entry}>{entry}</option>)}</select></label><label><span className="visually-hidden">Filtrar por criativos</span><select value={creative} onChange={(event) => setCreative(event.target.value)}><option value="all">Todos os criativos</option><option value="ready">Prontos</option><option value="pending">Pendentes</option></select></label></div>
        </div>
        <div className="mk-publication-rows">
          {filteredPosts.map((post) => {
            const ready = creativeVariantsForPost(post).length
            const total = placementsForPost(post).length
            return <button type="button" key={post.id} className={post.id === selectedPost?.id ? 'is-active' : ''} onClick={() => choosePost(post.id)}><span className="mk-publication-date"><strong>{postDate(post) ? new Date(postDate(post)).getDate() : '—'}</strong><small>{postDate(post) ? new Date(postDate(post)).toLocaleDateString('pt-BR', { month: 'short' }) : 'sem data'}</small></span><span><strong>{post.title || post.pillar || 'Publicação sem título'}</strong><small>{readableTime(post)} · {post.channel || 'Canal não definido'}</small><em>{ready} de {total} {total === 1 ? 'formato pronto' : 'formatos prontos'}</em></span><ChevronRight /></button>
          })}
          {!filteredPosts.length ? <div className="mk-publication-empty"><ListFilter /><strong>Nenhuma publicação corresponde aos filtros</strong><p>Ajuste a busca ou volte a exibir todos os canais e criativos.</p><button type="button" onClick={clearFilters}>Limpar filtros</button></div> : null}
        </div>
      </div>
      <div className="mk-publication-detail">
        <button type="button" className="mk-publication-back" onClick={() => setMobileDetailOpen(false)}><ArrowLeft /> Voltar às publicações</button>
        {selectedPost ? <PostDetail post={selectedPost} campaignId={campaignId} brandId={brandId} generatingCreative={creativeLoadingId === selectedPost.id} onGenerateCreative={onGenerateCreative} onCopy={onCopy} /> : <div className="mk-calendar-empty"><ListFilter /><strong>Selecione uma publicação</strong><p>O texto, a direção criativa e os formatos aparecem aqui.</p></div>}
      </div>
    </section>
  )
}

export function CampaignDetailPage({ campaignId, notify }: { campaignId: string; notify: Notify }) {
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [bulkGenerating, setBulkGenerating] = useState(false)
  const [bulkProgress, setBulkProgress] = useState<{ completed: number; total: number; round: number } | null>(null)
  const [creativeLoadingId, setCreativeLoadingId] = useState('')
  const [phase, setPhase] = useState(0)
  const [view, setView] = useState<'overview' | 'calendar' | 'posts'>('overview')
  const [selectedPostId, setSelectedPostId] = useState('')
  const [error, setError] = useState('')
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const timer = useRef<number | null>(null)
  const batchDialog = useRef<HTMLDialogElement>(null)

  const load = () => {
    setLoading(true)
    setError('')
    marketingApi.campaign(campaignId)
      .then((loaded) => {
        setCampaign(loaded)
        setSelectedPostId((current) => postsForCampaign(loaded).some((post) => post.id === current) ? current : preferredPost(postsForCampaign(loaded))?.id ?? '')
        if (loaded.brand) setActiveBrand({ id: loaded.brand.id, name: loaded.brand.name })
        else void marketingApi.brand(loaded.brandId).then((brand) => setActiveBrand({ id: brand.id, name: brand.name })).catch(() => undefined)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    marketingApi.campaign(campaignId)
      .then((loaded) => {
        setCampaign(loaded)
        setSelectedPostId((current) => postsForCampaign(loaded).some((post) => post.id === current) ? current : preferredPost(postsForCampaign(loaded))?.id ?? '')
        if (loaded.brand) setActiveBrand({ id: loaded.brand.id, name: loaded.brand.name })
        else void marketingApi.brand(loaded.brandId).then((brand) => setActiveBrand({ id: brand.id, name: brand.name })).catch(() => undefined)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
    return () => { if (timer.current) window.clearInterval(timer.current) }
  }, [campaignId])

  useEffect(() => {
    const name = campaign?.name || campaign?.title
    document.title = name ? `${name} · Forma` : 'Campanha · Forma'
    return () => {
      document.title = 'Forma'
    }
  }, [campaign?.name, campaign?.title])

  const generate = async () => {
    setGenerating(true)
    setError('')
    setPhase(0)
    timer.current = window.setInterval(() => setPhase((current) => Math.min(generationSteps.length - 1, current + 1)), 1800)
    try {
      const generated = await marketingApi.generateCampaign(campaignId)
      setCampaign(generated)
      setSelectedPostId(preferredPost(postsForCampaign(generated))?.id ?? '')
      setPhase(generationSteps.length - 1)
      document.querySelector<HTMLElement>('.mk-main')?.scrollTo({ top: 0, behavior: 'auto' })
      setView('overview')
      notify('Plano criado. Confira a visão geral, o calendário e as publicações.')
    } catch (generateError) {
      try {
        if (isTransientRequestError(generateError)) {
          const recovered = await recoverCampaignAfterDrop(campaignId)
          const recoveredPosts = postsForCampaign(recovered)
          if (recovered.plan || recoveredPosts.length > 0) {
            setCampaign(recovered)
            setSelectedPostId(preferredPost(recoveredPosts)?.id ?? '')
            setPhase(generationSteps.length - 1)
            document.querySelector<HTMLElement>('.mk-main')?.scrollTo({ top: 0, behavior: 'auto' })
            setView('overview')
            notify('Plano recuperado após interrupção da conexão.')
            return
          }
        }
      } catch {
        // Fall through to the explicit failure path.
      }
      const message = toMessage(generateError)
      setError(message)
      notify(message, 'error')
    } finally {
      if (timer.current) window.clearInterval(timer.current)
      timer.current = null
      setGenerating(false)
    }
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify('Texto copiado.')
    } catch {
      notify('Não foi possível copiar o texto. Selecione-o e copie manualmente.', 'error')
    }
  }

  const generateCreative = async (postId: string) => {
    setCreativeLoadingId(postId)
    const beforePost = campaign
      ? postsForCampaign(campaign).find((post) => post.id === postId)
      : undefined
    const beforeMissing = beforePost ? missingPlacementsForPost(beforePost).length : 0
    try {
      const result = await marketingApi.generateCampaignCreatives(campaignId, {
        postIds: [postId],
        skipExisting: true,
        includeLogo: true,
      })
      setCampaign(result.campaign)
      setSelectedPostId((current) => postsForCampaign(result.campaign).some((post) => post.id === current) ? current : preferredPost(postsForCampaign(result.campaign))?.id ?? '')
      if (result.failures.length) notify(`${result.generated} formatos prontos; ${result.failures.length} falharam.`, 'error')
      else notify(`${result.generated} ${result.generated === 1 ? 'formato pronto' : 'formatos prontos'} e salvos na biblioteca.`)
    } catch (creativeError) {
      try {
        if (isTransientRequestError(creativeError)) {
          const recovered = await recoverCampaignAfterDrop(campaignId)
          setCampaign(recovered)
          const recoveredPost = postsForCampaign(recovered).find((post) => post.id === postId)
          const afterMissing = recoveredPost ? missingPlacementsForPost(recoveredPost).length : beforeMissing
          const created = Math.max(0, beforeMissing - afterMissing)
          if (created > 0) {
            setSelectedPostId((current) => postsForCampaign(recovered).some((post) => post.id === current) ? current : preferredPost(postsForCampaign(recovered))?.id ?? '')
            notify(
              afterMissing > 0
                ? `${created} formatos recuperados; ${afterMissing} ainda pendentes.`
                : `${created} ${created === 1 ? 'formato recuperado' : 'formatos recuperados'} após interrupção da conexão.`,
            )
            return
          }
        }
      } catch {
        // Fall through to the explicit failure path.
      }
      notify(toMessage(creativeError), 'error')
    } finally {
      setCreativeLoadingId('')
    }
  }

  const generateAllCreatives = async () => {
    batchDialog.current?.close()
    setBulkGenerating(true)
    setError('')
    const total = missingCreativeCount
    let completed = 0
    let round = 0
    let remaining = total
    const maxRounds = Math.max(1, Math.ceil(total / MAX_BULK_CREATIVE_CALLS) + 4)
    setBulkProgress({ completed, total, round: 1 })
    try {
      while (remaining > 0 && round < maxRounds) {
        round += 1
        setBulkProgress({ completed, total, round })
        let resultCampaign: Campaign
        let generatedCount = 0
        try {
          const result = await marketingApi.generateCampaignCreatives(campaignId, {
            skipExisting: true,
            includeLogo: true,
          })
          resultCampaign = result.campaign
          generatedCount = result.generated
        } catch (roundError) {
          if (!isTransientRequestError(roundError)) throw roundError
          const recovered = await recoverCampaignAfterDrop(campaignId)
          resultCampaign = recovered
          const nextRemaining = postsForCampaign(recovered).reduce(
            (count, post) => count + missingPlacementsForPost(post).length,
            0,
          )
          generatedCount = Math.max(0, remaining - nextRemaining)
          if (generatedCount === 0 && nextRemaining >= remaining) {
            // No progress and still failing — surface the original error.
            throw roundError
          }
        }

        setCampaign(resultCampaign)
        setSelectedPostId((current) => postsForCampaign(resultCampaign).some((post) => post.id === current) ? current : preferredPost(postsForCampaign(resultCampaign))?.id ?? '')
        const resultPosts = postsForCampaign(resultCampaign)
        const nextRemaining = resultPosts.reduce((count, post) => count + missingPlacementsForPost(post).length, 0)
        completed = Math.max(completed, total - nextRemaining)
        setBulkProgress({ completed, total, round })

        if (nextRemaining <= 0) {
          remaining = 0
          break
        }
        if (generatedCount === 0 || nextRemaining >= remaining) {
          remaining = nextRemaining
          break
        }
        remaining = nextRemaining
      }

      if (remaining > 0) {
        notify(`${completed} formatos prontos; ${remaining} precisam de uma nova tentativa.`, completed ? 'success' : 'error')
      } else {
        notify(`Todos os ${total} formatos foram criados e salvos na biblioteca.`)
      }
    } catch (bulkError) {
      try {
        const recovered = await recoverCampaignAfterDrop(campaignId)
        setCampaign(recovered)
        const nextRemaining = postsForCampaign(recovered).reduce(
          (count, post) => count + missingPlacementsForPost(post).length,
          0,
        )
        const recoveredCount = Math.max(0, total - nextRemaining)
        if (recoveredCount > 0) {
          notify(
            nextRemaining > 0
              ? `${recoveredCount} formatos recuperados; ${nextRemaining} ainda pendentes.`
              : `Todos os ${total} formatos foram recuperados após interrupção da conexão.`,
          )
          return
        }
      } catch {
        // Fall through to the explicit failure path.
      }
      const message = toMessage(bulkError)
      setError(message)
      notify(message, 'error')
    } finally {
      setBulkGenerating(false)
      setBulkProgress(null)
    }
  }

  if (loading) return <div className="mk-page"><Skeleton rows={9} /></div>
  if (!campaign) return <div className="mk-page"><InlineError message={error || 'Campanha não encontrada.'} retry={load} /></div>

  const plan = campaign.plan
  const posts = postsForCampaign(campaign)
  const pillars = plan?.pillars ?? []
  const hasPlan = Boolean(plan || posts.length)
  const existingCreativeCount = posts.reduce((total, post) => total + creativeVariantsForPost(post).length, 0)
  const missingCreativeCount = posts.reduce((total, post) => total + missingPlacementsForPost(post).length, 0)

  return (
    <div className="mk-page mk-campaign-detail">
      <Link href="/app/campaigns" className="mk-back-link"><ArrowLeft /> Campanhas</Link>
      <PageHeader
        title={campaign.name || campaign.title || 'Campanha'}
        description={[
          campaignStatusLabel(campaign.status, hasPlan),
          hasPlan && missingCreativeCount ? 'criativos pendentes' : hasPlan && existingCreativeCount ? 'criativos prontos' : null,
          campaign.objective,
        ].filter(Boolean).join(' · ') || undefined}
        actions={(
          <>
            {!hasPlan ? (
              <Button onClick={() => void generate()} loading={generating}><Sparkles /><span>Criar plano da campanha</span></Button>
            ) : missingCreativeCount ? (
              <Button type="button" loading={bulkGenerating} onClick={() => batchDialog.current?.showModal()}>
                <ImagePlus /><span>Gerar criativos ({missingCreativeCount})</span>
              </Button>
            ) : null}
          </>
        )}
      />
      {error ? <InlineError message={error} retry={hasPlan ? load : undefined} /> : null}
      {bulkGenerating ? <div className="mk-bulk-progress" role="status"><span><ImagePlus /></span><span><strong>Gerando os criativos</strong><small>{bulkProgress ? `${bulkProgress.completed} de ${bulkProgress.total} criativos concluídos.` : 'Preparando a geração.'}</small></span></div> : null}

      {generating ? (
        <section className="mk-generation-state mk-reveal" aria-live="polite">
          <div>
            <h2>{generationSteps[phase][0]}</h2>
            <p>{generationSteps[phase][1]}</p>
          </div>
          <ol>{generationSteps.map(([title], index) => <li key={title} className={index < phase ? 'is-done' : index === phase ? 'is-active' : ''}><span>{index < phase ? <Check /> : index + 1}</span>{title}</li>)}</ol>
        </section>
      ) : !hasPlan ? (
        <div className="mk-brief-review">
          <section className="mk-brief-lead mk-reveal">
            <h2>Revise o briefing</h2>
            <p>Objetivo, canais, frequência e materiais — depois, o plano.</p>
          </section>
          <section className="mk-brief-facts mk-reveal mk-reveal--delay">
            <div><Target /><span><small>Objetivo</small><strong>{campaign.objective || 'Não informado'}</strong></span></div>
            <div><CalendarDays /><span><small>Frequência</small><strong>{campaign.frequency || 'Não informada'}</strong></span></div>
            <div><Megaphone /><span><small>Canais</small><strong>{campaign.channels?.join(', ') || 'Não informados'}</strong></span></div>
            <div><ImagePlus /><span><small>Materiais</small><strong>{campaign.assets?.length ?? campaign.assetIds?.length ?? 0} selecionados</strong></span></div>
            {campaign.offer ? <p><small>Oferta</small>{campaign.offer}</p> : null}
            {campaign.notes ? <p><small>Orientações adicionais</small>{campaign.notes}</p> : null}
          </section>
        </div>
      ) : (
        <>
          <div className="mk-plan-tabs">
            <Segmented
              idPrefix="campaign"
              value={view}
              onChange={(nextView) => setView(nextView as typeof view)}
              options={[
                { value: 'overview', label: 'Visão geral' },
                { value: 'calendar', label: 'Calendário' },
                { value: 'posts', label: `Publicações (${posts.length})` },
              ]}
            />
          </div>

          <div id="campaign-overview-panel" role="tabpanel" aria-labelledby="campaign-overview-tab" hidden={view !== 'overview'}>
            {view === 'overview' ? <OverviewView campaign={campaign} plan={plan} posts={posts} pillars={pillars} existingCreativeCount={existingCreativeCount} missingCreativeCount={missingCreativeCount} selectedPostId={selectedPostId} onSelectPost={setSelectedPostId} onViewPosts={() => setView('posts')} /> : null}
          </div>
          <div id="campaign-calendar-panel" role="tabpanel" aria-labelledby="campaign-calendar-tab" hidden={view !== 'calendar'}>
            {view === 'calendar' ? <CalendarView posts={posts} initialDate={postDate(posts.find((post) => post.id === selectedPostId) ?? preferredPost(posts) ?? posts[0]) || campaign.startDate} campaignId={campaign.id} brandId={campaign.brandId} selectedPostId={selectedPostId} creativeLoadingId={creativeLoadingId} onSelectPost={setSelectedPostId} onGenerateCreative={(postId) => void generateCreative(postId)} onCopy={(text) => void copyText(text)} /> : null}
          </div>
          <div id="campaign-posts-panel" role="tabpanel" aria-labelledby="campaign-posts-tab" hidden={view !== 'posts'}>
            {view === 'posts' ? <PublicationsView posts={posts} selectedPostId={selectedPostId} campaignId={campaign.id} brandId={campaign.brandId} creativeLoadingId={creativeLoadingId} onSelectPost={setSelectedPostId} onGenerateCreative={(postId) => void generateCreative(postId)} onCopy={(text) => void copyText(text)} /> : null}
          </div>
        </>
      )}

      <details
        className="mk-advanced-fields mk-brand-disclosure"
        onToggle={(event) => { if (event.currentTarget.open) setFollowUpOpen(true) }}
      >
        <summary>
          <span>
            <strong>Acompanhamento</strong>
            <small>Ciclo, resultados e testes</small>
          </span>
          <Plus aria-hidden="true" />
        </summary>
        {followUpOpen ? (
          <div className="mk-brand-disclosure__content">
            <CampaignLifecyclePanel
              campaignId={campaign.id}
              lifecycle={campaign.lifecycle}
              notify={notify}
              onAdvanced={(lifecycle) => setCampaign((current) => (current ? { ...current, lifecycle } : current))}
            />
            <MeasuredProfileProposal
              campaignId={campaign.id}
              brandId={campaign.brandId}
              lifecycle={campaign.lifecycle}
              notify={notify}
            />
            <CreativeTestBoardPanel
              brandId={campaign.brandId}
              campaignId={campaign.id}
              notify={notify}
            />
          </div>
        ) : null}
      </details>
      <dialog ref={batchDialog} className="mk-batch-dialog" aria-labelledby="mk-batch-title" aria-describedby="mk-batch-description" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        <div>
          <header><span><small>Criativos da campanha</small><strong id="mk-batch-title">Gerar todos os criativos?</strong></span><button type="button" aria-label="Fechar" onClick={() => batchDialog.current?.close()}><X /></button></header>
          <div className="mk-batch-dialog__body">
            <p id="mk-batch-description">Vamos criar os {missingCreativeCount} formatos pendentes para os canais da campanha. Você poderá acompanhar o progresso nesta página.</p>
            <dl><div><dt>Pendentes</dt><dd>{missingCreativeCount}</dd></div><div><dt>Prontos</dt><dd>{existingCreativeCount}</dd></div></dl>
            <span className="mk-batch-dialog__assurance"><ShieldCheck /><span><strong>Logo original preservada</strong><small>Quando a marca tiver uma logo, aplicaremos o arquivo original ao criativo.</small></span></span>
          </div>
          <footer><button type="button" className="mk-button mk-button--quiet" onClick={() => batchDialog.current?.close()}><span>Cancelar</span></button><Button type="button" disabled={!missingCreativeCount} onClick={() => void generateAllCreatives()}><Sparkles /><span>Gerar {missingCreativeCount} criativos</span></Button></footer>
        </div>
      </dialog>
    </div>
  )
}
