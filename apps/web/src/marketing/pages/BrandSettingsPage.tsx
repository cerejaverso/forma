import {
  ArrowLeft,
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
  Trash2,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Navigate, NavLink, useLocation, useParams } from 'react-router'
import { BrandLogoStudio, type PendingLogo } from '../BrandLogoStudio'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { isBrandApproved, researchStatusLabel } from '../brandHelpers'
import { ContentStudioSection } from '../content-studio'
import { prepareAsset } from '../files'
import { IgAuditPanel } from '../ig-audit'
import { brandEditPath, isBrandSettingsTab, Link, navigate, tabFromHash } from '../routes'
import { SocialProfilesField } from '../SocialProfilesField'
import {
  emptySocialProfiles,
  isHttpUrl,
  profilesToSocialLinks,
  socialLinksToProfiles,
  validateSocialProfiles,
  type SocialProfileValues,
} from '../socialProfiles'
import { CHANNELS, type Asset, type BrandInput, type BrandResearchSnapshot } from '../types'
import { Button, ChannelPicker, Field, InlineError, Input, PageHeader, Skeleton, Textarea, type Notify } from '../ui'
import { BrandIdentitySection } from '../identity'
import './brand-settings-nav.css'

const brandTabs = [
  { id: 'essencial', label: 'Essencial', icon: Shapes },
  { id: 'publico', label: 'Público & voz', icon: MessageSquareText },
  { id: 'identidade', label: 'Identidade', icon: Palette },
  { id: 'canais', label: 'Canais', icon: Radio },
  { id: 'conteudo', label: 'Conteúdo', icon: Users },
] as const

const laterTabs = [
  { id: 'conexoes', label: 'Conexões', icon: Link2 },
  { id: 'ig-audit', label: 'Auditoria IG', icon: ClipboardCheck },
] as const

const tabs = [...brandTabs, ...laterTabs]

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

function textToList(value: string) {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
}

async function fetchSavedLogos(brandId: string) {
  const assets = await marketingApi.assets(brandId)
  return assets.filter((asset) => asset.kind === 'logo' || asset.kind === 'logo-variation')
}

export function BrandSettingsPage({ brandId, notify }: { brandId: string; notify: Notify }) {
  const { tab: tabParam } = useParams()
  const location = useLocation()
  const hashTab = tabFromHash(location.hash)
  const tab = isBrandSettingsTab(tabParam) ? tabParam : 'essencial'
  const [form, setForm] = useState<BrandInput>(emptyBrand)
  const [preferredTerms, setPreferredTerms] = useState('')
  const [forbiddenTerms, setForbiddenTerms] = useState('')
  const [socialProfiles, setSocialProfiles] = useState<SocialProfileValues>(() => emptySocialProfiles())
  const [pendingLogos, setPendingLogos] = useState<PendingLogo[]>([])
  const [savedLogos, setSavedLogos] = useState<Asset[]>([])
  const [savedLogosError, setSavedLogosError] = useState('')
  const [logosBrandId, setLogosBrandId] = useState('')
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
        setSocialProfiles(socialLinksToProfiles(loaded.socialLinks))
      })
      .catch((loadError) => { if (active) setError(toMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [brandId])

  useEffect(() => {
    if (tab !== 'identidade') return
    let active = true
    fetchSavedLogos(brandId)
      .then((assets) => {
        if (!active) return
        setSavedLogos(assets)
        setSavedLogosError('')
        setLogosBrandId(brandId)
      })
      .catch((loadError) => {
        if (!active) return
        setSavedLogosError(toMessage(loadError))
        setLogosBrandId(brandId)
      })
    return () => { active = false }
  }, [brandId, tab])

  const set = <K extends keyof BrandInput>(key: K, value: BrandInput[K]) => setForm((current) => ({ ...current, [key]: value }))

  const principalLogoId = useMemo(() => savedLogos.find((asset) => asset.kind === 'logo')?.id ?? savedLogos[0]?.id, [savedLogos])
  const orderedSavedLogos = useMemo(() => [...savedLogos].sort((left, right) => {
    if (left.id === principalLogoId) return -1
    if (right.id === principalLogoId) return 1
    return 0
  }), [principalLogoId, savedLogos])
  const loadingSavedLogos = tab === 'identidade' && logosBrandId !== brandId

  const addPaletteColor = () => {
    const palette = form.palette ?? []
    if (palette.length >= 12) return
    const nextColor = paletteSuggestions.find((color) => !palette.some((entry) => entry.toUpperCase() === color))
    if (nextColor) set('palette', [...palette, nextColor])
  }

  const validate = () => {
    if (form.name.trim().length < 2) return 'Informe o nome da marca com pelo menos 2 caracteres.'
    if (form.website?.trim() && !isHttpUrl(form.website.trim())) return 'Use a URL completa do site, começando com http:// ou https://.'
    const socialError = validateSocialProfiles(socialProfiles)
    if (socialError) return socialError
    const description = (form.description ?? '').trim()
    if (description.length > 0 && description.length < 10) return 'Se incluir descrição, use pelo menos 10 caracteres.'
    const palette = (form.palette ?? []).map((color) => color.toUpperCase())
    if (new Set(palette).size !== palette.length) return 'Remova cores repetidas antes de salvar.'
    return ''
  }

  const submit = async (event: FormEvent, andResearch = false) => {
    event.preventDefault()
    const message = validate()
    if (message) {
      setError(message)
      notify(message, 'error')
      if (message.includes('canal')) navigate(brandEditPath(brandId, 'canais'))
      else if (message.includes('cores')) navigate(brandEditPath(brandId, 'identidade'))
      else navigate(brandEditPath(brandId, 'essencial'))
      return
    }

    setSaving(true)
    setError('')
    try {
      const payload: BrandInput = {
        ...form,
        socialLinks: profilesToSocialLinks(socialProfiles),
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

  useEffect(() => {
    const name = form.name.trim()
    const section = tabs.find((item) => item.id === tab)?.label ?? 'Marca'
    document.title = name ? `${section} · ${name} · Forma` : `${section} · Forma`
    return () => {
      document.title = 'Forma'
    }
  }, [form.name, tab])

  if (loading) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (hashTab) return <Navigate to={brandEditPath(brandId, hashTab)} replace />
  if (!isBrandSettingsTab(tabParam)) return <Navigate to={brandEditPath(brandId, 'essencial')} replace />

  const activeTab = tabs.find((item) => item.id === tab) ?? tabs[0]

  const identityTab = tab === 'conexoes'
  const contentStudioTab = tab === 'conteudo'
  const igAuditTab = tab === 'ig-audit'
  const standaloneTab = identityTab || contentStudioTab || igAuditTab

  return (
    <div className="mk-page mk-brand-settings">
      <PageHeader
        title={form.name || 'Editar marca'}
        actions={(
          <Link href={`/app/brands/${brandId}`} className="mk-button mk-button--quiet">
            <ArrowLeft /><span>Voltar</span>
          </Link>
        )}
      />

      <div className="mk-brand-settings__layout">
        <nav className="mk-brand-settings__nav" aria-label="Seções da marca">
          <p className="mk-brand-settings__group">Marca</p>
          {brandTabs.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.id}
                to={brandEditPath(brandId, item.id)}
                className={({ isActive }) => `mk-brand-settings__tab${isActive ? ' is-current' : ''}`}
                aria-current={item.id === tab ? 'page' : undefined}
                onClick={() => setError('')}
              >
                <Icon aria-hidden="true" size={18} strokeWidth={1.7} />
                <span>
                  <strong>{item.label}</strong>
                </span>
              </NavLink>
            )
          })}
          <p className="mk-brand-settings__group">Conta e auditoria</p>
          {laterTabs.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.id}
                to={brandEditPath(brandId, item.id)}
                className={({ isActive }) => `mk-brand-settings__tab${isActive ? ' is-current' : ''}`}
                aria-current={item.id === tab ? 'page' : undefined}
                onClick={() => setError('')}
              >
                <Icon aria-hidden="true" size={18} strokeWidth={1.7} />
                <span>
                  <strong>{item.label}</strong>
                </span>
              </NavLink>
            )
          })}
          <Link href={`/app/brands/${brandId}/research`} className="mk-brand-settings__dossier">
            <Search aria-hidden="true" size={18} strokeWidth={1.7} />
            <span>
              <strong>Pesquisa</strong>
              <small>{researchStatusLabel(research)}</small>
            </span>
          </Link>
        </nav>

        <div className="mk-brand-settings__main">
          {error && !standaloneTab ? <InlineError message={error} /> : null}

          {identityTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Conexões">
              <BrandIdentitySection brandId={brandId} />
            </section>
          ) : contentStudioTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Conteúdo">
              <ContentStudioSection brandId={brandId} notify={notify} />
            </section>
          ) : igAuditTab ? (
            <section className="mk-brand-settings__panel mk-reveal" aria-label="Auditoria IG">
              <IgAuditPanel brandId={brandId} />
            </section>
          ) : (
          <form onSubmit={(event) => void submit(event)} noValidate>
          <section className="mk-brand-settings__panel mk-reveal" aria-label={activeTab.label}>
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
                <div>
                  <p className="mk-field__label">Perfis públicos</p>
                  <SocialProfilesField
                    value={socialProfiles}
                    onChange={setSocialProfiles}
                    hint="URL de cada rede. Só conteúdo público entra na pesquisa."
                  />
                </div>
                <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                  <Field label="Segmento"><Input value={form.industry} onChange={(event) => set('industry', event.target.value)} placeholder="Ex.: beleza limpa, SaaS B2B" /></Field>
                  <Field label="Oferta principal"><Input value={form.offer} onChange={(event) => set('offer', event.target.value)} placeholder="O produto ou transformação central" /></Field>
                </div>
                <Field label="Descrição" hint="Opcional se a pesquisa e o site já contam a história.">
                  <Textarea rows={5} value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="O que a marca faz, por que existe e o que a torna diferente?" />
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
                <p className="mk-muted">A pesquisa preenche a expressão visual quando encontra sinais públicos. Ajuste paleta e logos oficiais aqui.</p>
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
                <Field label="Expressão visual" hint="Vem da pesquisa (cores, fotografia, composição). Edite se estiver errado.">
                  <Textarea rows={4} value={form.visualStyle} onChange={(event) => set('visualStyle', event.target.value)} placeholder="O que a pesquisa observou sobre a expressão visual da marca." />
                </Field>
                <Field label="Cuidados e limites" hint="Vem dos watchouts da pesquisa — o que criativos e campanhas devem evitar.">
                  <Textarea rows={3} value={form.guardrails} onChange={(event) => set('guardrails', event.target.value)} placeholder="Restrições e cuidados observados." />
                </Field>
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
                <p className="mk-muted">Canais sugeridos pela pesquisa. Ajuste prioridades e operação.</p>
                <Field label="Canais prioritários" hint="Preenchidos a partir da análise de canais do relatório.">
                  <ChannelPicker value={form.channels ?? []} options={CHANNELS} onChange={(value) => set('channels', value)} />
                </Field>
                <div className="mk-form-grid mk-form-grid--3 mk-brand-field-grid">
                  <Field label="País"><Input value={form.country} onChange={(event) => set('country', event.target.value)} /></Field>
                  <Field label="Idioma"><Input value={form.language} onChange={(event) => set('language', event.target.value)} /></Field>
                  <Field label="Fuso horário"><Input value={form.timezone} onChange={(event) => set('timezone', event.target.value)} /></Field>
                </div>
              </div>
            ) : null}
          </section>

          <footer className="mk-brand-settings__footer" aria-label="Salvar alterações">
            <Button type="button" variant="quiet" onClick={(event) => void submit(event, true)} loading={saving}>
              <Search aria-hidden="true" /><span>Atualizar pesquisa</span>
            </Button>
            <Button type="submit" loading={saving}>
              <Save aria-hidden="true" /><span>Salvar</span>
            </Button>
          </footer>
          </form>
          )}
        </div>
      </div>
    </div>
  )
}
