import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe2,
  Palette,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BrandLogoStudio, type PendingLogo } from '../BrandLogoStudio'
import { BrandResearchPanel } from '../BrandResearchPanel'
import { marketingApi, isStreamDisconnectedError, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { isBrandApproved } from '../brandHelpers'
import { watchBrandResearch } from '../brandResearchMonitor'
import { prepareAsset } from '../files'
import { Link, navigate, setNavigationGuard } from '../routes'
import {
  CHANNELS,
  type Asset,
  type BrandInput,
  type BrandResearchReport,
  type BrandResearchSnapshot,
  type BrandResearchSource,
  type BrandResearchStage,
  type BrandResearchStreamEvent,
} from '../types'
import { Button, ChannelPicker, Field, InlineError, Input, PageHeader, Skeleton, Textarea, type Notify } from '../ui'

const formSteps = [
  { label: 'Essencial', description: 'Fundação e presença' },
  { label: 'Público & voz', description: 'Pessoas e linguagem' },
  { label: 'Identidade', description: 'Cores e assinaturas' },
  { label: 'Canais & revisão', description: 'Operação e conferência' },
] as const

const steps = [
  ...formSteps,
  { label: 'Pesquisa', description: 'Relatório da marca' },
] as const

const finalFormStep = formSteps.length - 1
const researchStep = steps.length - 1

const emptyResearch: BrandResearchSnapshot = {
  status: 'idle',
  report: null,
  error: null,
  startedAt: null,
  generatedAt: null,
  revision: 0,
  reviewStatus: 'pending',
  reviewedAt: null,
  editedAt: null,
}

type LiveResearch = {
  stage?: BrandResearchStage
  draft: string
  queries: string[]
  sources: BrandResearchSource[]
  batches?: Array<{ id: string; label: string }>
}

const emptyLiveResearch: LiveResearch = {
  draft: '',
  queries: [],
  sources: [],
  batches: [],
}

const paletteSuggestions = [
  '#8F6CFF',
  '#F06F5B',
  '#F5EADD',
  '#2A1833',
  '#BCE6CD',
  '#E8B84A',
  '#396A93',
  '#D98FB3',
  '#315C4D',
  '#E9D5C0',
  '#5A4A78',
  '#D9E6F2',
]

const emptyBrand: BrandInput = {
  name: '',
  website: '',
  socialLinks: [],
  description: '',
  industry: '',
  audience: '',
  offer: '',
  voice: '',
  differentiators: '',
  proofPoints: '',
  visualStyle: '',
  guardrails: '',
  preferredTerms: [],
  forbiddenTerms: [],
  country: 'Brasil',
  language: 'Português (Brasil)',
  timezone: 'America/Sao_Paulo',
  channels: [],
  defaultCta: '',
  palette: ['#8F6CFF', '#F06F5B', '#F5EADD'],
}

function listToText(value?: string[]) {
  return value?.join(', ') ?? ''
}

function linesToText(value?: string[]) {
  return value?.join('\n') ?? ''
}

function textToList(value: string) {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

function textToLines(value: string) {
  return [...new Set(value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))]
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

async function fetchSavedLogos(brandId: string) {
  const assets = await marketingApi.assets(brandId)
  return assets.filter((asset) => asset.kind === 'logo' || asset.kind === 'logo-variation')
}

export function BrandEditorPage({ brandId, initialStep, notify }: { brandId?: string; initialStep?: 'research'; notify: Notify }) {
  const [form, setForm] = useState<BrandInput>(emptyBrand)
  const [preferredTerms, setPreferredTerms] = useState('')
  const [forbiddenTerms, setForbiddenTerms] = useState('')
  const [socialLinks, setSocialLinks] = useState('')
  const [pendingLogos, setPendingLogos] = useState<PendingLogo[]>([])
  const [savedLogos, setSavedLogos] = useState<Asset[]>([])
  const [loadingSavedLogos, setLoadingSavedLogos] = useState(Boolean(brandId))
  const [savedLogosError, setSavedLogosError] = useState('')
  const [loading, setLoading] = useState(Boolean(brandId))
  const [saving, setSaving] = useState(false)
  const [researching, setResearching] = useState(false)
  const [savingReport, setSavingReport] = useState(false)
  const [approvingReport, setApprovingReport] = useState(false)
  const [reportDirty, setReportDirty] = useState(false)
  const [savedBrandId, setSavedBrandId] = useState(brandId)
  const [research, setResearch] = useState<BrandResearchSnapshot>(emptyResearch)
  const [liveResearch, setLiveResearch] = useState<LiveResearch>(emptyLiveResearch)
  const [error, setError] = useState('')
  const [step, setStep] = useState(initialStep === 'research' ? researchStep : 0)
  const [furthestStep, setFurthestStep] = useState(brandId ? steps.length - 1 : 0)
  const stepPanel = useRef<HTMLElement>(null)
  const lastRenderedStep = useRef(step)
  const autoResearchStarted = useRef(false)
  const effectiveBrandId = brandId ?? savedBrandId

  useEffect(() => {
    if (!brandId) return
    marketingApi.brand(brandId)
      .then((loaded) => {
        if (isBrandApproved(loaded) && initialStep !== 'research') {
          navigate(`/app/brands/${loaded.id}`, true)
          return
        }
        setActiveBrand({
          id: loaded.id,
          name: loaded.name,
          researchStatus: loaded.research?.status,
          researchReviewStatus: loaded.research?.reviewStatus,
        })
        setForm({
          name: loaded.name ?? '',
          website: loaded.website ?? '',
          socialLinks: loaded.socialLinks ?? [],
          description: loaded.description ?? '',
          industry: loaded.industry ?? '',
          audience: loaded.audience ?? '',
          offer: loaded.offer ?? '',
          voice: loaded.voice ?? '',
          differentiators: loaded.differentiators ?? '',
          proofPoints: loaded.proofPoints ?? '',
          visualStyle: loaded.visualStyle ?? '',
          guardrails: loaded.guardrails ?? '',
          preferredTerms: loaded.preferredTerms ?? [],
          forbiddenTerms: loaded.forbiddenTerms ?? [],
          country: loaded.country ?? 'Brasil',
          language: loaded.language ?? 'Português (Brasil)',
          timezone: loaded.timezone ?? 'America/Sao_Paulo',
          channels: loaded.channels ?? [],
          defaultCta: loaded.defaultCta ?? '',
          palette: loaded.palette?.length ? loaded.palette : emptyBrand.palette,
        })
        setPreferredTerms(listToText(loaded.preferredTerms))
        setForbiddenTerms(listToText(loaded.forbiddenTerms))
        setSocialLinks(linesToText(loaded.socialLinks))
        setResearch(loaded.research ?? emptyResearch)
        setSavedBrandId(loaded.id)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [brandId, initialStep])

  useEffect(() => {
    if (!reportDirty) return
    const message = 'Salve ou aprove as alterações do relatório antes de sair.'
    const removeGuard = setNavigationGuard({
      shouldBlock: (destination, origin) => destination !== origin,
      onBlocked: () => notify(message, 'error'),
    })
    const protectUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', protectUnload)
    return () => {
      removeGuard()
      window.removeEventListener('beforeunload', protectUnload)
    }
  }, [notify, reportDirty])

  useEffect(() => {
    if (research.status !== 'running' || !effectiveBrandId) return
    watchBrandResearch(effectiveBrandId, form.name || undefined)
  }, [effectiveBrandId, form.name, research.status])

  useEffect(() => {
    if (!effectiveBrandId || research.status !== 'running' || researching) return
    let active = true
    const timer = window.setInterval(() => {
      void marketingApi.brandResearch(effectiveBrandId).then((next) => {
        if (active && next.status !== 'running') setResearch(next)
      }).catch(() => undefined)
    }, 3_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [effectiveBrandId, research.status, researching])

  useEffect(() => {
    if (!brandId) return
    let active = true
    fetchSavedLogos(brandId)
      .then((assets) => {
        if (!active) return
        setSavedLogos(assets)
        setSavedLogosError('')
      })
      .catch((loadError) => { if (active) setSavedLogosError(toMessage(loadError)) })
      .finally(() => { if (active) setLoadingSavedLogos(false) })

    return () => { active = false }
  }, [brandId])

  useEffect(() => {
    if (!stepPanel.current) return
    stepPanel.current.focus({ preventScroll: true })
    if (lastRenderedStep.current === step) return
    lastRenderedStep.current = step
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    stepPanel.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [loading, step])

  const set = <K extends keyof BrandInput>(key: K, value: BrandInput[K]) => setForm((current) => ({ ...current, [key]: value }))

  const completion = useMemo(() => {
    const entries = [
      form.name,
      form.website,
      form.description,
      form.industry,
      form.audience,
      form.offer,
      form.voice,
      form.defaultCta,
      form.channels?.length,
      form.palette?.length,
      textToLines(socialLinks).length,
      savedLogos.length + pendingLogos.length,
    ]
    return Math.round((entries.filter(Boolean).length / entries.length) * 100)
  }, [form, pendingLogos.length, savedLogos.length, socialLinks])

  const principalLogoId = useMemo(() => savedLogos.find((asset) => asset.kind === 'logo')?.id ?? savedLogos[0]?.id, [savedLogos])
  const orderedSavedLogos = useMemo(() => [...savedLogos].sort((left, right) => {
    if (left.id === principalLogoId) return -1
    if (right.id === principalLogoId) return 1
    return 0
  }), [principalLogoId, savedLogos])

  const addPaletteColor = () => {
    const palette = form.palette ?? []
    if (palette.length >= 12) return
    const nextColor = paletteSuggestions.find((color) => !palette.some((entry) => entry.toUpperCase() === color))
    if (nextColor) set('palette', [...palette, nextColor])
  }

  const validateStep = (targetStep: number) => {
    let message = ''
    const publicProfiles = textToLines(socialLinks)

    if (targetStep === 0) {
      if (form.name.trim().length < 2) message = 'Informe o nome da marca com pelo menos 2 caracteres.'
      else if (form.website?.trim() && !isHttpUrl(form.website.trim())) message = 'Use a URL completa do site, começando com http:// ou https://.'
      else if (publicProfiles.length > 8) message = 'Adicione no máximo 8 perfis públicos.'
      else if (publicProfiles.some((url) => !isHttpUrl(url))) message = 'Confira os perfis públicos: cada linha precisa ter uma URL completa.'
      else if ((form.description ?? '').trim().length < 10) message = 'Conte um pouco mais sobre a marca — use pelo menos 10 caracteres.'
    }

    if (targetStep === 2) {
      const palette = (form.palette ?? []).map((color) => color.toUpperCase())
      if (new Set(palette).size !== palette.length) message = 'Remova cores repetidas antes de continuar.'
    }

    if (targetStep === 3 && !form.channels?.length) {
      message = 'Escolha pelo menos um canal prioritário.'
    }

    setError(message)
    if (message) notify(message, 'error')
    return !message
  }

  const continueWizard = () => {
    if (!validateStep(step)) return
    const nextStep = Math.min(step + 1, finalFormStep)
    setFurthestStep((current) => Math.max(current, nextStep))
    setStep(nextStep)
  }

  const goToStep = (nextStep: number) => {
    if (reportDirty && nextStep !== researchStep) {
      notify('Salve ou aprove as alterações do relatório antes de revisar o formulário.', 'error')
      return
    }
    if (nextStep > furthestStep) return
    if (nextStep > step && !validateStep(step)) return
    setError('')
    setStep(nextStep)
  }

  const streamAbortRef = useRef<AbortController | null>(null)

  useEffect(() => () => {
    streamAbortRef.current?.abort()
    streamAbortRef.current = null
  }, [])

  const runResearch = useCallback(async (targetBrandId = effectiveBrandId) => {
    if (!targetBrandId) {
      const message = 'Salve a marca antes de iniciar a pesquisa.'
      setResearch({ ...emptyResearch, status: 'failed', error: message })
      notify(message, 'error')
      return
    }

    streamAbortRef.current?.abort()
    const abort = new AbortController()
    streamAbortRef.current = abort

    setResearching(true)
    setLiveResearch(emptyLiveResearch)
    setResearch((current) => ({
      ...current,
      status: 'running',
      error: null,
      startedAt: new Date().toISOString(),
      reviewStatus: 'pending',
      reviewedAt: null,
    }))
    watchBrandResearch(targetBrandId, form.name || undefined)
    setActiveBrand({
      id: targetBrandId,
      name: form.name || 'Marca',
      researchStatus: 'running',
      researchReviewStatus: 'pending',
    })
    notify('Pesquisa em andamento. Você pode sair — avisamos quando terminar.')
    try {
      const next = await marketingApi.researchBrandStream(
        targetBrandId,
        (event: BrandResearchStreamEvent) => {
          if (abort.signal.aborted) return
          if (event.type === 'research.started') {
            setResearch((current) => ({
              ...current,
              status: 'running',
              startedAt: event.data.startedAt,
              error: null,
            }))
            return
          }
          if (event.type === 'stage.changed') {
            setLiveResearch((current) => ({ ...current, stage: event.data.stage }))
            return
          }
          if (event.type === 'search.started' && event.data.query) {
            setLiveResearch((current) => ({
              ...current,
              queries: current.queries.includes(event.data.query as string)
                ? current.queries
                : [...current.queries, event.data.query as string],
            }))
            return
          }
          if (event.type === 'source.discovered') {
            setLiveResearch((current) => ({
              ...current,
              sources: current.sources.some((source) => source.url === event.data.source.url)
                ? current.sources
                : [...current.sources, event.data.source],
            }))
            return
          }
          if (event.type === 'draft.delta') {
            setLiveResearch((current) => ({
              ...current,
              draft: `${current.draft}${event.data.delta}`,
            }))
            return
          }
          if (event.type === 'batch.ready') {
            setLiveResearch((current) => ({
              ...current,
              batches: [
                ...(current.batches ?? []).filter((batch) => batch.id !== event.data.batch),
                { id: event.data.batch, label: event.data.label },
              ],
            }))
            return
          }
          if (event.type === 'report.completed') {
            setResearch(event.data.research)
            return
          }
          if (event.type === 'research.failed') {
            setResearch((current) => ({
              ...current,
              status: 'failed',
              error: event.data.message,
            }))
          }
        },
        abort.signal,
      )
      if (abort.signal.aborted) return
      setResearch(next)
      setActiveBrand({
        id: targetBrandId,
        name: form.name || 'Marca',
        researchStatus: next.status,
        researchReviewStatus: next.reviewStatus,
      })
      notify('Pesquisa pronta. Revise o contexto quando puder.', 'success', {
        href: `/app/brands/${targetBrandId}/research`,
        actionLabel: 'Revisar agora',
      })
    } catch (researchError) {
      if (isStreamDisconnectedError(researchError)) {
        // Keep status=running; global monitor + local poll recover the persisted report.
        setResearch((current) => ({
          ...current,
          status: 'running',
          error: null,
        }))
        watchBrandResearch(targetBrandId, form.name || undefined)
        if (!abort.signal.aborted) {
          notify('Continuamos a pesquisa em segundo plano. Avisamos quando terminar.')
        }
        return
      }
      try {
        const recovered = await marketingApi.brandResearch(targetBrandId)
        if (recovered.status === 'ready') {
          setResearch(recovered)
          setActiveBrand({
            id: targetBrandId,
            name: form.name || 'Marca',
            researchStatus: recovered.status,
            researchReviewStatus: recovered.reviewStatus,
          })
          notify('Pesquisa recuperada com o material já gerado.')
          return
        }
        if (recovered.status === 'running') {
          setResearch(recovered)
          watchBrandResearch(targetBrandId, form.name || undefined)
          notify('A pesquisa segue em segundo plano. Avisamos quando terminar.')
          return
        }
      } catch {
        // Fall through to the explicit failure path.
      }
      const message = toMessage(researchError)
      setResearch((current) => ({ ...current, status: 'failed', error: message }))
      notify(message, 'error')
    } finally {
      if (streamAbortRef.current === abort) streamAbortRef.current = null
      setResearching(false)
    }
  }, [effectiveBrandId, form.name, notify])

  useEffect(() => {
    if (
      initialStep !== 'research' || loading || !effectiveBrandId ||
      research.status !== 'idle' || autoResearchStarted.current
    ) return
    autoResearchStarted.current = true
    void runResearch(effectiveBrandId)
  }, [effectiveBrandId, initialStep, loading, research.status, runResearch])

  const saveResearchReport = async (report: BrandResearchReport) => {
    if (!effectiveBrandId) return
    setSavingReport(true)
    try {
      const next = await marketingApi.updateBrandResearch(
        effectiveBrandId,
        research.revision ?? 0,
        report,
      )
      setResearch(next)
      notify('Alterações do relatório salvas.')
    } catch (saveReportError) {
      const message = toMessage(saveReportError)
      notify(message, 'error')
      throw saveReportError
    } finally {
      setSavingReport(false)
    }
  }

  const approveResearchReport = async (report: BrandResearchReport) => {
    if (!effectiveBrandId) return
    setApprovingReport(true)
    try {
      const next = await marketingApi.approveBrandResearch(
        effectiveBrandId,
        research.revision ?? 0,
        report,
      )
      setResearch(next)
      setActiveBrand({
        id: effectiveBrandId,
        name: form.name,
        researchStatus: next.status,
        researchReviewStatus: next.reviewStatus,
      })
      notify('Relatório aprovado. A marca está pronta para orientar campanhas.')
      navigate(`/app/brands/${effectiveBrandId}`, true)
    } catch (approveError) {
      const message = toMessage(approveError)
      notify(message, 'error')
      throw approveError
    } finally {
      setApprovingReport(false)
    }
  }

  const handleReportDirtyChange = useCallback((dirty: boolean) => {
    setReportDirty(dirty)
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (step < finalFormStep) {
      continueWizard()
      return
    }
    if (step !== finalFormStep) return

    for (const targetStep of [0, 2, 3]) {
      if (!validateStep(targetStep)) {
        setStep(targetStep)
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      const payload: BrandInput = {
        ...form,
        socialLinks: textToLines(socialLinks),
        preferredTerms: textToList(preferredTerms),
        forbiddenTerms: textToList(forbiddenTerms),
      }
      const saved = brandId
        ? await marketingApi.updateBrand(brandId, payload)
        : await marketingApi.createBrand(payload)
      const hasPrincipalLogo = savedLogos.some((asset) => asset.kind === 'logo')
      const createdLogos = await Promise.all(pendingLogos.map(async (item, index) => {
        const prepared = await prepareAsset(
          item.file,
          !hasPrincipalLogo && index === 0 ? 'logo' : 'logo-variation',
          item.notes.trim() || 'Variação oficial da marca. Descreva quando usar esta versão.',
        )
        return marketingApi.createAsset(saved.id, {
          ...prepared,
          name: item.name.trim() || prepared.name,
        })
      }))
      setPendingLogos([])
      try {
        setSavedLogos(await fetchSavedLogos(saved.id))
        setSavedLogosError('')
      } catch (loadError) {
        setSavedLogos((current) => [...createdLogos, ...current])
        setSavedLogosError(toMessage(loadError))
      }
      setActiveBrand({
        id: saved.id,
        name: saved.name,
        researchStatus: 'running',
        researchReviewStatus: 'pending',
      })
      setSavedBrandId(saved.id)
      setFurthestStep(researchStep)
      setStep(researchStep)
      notify(brandId ? 'Contexto atualizado. Agora vamos renovar a pesquisa.' : 'Marca criada. Agora vamos ampliar esse contexto.')
      const researchPath = `/app/brands/${saved.id}/research`
      if (window.location.pathname === researchPath) {
        autoResearchStarted.current = true
        if (research.status !== 'running') void runResearch(saved.id)
      } else {
        navigate(researchPath, true)
      }
    } catch (saveError) {
      setError(toMessage(saveError))
      notify(toMessage(saveError), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>

  const totalLogoCount = savedLogos.length + pendingLogos.length
  const dossierOnly = research.reviewStatus === 'approved' && step === researchStep

  return (
    <form className="mk-page mk-wizard mk-brand-wizard" onSubmit={submit} noValidate>
      <PageHeader
        eyebrow={dossierOnly ? undefined : brandId ? 'Configurar marca' : 'Nova marca'}
        title={dossierOnly ? (form.name || 'Pesquisa da marca') : brandId ? `Complete ${form.name || 'sua marca'}.` : 'Dê contexto à sua marca.'}
        description={dossierOnly
          ? undefined
          : 'Registre o essencial. A pesquisa pública amplia esse contexto para campanhas e criativos.'}
        actions={dossierOnly && brandId ? (
          <Link href={`/app/brands/${brandId}`} className="mk-button mk-button--secondary"><ArrowLeft /><span>Voltar à marca</span></Link>
        ) : undefined}
      />

      {dossierOnly ? null : <nav className="mk-wizard-stepper mk-brand-stepper" aria-label="Etapas da marca">
        <div
          className="mk-wizard-progress"
          role="progressbar"
          aria-label="Progresso da configuração"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Etapa ${step + 1} de ${steps.length}: ${steps[step].label}`}
        >
          <span style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <ol>
          {steps.map((item, index) => {
            const complete = index < step || (index < furthestStep && index !== step)
            return (
              <li key={item.label} className={index === step ? 'is-current' : complete ? 'is-complete' : ''}>
                <button
                  type="button"
                  onClick={() => goToStep(index)}
                  disabled={index > furthestStep || (reportDirty && index !== researchStep)}
                  aria-current={index === step ? 'step' : undefined}
                  aria-label={`${index + 1}. ${item.label}${complete ? ', concluída' : index === step ? ', etapa atual' : ''}`}
                >
                  <span>{complete ? <Check aria-hidden="true" /> : String(index + 1).padStart(2, '0')}</span>
                  <span><strong>{item.label}</strong><small>{item.description}</small></span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>}

      {error ? <div className="mk-wizard-error"><InlineError message={error} /></div> : null}

      {step === 0 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-brand-panel mk-reveal" aria-labelledby="brand-step-1-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">01 · Essencial</p>
            <h2 id="brand-step-1-title">Comece pelo que a marca é.</h2>
            <p>O suficiente para reconhecer a empresa, entender sua oferta e encontrar sua presença pública.</p>
          </div>
          <div className="mk-wizard-fields">
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Nome da marca" hint="Use o nome como ele aparece para o público." required><Input value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="Ex.: Aurora Café" required /></Field>
              <Field label="Site" hint="Use a URL completa para contextualizar produtos e posicionamento."><span className="mk-input-with-icon"><Globe2 aria-hidden="true" /><Input type="url" value={form.website} onChange={(event) => set('website', event.target.value)} placeholder="https://sua-marca.com" /></span></Field>
            </div>
            <Field label="Perfis públicos" hint="Uma URL por linha, até 8. Somente conteúdo publicamente acessível será considerado."><Textarea rows={3} value={socialLinks} onChange={(event) => setSocialLinks(event.target.value)} placeholder={'https://instagram.com/sua-marca\nhttps://linkedin.com/company/sua-marca'} /></Field>
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Segmento"><Input value={form.industry} onChange={(event) => set('industry', event.target.value)} placeholder="Ex.: beleza limpa, SaaS B2B" /></Field>
              <Field label="Oferta principal"><Input value={form.offer} onChange={(event) => set('offer', event.target.value)} placeholder="O produto ou transformação central" /></Field>
            </div>
            <Field label="Descrição" hint="Explique como se estivesse apresentando a marca a uma pessoa inteligente que ainda não a conhece." required><Textarea rows={5} value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="O que a marca faz, por que existe e o que a torna diferente?" required /></Field>
          </div>
        </section>
      ) : null}

      {step === 1 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-brand-panel mk-reveal" aria-labelledby="brand-step-2-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">02 · Público & voz</p>
            <h2 id="brand-step-2-title">Para quem — e de que jeito?</h2>
            <p>Descreva as pessoas e o tom. O agente pode completar lacunas depois, sem apagar o que é próprio da marca.</p>
          </div>
          <div className="mk-wizard-fields">
            <Field label="Público prioritário"><Textarea rows={4} value={form.audience} onChange={(event) => set('audience', event.target.value)} placeholder="Momento de vida, dores, desejos e objeções desse público." /></Field>
            <Field label="Voz da marca"><Textarea rows={4} value={form.voice} onChange={(event) => set('voice', event.target.value)} placeholder="Ex.: próxima e segura; frases curtas; inteligente sem soar acadêmica." /></Field>
            <Field label="CTA preferencial"><Input value={form.defaultCta} onChange={(event) => set('defaultCta', event.target.value)} placeholder="Ex.: Descubra a coleção" /></Field>
            <details className="mk-advanced-fields mk-brand-disclosure">
              <summary><span><strong>Vocabulário, provas e diferenciais</strong><small>Refine o contexto quando houver orientações específicas</small></span><Plus aria-hidden="true" /></summary>
              <div className="mk-brand-disclosure__content">
                <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                  <Field label="Palavras que soam como a marca" hint="Separe por vírgulas."><Input value={preferredTerms} onChange={(event) => setPreferredTerms(event.target.value)} placeholder="descoberta, ritual, simples" /></Field>
                  <Field label="Palavras e promessas proibidas" hint="Separe por vírgulas."><Input value={forbiddenTerms} onChange={(event) => setForbiddenTerms(event.target.value)} placeholder="milagre, imperdível, garantido" /></Field>
                </div>
                <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                  <Field label="Diferenciais"><Textarea rows={4} value={form.differentiators} onChange={(event) => set('differentiators', event.target.value)} placeholder="O que esta marca oferece ou faz de um jeito próprio?" /></Field>
                  <Field label="Provas e pontos de confiança"><Textarea rows={4} value={form.proofPoints} onChange={(event) => set('proofPoints', event.target.value)} placeholder="Dados, depoimentos, certificações ou fatos verificáveis." /></Field>
                </div>
              </div>
            </details>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-brand-panel mk-reveal" aria-labelledby="brand-step-3-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">03 · Identidade</p>
            <h2 id="brand-step-3-title">Cores e logos que o sistema deve respeitar.</h2>
            <p>Não são “referências”. São arquivos oficiais — com regras de uso para cada variação.</p>
          </div>
          <div className="mk-wizard-fields mk-brand-visual-fields">
            <div className="mk-brand-visual-section">
              <header><span><Palette aria-hidden="true" /></span><div><strong>Paleta oficial</strong><small>Até 12 cores. Use os valores exatos da identidade.</small></div></header>
              <div className="mk-palette-builder mk-brand-palette-builder">
                {(form.palette ?? []).map((color, index) => (
                  <label className="mk-color-input" key={`${color}-${index}`}>
                    <input type="color" value={color} onChange={(event) => set('palette', (form.palette ?? []).map((entry, entryIndex) => entryIndex === index ? event.target.value.toUpperCase() : entry))} />
                    <span style={{ backgroundColor: color }} />
                    <Input value={color.toUpperCase()} onChange={(event) => /^#[0-9a-fA-F]{6}$/.test(event.target.value) && set('palette', (form.palette ?? []).map((entry, entryIndex) => entryIndex === index ? event.target.value.toUpperCase() : entry))} aria-label={`Cor ${index + 1}`} />
                    <button type="button" onClick={() => set('palette', (form.palette ?? []).filter((_, entryIndex) => entryIndex !== index))} aria-label={`Remover cor ${color}`}><Trash2 aria-hidden="true" /></button>
                  </label>
                ))}
                <button type="button" className="mk-add-color" onClick={addPaletteColor} disabled={(form.palette?.length ?? 0) >= 12}><Plus aria-hidden="true" />Adicionar cor</button>
              </div>
            </div>

            <BrandLogoStudio
              brandName={form.name}
              pending={pendingLogos}
              saved={orderedSavedLogos}
              loadingSaved={loadingSavedLogos}
              savedError={savedLogosError}
              principalId={principalLogoId}
              notify={notify}
              onPendingChange={setPendingLogos}
              onSavedChange={setSavedLogos}
            />
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-brand-panel mk-reveal" aria-labelledby="brand-step-4-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">04 · Canais & revisão</p>
            <h2 id="brand-step-4-title">Defina a operação. Confira o todo.</h2>
            <p>Canal, idioma e fuso moldam formatos e horários. Antes de salvar, revise o contexto que seguirá com a marca.</p>
          </div>
          <div className="mk-wizard-fields">
            <Field label="Canais prioritários" required><ChannelPicker value={form.channels ?? []} options={CHANNELS} onChange={(value) => set('channels', value)} /></Field>
            <div className="mk-form-grid mk-form-grid--3 mk-brand-field-grid">
              <Field label="País"><Input value={form.country} onChange={(event) => set('country', event.target.value)} /></Field>
              <Field label="Idioma"><Input value={form.language} onChange={(event) => set('language', event.target.value)} /></Field>
              <Field label="Fuso horário"><Input value={form.timezone} onChange={(event) => set('timezone', event.target.value)} /></Field>
            </div>
            <details className="mk-advanced-fields mk-brand-disclosure">
              <summary><span><strong>Direção visual e limites</strong><small>Registre o que os futuros criativos devem perseguir ou evitar</small></span><Plus aria-hidden="true" /></summary>
              <div className="mk-brand-disclosure__content mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                <Field label="Direção visual"><Textarea rows={5} value={form.visualStyle} onChange={(event) => set('visualStyle', event.target.value)} placeholder="Fotografia, luz, composição, textura e materialidade desejadas." /></Field>
                <Field label="Guardrails"><Textarea rows={5} value={form.guardrails} onChange={(event) => set('guardrails', event.target.value)} placeholder="Restrições legais, claims e assuntos que exigem cuidado." /></Field>
              </div>
            </details>
          </div>

          <div className="mk-brand-completion" aria-label={`${completion}% do contexto preenchido`}>
            <span><small>Contexto da marca</small><strong>{completion >= 80 ? 'Sinal suficiente para criar com consistência' : 'Uma base útil, que pode continuar evoluindo'}</strong></span>
            <span aria-hidden="true"><i style={{ width: `${completion}%` }} /></span>
            <b>{completion}%</b>
          </div>

          <div className="mk-wizard-review mk-brand-review" aria-label="Resumo da marca">
            <div>
              <span><small>Essencial</small><strong>{form.name || 'Marca sem nome'}</strong><p>{[form.industry, form.offer].filter(Boolean).join(' · ') || 'Segmento e oferta ainda em aberto'}</p></span>
              <button type="button" onClick={() => goToStep(0)}>Editar</button>
            </div>
            <div>
              <span><small>Público & voz</small><strong>{form.audience || 'O agente ajudará a aprofundar o público'}</strong><p>{form.voice || 'Tom de voz ainda em construção'}</p></span>
              <button type="button" onClick={() => goToStep(1)}>Editar</button>
            </div>
            <div>
              <span><small>Identidade</small><strong>{form.palette?.length ?? 0} cores · {totalLogoCount} {totalLogoCount === 1 ? 'assinatura' : 'assinaturas'}</strong><p>{totalLogoCount ? 'Arquivos oficiais prontos para os criativos' : 'Você pode adicionar logos agora ou mais tarde'}</p></span>
              <button type="button" onClick={() => goToStep(2)}>Editar</button>
            </div>
            <div>
              <span><small>Operação</small><strong>{form.channels?.join(', ') || 'Nenhum canal escolhido'}</strong><p>{[form.language, form.country, form.timezone].filter(Boolean).join(' · ')}</p></span>
            </div>
          </div>

          <aside className="mk-brand-research-slot" data-brand-research-slot aria-label="Próxima etapa: pesquisa da marca">
            <span><Search aria-hidden="true" /></span>
            <div>
              <p className="mk-eyebrow">{research.status === 'ready' ? 'Brief disponível' : 'Depois de salvar'}</p>
              <h3>{research.status === 'ready' ? 'A leitura pública está pronta' : 'Pesquisa de marca'}</h3>
              <p>A Forma cruza o site, os perfis públicos e o que você informou para preparar um relatório verificável. Esse contexto fica disponível para revisão antes de orientar os próximos agentes.</p>
              <small><i>Site</i><i>Perfis públicos</i><i>Informações da marca</i></small>
              {effectiveBrandId ? <button type="button" onClick={() => goToStep(researchStep)}>Ver pesquisa <ArrowRight aria-hidden="true" /></button> : null}
            </div>
            <Sparkles aria-hidden="true" />
          </aside>

        </section>
      ) : null}

      {step === researchStep ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-brand-research-stage mk-reveal" aria-label="Pesquisa da marca">
          <BrandResearchPanel
            status={research.status}
            report={research.report}
            brandName={form.name}
            startedAt={research.startedAt}
            generatedAt={research.generatedAt}
            error={research.error}
            loading={researching}
            live={liveResearch}
            revision={research.revision}
            reviewStatus={research.reviewStatus}
            reviewedAt={research.reviewedAt}
            editedAt={research.editedAt}
            saving={savingReport}
            approving={approvingReport}
            onResearch={() => runResearch()}
            onSave={saveResearchReport}
            onApprove={approveResearchReport}
            onContinue={effectiveBrandId ? () => navigate(`/app/campaigns/new?brand=${effectiveBrandId}`) : undefined}
            onContinueBrowsing={effectiveBrandId ? () => navigate(`/app/brands/${effectiveBrandId}`) : () => navigate('/app/brands')}
            onDirtyChange={handleReportDirtyChange}
          />
        </section>
      ) : null}

      {step !== researchStep ? (
        <footer className="mk-wizard-footer mk-brand-wizard-footer" aria-label="Navegação do formulário">
          <span><small>Etapa {step + 1} de {steps.length} · contexto {completion}%</small><strong>{steps[step].label}</strong></span>
          <div>
            {step > 0 ? <Button type="button" variant="quiet" onClick={() => { setError(''); setStep((current) => current - 1) }}><ArrowLeft aria-hidden="true" /><span>Voltar</span></Button> : null}
            {step < finalFormStep
              ? <Button type="button" onClick={continueWizard}><span>Continuar</span><ArrowRight aria-hidden="true" /></Button>
              : <Button type="submit" loading={saving}><Save aria-hidden="true" /><span>{brandId ? 'Salvar e atualizar pesquisa' : 'Salvar e pesquisar'}</span><ArrowRight aria-hidden="true" /></Button>}
          </div>
        </footer>
      ) : null}
    </form>
  )
}
