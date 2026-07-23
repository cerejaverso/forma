import {
  ArrowLeft,
  Clapperboard,
  ClipboardCheck,
  Globe2,
  Link2,
  MessageSquareText,
  Palette,
  Plus,
  Radio,
  Save,
  Search,
  Shapes,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BrandLogoStudio, type PendingLogo } from '../BrandLogoStudio'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { isBrandApproved, researchStatusLabel } from '../brandHelpers'
import { ContentStudioSection } from '../content-studio'
import { prepareAsset } from '../files'
import { IgAuditPanel } from '../ig-audit'
import { PromptCoachPanel } from '../prompt-coach'
import { Link, navigate } from '../routes'
import { CHANNELS, type Asset, type BrandInput, type BrandResearchSnapshot } from '../types'
import { Button, ChannelPicker, Field, InlineError, Input, PageHeader, Skeleton, Textarea, type Notify } from '../ui'
import { BrandIdentitySection } from '../identity'

const tabs = [
  { id: 'essencial', label: 'Essencial', description: 'Fundação e presença', icon: Shapes },
  { id: 'publico', label: 'Público & voz', description: 'Pessoas e linguagem', icon: MessageSquareText },
  { id: 'identidade', label: 'Identidade', description: 'Cores e assinaturas', icon: Palette },
  { id: 'canais', label: 'Canais', description: 'Operação e limites', icon: Radio },
  { id: 'conexoes', label: 'Meta & perfil', description: 'Identity e Meta Connect', icon: Link2 },
  { id: 'conteudo', label: 'Content Studio', description: 'Personas, bastidores e peças', icon: Clapperboard },
  { id: 'prompt-coach', label: 'Prompt Coach', description: 'Refine briefing sem executar', icon: Sparkles },
  { id: 'ig-audit', label: 'Auditoria IG', description: 'Checklist manual do perfil', icon: ClipboardCheck },
] as const

type TabId = (typeof tabs)[number]['id']

const paletteSuggestions = [
  '#8F6CFF', '#F06F5B', '#F5EADD', '#2A1833', '#BCE6CD', '#E8B84A',
  '#396A93', '#D98FB3', '#315C4D', '#E9D5C0', '#5A4A78', '#D9E6F2',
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

function tabFromHash(): TabId {
  const hash = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : ''
  if (hash === 'conexoes' || hash === 'meta' || hash === 'identity') return 'conexoes'
  if (hash === 'conteudo' || hash === 'content-studio') return 'conteudo'
  if (hash === 'prompt-coach' || hash === 'coach') return 'prompt-coach'
  if (hash === 'ig-audit' || hash === 'auditoria-ig') return 'ig-audit'
  return 'essencial'
}

export function BrandSettingsPage({ brandId, notify }: { brandId: string; notify: Notify }) {
  const [tab, setTab] = useState<TabId>(tabFromHash)
  const [form, setForm] = useState<BrandInput>(emptyBrand)
  const [preferredTerms, setPreferredTerms] = useState('')
  const [forbiddenTerms, setForbiddenTerms] = useState('')
  const [socialLinks, setSocialLinks] = useState('')
  const [pendingLogos, setPendingLogos] = useState<PendingLogo[]>([])
  const [savedLogos, setSavedLogos] = useState<Asset[]>([])
  const [loadingSavedLogos, setLoadingSavedLogos] = useState(true)
  const [savedLogosError, setSavedLogosError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [research, setResearch] = useState<BrandResearchSnapshot | null>(null)

  useEffect(() => {
    let active = true
    marketingApi.brand(brandId)
      .then((loaded) => {
        if (!active) return
        if (!isBrandApproved(loaded)) {
          navigate(`/app/brands/${brandId}`, true)
          return
        }
        setActiveBrand({
          id: loaded.id,
          name: loaded.name,
          researchStatus: loaded.research?.status,
          researchReviewStatus: loaded.research?.reviewStatus,
        })
        setResearch(loaded.research ?? null)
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
      })
      .catch((loadError) => { if (active) setError(toMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [brandId])

  useEffect(() => {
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

  const set = <K extends keyof BrandInput>(key: K, value: BrandInput[K]) => setForm((current) => ({ ...current, [key]: value }))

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

  const validate = () => {
    const publicProfiles = textToLines(socialLinks)
    if (form.name.trim().length < 2) return 'Informe o nome da marca com pelo menos 2 caracteres.'
    if (form.website?.trim() && !isHttpUrl(form.website.trim())) return 'Use a URL completa do site, começando com http:// ou https://.'
    if (publicProfiles.length > 8) return 'Adicione no máximo 8 perfis públicos.'
    if (publicProfiles.some((url) => !isHttpUrl(url))) return 'Confira os perfis públicos: cada linha precisa ter uma URL completa.'
    if ((form.description ?? '').trim().length < 10) return 'Conte um pouco mais sobre a marca — use pelo menos 10 caracteres.'
    const palette = (form.palette ?? []).map((color) => color.toUpperCase())
    if (new Set(palette).size !== palette.length) return 'Remova cores repetidas antes de salvar.'
    if (!form.channels?.length) return 'Escolha pelo menos um canal prioritário.'
    return ''
  }

  const submit = async (event: FormEvent, andResearch = false) => {
    event.preventDefault()
    const message = validate()
    if (message) {
      setError(message)
      notify(message, 'error')
      if (message.includes('canal')) setTab('canais')
      else if (message.includes('cores')) setTab('identidade')
      else setTab('essencial')
      return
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
      const saved = await marketingApi.updateBrand(brandId, payload)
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
        researchStatus: andResearch ? 'running' : research?.status,
        researchReviewStatus: andResearch ? 'pending' : research?.reviewStatus,
      })
      if (andResearch) {
        notify('Contexto atualizado. Pesquisa em segundo plano — avisamos quando terminar.')
        navigate(`/app/brands/${saved.id}/research`, true)
      } else {
        notify('Detalhes da marca salvos.')
      }
    } catch (saveError) {
      setError(toMessage(saveError))
      notify(toMessage(saveError), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>

  const activeTab = tabs.find((item) => item.id === tab) ?? tabs[0]

  const identityTab = tab === 'conexoes'
  const contentStudioTab = tab === 'conteudo'
  const promptCoachTab = tab === 'prompt-coach'
  const igAuditTab = tab === 'ig-audit'
  const standaloneTab = identityTab || contentStudioTab || promptCoachTab || igAuditTab

  return (
    <div className="mk-page mk-brand-settings">
      <PageHeader
        eyebrow="Detalhes da marca"
        title={form.name || 'Editar marca'}
        description="Ajuste o que a marca já sabe sobre si — sem refazer o onboarding."
        actions={(
          <Link href={`/app/brands/${brandId}`} className="mk-button mk-button--quiet">
            <ArrowLeft /><span>Voltar à marca</span>
          </Link>
        )}
      />

      <div className="mk-brand-settings__layout">
        <nav className="mk-brand-settings__nav" aria-label="Seções da marca">
          {tabs.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={item.id === tab ? 'is-current' : undefined}
                onClick={() => {
                  setError('')
                  setTab(item.id)
                  if (item.id === 'conexoes') {
                    window.history.replaceState(null, '', '#conexoes')
                  } else if (item.id === 'conteudo') {
                    window.history.replaceState(null, '', '#conteudo')
                  } else if (item.id === 'prompt-coach') {
                    window.history.replaceState(null, '', '#prompt-coach')
                  } else if (item.id === 'ig-audit') {
                    window.history.replaceState(null, '', '#ig-audit')
                  } else if (window.location.hash) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search)
                  }
                }}
                aria-current={item.id === tab ? 'page' : undefined}
              >
                <Icon aria-hidden="true" />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </button>
            )
          })}
          <Link href={`/app/brands/${brandId}/research`} className="mk-brand-settings__dossier">
            <Search aria-hidden="true" />
            <span>
              <strong>Pesquisa</strong>
              <small>{researchStatusLabel(research)}</small>
            </span>
          </Link>
        </nav>

        <div className="mk-brand-settings__main">
          {error && !standaloneTab ? <InlineError message={error} /> : null}

          {identityTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Meta e perfil de marca">
              <BrandIdentitySection brandId={brandId} />
            </section>
          ) : contentStudioTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Content Studio">
              <ContentStudioSection brandId={brandId} />
            </section>
          ) : promptCoachTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Prompt Coach">
              <PromptCoachPanel brandId={brandId} />
            </section>
          ) : igAuditTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Auditoria IG">
              <IgAuditPanel brandId={brandId} />
            </section>
          ) : (
          <form onSubmit={(event) => void submit(event)} noValidate>
          <section className="mk-brand-settings__panel mk-reveal" aria-labelledby="brand-settings-title">
            <header className="mk-brand-settings__panel-heading">
              <p className="mk-eyebrow">{activeTab.label}</p>
              <h2 id="brand-settings-title">{activeTab.description}</h2>
            </header>

            {tab === 'essencial' ? (
              <div className="mk-wizard-fields">
                <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                  <Field label="Nome da marca" hint="Use o nome como ele aparece para o público." required>
                    <Input value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="Ex.: Aurora Café" required />
                  </Field>
                  <Field label="Site" hint="Use a URL completa para contextualizar produtos e posicionamento.">
                    <span className="mk-input-with-icon"><Globe2 aria-hidden="true" /><Input type="url" value={form.website} onChange={(event) => set('website', event.target.value)} placeholder="https://sua-marca.com" /></span>
                  </Field>
                </div>
                <Field label="Perfis públicos" hint="Uma URL por linha, até 8. Somente conteúdo publicamente acessível será considerado.">
                  <Textarea rows={3} value={socialLinks} onChange={(event) => setSocialLinks(event.target.value)} placeholder={'https://instagram.com/sua-marca\nhttps://linkedin.com/company/sua-marca'} />
                </Field>
                <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                  <Field label="Segmento"><Input value={form.industry} onChange={(event) => set('industry', event.target.value)} placeholder="Ex.: beleza limpa, SaaS B2B" /></Field>
                  <Field label="Oferta principal"><Input value={form.offer} onChange={(event) => set('offer', event.target.value)} placeholder="O produto ou transformação central" /></Field>
                </div>
                <Field label="Descrição" hint="Explique como se estivesse apresentando a marca a uma pessoa inteligente que ainda não a conhece." required>
                  <Textarea rows={5} value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="O que a marca faz, por que existe e o que a torna diferente?" required />
                </Field>
              </div>
            ) : null}

            {tab === 'publico' ? (
              <div className="mk-wizard-fields">
                <Field label="Público prioritário">
                  <Textarea rows={4} value={form.audience} onChange={(event) => set('audience', event.target.value)} placeholder="Momento de vida, dores, desejos e objeções desse público." />
                </Field>
                <Field label="Voz da marca">
                  <Textarea rows={4} value={form.voice} onChange={(event) => set('voice', event.target.value)} placeholder="Ex.: próxima e segura; frases curtas; inteligente sem soar acadêmica." />
                </Field>
                <Field label="CTA preferencial">
                  <Input value={form.defaultCta} onChange={(event) => set('defaultCta', event.target.value)} placeholder="Ex.: Descubra a coleção" />
                </Field>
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
            ) : null}

            {tab === 'identidade' ? (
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
            ) : null}

            {tab === 'canais' ? (
              <div className="mk-wizard-fields">
                <Field label="Canais prioritários" required>
                  <ChannelPicker value={form.channels ?? []} options={CHANNELS} onChange={(value) => set('channels', value)} />
                </Field>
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
            ) : null}
          </section>

          <footer className="mk-brand-settings__footer" aria-label="Salvar alterações">
            <Button type="button" variant="quiet" onClick={(event) => void submit(event, true)} loading={saving}>
              <Search aria-hidden="true" /><span>Salvar e atualizar pesquisa</span>
            </Button>
            <Button type="submit" loading={saving}>
              <Save aria-hidden="true" /><span>Salvar alterações</span>
            </Button>
          </footer>
          </form>
          )}
        </div>
      </div>
    </div>
  )
}
