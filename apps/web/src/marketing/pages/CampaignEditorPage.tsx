import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ImagePlus,
  Images,
  Megaphone,
  PackageOpen,
  Sparkles,
  Target,
  UploadCloud,
  WandSparkles,
} from 'lucide-react'
import { campaignCreateRequestSchema } from '@forma/contracts'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react'
import { ApiError, marketingApi, toMessage, type ApiErrorDetail } from '../api'
import { readActiveBrand, setActiveBrand } from '../activeBrand'
import { subscribeBrandResearch } from '../brandResearchMonitor'
import { clearCampaignWizardDraft, readCampaignWizardDraft, writeCampaignWizardDraft } from '../campaignWizardDraft'
import { ACCEPTED_IMAGE_TYPES, prepareAsset } from '../files'
import { Link, navigate } from '../routes'
import { ASSET_KIND_LABEL, CHANNELS, type Asset, type AssetKind, type Brand, type CampaignInput, type CampaignResource } from '../types'
import { Button, ChannelPicker, EmptyState, Field, InlineError, Input, PageHeader, Select, Skeleton, Textarea, type Notify } from '../ui'

const objectiveOptions = [
  ['Conversão', 'Levar o público a comprar, assinar ou pedir contato.'],
  ['Lançamento', 'Apresentar uma novidade e construir desejo.'],
  ['Reconhecimento', 'Ganhar lembrança e consolidar posicionamento.'],
  ['Engajamento', 'Gerar conversa, salvamentos e comunidade.'],
  ['Retenção', 'Reativar e aprofundar a relação com clientes.'],
] as const

const steps = [
  { label: 'Norte', description: 'Intenção e narrativa' },
  { label: 'Canais & agenda', description: 'Cadência e período' },
  { label: 'Ativos', description: 'Produtos e referências' },
  { label: 'Direção & revisão', description: 'Nuances e conferência' },
] as const

const campaignAssetKinds: Array<{ kind: 'product' | 'reference'; title: string; description: string }> = [
  {
    kind: 'product',
    title: 'Fotos de produto',
    description: 'O que deve aparecer nos criativos: produto, embalagem, detalhes ou uso real.',
  },
  {
    kind: 'reference',
    title: 'Referências visuais',
    description: 'Imagens que orientam clima, composição, textura ou linguagem — sem serem copiadas.',
  },
]

function localDate(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return date.toISOString().slice(0, 10)
}

function source(asset: Asset) {
  return asset.url ?? asset.contentUrl ?? asset.dataUrl
}

function resourceRole(asset: Asset): CampaignResource['role'] {
  if (asset.kind === 'product') return 'product'
  if (asset.kind === 'reference') return 'reference'
  if (asset.kind === 'logo' || asset.kind === 'logo-variation') return 'logo'
  return 'creative'
}

function formatDate(value?: string) {
  if (!value) return 'Data aberta'
  return new Date(`${value}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

function stepForPath(path: string) {
  const root = path.split('.')[0] ?? path
  if (root === 'channels' || root === 'startDate' || root === 'endDate' || root === 'frequency' || root === 'postsPerWeek' || root === 'timezone') return 1
  if (root === 'assetIds' || root === 'resources') return 2
  if (root === 'notes') return 3
  return 0
}

function buildCampaignPayload(
  form: CampaignInput,
  selectedAssetList: Asset[],
  resourceNotes: Record<string, string>,
  strategyBrief?: CampaignInput['strategyBrief'],
) {
  return {
    brandId: form.brandId,
    name: form.name?.trim() || undefined,
    objective: form.objective?.trim() || '',
    theme: form.theme?.trim() || '',
    offer: form.offer?.trim() || undefined,
    channels: form.channels ?? [],
    startDate: form.startDate ?? '',
    endDate: form.endDate ?? '',
    frequency: form.frequency?.trim() || undefined,
    notes: form.notes?.trim() || undefined,
    strategyBrief: strategyBrief ?? form.strategyBrief,
    assetIds: form.assetIds?.length ? form.assetIds : undefined,
    resources: selectedAssetList.map((asset) => ({
      assetId: asset.id,
      role: resourceRole(asset),
      notes: resourceNotes[asset.id]?.trim() || undefined,
    })),
  }
}

function mapValidationDetails(details: ApiErrorDetail[], selectedAssetList: Asset[]) {
  const fieldErrors: Record<string, string> = {}
  const messages: string[] = []
  let firstStep = steps.length - 1

  for (const detail of details) {
    const resourceMatch = /^resources\.(\d+)(?:\.(.+))?$/.exec(detail.path)
    let key = detail.path.split('.')[0] || detail.path

    if (resourceMatch) {
      const asset = selectedAssetList[Number(resourceMatch[1])]
      key = asset ? `resource:${asset.id}` : detail.path
    } else if (detail.path.startsWith('channels')) {
      key = 'channels'
    } else if (detail.path.startsWith('assetIds')) {
      key = 'assetIds'
    }

    if (!fieldErrors[key]) fieldErrors[key] = detail.message
    if (!messages.includes(detail.message)) messages.push(detail.message)
    firstStep = Math.min(firstStep, stepForPath(detail.path))
  }

  return { fieldErrors, messages, firstStep: Number.isFinite(firstStep) ? firstStep : 0 }
}

function detailsFromZodIssues(issues: Array<{ path: PropertyKey[]; message: string }>): ApiErrorDetail[] {
  return issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }))
}

export function CampaignEditorPage({ notify }: { notify: Notify }) {
  const queryBrand = new URLSearchParams(location.search).get('brand') ?? ''
  const restoredDraft = readCampaignWizardDraft()
  const [brands, setBrands] = useState<Brand[]>([])
  const [assets, setAssets] = useState<Asset[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [suggestingBrief, setSuggestingBrief] = useState(false)
  const [strategyBrief, setStrategyBrief] = useState<CampaignInput['strategyBrief']>(restoredDraft?.form.strategyBrief)
  const [uploadingKind, setUploadingKind] = useState<AssetKind | null>(null)
  const [draggingKind, setDraggingKind] = useState<AssetKind | null>(null)
  const [resourceNotes, setResourceNotes] = useState<Record<string, string>>(restoredDraft?.resourceNotes ?? {})
  const [error, setError] = useState('')
  const [errorDetails, setErrorDetails] = useState<string[]>([])
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [step, setStep] = useState(restoredDraft?.step ?? 0)
  const [furthestStep, setFurthestStep] = useState(restoredDraft?.furthestStep ?? 0)
  const productInput = useRef<HTMLInputElement>(null)
  const referenceInput = useRef<HTMLInputElement>(null)
  const stepPanel = useRef<HTMLElement>(null)
  const productInputId = useId()
  const referenceInputId = useId()
  const [form, setForm] = useState<CampaignInput>(() => ({
    brandId: queryBrand || restoredDraft?.form.brandId || '',
    name: restoredDraft?.form.name ?? '',
    objective: restoredDraft?.form.objective || 'Conversão',
    theme: restoredDraft?.form.theme ?? '',
    offer: restoredDraft?.form.offer ?? '',
    channels: restoredDraft?.form.channels ?? [],
    startDate: restoredDraft?.form.startDate || localDate(1),
    endDate: restoredDraft?.form.endDate || localDate(21),
    frequency: restoredDraft?.form.frequency || '3 publicações por semana',
    notes: restoredDraft?.form.notes ?? '',
    assetIds: restoredDraft?.form.assetIds ?? [],
    strategyBrief: restoredDraft?.form.strategyBrief,
  }))

  const clearFieldError = (key: string) => {
    setFieldErrors((current) => {
      if (!(key in current)) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const clearFormFeedback = () => {
    setError('')
    setErrorDetails([])
  }

  const set = <K extends keyof CampaignInput>(key: K, value: CampaignInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    clearFieldError(String(key))
  }

  async function suggestSocialBrief() {
    if (!form.brandId || !form.objective?.trim()) {
      setError('Escolha a marca e o objetivo antes de sugerir o brief.')
      return
    }
    setSuggestingBrief(true)
    clearFormFeedback()
    try {
      const result = await marketingApi.runMarketingSkill(form.brandId, 'social_campaign_brief', {
        objective: form.objective.trim(),
        theme: form.theme?.trim() || undefined,
        channels: form.channels,
        durationDays: 28,
      })
      const out = result.output as NonNullable<CampaignInput['strategyBrief']>
      setStrategyBrief(out)
      set('theme', out.bigIdea)
      set('strategyBrief', out)
      const notesBlock = [
        form.notes?.trim(),
        out.audienceInsight ? `Insight: ${out.audienceInsight}` : '',
        out.messagingFramework.length ? `Mensagens:\n- ${out.messagingFramework.join('\n- ')}` : '',
        out.contentPillars.length ? `Pilares: ${out.contentPillars.join(' · ')}` : '',
        out.kpis.length ? `KPIs: ${out.kpis.join(' · ')}` : '',
        out.watchouts.length ? `Cuidados: ${out.watchouts.join(' · ')}` : '',
      ].filter(Boolean).join('\n\n')
      set('notes', notesBlock)
      notify('Brief social salvo na campanha — o plano usará essa semente.')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify(message, 'error')
    } finally {
      setSuggestingBrief(false)
    }
  }

  useEffect(() => {
    marketingApi.brands()
      .then((loaded) => {
        setBrands(loaded)
        setForm((current) => ({
          ...current,
          brandId: current.brandId || loaded[0]?.id || '',
          channels: current.channels?.length ? current.channels : loaded[0]?.channels ?? [],
        }))
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    return subscribeBrandResearch(({ brandId, research }) => {
      setBrands((current) => current.map((brand) => (
        brand.id === brandId ? { ...brand, research } : brand
      )))
    })
  }, [])

  useEffect(() => {
    writeCampaignWizardDraft({ form, step, furthestStep, resourceNotes })
  }, [form, step, furthestStep, resourceNotes])

  useEffect(() => {
    if (!form.brandId) return
    let cancelled = false
    const active = brands.find((brand) => brand.id === form.brandId)
    if (active) {
      const current = readActiveBrand()
      setActiveBrand({
        id: active.id,
        name: active.name,
        researchStatus: active.research?.status ?? current?.researchStatus,
        researchReviewStatus: active.research?.reviewStatus ?? current?.researchReviewStatus,
      })
    }
    marketingApi.assets(form.brandId)
      .then((loaded) => { if (!cancelled) setAssets(loaded) })
      .catch((loadError) => { if (!cancelled) setError(toMessage(loadError)) })
    return () => { cancelled = true }
  }, [form.brandId, brands])

  useEffect(() => {
    if (!form.brandId) return
    const refreshAssets = () => {
      void marketingApi.assets(form.brandId)
        .then(setAssets)
        .catch((loadError) => setError(toMessage(loadError)))
    }
    window.addEventListener('focus', refreshAssets)
    return () => window.removeEventListener('focus', refreshAssets)
  }, [form.brandId])

  useEffect(() => {
    if (!stepPanel.current) return
    stepPanel.current.focus({ preventScroll: true })
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    stepPanel.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [step])

  useEffect(() => {
    if (!Object.keys(fieldErrors).length || !stepPanel.current) return
    const invalid = stepPanel.current.querySelector<HTMLElement>('.mk-field--invalid, .mk-resource-notes label.is-invalid')
    invalid?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [fieldErrors, step])

  const selectedAssets = useMemo(() => new Set(form.assetIds ?? []), [form.assetIds])
  const selectedAssetList = useMemo(() => assets.filter((asset) => selectedAssets.has(asset.id)), [assets, selectedAssets])
  const activeBrand = brands.find((brand) => brand.id === form.brandId)

  const applyValidationDetails = (
    details: ApiErrorDetail[],
    fallbackMessage = 'Revise os dados enviados.',
    options: { jumpToStep?: boolean; notifyUser?: boolean } = {},
  ) => {
    const { jumpToStep = true, notifyUser = true } = options
    const mapped = mapValidationDetails(details, selectedAssetList)
    setFieldErrors(mapped.fieldErrors)
    setErrorDetails(mapped.messages)
    setError(mapped.messages.length === 1 ? mapped.messages[0] : fallbackMessage)
    if (jumpToStep) {
      setStep(mapped.firstStep)
      setFurthestStep((current) => Math.max(current, mapped.firstStep))
    }
    if (notifyUser) notify(mapped.messages[0] || fallbackMessage, 'error')
    return mapped
  }

  const changeBrand = (brandId: string) => {
    const nextBrand = brands.find((brand) => brand.id === brandId)
    setAssets([])
    setForm((current) => ({
      ...current,
      brandId,
      assetIds: [],
      channels: nextBrand?.channels ?? [],
    }))
    setResourceNotes({})
    clearFieldError('brandId')
    clearFieldError('assetIds')
  }

  const toggleAsset = (id: string) => {
    set('assetIds', selectedAssets.has(id)
      ? (form.assetIds ?? []).filter((assetId) => assetId !== id)
      : [...(form.assetIds ?? []), id])
  }

  const uploadAssets = async (files: File[], kind: 'product' | 'reference') => {
    if (!files.length || !form.brandId) return
    setUploadingKind(kind)
    try {
      const created = await Promise.all(files.map(async (file) => marketingApi.createAsset(form.brandId, await prepareAsset(file, kind))))
      setAssets((current) => [...created, ...current])
      setForm((current) => ({
        ...current,
        assetIds: [...new Set([...(current.assetIds ?? []), ...created.map((asset) => asset.id)])],
      }))
      notify(`${created.length} ${created.length === 1 ? 'imagem entrou' : 'imagens entraram'} no briefing.`)
    } catch (uploadError) {
      notify(toMessage(uploadError), 'error')
    } finally {
      setUploadingKind(null)
    }
  }

  const dropAssets = (event: DragEvent<HTMLElement>, kind: 'product' | 'reference') => {
    event.preventDefault()
    setDraggingKind(null)
    void uploadAssets(Array.from(event.dataTransfer.files), kind)
  }

  const leaveDropArea = (event: DragEvent<HTMLElement>) => {
    const nextTarget = event.relatedTarget
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return
    setDraggingKind(null)
  }

  const validateStep = (targetStep: number) => {
    const parsed = campaignCreateRequestSchema.safeParse(
      buildCampaignPayload(form, selectedAssetList, resourceNotes),
    )
    if (parsed.success) {
      clearFormFeedback()
      setFieldErrors({})
      return true
    }

    const stepDetails = detailsFromZodIssues(parsed.error.issues)
      .filter((detail) => stepForPath(detail.path) === targetStep)

    if (!stepDetails.length) {
      clearFormFeedback()
      setFieldErrors((current) => {
        const next = { ...current }
        for (const key of Object.keys(next)) {
          if (stepForPath(key.startsWith('resource:') ? 'resources' : key) === targetStep) delete next[key]
        }
        return next
      })
      return true
    }

    applyValidationDetails(stepDetails, 'Revise os dados desta etapa.', { jumpToStep: false })
    return false
  }

  const continueWizard = () => {
    if (!validateStep(step)) return
    clearFormFeedback()
    const nextStep = Math.min(step + 1, steps.length - 1)
    setFurthestStep((current) => Math.max(current, nextStep))
    setStep(nextStep)
  }

  const goToStep = (nextStep: number) => {
    if (nextStep > furthestStep) return
    if (nextStep > step && !validateStep(step)) return
    clearFormFeedback()
    setStep(nextStep)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (step !== steps.length - 1) {
      continueWizard()
      return
    }

    const payload = buildCampaignPayload(form, selectedAssetList, resourceNotes, strategyBrief)
    const parsed = campaignCreateRequestSchema.safeParse(payload)
    if (!parsed.success) {
      applyValidationDetails(detailsFromZodIssues(parsed.error.issues))
      return
    }

    setSaving(true)
    clearFormFeedback()
    setFieldErrors({})
    try {
      const campaign = await marketingApi.createCampaign(parsed.data)
      clearCampaignWizardDraft()
      notify('Briefing salvo. A estratégia já pode ganhar forma.')
      navigate(`/app/campaigns/${campaign.id}`)
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.details?.length) {
        applyValidationDetails(saveError.details, saveError.message)
      } else {
        const message = toMessage(saveError)
        setError(message)
        setErrorDetails([])
        setFieldErrors({})
        notify(message, 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (!brands.length) return <div className="mk-page"><PageHeader eyebrow="Antes do plano" title="A campanha precisa de uma marca" description="O contexto de marca orienta voz, público, visual e canais." /><EmptyState icon={Megaphone} title="Crie o contexto primeiro" description="Leva poucos minutos e evita que o plano comece genérico." action={{ href: '/app/brands/new', label: 'Criar marca' }} /></div>

  return (
    <form className="mk-page mk-wizard" onSubmit={submit} noValidate>
      <PageHeader
        eyebrow="Novo plano"
        title="Uma boa campanha começa por quatro decisões."
        description="Construa o briefing em etapas curtas. Suas escolhas ficam salvas enquanto você avança e revisa."
      />

      <nav className="mk-wizard-stepper" aria-label="Etapas da nova campanha">
        <div
          className="mk-wizard-progress"
          role="progressbar"
          aria-label="Progresso do briefing"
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
                  disabled={index > furthestStep}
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
      </nav>

      {error ? <div className="mk-wizard-error"><InlineError message={error} details={errorDetails.length > 1 ? errorDetails : undefined} /></div> : null}

      {step === 0 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-reveal" aria-labelledby="wizard-step-1-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">01 · Norte</p>
            <h2 id="wizard-step-1-title">O que precisa mover as pessoas?</h2>
            <p>Defina a intenção e a narrativa. É este recorte que mantém estratégia, copy e imagens falando a mesma língua.</p>
          </div>
          <div className="mk-wizard-fields">
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Marca" required error={fieldErrors.brandId}>
                <Select value={form.brandId} onChange={(event) => changeBrand(event.target.value)} required aria-invalid={Boolean(fieldErrors.brandId)}>
                  {brands.map((brand) => {
                    const researchHint = brand.research?.status === 'running'
                      ? ' · processando contexto'
                      : brand.research?.status === 'ready' && brand.research.reviewStatus !== 'approved'
                        ? ' · pronto para revisar'
                        : brand.research?.reviewStatus !== 'approved'
                          ? ' · contexto pendente'
                          : ''
                    return <option key={brand.id} value={brand.id}>{brand.name}{researchHint}</option>
                  })}
                </Select>
              </Field>
              <Field label="Nome da campanha" required error={fieldErrors.name || fieldErrors.title}>
                <Input value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="Ex.: Inverno sem pressa" required aria-invalid={Boolean(fieldErrors.name || fieldErrors.title)} />
              </Field>
            </div>
            <Field label="Objetivo" required error={fieldErrors.objective}>
              <div className="mk-objective-grid">
                {objectiveOptions.map(([name, description]) => <button type="button" key={name} className={form.objective === name ? 'is-active' : ''} aria-pressed={form.objective === name} onClick={() => set('objective', name)}><span>{form.objective === name ? <Check /> : <Target />}</span><strong>{name}</strong><small>{description}</small></button>)}
              </div>
            </Field>
            <Field label="Tema ou narrativa central" required error={fieldErrors.theme}>
              <Textarea rows={4} value={form.theme} onChange={(event) => set('theme', event.target.value)} placeholder="O que precisa ficar na cabeça das pessoas ao fim da campanha?" required aria-invalid={Boolean(fieldErrors.theme)} />
            </Field>
            <div className="mk-page-actions">
              <Button
                type="button"
                variant="secondary"
                disabled={suggestingBrief || saving || !form.brandId}
                onClick={() => void suggestSocialBrief()}
              >
                <Sparkles aria-hidden="true" size={16} />
                <span>{suggestingBrief ? 'Sugerindo brief…' : 'Sugerir brief social'}</span>
              </Button>
            </div>
            <Field label="Oferta desta campanha" error={fieldErrors.offer}>
              <Input value={form.offer} onChange={(event) => set('offer', event.target.value)} placeholder="Produto, condição, lançamento ou convite específico" aria-invalid={Boolean(fieldErrors.offer)} />
            </Field>
          </div>
        </section>
      ) : null}

      {step === 1 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-reveal" aria-labelledby="wizard-step-2-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">02 · Canais & agenda</p>
            <h2 id="wizard-step-2-title">Onde a campanha encontra o público?</h2>
            <p>Escolha os canais e o ritmo. Depois, o agente desdobra formatos e horários como hipóteses para cada rede.</p>
          </div>
          <div className="mk-wizard-fields">
            <Field label="Canais" required error={fieldErrors.channels}>
              <ChannelPicker value={form.channels ?? []} options={CHANNELS} onChange={(value) => set('channels', value)} />
            </Field>
            <div className="mk-form-grid mk-form-grid--3 mk-brand-field-grid">
              <Field label="Começa em" required error={fieldErrors.startDate}>
                <Input type="date" value={form.startDate} onChange={(event) => set('startDate', event.target.value)} required aria-invalid={Boolean(fieldErrors.startDate)} />
              </Field>
              <Field label="Termina em" required error={fieldErrors.endDate}>
                <Input type="date" min={form.startDate} value={form.endDate} onChange={(event) => set('endDate', event.target.value)} required aria-invalid={Boolean(fieldErrors.endDate)} />
              </Field>
              <Field label="Frequência" error={fieldErrors.frequency || fieldErrors.postsPerWeek}>
                <Select value={form.frequency} onChange={(event) => set('frequency', event.target.value)} aria-invalid={Boolean(fieldErrors.frequency || fieldErrors.postsPerWeek)}>
                  <option>2 publicações por semana</option>
                  <option>3 publicações por semana</option>
                  <option>4 publicações por semana</option>
                  <option>5 publicações por semana</option>
                  <option>Diariamente</option>
                </Select>
              </Field>
            </div>
            <div className="mk-wizard-agenda-note"><CalendarDays aria-hidden="true" /><span><strong>{formatDate(form.startDate)} → {formatDate(form.endDate)}</strong><small>{form.frequency} · horários serão sugeridos no fuso da marca</small></span></div>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-reveal" aria-labelledby="wizard-step-3-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">03 · Ativos</p>
            <h2 id="wizard-step-3-title">Separe o que aparece do que inspira.</h2>
            <p>Cada grupo tem uma função clara no briefing. Tudo que entrar por aqui também fica disponível na biblioteca da marca.</p>
          </div>

          <div className="mk-upload-lanes">
            {campaignAssetKinds.map(({ kind, title, description }) => {
              const kindAssets = assets.filter((asset) => asset.kind === kind)
              const selectedCount = kindAssets.filter((asset) => selectedAssets.has(asset.id)).length
              const inputId = kind === 'product' ? productInputId : referenceInputId
              const inputRef = kind === 'product' ? productInput : referenceInput
              const Icon = kind === 'product' ? PackageOpen : Images
              return (
                <article
                  key={kind}
                  className={`mk-upload-lane mk-upload-lane--${kind} ${draggingKind === kind ? 'is-dragging' : ''}`}
                  onDragEnter={(event) => { event.preventDefault(); setDraggingKind(kind) }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={leaveDropArea}
                  onDrop={(event) => dropAssets(event, kind)}
                >
                  <header>
                    <span><Icon aria-hidden="true" /></span>
                    <div><h3>{title}</h3><p>{description}</p></div>
                    <small>{kindAssets.length} {kindAssets.length === 1 ? 'imagem' : 'imagens'} · {selectedCount} {selectedCount === 1 ? 'selecionada' : 'selecionadas'}</small>
                  </header>
                  <input
                    id={inputId}
                    ref={inputRef}
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES}
                    multiple
                    onChange={(event) => {
                      void uploadAssets(Array.from(event.target.files ?? []), kind)
                      event.target.value = ''
                    }}
                  />
                  <label htmlFor={inputId}>
                    <UploadCloud aria-hidden="true" />
                    <span><strong>{uploadingKind === kind ? 'Enviando imagens…' : `Enviar ${kind === 'product' ? 'fotos de produto' : 'referências'}`}</strong><small>Escolha arquivos ou arraste-os para esta área</small></span>
                  </label>
                  {kindAssets.length ? (
                    <div className="mk-upload-lane__thumbs" aria-label={`${title} disponíveis`}>
                      {kindAssets.slice(0, 5).map((asset) => {
                        const assetSource = source(asset)
                        return assetSource ? (
                          <button
                            type="button"
                            key={asset.id}
                            data-previewable="true"
                            data-preview-src={assetSource}
                            data-preview-name={asset.name}
                            aria-label={`Ampliar ${asset.name}`}
                          >
                            <img src={assetSource} alt="" />
                          </button>
                        ) : null
                      })}
                      {kindAssets.length > 5 ? <span>+{kindAssets.length - 5}</span> : null}
                    </div>
                  ) : <p className="mk-upload-lane__empty">Nenhuma imagem deste tipo na biblioteca ainda.</p>}
                </article>
              )
            })}
          </div>

          <div className="mk-wizard-library">
            <div className="mk-wizard-library__heading">
              <span><strong>Biblioteca da marca</strong><small>{selectedAssets.size} {selectedAssets.size === 1 ? 'ativo selecionado' : 'ativos selecionados'} para o briefing</small></span>
              <span>Toque para incluir ou remover</span>
            </div>
            {fieldErrors.assetIds || fieldErrors.resources ? (
              <p className="mk-field__error" role="alert">{fieldErrors.assetIds || fieldErrors.resources}</p>
            ) : null}
            {assets.length ? (
              <div className="mk-asset-picker">
                {assets.map((asset) => {
                  const assetSource = source(asset)
                  return (
                    <button type="button" key={asset.id} className={selectedAssets.has(asset.id) ? 'is-selected' : ''} aria-pressed={selectedAssets.has(asset.id)} onClick={() => toggleAsset(asset.id)}>
                      <span>{assetSource ? <img src={assetSource} alt="" data-previewable="true" data-preview-on="double" data-preview-src={assetSource} data-preview-name={asset.name} /> : <ImagePlus />}{selectedAssets.has(asset.id) ? <i><Check /></i> : null}</span>
                      <strong>{asset.name}</strong>
                      <small>{ASSET_KIND_LABEL[asset.kind]}</small>
                    </button>
                  )
                })}
              </div>
            ) : <p className="mk-wizard-library__empty">A biblioteca ainda está vazia. Comece por uma das áreas de upload acima.</p>}
          </div>

          {selectedAssetList.length ? (
            <div className="mk-resource-notes">
              <div><strong>Instruções por imagem</strong><small>Conte ao agente o papel de cada produto ou referência. Essas notas valem somente para esta campanha.</small></div>
              <div>
                {selectedAssetList.map((asset) => {
                  const assetSource = source(asset)
                  const noteError = fieldErrors[`resource:${asset.id}`]
                  return (
                    <label key={asset.id} className={noteError ? 'is-invalid' : undefined}>
                      {assetSource ? <img src={assetSource} alt="" data-previewable="true" data-preview-src={assetSource} data-preview-name={asset.name} /> : <span className="mk-resource-notes__fallback"><ImagePlus /></span>}
                      <span><strong>{asset.name}</strong><small>{ASSET_KIND_LABEL[asset.kind]}</small></span>
                      <Textarea
                        rows={2}
                        maxLength={2_000}
                        value={resourceNotes[asset.id] ?? ''}
                        onChange={(event) => {
                          setResourceNotes((current) => ({ ...current, [asset.id]: event.target.value }))
                          clearFieldError(`resource:${asset.id}`)
                        }}
                        placeholder={asset.kind === 'product' ? 'Ex.: manter o rótulo frontal legível e dar foco à embalagem.' : 'Ex.: usar apenas a luz e a composição como referência.'}
                        aria-invalid={Boolean(noteError)}
                      />
                      {noteError ? <span className="mk-field__error" role="alert">{noteError}</span> : null}
                    </label>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="mk-wizard-studio-cta">
            <span><WandSparkles aria-hidden="true" /><span><strong>Precisa criar ou ajustar um ativo?</strong><small>Monte uma composição no canvas e salve de volta na biblioteca.</small></span></span>
            <Link href={`/app/studio?brand=${form.brandId}`} target="_blank" rel="noreferrer" className="mk-button mk-button--secondary"><span>Abrir Studio em nova aba</span><ArrowRight /></Link>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section ref={stepPanel} tabIndex={-1} className="mk-wizard-panel mk-reveal" aria-labelledby="wizard-step-4-title">
          <div className="mk-wizard-panel__heading">
            <p className="mk-eyebrow">04 · Direção & revisão</p>
            <h2 id="wizard-step-4-title">Dê a nuance. Depois, confira o todo.</h2>
            <p>Registre o que uma estratégia genérica não saberia e revise as decisões antes de preparar o briefing.</p>
          </div>
          <div className="mk-wizard-fields">
            <Field
              label="Anotações para o agente"
              hint="Inclua restrições, referências culturais, detalhes visuais e escolhas de linguagem."
              error={fieldErrors.notes}
            >
              <Textarea
                rows={6}
                value={form.notes}
                onChange={(event) => set('notes', event.target.value)}
                placeholder="Ex.: evitar fotos muito posadas; dar protagonismo ao produto em uso; equilibrar educação e desejo; não usar urgência artificial."
                aria-invalid={Boolean(fieldErrors.notes)}
              />
            </Field>
          </div>

          <div className="mk-wizard-review" aria-label="Resumo do briefing">
            <div>
              <span><small>Campanha</small><strong>{form.name || 'Sem nome'}</strong><p>{activeBrand?.name} · {form.objective}</p></span>
              <button type="button" onClick={() => goToStep(0)}>Editar</button>
            </div>
            <div>
              <span><small>Narrativa</small><strong>{form.theme || 'Tema ainda não definido'}</strong>{form.offer ? <p>Oferta: {form.offer}</p> : null}</span>
              <button type="button" onClick={() => goToStep(0)}>Editar</button>
            </div>
            <div>
              <span><small>Distribuição</small><strong>{form.channels?.join(', ') || 'Sem canais'}</strong><p>{formatDate(form.startDate)} → {formatDate(form.endDate)} · {form.frequency}</p></span>
              <button type="button" onClick={() => goToStep(1)}>Editar</button>
            </div>
            <div>
              <span><small>Matéria-prima</small><strong>{selectedAssets.size} {selectedAssets.size === 1 ? 'ativo no briefing' : 'ativos no briefing'}</strong><p>{selectedAssetList.filter((asset) => asset.kind === 'product').length} produtos · {selectedAssetList.filter((asset) => asset.kind === 'reference').length} referências · {selectedAssetList.filter((asset) => resourceNotes[asset.id]?.trim()).length} com instrução</p></span>
              <button type="button" onClick={() => goToStep(2)}>Editar</button>
            </div>
            {selectedAssetList.some((asset) => source(asset)) ? (
              <div className="mk-wizard-review__assets">
                {selectedAssetList.filter((asset) => source(asset)).slice(0, 7).map((asset) => (
                  <button
                    type="button"
                    key={asset.id}
                    data-previewable="true"
                    data-preview-src={source(asset)}
                    data-preview-name={asset.name}
                    aria-label={`Ampliar ${asset.name}`}
                  >
                    <img src={source(asset)} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="mk-wizard-ready"><Sparkles aria-hidden="true" /><span><strong>O briefing está pronto para ganhar estratégia.</strong><small>Na próxima tela, você ainda revisa tudo antes de gerar o plano completo.</small></span></div>
        </section>
      ) : null}

      <footer className="mk-wizard-footer" aria-label="Navegação do formulário">
        <span><small>Etapa {step + 1} de {steps.length}</small><strong>{steps[step].label}</strong></span>
        <div>
          {step > 0 ? <Button type="button" variant="quiet" onClick={() => { clearFormFeedback(); setStep((current) => current - 1) }}><ArrowLeft /><span>Voltar</span></Button> : null}
          {step < steps.length - 1
            ? <Button type="button" onClick={continueWizard}><span>Continuar</span><ArrowRight /></Button>
            : <Button type="submit" loading={saving}><Sparkles /><span>Salvar briefing</span><ArrowRight /></Button>}
        </div>
      </footer>
    </form>
  )
}
