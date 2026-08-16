import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Compass,
  ExternalLink,
  FileText,
  Globe2,
  PencilLine,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import {
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TextareaHTMLAttributes,
} from 'react'
import type {
  BrandResearchEvidence,
  BrandResearchInsight,
  BrandResearchReport,
  BrandResearchSection,
  BrandResearchSnapshot,
  BrandResearchSource,
  BrandResearchStage,
  BrandResearchStatus,
} from './types'
import { MarkdownDocument } from './MarkdownDocument'
import { readingTabs, reportTabToMarkdown, type ReadingTabId } from './reportToMarkdown'
import './brand-research.css'

type LiveResearch = {
  stage?: BrandResearchStage
  draft: string
  queries: string[]
  sources: BrandResearchSource[]
  batches?: Array<{ id: string; label: string }>
}

export type BrandResearchPanelProps = {
  status: BrandResearchStatus
  report?: BrandResearchReport | null
  brandName?: string
  startedAt?: string | null
  generatedAt?: string | null
  error?: string | null
  loading?: boolean
  className?: string
  live?: LiveResearch
  revision?: BrandResearchSnapshot['revision']
  reviewStatus?: BrandResearchSnapshot['reviewStatus']
  reviewedAt?: BrandResearchSnapshot['reviewedAt']
  editedAt?: BrandResearchSnapshot['editedAt']
  saving?: boolean
  approving?: boolean
  onResearch: () => void | Promise<void>
  onSave?: (report: BrandResearchReport) => void | Promise<void>
  onApprove?: (report: BrandResearchReport) => void | Promise<void>
  onContinue?: () => void
  continueLabel?: string
  onContinueBrowsing?: () => void
  onDirtyChange?: (dirty: boolean) => void
}

type AutoTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
}

type GenericSectionKey =
  | 'positioning'
  | 'offers'
  | 'voiceAndContent'
  | 'visualIdentity'

type ReportSectionId =
  | 'executiveSummary'
  | GenericSectionKey
  | 'audienceSegments'
  | 'competitorAnalysis'
  | 'channelAnalysis'
  | 'priorities'
  | 'watchouts'
  | 'openQuestions'
  | 'sources'

type SectionDescriptor = {
  id: ReportSectionId
  label: string
  description: string
}

type Competitor = BrandResearchReport['competitorAnalysis']['competitors'][number]
type AudienceSegment = BrandResearchReport['audienceSegments'][number]
type ChannelAssessment = BrandResearchReport['channelAnalysis'][number]
type MarketingPriority = BrandResearchReport['priorities'][number]

const stageDetails: Record<BrandResearchStage, { label: string; description: string }> = {
  briefing: {
    label: 'Organizando o briefing',
    description: 'Reunindo o que você informou e definindo as perguntas da investigação.',
  },
  'official-presence': {
    label: 'Lendo a presença oficial',
    description: 'Site e perfis públicos revelam oferta, linguagem e sinais de identidade.',
  },
  'market-context': {
    label: 'Mapeando o mercado',
    description: 'A categoria, suas convenções e os movimentos relevantes entram no contexto.',
  },
  audience: {
    label: 'Aprofundando os públicos',
    description: 'Dores, desejos, objeções e gatilhos de compra estão sendo cruzados.',
  },
  competitors: {
    label: 'Comparando concorrentes',
    description: 'Posições, padrões da categoria e espaços ainda pouco explorados são confrontados.',
  },
  channels: {
    label: 'Avaliando os canais',
    description: 'Presença, papel no funil, formatos e oportunidades são organizados por canal.',
  },
  synthesis: {
    label: 'Montando o brief',
    description: 'As evidências estão virando um brief para campanhas e criativos.',
  },
  finalizing: {
    label: 'Finalizando o brief',
    description: 'Última revisão de consistência, cuidados e prioridades antes da sua leitura.',
  },
}

const evidenceLabels: Record<BrandResearchEvidence, string> = {
  fact: 'Fato',
  signal: 'Sinal',
  inference: 'Inferência',
}

const sourceTypeLabels: Record<BrandResearchSource['type'], string> = {
  'official-site': 'Site oficial',
  social: 'Rede social',
  press: 'Imprensa',
  directory: 'Diretório',
  market: 'Mercado',
  other: 'Outra fonte',
}

const baseGenericSections: Array<{ id: GenericSectionKey; label: string; description: string }> = [
  { id: 'positioning', label: 'Posicionamento', description: 'O espaço que a marca busca ocupar e defender.' },
  { id: 'offers', label: 'Oferta', description: 'Promessa, valor percebido e barreiras relevantes.' },
  { id: 'voiceAndContent', label: 'Voz e conteúdo', description: 'Como a marca articula ideias e constrói presença.' },
  { id: 'visualIdentity', label: 'Expressão visual', description: 'Códigos recorrentes de imagem, cor e composição.' },
]

function safeUrl(value: string) {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null
  } catch {
    return null
  }
}

function formatDate(value?: string | null) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function textToLines(value: string) {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)
}

function plainMarkdown(value: string) {
  return value.replace(/\*\*|__|`/g, '').replace(/^>\s?/, '').trim()
}

type DraftBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }

function parseDraft(draft: string) {
  const blocks: DraftBlock[] = []
  let paragraph: string[] = []
  let list: string[] = []

  const flushParagraph = () => {
    if (!paragraph.length) return
    blocks.push({ type: 'paragraph', text: plainMarkdown(paragraph.join(' ')) })
    paragraph = []
  }
  const flushList = () => {
    if (!list.length) return
    blocks.push({ type: 'list', items: list.map(plainMarkdown) })
    list = []
  }

  for (const rawLine of draft.split(/\r?\n/)) {
    const line = rawLine.trim()
    const heading = line.match(/^(#{1,4})\s+(.+)$/)
    const listItem = line.match(/^[-*+]\s+(.+)$/)
    if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'heading', level: heading[1].length, text: plainMarkdown(heading[2]) })
    } else if (listItem) {
      flushParagraph()
      list.push(listItem[1])
    } else if (!line) {
      flushParagraph()
      flushList()
    } else {
      flushList()
      paragraph.push(line)
    }
  }
  flushParagraph()
  flushList()
  return blocks
}

function draftHeadings(draft: string) {
  return parseDraft(draft)
    .filter((block): block is Extract<DraftBlock, { type: 'heading' }> => block.type === 'heading')
    .map((block) => block.text)
    .filter((heading, index, all) => all.indexOf(heading) === index)
}

function sourceAnchor(index: number) {
  return `brand-research-source-${index + 1}`
}

function AutoTextarea({ value, onChange, className = '', ...props }: AutoTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.style.height = '0px'
    element.style.height = `${element.scrollHeight}px`
  }, [value])

  return (
    <textarea
      {...props}
      ref={ref}
      className={`mkr-editor-textarea ${className}`.trim()}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function TextField({ label, value, onChange, multiline = false, hint }: {
  label: string
  value: string
  onChange: (value: string) => void
  multiline?: boolean
  hint?: string
}) {
  return (
    <label className="mkr-editor-field">
      <span>{label}</span>
      {multiline
        ? <AutoTextarea rows={3} value={value} onChange={onChange} />
        : <input className="mkr-editor-input" value={value} onChange={(event) => onChange(event.target.value)} />}
      {hint ? <small>{hint}</small> : null}
    </label>
  )
}

function ListField({ label, value, onChange, hint }: {
  label: string
  value: string[]
  onChange: (value: string[]) => void
  hint?: string
}) {
  return (
    <label className="mkr-editor-field mkr-editor-field--list">
      <span>{label}</span>
      <AutoTextarea rows={Math.max(2, Math.min(6, value.length || 2))} value={value.join('\n')} onChange={(next) => onChange(textToLines(next))} />
      <small>{hint || 'Uma ideia por linha.'}</small>
    </label>
  )
}

function SelectField<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}) {
  return (
    <label className="mkr-editor-field">
      <span>{label}</span>
      <select className="mkr-editor-input" value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

function SourceReferences({ sourceUrls, sources }: { sourceUrls: string[]; sources: BrandResearchSource[] }) {
  if (!sourceUrls.length) return <span className="mkr-evidence-note">Sem fonte vinculada</span>

  return (
    <span className="mkr-insight__sources" aria-label="Fontes desta observação">
      {sourceUrls.map((url, index) => {
        const source = sources.find((item) => item.url === url || safeUrl(item.url) === safeUrl(url))
        const href = safeUrl(source?.url || url)
        return href ? (
          <a key={`${url}-${index}`} href={href} target="_blank" rel="noopener noreferrer">
            {source?.title || `Fonte ${index + 1}`}<ExternalLink aria-hidden="true" />
          </a>
        ) : <span key={`${url}-${index}`}>{source?.title || `Fonte ${index + 1}`}</span>
      })}
    </span>
  )
}

function EvidenceMeta({ evidence, confidence, sourceUrls, sources }: {
  evidence?: BrandResearchEvidence
  confidence?: 'high' | 'medium' | 'low'
  sourceUrls: string[]
  sources: BrandResearchSource[]
}) {
  const confidenceLabel = confidence ? { high: 'Confiança alta', medium: 'Confiança média', low: 'Confiança baixa' }[confidence] : null
  return (
    <div className="mkr-insight__meta" aria-label="Evidência e fontes, somente leitura">
      {evidence ? <span className={`mkr-evidence mkr-evidence--${evidence}`}>{evidenceLabels[evidence]}</span> : null}
      {confidenceLabel ? <span className="mkr-evidence">{confidenceLabel}</span> : null}
      <SourceReferences sourceUrls={sourceUrls} sources={sources} />
    </div>
  )
}

function ResearchAction({ onResearch, busy, retry = false, disabled = false }: {
  onResearch: () => void | Promise<void>
  busy: boolean
  retry?: boolean
  disabled?: boolean
}) {
  const handleClick = () => {
    try {
      void Promise.resolve(onResearch()).catch(() => undefined)
    } catch {
      return
    }
  }

  return (
    <button className={`mkr-action ${retry ? 'mkr-action--secondary' : 'mkr-action--primary'}`} type="button" onClick={handleClick} disabled={busy || disabled}>
      {busy ? <span className="mkr-spinner" aria-hidden="true" /> : retry ? <RefreshCw aria-hidden="true" /> : <Search aria-hidden="true" />}
      <span>{busy ? 'Pesquisa em andamento' : retry ? 'Pesquisar novamente' : 'Pesquisar marca'}</span>
    </button>
  )
}

function IdleResearch({ brandName, onResearch, busy }: Pick<BrandResearchPanelProps, 'brandName' | 'onResearch'> & { busy: boolean }) {
  return (
    <div className="mkr-state mkr-state--idle">
      <div className="mkr-state__copy">
        <p className="mkr-kicker"><Compass aria-hidden="true" /> Briefing vivo</p>
        <h2>Antes de criar, a gente precisa entender a marca de verdade.</h2>
        <p>
          {brandName
            ? `Vamos cruzar o que você contou sobre ${brandName} com a presença pública — site, redes, concorrentes — e devolver um brief editável.`
            : 'Vamos cruzar o briefing com a presença pública da marca e devolver um brief editável, pronto para aprovar.'}
        </p>
        <ResearchAction onResearch={onResearch} busy={busy} />
        <small>Roda em segundo plano. Você pode sair e volta quando avisarmos.</small>
      </div>
      <ol className="mkr-scope" aria-label="O que a pesquisa entrega">
        <li><span>01</span><div><strong>Leitura de mercado</strong><p>Categoria, concorrentes e espaços em branco.</p></div></li>
        <li><span>02</span><div><strong>Públicos e canais</strong><p>Dores, objeções, jornada e onde aparecer.</p></div></li>
        <li><span>03</span><div><strong>Prioridades</strong><p>Cuidados e próximos testes, sem enrolação.</p></div></li>
      </ol>
    </div>
  )
}

function LiveDraft({ draft }: { draft: string }) {
  if (!draft.trim()) {
    return (
      <div className="mkr-live-empty">
        <Sparkles aria-hidden="true" />
        <p>A primeira leitura aparece aqui assim que as evidências começam a convergir.</p>
      </div>
    )
  }

  return <MarkdownDocument markdown={draft} animating aria-label="Rascunho do brief ao vivo" />
}

function RunningResearch({ live, startedAt, onContinueBrowsing }: Pick<BrandResearchPanelProps, 'live' | 'startedAt' | 'onContinueBrowsing'>) {
  const stage = live?.stage ?? 'briefing'
  const stageDetail = stageDetails[stage]
  const headings = useMemo(() => draftHeadings(live?.draft ?? ''), [live?.draft])
  const queries = useMemo(() => [...new Set(live?.queries ?? [])], [live?.queries])
  const sources = live?.sources ?? []
  const batches = live?.batches ?? []
  const started = formatDate(startedAt)
  const latestBatch = batches[batches.length - 1]

  return (
    <div className="mkr-live" aria-busy="true">
      <span className="mkr-sr-only" role="status" aria-live="polite">
        {stageDetail.label}. {latestBatch ? `${latestBatch.label} pronto.` : stageDetail.description}
      </span>
      <header className="mkr-live__header">
        <span className="mkr-orbit" aria-hidden="true"><Search /></span>
        <div>
          <p className="mkr-kicker">Processando contexto</p>
          <h2>{stageDetail.label}</h2>
          <p>
            {latestBatch && stage === 'finalizing'
              ? `${latestBatch.label} · ${batches.length}/4 lotes prontos.`
              : stageDetail.description}
            {started ? ` Começou em ${started}.` : ''}
          </p>
          <p className="mkr-live__async-note">
            Pode sair desta página — avisamos quando estiver pronto para revisar.
            {onContinueBrowsing ? (
              <>
                {' '}
                <button type="button" className="mkr-text-button" onClick={onContinueBrowsing}>
                  Continuar navegando
                </button>
              </>
            ) : null}
          </p>
        </div>
      </header>

      <div className="mkr-live__workspace">
        <nav className="mkr-live__outline" aria-label="Seções encontradas no brief">
          <p>Estrutura</p>
          {headings.length ? (
            <ol>{headings.map((heading, index) => <li key={heading}><span>{String(index + 1).padStart(2, '0')}</span>{heading}</li>)}</ol>
          ) : <small>A estrutura aparece conforme a síntese avança.</small>}
          {batches.length ? (
            <div className="mkr-live__batches" aria-label="Lotes da síntese">
              <p>Síntese</p>
              <ol>
                {batches.map((batch) => (
                  <li key={batch.id} className="is-ready"><CheckCircle2 aria-hidden="true" />{batch.label}</li>
                ))}
              </ol>
            </div>
          ) : null}
        </nav>

        <section className="mkr-live__draft" aria-label="Rascunho do brief ao vivo">
          <div className="mkr-live__draft-heading"><FileText aria-hidden="true" /><span><small>Rascunho</small><strong>Leitura em construção</strong></span></div>
          <LiveDraft draft={live?.draft ?? ''} />
        </section>

        <aside className="mkr-live__trail" aria-label="Trilha da pesquisa">
          <section>
            <header><Search aria-hidden="true" /><span><strong>Buscas</strong><small>{queries.length}</small></span></header>
            {queries.length ? <ol>{queries.slice(-8).reverse().map((query, index) => <li key={`${query}-${index}`}>{query}</li>)}</ol> : <p>Montando as primeiras consultas…</p>}
          </section>
          <section>
            <header><Globe2 aria-hidden="true" /><span><strong>Fontes</strong><small>{sources.length}</small></span></header>
            {sources.length ? (
              <ol>{sources.slice(-10).reverse().map((source, index) => {
                const href = safeUrl(source.url)
                return <li key={`${source.url}-${index}`}>{href ? <a href={href} target="_blank" rel="noopener noreferrer"><span>{source.title}</span><ExternalLink aria-hidden="true" /></a> : <span>{source.title}</span>}<small>{sourceTypeLabels[source.type]}</small></li>
              })}</ol>
            ) : <p>As fontes confirmadas entram aqui.</p>}
          </section>
        </aside>
      </div>
    </div>
  )
}

function FailedResearch({ error, onResearch, busy }: Pick<BrandResearchPanelProps, 'error' | 'onResearch'> & { busy: boolean }) {
  return (
    <div className="mkr-state mkr-state--failed" role="alert">
      <span className="mkr-error-mark" aria-hidden="true"><AlertTriangle /></span>
      <div>
        <p className="mkr-kicker">Pesquisa interrompida</p>
        <h2>O brief ainda não foi concluído.</h2>
        <p>{error?.trim() || 'Não foi possível reunir as fontes agora. Seus dados da marca continuam salvos.'}</p>
        <ResearchAction onResearch={onResearch} busy={busy} retry />
      </div>
    </div>
  )
}

function ReportSources({ sources, open = false }: { sources: BrandResearchSource[]; open?: boolean }) {
  if (!sources.length) return <p className="mkr-editor-empty">Nenhuma fonte pública foi vinculada a esta versão.</p>
  return (
    <details className="mkr-disclosure mkr-sources" open={open || undefined}>
      <summary><span><strong>Fontes consultadas</strong><small>{sources.length} {sources.length === 1 ? 'referência pública' : 'referências públicas'}</small></span><span className="mkr-disclosure__plus" aria-hidden="true" /></summary>
      <ol>
        {sources.map((source, index) => {
          const href = safeUrl(source.url)
          const host = href ? new URL(href).hostname.replace(/^www\./, '') : null
          return (
            <li id={sourceAnchor(index)} key={`${source.url}-${index}`}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div>{href ? <a href={href} target="_blank" rel="noopener noreferrer"><strong>{source.title}</strong><ExternalLink aria-hidden="true" /></a> : <strong>{source.title}</strong>}<p>{[sourceTypeLabels[source.type], host].filter(Boolean).join(' · ')}</p></div>
            </li>
          )
        })}
      </ol>
    </details>
  )
}

function InsightEditor({ insight, index, sources, onChange }: {
  insight: BrandResearchInsight
  index: number
  sources: BrandResearchSource[]
  onChange: (insight: BrandResearchInsight) => void
}) {
  return (
    <article className="mkr-insight-editor">
      <header><span>{String(index + 1).padStart(2, '0')}</span></header>
      <TextField label="Observação" value={insight.statement} onChange={(statement) => onChange({ ...insight, statement })} multiline />
      {'implication' in insight && insight.implication !== undefined ? <TextField label="Implicação" value={insight.implication} onChange={(implication) => onChange({ ...insight, implication })} multiline /> : null}
      <EvidenceMeta evidence={insight.evidence} confidence={insight.confidence} sourceUrls={insight.sourceUrls} sources={sources} />
    </article>
  )
}

function GenericSectionEditor({ title, description, section, sources, onChange }: {
  title: string
  description: string
  section: BrandResearchSection
  sources: BrandResearchSource[]
  onChange: (section: BrandResearchSection) => void
}) {
  return (
    <section className="mkr-editor-section">
      <header><h3>{title}</h3><p>{description}</p></header>
      <TextField label="Síntese" value={section.summary} onChange={(summary) => onChange({ ...section, summary })} multiline />
      <div className="mkr-editor-insights">
        <div className="mkr-editor-subheading"><strong>Observações</strong><small>{section.insights.length}</small></div>
        {section.insights.map((insight, index) => <InsightEditor key={index} insight={insight} index={index} sources={sources} onChange={(next) => onChange({ ...section, insights: section.insights.map((item, itemIndex) => itemIndex === index ? next : item) })} />)}
      </div>
    </section>
  )
}

function AudienceSegmentsEditor({ segments, sources, onChange }: {
  segments: AudienceSegment[]
  sources: BrandResearchSource[]
  onChange: (segments: AudienceSegment[]) => void
}) {
  const update = (index: number, next: AudienceSegment) => onChange(segments.map((segment, segmentIndex) => segmentIndex === index ? next : segment))
  return (
    <section className="mkr-editor-section">
      <header><h3>Segmentos de público</h3><p>Dores, objeções e gatilhos — o que muda copy e criativo.</p></header>
      <div className="mkr-editor-cards">
        {segments.map((segment, index) => (
          <article className="mkr-structured-card" key={segment.id}>
            <header><span>{String(index + 1).padStart(2, '0')}</span><strong>{segment.name}</strong></header>
            <TextField label="Nome do segmento" value={segment.name} onChange={(name) => update(index, { ...segment, name })} />
            <TextField label="Quem é e em que contexto está" value={segment.summary} onChange={(summary) => update(index, { ...segment, summary })} multiline />
            <div className="mkr-editor-grid">
              <ListField label="Dores" value={segment.pains} onChange={(pains) => update(index, { ...segment, pains })} />
              <ListField label="Objeções" value={segment.objections} onChange={(objections) => update(index, { ...segment, objections })} />
              <ListField label="Gatilhos de compra" value={segment.buyingTriggers} onChange={(buyingTriggers) => update(index, { ...segment, buyingTriggers })} />
            </div>
            <EvidenceMeta sourceUrls={segment.sourceUrls} sources={sources} />
          </article>
        ))}
      </div>
    </section>
  )
}

function CompetitorAnalysisEditor({ analysis, sources, onChange }: {
  analysis: BrandResearchReport['competitorAnalysis']
  sources: BrandResearchSource[]
  onChange: (analysis: BrandResearchReport['competitorAnalysis']) => void
}) {
  const updateCompetitor = (index: number, next: Competitor) => onChange({ ...analysis, competitors: analysis.competitors.map((competitor, competitorIndex) => competitorIndex === index ? next : competitor) })
  return (
    <section className="mkr-editor-section">
      <header><h3>Concorrentes e espaços em branco</h3><p>O que a categoria promete — e onde ainda dá para se diferenciar.</p></header>
      <TextField label="Síntese competitiva" value={analysis.summary} onChange={(summary) => onChange({ ...analysis, summary })} multiline />
      <ListField label="Espaço em branco da categoria" value={analysis.whitespace} onChange={(whitespace) => onChange({ ...analysis, whitespace })} />
      <div className="mkr-editor-cards">
        {analysis.competitors.map((competitor, index) => (
          <article className="mkr-structured-card" key={competitor.id}>
            <header><span>{String(index + 1).padStart(2, '0')}</span><strong>{competitor.name}</strong></header>
            <div className="mkr-editor-grid">
              <TextField label="Concorrente" value={competitor.name} onChange={(name) => updateCompetitor(index, { ...competitor, name })} />
              <SelectField label="Relação competitiva" value={competitor.kind} options={[{ value: 'direct', label: 'Direto' }, { value: 'indirect', label: 'Indireto' }, { value: 'aspirational', label: 'Aspiracional' }]} onChange={(kind) => updateCompetitor(index, { ...competitor, kind })} />
            </div>
            <TextField label="Site" value={competitor.website ?? ''} onChange={(website) => updateCompetitor(index, { ...competitor, website: website.trim() || null })} />
            <TextField label="Posicionamento" value={competitor.positioning} onChange={(positioning) => updateCompetitor(index, { ...competitor, positioning })} multiline />
            <ListField label="Espaços em branco" value={competitor.whitespace} onChange={(whitespace) => updateCompetitor(index, { ...competitor, whitespace })} />
            <EvidenceMeta sourceUrls={competitor.sourceUrls} sources={sources} />
          </article>
        ))}
      </div>
    </section>
  )
}

function ChannelAnalysisEditor({ channels, onChange }: {
  channels: ChannelAssessment[]
  sources: BrandResearchSource[]
  onChange: (channels: ChannelAssessment[]) => void
}) {
  const update = (index: number, next: ChannelAssessment) => onChange(channels.map((channel, channelIndex) => channelIndex === index ? next : channel))
  return (
    <section className="mkr-editor-section">
      <header><h3>Canais</h3><p>Papel no funil e formatos recomendados.</p></header>
      <div className="mkr-editor-cards">
        {channels.map((channel, index) => (
          <article className="mkr-structured-card" key={channel.id}>
            <header><span>{String(index + 1).padStart(2, '0')}</span><strong>{channel.channel}</strong></header>
            <div className="mkr-editor-grid">
              <TextField label="Canal" value={channel.channel} onChange={(value) => update(index, { ...channel, channel: value })} />
              <SelectField label="Papel no funil" value={channel.funnelRole} options={[{ value: 'awareness', label: 'Descoberta' }, { value: 'consideration', label: 'Consideração' }, { value: 'conversion', label: 'Conversão' }, { value: 'retention', label: 'Retenção' }, { value: 'multi-stage', label: 'Mais de uma etapa' }]} onChange={(funnelRole) => update(index, { ...channel, funnelRole })} />
            </div>
            <TextField label="Papel estratégico" value={channel.strategicRole} onChange={(strategicRole) => update(index, { ...channel, strategicRole })} multiline />
            <ListField label="Formatos recomendados" value={channel.recommendedFormats} onChange={(recommendedFormats) => update(index, { ...channel, recommendedFormats })} />
          </article>
        ))}
      </div>
    </section>
  )
}

function PrioritiesEditor({ priorities, onChange }: {
  priorities: MarketingPriority[]
  sources: BrandResearchSource[]
  onChange: (priorities: MarketingPriority[]) => void
}) {
  const update = (index: number, next: MarketingPriority) => onChange(priorities.map((priority, priorityIndex) => priorityIndex === index ? next : priority))
  return (
    <section className="mkr-editor-section">
      <header><h3>Prioridades</h3><p>O que fazer agora e o que vem em seguida.</p></header>
      <div className="mkr-editor-cards">
        {priorities.map((priority, index) => (
          <article className="mkr-structured-card" key={priority.id}>
            <header><span>{String(index + 1).padStart(2, '0')}</span><strong>{priority.title}</strong></header>
            <TextField label="Prioridade" value={priority.title} onChange={(title) => update(index, { ...priority, title })} />
            <TextField label="Por que isso importa" value={priority.rationale} onChange={(rationale) => update(index, { ...priority, rationale })} multiline />
            <TextField label="Próximo passo concreto" value={priority.nextStep} onChange={(nextStep) => update(index, { ...priority, nextStep })} multiline />
            <SelectField label="Horizonte" value={priority.horizon} options={[{ value: 'now', label: 'Agora' }, { value: 'next', label: 'Em seguida' }]} onChange={(horizon) => update(index, { ...priority, horizon })} />
            <ListField label="Canais envolvidos" value={priority.channels} onChange={(channels) => update(index, { ...priority, channels })} />
          </article>
        ))}
      </div>
    </section>
  )
}

function sectionDescriptors(_report: BrandResearchReport): SectionDescriptor[] {
  return [
    { id: 'executiveSummary', label: 'Leitura executiva', description: 'A síntese que orienta o brief.' },
    ...baseGenericSections.slice(0, 1),
    { id: 'audienceSegments', label: 'Segmentos', description: 'Públicos acionáveis com dores e gatilhos.' },
    ...baseGenericSections.slice(1, 2),
    { id: 'competitorAnalysis', label: 'Concorrentes', description: 'Posicionamento e espaços em branco.' },
    ...baseGenericSections.slice(2),
    { id: 'channelAnalysis', label: 'Canais', description: 'Papel no funil e formatos recomendados.' },
    { id: 'priorities', label: 'Prioridades', description: 'Ações com horizonte agora ou em seguida.' },
    { id: 'watchouts', label: 'Cuidados', description: 'Restrições e riscos acionáveis para campanha.' },
    { id: 'openQuestions', label: 'Perguntas abertas', description: 'O que ainda precisa ser confirmado.' },
    { id: 'sources', label: 'Fontes', description: 'Referências públicas utilizadas na análise.' },
  ]
}

function genericSection(report: BrandResearchReport, key: GenericSectionKey) {
  return report[key]
}

function replaceGenericSection(report: BrandResearchReport, key: GenericSectionKey, section: BrandResearchSection): BrandResearchReport {
  return { ...report, [key]: section }
}

function ReportWorkspace({ report, generatedAt, reviewStatus, reviewedAt, saving, approving, onResearch, onSave, onApprove, onContinue, continueLabel, onDirtyChange }: {
  report: BrandResearchReport
  generatedAt?: string | null
  reviewStatus?: BrandResearchSnapshot['reviewStatus']
  reviewedAt?: string | null
  saving: boolean
  approving: boolean
  onResearch: () => void | Promise<void>
  onSave?: (report: BrandResearchReport) => void | Promise<void>
  onApprove?: (report: BrandResearchReport) => void | Promise<void>
  onContinue?: () => void
  continueLabel?: string
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [draft, setDraft] = useState<BrandResearchReport>(report)
  const [baseline, setBaseline] = useState<BrandResearchReport>(report)
  const [activeSection, setActiveSection] = useState<ReportSectionId>('executiveSummary')
  const [readingTab, setReadingTab] = useState<ReadingTabId>('overview')
  const [viewMode, setViewMode] = useState<'read' | 'edit'>('read')
  const [localAction, setLocalAction] = useState<'save' | 'approve' | null>(null)
  const [actionError, setActionError] = useState('')
  const editorRef = useRef<HTMLElement>(null)

  const sections = useMemo(() => sectionDescriptors(draft), [draft])
  const availableReadingTabs = useMemo(
    () => readingTabs.filter((tab) => reportTabToMarkdown(draft, tab.id).trim().length > 0),
    [draft],
  )
  const effectiveReadingTab = availableReadingTabs.some((tab) => tab.id === readingTab)
    ? readingTab
    : (availableReadingTabs[0]?.id ?? 'overview')
  const readingMarkdown = useMemo(() => reportTabToMarkdown(draft, effectiveReadingTab), [draft, effectiveReadingTab])
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(baseline), [baseline, draft])
  const busy = saving || approving || localAction !== null
  const approved = reviewStatus === 'approved'
  const effectiveActiveSection = sections.some((section) => section.id === activeSection) ? activeSection : 'executiveSummary'

  useEffect(() => {
    onDirtyChange?.(dirty)
    return () => onDirtyChange?.(false)
  }, [dirty, onDirtyChange])

  const selectSection = (section: ReportSectionId) => {
    setActiveSection(section)
    window.requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }))
  }

  const perform = async (action: 'save' | 'approve') => {
    const callback = action === 'save' ? onSave : onApprove
    if (!callback) return
    setActionError('')
    setLocalAction(action)
    try {
      await callback(draft)
      setBaseline(draft)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Não foi possível salvar esta revisão.')
    } finally {
      setLocalAction(null)
    }
  }

  const activeDescriptor = sections.find((section) => section.id === effectiveActiveSection) ?? sections[0]
  const updateReport = <K extends keyof BrandResearchReport>(key: K, value: BrandResearchReport[K]) => setDraft((current) => ({ ...current, [key]: value }))

  const renderActiveEditor = () => {
    if (effectiveActiveSection === 'executiveSummary') {
      return <section className="mkr-editor-section"><header><h3>Leitura executiva</h3><p>A síntese que precisa caber numa conversa de 30 segundos.</p></header><TextField label="Síntese do brief" value={draft.executiveSummary} onChange={(executiveSummary) => setDraft((current) => ({ ...current, executiveSummary }))} multiline /></section>
    }
    if (effectiveActiveSection === 'watchouts') {
      return <section className="mkr-editor-section"><header><h3>Cuidados</h3><p>Restrições e riscos acionáveis para campanha e criativo.</p></header><ListField label="Cuidados" value={draft.watchouts} onChange={(watchouts) => updateReport('watchouts', watchouts)} /></section>
    }
    if (effectiveActiveSection === 'openQuestions') {
      return <section className="mkr-editor-section"><header><h3>Perguntas ainda abertas</h3><p>O que o time da marca precisa confirmar antes de virar decisão.</p></header><ListField label="Perguntas para validar" value={draft.openQuestions} onChange={(openQuestions) => setDraft((current) => ({ ...current, openQuestions }))} /></section>
    }
    if (effectiveActiveSection === 'sources') return <section className="mkr-editor-section"><header><h3>Fontes consultadas</h3><p>Somente leitura — a trilha da pesquisa fica intacta.</p></header><ReportSources sources={draft.sources} open /></section>
    if (effectiveActiveSection === 'audienceSegments') return <AudienceSegmentsEditor segments={draft.audienceSegments} sources={draft.sources} onChange={(value) => updateReport('audienceSegments', value)} />
    if (effectiveActiveSection === 'competitorAnalysis') return <CompetitorAnalysisEditor analysis={draft.competitorAnalysis} sources={draft.sources} onChange={(value) => updateReport('competitorAnalysis', value)} />
    if (effectiveActiveSection === 'channelAnalysis') return <ChannelAnalysisEditor channels={draft.channelAnalysis} sources={draft.sources} onChange={(value) => updateReport('channelAnalysis', value)} />
    if (effectiveActiveSection === 'priorities') return <PrioritiesEditor priorities={draft.priorities} sources={draft.sources} onChange={(value) => updateReport('priorities', value)} />

    const content = genericSection(draft, effectiveActiveSection as GenericSectionKey)
    return content ? <GenericSectionEditor title={activeDescriptor.label} description={activeDescriptor.description} section={content} sources={draft.sources} onChange={(section) => setDraft((current) => replaceGenericSection(current, effectiveActiveSection as GenericSectionKey, section))} /> : null
  }

  const generated = formatDate(generatedAt)
  const reviewed = formatDate(reviewedAt)
  const activeReadingLabel = availableReadingTabs.find((tab) => tab.id === effectiveReadingTab)?.label ?? 'Visão geral'

  return (
    <article className={`mkr-review-workspace ${approved && !dirty ? 'is-approved' : ''}`}>
      <header className="mkr-review-header mkr-review-header--compact">
        <div className="mkr-review-status">
          {approved && !dirty ? (
            <span className="mkr-status-chip is-approved" role="status">
              <CheckCircle2 aria-hidden="true" />
              <span>Aprovado{reviewed ? ` · ${reviewed}` : ''}</span>
            </span>
          ) : (
            <span className="mkr-status-chip">
              <ShieldCheck aria-hidden="true" />
              <span>Em revisão</span>
            </span>
          )}
          {generated ? <small>Gerado em {generated}</small> : null}
          {draft.sources.length ? <small>{draft.sources.length} fontes</small> : null}
        </div>
        <div className="mkr-review-header__actions">
          <div className="mkr-mode-toggle" role="group" aria-label="Modo de visualização">
            <button
              type="button"
              className={viewMode === 'read' ? 'is-active' : ''}
              aria-pressed={viewMode === 'read'}
              onClick={() => setViewMode('read')}
            >
              <BookOpen aria-hidden="true" /><span>Ler</span>
            </button>
            <button
              type="button"
              className={viewMode === 'edit' ? 'is-active' : ''}
              aria-pressed={viewMode === 'edit'}
              onClick={() => setViewMode('edit')}
            >
              <PencilLine aria-hidden="true" /><span>Editar</span>
            </button>
          </div>
          <ResearchAction onResearch={onResearch} busy={false} retry disabled={busy || dirty} />
        </div>
      </header>

      {viewMode === 'read' ? (
        <section className="mkr-reading" aria-label="Leitura do brief">
          <div className="mkr-reading-tabs" role="tablist" aria-label="Seções do brief">
            {availableReadingTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`brand-research-tab-${tab.id}`}
                aria-selected={tab.id === effectiveReadingTab}
                aria-controls="brand-research-reading-panel"
                className={tab.id === effectiveReadingTab ? 'is-active' : ''}
                onClick={() => setReadingTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div
            id="brand-research-reading-panel"
            role="tabpanel"
            aria-labelledby={`brand-research-tab-${effectiveReadingTab}`}
            className="mkr-reading-panel"
          >
            <MarkdownDocument markdown={readingMarkdown} aria-label={activeReadingLabel} />
          </div>
        </section>
      ) : (
        <div className="mkr-review-layout">
          <nav className="mkr-review-outline" aria-label="Seções do brief">
            <p>Seções</p>
            <ol>
              {sections.map((section, index) => (
                <li key={section.id} className={section.id === effectiveActiveSection ? 'is-current' : ''}>
                  <button type="button" onClick={() => selectSection(section.id)} aria-controls="brand-research-editor" aria-current={section.id === effectiveActiveSection ? 'location' : undefined}>
                    <span>{String(index + 1).padStart(2, '0')}</span><span><strong>{section.label}</strong></span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <section id="brand-research-editor" ref={editorRef} tabIndex={-1} className="mkr-review-editor" aria-label={`Editando: ${activeDescriptor.label}`}>{renderActiveEditor()}</section>
        </div>
      )}

      {actionError ? <p className="mkr-editor-error" role="alert"><AlertTriangle aria-hidden="true" />{actionError}</p> : null}

      <footer className={`mkr-review-footer ${approved && !dirty ? 'is-complete' : ''}`.trim()}>
        {dirty ? (
          <span><strong>Alterações não salvas</strong><small>Salve ou aprove para manter.</small></span>
        ) : !approved ? (
          <span><strong>Pronto para aprovar?</strong><small>Confirme quando a leitura estiver certa.</small></span>
        ) : null}
        <div>
          {approved && !dirty && onContinue ? (
            <button className="mkr-action mkr-action--primary" type="button" onClick={onContinue}>
              <Sparkles aria-hidden="true" /><span>{continueLabel ?? 'Planejar campanha'}</span>
            </button>
          ) : (
            <>
              <button className="mkr-action mkr-action--secondary" type="button" onClick={() => void perform('save')} disabled={!onSave || !dirty || busy}>
                {saving || localAction === 'save' ? <span className="mkr-spinner" aria-hidden="true" /> : <Save aria-hidden="true" />}<span>{saving || localAction === 'save' ? 'Salvando…' : 'Salvar'}</span>
              </button>
              <button className="mkr-action mkr-action--primary" type="button" onClick={() => void perform('approve')} disabled={!onApprove || busy}>
                {approving || localAction === 'approve' ? <span className="mkr-spinner" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                <span>{approving || localAction === 'approve' ? 'Aprovando…' : 'Aprovar'}</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </article>
  )
}

function ReadyResearch(props: Pick<BrandResearchPanelProps, 'report' | 'generatedAt' | 'reviewStatus' | 'reviewedAt' | 'saving' | 'approving' | 'onResearch' | 'onSave' | 'onApprove' | 'onContinue' | 'continueLabel' | 'onDirtyChange'>) {
  if (!props.report) {
    return (
      <div className="mkr-state mkr-state--failed">
        <span className="mkr-error-mark" aria-hidden="true"><CircleHelp /></span>
        <div><p className="mkr-kicker">Pesquisa concluída sem contexto</p><h2>Não houve material suficiente para montar o brief.</h2><p>Confira se o site e os perfis públicos estão corretos e tente novamente.</p><ResearchAction onResearch={props.onResearch} busy={false} retry /></div>
      </div>
    )
  }

  return <ReportWorkspace key={props.generatedAt ?? 'legacy'} report={props.report} generatedAt={props.generatedAt} reviewStatus={props.reviewStatus} reviewedAt={props.reviewedAt} saving={props.saving ?? false} approving={props.approving ?? false} onResearch={props.onResearch} onSave={props.onSave} onApprove={props.onApprove} onContinue={props.onContinue} continueLabel={props.continueLabel} onDirtyChange={props.onDirtyChange} />
}

export function BrandResearchPanel({
  status,
  report,
  brandName,
  startedAt,
  generatedAt,
  error,
  loading = false,
  className = '',
  live,
  reviewStatus,
  reviewedAt,
  saving = false,
  approving = false,
  onResearch,
  onSave,
  onApprove,
  onContinue,
  continueLabel,
  onContinueBrowsing,
  onDirtyChange,
}: BrandResearchPanelProps) {
  const busy = loading || status === 'running'
  return (
    <section className={`mkr ${className}`.trim()} aria-label="Pesquisa e contexto da marca">
      {status === 'idle' ? <IdleResearch brandName={brandName} onResearch={onResearch} busy={busy} /> : null}
      {status === 'running' ? <RunningResearch live={live} startedAt={startedAt} onContinueBrowsing={onContinueBrowsing} /> : null}
      {status === 'failed' ? <FailedResearch error={error} onResearch={onResearch} busy={busy} /> : null}
      {status === 'ready' ? <ReadyResearch report={report} generatedAt={generatedAt} reviewStatus={reviewStatus} reviewedAt={reviewedAt} saving={saving} approving={approving} onResearch={onResearch} onSave={onSave} onApprove={onApprove} onContinue={onContinue} continueLabel={continueLabel} onDirtyChange={onDirtyChange} /> : null}
    </section>
  )
}
