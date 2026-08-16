import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe2,
  Link2,
  Save,
  Search,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { MetaConnection } from '@forma/contracts'
import { applyBrandFromResearch } from '../applyBrandFromResearch'
import { BrandResearchPanel } from '../BrandResearchPanel'
import { marketingApi, isStreamDisconnectedError, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { isBrandApproved } from '../brandHelpers'
import { watchBrandResearch } from '../brandResearchMonitor'
import { seedPersonasFromResearch } from '../content-studio/seedPersonasFromResearch'
import {
  metaOAuthRedirectUri,
  saveMetaOAuthReturn,
  takeMetaEnrichmentNotice,
} from '../identity/metaOAuthSession'
import { SocialProfilesField } from '../SocialProfilesField'
import {
  emptySocialProfiles,
  isHttpUrl,
  profilesToSocialLinks,
  socialLinksToProfiles,
  validateSocialProfiles,
  type SocialProfileValues,
} from '../socialProfiles'
import { Link, navigate, setNavigationGuard } from '../routes'
import {
  type BrandInput,
  type BrandResearchReport,
  type BrandResearchSnapshot,
  type BrandResearchSource,
  type BrandResearchStage,
  type BrandResearchStreamEvent,
} from '../types'
import { Button, Field, InlineError, Input, PageHeader, Skeleton, Textarea, type Notify } from '../ui'

const formSteps = [
  { label: 'Semente', description: 'Nome e presença pública' },
] as const

const steps = [
  ...formSteps,
  { label: 'Pesquisa', description: 'Relatório da marca' },
] as const

const seedStep = 0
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
  palette: [],
}

function afterApprovePath(brandId: string) {
  return `/app/brands/${brandId}/edit#conteudo`
}

export function BrandEditorPage({ brandId, initialStep, notify }: { brandId?: string; initialStep?: 'research'; notify: Notify }) {
  const [form, setForm] = useState<BrandInput>(emptyBrand)
  const [socialProfiles, setSocialProfiles] = useState<SocialProfileValues>(() => emptySocialProfiles())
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
  const [metaConnection, setMetaConnection] = useState<MetaConnection | null>(null)
  const [metaConnecting, setMetaConnecting] = useState(false)
  const [metaNotice, setMetaNotice] = useState<string | null>(null)
  const [step, setStep] = useState(initialStep === 'research' ? researchStep : seedStep)
  const [furthestStep, setFurthestStep] = useState(brandId ? researchStep : seedStep)
  const stepPanel = useRef<HTMLElement>(null)
  const lastRenderedStep = useRef(step)
  const autoResearchStarted = useRef(false)
  const effectiveBrandId = brandId ?? savedBrandId
  const metaConnected = metaConnection?.status === 'connected'
  const metaHandle = metaConnection?.assets.igUsername
    ? `@${metaConnection.assets.igUsername.replace(/^@+/, '')}`
    : metaConnection?.assets.pageName ?? null

  const applyLoadedBrand = useCallback((loaded: Awaited<ReturnType<typeof marketingApi.brand>>) => {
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
      palette: loaded.palette ?? [],
    })
    setSocialProfiles(socialLinksToProfiles(loaded.socialLinks))
    setResearch(loaded.research ?? emptyResearch)
    setSavedBrandId(loaded.id)
  }, [])

  useEffect(() => {
    if (!brandId) return
    marketingApi.brand(brandId)
      .then((loaded) => {
        if (isBrandApproved(loaded) && initialStep !== 'research') {
          navigate(`/app/brands/${loaded.id}`, true)
          return
        }
        applyLoadedBrand(loaded)
        const notice = takeMetaEnrichmentNotice(loaded.id)
        if (notice?.applied.length) {
          setMetaNotice(
            notice.llmUsed
              ? 'Meta conectada. Bio, site e sinais da conta já entraram na semente — a pesquisa usa isso.'
              : 'Meta conectada. Puxamos o que deu da conta — a pesquisa sai mais afiada.',
          )
        }
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [applyLoadedBrand, brandId, initialStep])

  useEffect(() => {
    if (!effectiveBrandId) {
      setMetaConnection(null)
      return
    }
    let cancelled = false
    void marketingApi.metaConnection(effectiveBrandId)
      .then((connection) => {
        if (!cancelled) setMetaConnection(connection)
      })
      .catch(() => {
        if (!cancelled) setMetaConnection(null)
      })
    return () => {
      cancelled = true
    }
  }, [effectiveBrandId])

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
    if (!stepPanel.current) return
    stepPanel.current.focus({ preventScroll: true })
    if (lastRenderedStep.current === step) return
    lastRenderedStep.current = step
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    stepPanel.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [loading, step])

  const set = <K extends keyof BrandInput>(key: K, value: BrandInput[K]) => setForm((current) => ({ ...current, [key]: value }))

  const validateSeed = () => {
    let message = ''
    const publicProfiles = profilesToSocialLinks(socialProfiles)
    const website = form.website?.trim() ?? ''
    const description = (form.description ?? '').trim()
    const socialError = validateSocialProfiles(socialProfiles)

    if (form.name.trim().length < 2) {
      message = 'Informe o nome da marca com pelo menos 2 caracteres.'
    } else if (website && !isHttpUrl(website)) {
      message = 'Use a URL completa do site, começando com http:// ou https://.'
    } else if (socialError) {
      message = socialError
    } else if (!website && publicProfiles.length === 0 && description.length < 10) {
      message = 'Informe o site, um perfil público ou uma descrição curta para a pesquisa ter ponto de partida.'
    } else if (description.length > 0 && description.length < 10) {
      message = 'Se incluir descrição, use pelo menos 10 caracteres.'
    }

    setError(message)
    if (message) notify(message, 'error')
    return !message
  }

  const goToStep = (nextStep: number) => {
    if (reportDirty && nextStep !== researchStep) {
      notify('Salve ou aprove as alterações do relatório antes de revisar a semente.', 'error')
      return
    }
    if (nextStep > furthestStep) return
    if (nextStep > step && step === seedStep && !validateSeed()) return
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
      const approvedReport = next.report ?? report
      const patch = applyBrandFromResearch(form, approvedReport)
      const merged: BrandInput = {
        ...form,
        ...patch,
        socialLinks: profilesToSocialLinks(socialProfiles),
      }
      try {
        await marketingApi.updateBrand(effectiveBrandId, merged)
        setForm(merged)
      } catch {
        // Pesquisa já aprovada — campos da marca podem ser preenchidos depois em Settings.
      }
      let personaCount = 0
      try {
        const personas = await seedPersonasFromResearch(effectiveBrandId, approvedReport)
        personaCount = personas.length
      } catch {
        // Personas podem ser sugeridas depois na aba Personas.
      }
      setActiveBrand({
        id: effectiveBrandId,
        name: form.name,
        researchStatus: next.status,
        researchReviewStatus: next.reviewStatus,
      })
      notify(
        personaCount > 0
          ? `Pesquisa aprovada. ${personaCount} persona${personaCount === 1 ? '' : 's'} sugerida${personaCount === 1 ? '' : 's'} — revise o ICP.`
          : 'Pesquisa aprovada. Revise o contexto e as personas da marca.',
      )
      navigate(afterApprovePath(effectiveBrandId), true)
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

  const buildSeedPayload = (): BrandInput => ({
    ...form,
    socialLinks: profilesToSocialLinks(socialProfiles),
    preferredTerms: form.preferredTerms ?? [],
    forbiddenTerms: form.forbiddenTerms ?? [],
  })

  const persistSeed = async () => {
    const payload = buildSeedPayload()
    const targetId = brandId ?? savedBrandId
    const saved = targetId
      ? await marketingApi.updateBrand(targetId, payload)
      : await marketingApi.createBrand(payload)
    setSavedBrandId(saved.id)
    setActiveBrand({
      id: saved.id,
      name: saved.name,
      researchStatus: saved.research?.status,
      researchReviewStatus: saved.research?.reviewStatus,
    })
    return saved
  }

  const connectMetaFromSeed = async () => {
    if (!validateSeed()) return
    setMetaConnecting(true)
    setError('')
    try {
      const saved = await persistSeed()
      if (window.location.pathname !== `/app/brands/${saved.id}`) {
        // Keep the URL on the brand before leaving for Meta.
        window.history.replaceState({}, '', `/app/brands/${saved.id}`)
      }
      const redirectUri = metaOAuthRedirectUri()
      const started = await marketingApi.startMetaOAuth(saved.id, { redirectUri })
      saveMetaOAuthReturn({
        brandId: saved.id,
        state: started.state,
        redirectUri,
        returnPath: `/app/brands/${saved.id}`,
      })
      setMetaConnection(started.connection)
      window.location.assign(started.authorizationUrl)
    } catch (connectError) {
      setError(toMessage(connectError))
      notify(toMessage(connectError), 'error')
      setMetaConnecting(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (step !== seedStep) return
    if (!validateSeed()) return

    setSaving(true)
    setError('')
    try {
      const saved = await persistSeed()
      setFurthestStep(researchStep)
      setStep(researchStep)
      notify(
        metaConnected
          ? 'Semente pronta. Pesquisa com sinais da Meta conectada.'
          : brandId
            ? 'Semente atualizada. Renovando a pesquisa.'
            : 'Marca criada. Iniciando a pesquisa.',
      )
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

  const dossierOnly = research.reviewStatus === 'approved' && step === researchStep

  return (
    <form className="mk-page mk-wizard mk-brand-wizard" onSubmit={submit} noValidate>
      <PageHeader
        eyebrow={dossierOnly ? undefined : brandId ? 'Configurar marca' : 'Nova marca'}
        title={dossierOnly ? (form.name || 'Pesquisa da marca') : brandId ? `Continue ${form.name || 'sua marca'}.` : 'Comece pela presença pública.'}
        description={dossierOnly
          ? undefined
          : 'Nome e presença pública bastam. Conectar a Meta é opcional — e deixa a pesquisa mais precisa.'}
        actions={dossierOnly && brandId ? (
          <Link href={afterApprovePath(brandId)} className="mk-button mk-button--secondary"><ArrowLeft /><span>Revisar personas</span></Link>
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
          <span style={{ ['--mk-progress' as string]: String((step + 1) / steps.length) }} />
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

      {step === seedStep ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-brand-panel mk-reveal" aria-labelledby="brand-seed-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">Semente</p>
            <h2 id="brand-seed-title">O mínimo para a pesquisa encontrar a marca.</h2>
            <p>Público, voz, canais e personas vêm da pesquisa — você só revisa o que estiver errado.</p>
          </div>
          <div className="mk-wizard-fields">
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Nome da marca" hint="Como o público reconhece a marca." required>
                <Input value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="Ex.: Aurora Café" required />
              </Field>
              <Field label="Site" hint="URL completa — ponto de partida da pesquisa.">
                <span className="mk-input-with-icon"><Globe2 aria-hidden="true" /><Input type="url" value={form.website} onChange={(event) => set('website', event.target.value)} placeholder="https://sua-marca.com" /></span>
              </Field>
            </div>
            <div>
              <p className="mk-field__label">Perfis públicos</p>
              <SocialProfilesField
                value={socialProfiles}
                onChange={setSocialProfiles}
                hint="Informe a URL de cada rede. Só conteúdo público entra na pesquisa."
              />
            </div>
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Segmento" hint="Opcional — ajuda a pesquisa a afinar.">
                <Input value={form.industry} onChange={(event) => set('industry', event.target.value)} placeholder="Ex.: beleza limpa, SaaS B2B" />
              </Field>
              <Field label="Oferta" hint="Opcional.">
                <Input value={form.offer} onChange={(event) => set('offer', event.target.value)} placeholder="Produto ou transformação central" />
              </Field>
            </div>
            <Field label="Descrição" hint="Opcional se houver site ou perfil. Use se a presença pública for fraca.">
              <Textarea rows={4} value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="O que a marca faz, em poucas frases." />
            </Field>
          </div>

          <aside
            className={`mk-brand-meta-boost${metaConnected ? ' is-connected' : ''}`}
            aria-label="Conectar Meta para melhorar a pesquisa"
          >
            <span><Link2 aria-hidden="true" /></span>
            <div>
              <p className="mk-eyebrow">{metaConnected ? 'Conta Meta' : 'Opcional'}</p>
              <h3>
                {metaConnected
                  ? `Conectada${metaHandle ? ` · ${metaHandle}` : ''}`
                  : 'Melhore os resultados conectando sua conta'}
              </h3>
              <p>
                {metaConnected
                  ? 'Bio, site e posts recentes entram na pesquisa junto com a web pública.'
                  : 'Instagram e Facebook oficiais dão bio, site e tom reais para o brief — sem inventar métricas.'}
              </p>
              {metaNotice ? <p className="mk-brand-meta-boost__notice" role="status">{metaNotice}</p> : null}
              {!metaConnected ? (
                <button
                  type="button"
                  onClick={() => void connectMetaFromSeed()}
                  disabled={saving || metaConnecting}
                >
                  {metaConnecting ? 'Abrindo Meta…' : 'Conectar Meta'}
                  <ArrowRight aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </aside>

          <aside className="mk-brand-research-slot" data-brand-research-slot aria-label="Próxima etapa: pesquisa">
            <span><Search aria-hidden="true" /></span>
            <div>
              <p className="mk-eyebrow">Em seguida</p>
              <h3>Pesquisa pública</h3>
              <p>
                {metaConnected
                  ? 'A Forma cruza web pública com a conta Meta conectada e monta o brief + personas.'
                  : 'A Forma cruza site e perfis, monta o relatório e sugere personas ICP para campanhas.'}
              </p>
            </div>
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
            onContinue={effectiveBrandId ? () => navigate(afterApprovePath(effectiveBrandId)) : undefined}
            continueLabel="Revisar personas"
            onContinueBrowsing={effectiveBrandId ? () => navigate(`/app/brands/${effectiveBrandId}`) : () => navigate('/app/brands')}
            onDirtyChange={handleReportDirtyChange}
          />
        </section>
      ) : null}

      {step === seedStep ? (
        <footer className="mk-wizard-footer mk-brand-wizard-footer" aria-label="Navegação do formulário">
          <span><small>Etapa 1 de {steps.length}</small><strong>{steps[seedStep].label}</strong></span>
          <div>
            <Button type="submit" loading={saving} disabled={metaConnecting}>
              <Save aria-hidden="true" />
              <span>
                {brandId
                  ? metaConnected
                    ? 'Salvar e pesquisar com Meta'
                    : 'Salvar e atualizar pesquisa'
                  : metaConnected
                    ? 'Pesquisar com Meta'
                    : 'Salvar e pesquisar'}
              </span>
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </footer>
      ) : null}
    </form>
  )
}
