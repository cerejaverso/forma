import { useEffect, useState, type FormEvent } from 'react'
import type {
  BrandProfile,
  BrandProfileEvidenceKind,
  BrandProfileEvidenceSample,
  BrandProfileExample,
} from './types'
import type { IdentityMarketingClient } from './identityApi'
import { identityCopy } from './copy'
import { fixtureBrandProfile } from './fixtures'
import { marketingApi, toMessage } from '../api'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initial?: BrandProfile | null
}

type EditorState = {
  synthesis: string
  offer: string
  audience: string
  stage: string
  differentiators: string
  beliefs: string
  tensions: string
  formality: string
  rhythm: string
  contextLevel: string
  humor: string
  preferredTerms: string
  forbiddenTerms: string
  repertoireNotes: string
  exposureLimits: string
  soundsLikeExample: string
  soundsLikeWhy: string
  doesNotExample: string
  doesNotWhy: string
  evidenceKind: BrandProfileEvidenceKind
  evidenceText: string
  evidencePatterns: string
  instructionsForAgents: string
}

const EVIDENCE_KINDS: BrandProfileEvidenceKind[] = [
  'caption',
  'bio',
  'support_message',
  'transcript',
  'other',
]

function linesToList(value: string): string[] {
  return [...new Set(value.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean))]
}

function listToLines(value: string[] | undefined): string {
  return (value ?? []).join('\n')
}

function emptyEditor(): EditorState {
  return {
    synthesis: '',
    offer: '',
    audience: '',
    stage: 'validação',
    differentiators: '',
    beliefs: '',
    tensions: '',
    formality: 'próxima',
    rhythm: 'frases médias',
    contextLevel: 'assume contexto geral do mercado',
    humor: '',
    preferredTerms: '',
    forbiddenTerms: '',
    repertoireNotes: '',
    exposureLimits: '',
    soundsLikeExample: '',
    soundsLikeWhy: '',
    doesNotExample: '',
    doesNotWhy: '',
    evidenceKind: 'caption',
    evidenceText: '',
    evidencePatterns: '',
    instructionsForAgents: '',
  }
}

function editorFromProfile(profile: BrandProfile): EditorState {
  const sounds = profile.soundsLike[0]
  const doesNot = profile.doesNotSoundLike[0]
  const evidence = profile.evidenceSamples[0]
  return {
    synthesis: profile.synthesis,
    offer: profile.business.offer,
    audience: profile.business.audience,
    stage: profile.business.stage,
    differentiators: profile.business.differentiators ?? '',
    beliefs: profile.positioning?.beliefs ?? '',
    tensions: profile.positioning?.tensions ?? '',
    formality: profile.voice.formality,
    rhythm: profile.voice.rhythm,
    contextLevel: profile.voice.contextLevel,
    humor: profile.voice.humor ?? '',
    preferredTerms: listToLines(profile.preferredTerms),
    forbiddenTerms: listToLines(profile.forbiddenTerms),
    repertoireNotes: profile.repertoireNotes ?? '',
    exposureLimits: listToLines(profile.exposureLimits),
    soundsLikeExample: sounds?.example ?? '',
    soundsLikeWhy: sounds?.why ?? '',
    doesNotExample: doesNot?.example ?? '',
    doesNotWhy: doesNot?.why ?? '',
    evidenceKind: evidence?.kind ?? 'caption',
    evidenceText: evidence?.text ?? '',
    evidencePatterns: listToLines(evidence?.patternsObserved),
    instructionsForAgents: profile.instructionsForAgents ?? '',
  }
}

function provisionalBase(brandId: string, form: EditorState): BrandProfile {
  const now = new Date().toISOString()
  return {
    id: `bp_pending_${brandId}`,
    brandId,
    version: 1,
    status: 'provisional',
    synthesis: form.synthesis.trim() || 'Descreva a marca em uma síntese clara.',
    business: {
      offer: form.offer.trim() || 'Oferta principal a detalhar',
      audience: form.audience.trim() || 'Público prioritário a detalhar',
      stage: form.stage.trim() || 'validação',
    },
    voice: {
      formality: form.formality.trim() || 'próxima',
      rhythm: form.rhythm.trim() || 'frases médias',
      contextLevel: form.contextLevel.trim() || 'assume contexto geral do mercado',
      vocabulary: [],
      colloquialisms: [],
    },
    preferredTerms: [],
    forbiddenTerms: [],
    exposureLimits: [],
    evidenceSamples: [],
    soundsLike: [],
    doesNotSoundLike: [],
    createdAt: now,
    updatedAt: now,
  }
}

function buildExamples(example: string, why: string): BrandProfileExample[] {
  const ex = example.trim()
  const reason = why.trim()
  if (!ex || !reason) return []
  return [{ example: ex, why: reason }]
}

function buildEvidence(form: EditorState, existing: BrandProfileEvidenceSample[]): BrandProfileEvidenceSample[] {
  const text = form.evidenceText.trim()
  if (!text) return existing
  const next: BrandProfileEvidenceSample = {
    id: existing[0]?.id ?? `ev_${Date.now()}`,
    kind: form.evidenceKind,
    text,
    patternsObserved: linesToList(form.evidencePatterns),
    evidence: existing[0]?.evidence ?? 'fact',
  }
  if (existing.length === 0) return [next]
  return [next, ...existing.slice(1)]
}

function applyFormToProfile(base: BrandProfile, form: EditorState): BrandProfile {
  const beliefs = form.beliefs.trim()
  return {
    ...base,
    synthesis: form.synthesis.trim() || base.synthesis,
    business: {
      offer: form.offer.trim() || base.business.offer,
      audience: form.audience.trim() || base.business.audience,
      stage: form.stage.trim() || base.business.stage,
      differentiators: form.differentiators.trim() || undefined,
    },
    positioning: beliefs
      ? {
          beliefs,
          tensions: form.tensions.trim() || undefined,
        }
      : base.positioning,
    voice: {
      formality: form.formality.trim() || base.voice.formality,
      rhythm: form.rhythm.trim() || base.voice.rhythm,
      contextLevel: form.contextLevel.trim() || base.voice.contextLevel,
      vocabulary: base.voice.vocabulary,
      colloquialisms: base.voice.colloquialisms,
      humor: form.humor.trim() || undefined,
      emojiPolicy: base.voice.emojiPolicy,
    },
    preferredTerms: linesToList(form.preferredTerms),
    forbiddenTerms: linesToList(form.forbiddenTerms),
    repertoireNotes: form.repertoireNotes.trim() || undefined,
    exposureLimits: linesToList(form.exposureLimits),
    soundsLike: buildExamples(form.soundsLikeExample, form.soundsLikeWhy).length
      ? buildExamples(form.soundsLikeExample, form.soundsLikeWhy)
      : base.soundsLike,
    doesNotSoundLike: buildExamples(form.doesNotExample, form.doesNotWhy).length
      ? buildExamples(form.doesNotExample, form.doesNotWhy)
      : base.doesNotSoundLike,
    evidenceSamples: buildEvidence(form, base.evidenceSamples),
    instructionsForAgents: form.instructionsForAgents.trim() || undefined,
    status: 'provisional',
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Perfil de marca (Wave 1) — editor em blocos: negócio → posicionamento → voz → evidências.
 */
export function BrandProfilePanel({ brandId, client, initial = null }: Props) {
  const [profile, setProfile] = useState<BrandProfile | null>(initial)
  const [form, setForm] = useState<EditorState>(() =>
    initial ? editorFromProfile(initial) : emptyEditor(),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [versions, setVersions] = useState<Array<{
    version: number
    status: BrandProfile['status']
    archivedAt: string
    current: boolean
  }>>([])
  const [diffLines, setDiffLines] = useState<Array<{ path: string; before: string | null; after: string | null }>>([])
  const [historyBusy, setHistoryBusy] = useState(false)
  const copy = identityCopy.brandProfile
  const isMock = client.mode === 'memory'

  function patchForm(patch: Partial<EditorState>) {
    setForm((current) => ({ ...current, ...patch }))
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      try {
        const next = await client.getBrandProfile(brandId)
        if (cancelled) return
        setProfile(next)
        setForm(next ? editorFromProfile(next) : emptyEditor())
        if (!next) setMessage(isMock ? copy.emptyMock : copy.empty)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar perfil.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client, copy.empty, copy.emptyMock, isMock])

  async function load() {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const next = await client.getBrandProfile(brandId)
      setProfile(next)
      setForm(next ? editorFromProfile(next) : emptyEditor())
      if (!next) setMessage(isMock ? copy.emptyMock : copy.empty)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar perfil.')
    } finally {
      setBusy(false)
    }
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const base = profile ?? (isMock ? fixtureBrandProfile(brandId) : provisionalBase(brandId, form))
      const saved = await client.saveBrandProfile(applyFormToProfile({ ...base, brandId }, form))
      setProfile(saved)
      setForm(editorFromProfile(saved))
      setMessage(`Perfil salvo (v${saved.version}) — ${saved.status === 'validated' ? 'validado' : 'rascunho'}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar perfil.')
    } finally {
      setBusy(false)
    }
  }

  async function onValidate() {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      if (!profile) {
        setError('Salve o perfil antes de validar.')
        return
      }
      const saved = await client.validateBrandProfile(brandId)
      setProfile(saved)
      setForm(editorFromProfile(saved))
      setMessage(`Perfil validado (v${saved.version}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validação rejeitada — complete evidências e exemplos de voz.')
    } finally {
      setBusy(false)
    }
  }

  async function loadHistory() {
    if (isMock) {
      setMessage('Histórico de versões disponível na API HTTP (não no workbench mock).')
      return
    }
    setHistoryBusy(true)
    setError(null)
    try {
      const next = await marketingApi.listBrandProfileVersions(brandId)
      setVersions(next)
      if (next.length === 0) setMessage(copy.historyEmpty)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setHistoryBusy(false)
    }
  }

  async function showDiff(fromVersion: number) {
    if (!profile || isMock) return
    setHistoryBusy(true)
    setError(null)
    try {
      const diff = await marketingApi.brandProfileDiff(brandId, fromVersion, profile.version)
      setDiffLines(diff.changes)
      if (diff.changes.length === 0) setMessage(copy.historyNoChanges)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setHistoryBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="identity-brand-profile-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{isMock ? 'Workbench · Wave 1' : 'Identity · Wave 1'}</p>
          <h2 id="identity-brand-profile-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      {profile ? (
        <p className="mk-muted">
          {profile.status === 'validated' ? copy.statusValidated : copy.statusProvisional}
          {profile.version ? ` · v${profile.version}` : null}
        </p>
      ) : (
        <p className="mk-muted">{isMock ? copy.emptyMock : copy.empty}</p>
      )}

      <form className="mk-stack" onSubmit={(event) => void onSave(event)}>
        <fieldset className="mk-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mk-eyebrow">{copy.blockSynthesis}</legend>
          <label className="mk-field">
            <span className="mk-field__label">Síntese</span>
            <textarea
              className="mk-input"
              rows={3}
              value={form.synthesis}
              onChange={(e) => patchForm({ synthesis: e.target.value })}
              placeholder="Como a marca fala e o que entrega…"
            />
          </label>
        </fieldset>

        <fieldset className="mk-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mk-eyebrow">{copy.blockBusiness}</legend>
          <div className="mk-form-grid mk-form-grid--2">
            <label className="mk-field">
              <span className="mk-field__label">Oferta</span>
              <input className="mk-input" value={form.offer} onChange={(e) => patchForm({ offer: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Público</span>
              <input className="mk-input" value={form.audience} onChange={(e) => patchForm({ audience: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Estágio</span>
              <input className="mk-input" value={form.stage} onChange={(e) => patchForm({ stage: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Diferenciais</span>
              <input className="mk-input" value={form.differentiators} onChange={(e) => patchForm({ differentiators: e.target.value })} />
            </label>
          </div>
        </fieldset>

        <fieldset className="mk-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mk-eyebrow">{copy.blockPositioning}</legend>
          <label className="mk-field">
            <span className="mk-field__label">Crenças</span>
            <textarea className="mk-input" rows={2} value={form.beliefs} onChange={(e) => patchForm({ beliefs: e.target.value })} />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Tensões</span>
            <textarea className="mk-input" rows={2} value={form.tensions} onChange={(e) => patchForm({ tensions: e.target.value })} />
          </label>
        </fieldset>

        <fieldset className="mk-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mk-eyebrow">{copy.blockVoice}</legend>
          <div className="mk-form-grid mk-form-grid--2">
            <label className="mk-field">
              <span className="mk-field__label">Formalidade</span>
              <input className="mk-input" value={form.formality} onChange={(e) => patchForm({ formality: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Ritmo</span>
              <input className="mk-input" value={form.rhythm} onChange={(e) => patchForm({ rhythm: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Nível de contexto</span>
              <input className="mk-input" value={form.contextLevel} onChange={(e) => patchForm({ contextLevel: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Humor</span>
              <input className="mk-input" value={form.humor} onChange={(e) => patchForm({ humor: e.target.value })} />
            </label>
          </div>
          <div className="mk-form-grid mk-form-grid--2">
            <label className="mk-field">
              <span className="mk-field__label">Termos preferidos (um por linha)</span>
              <textarea className="mk-input" rows={3} value={form.preferredTerms} onChange={(e) => patchForm({ preferredTerms: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Termos proibidos (um por linha)</span>
              <textarea className="mk-input" rows={3} value={form.forbiddenTerms} onChange={(e) => patchForm({ forbiddenTerms: e.target.value })} />
            </label>
          </div>
          <div className="mk-form-grid mk-form-grid--2">
            <label className="mk-field">
              <span className="mk-field__label">Soa como (exemplo)</span>
              <textarea className="mk-input" rows={2} value={form.soundsLikeExample} onChange={(e) => patchForm({ soundsLikeExample: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Por quê soa</span>
              <textarea className="mk-input" rows={2} value={form.soundsLikeWhy} onChange={(e) => patchForm({ soundsLikeWhy: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Não soa como (exemplo)</span>
              <textarea className="mk-input" rows={2} value={form.doesNotExample} onChange={(e) => patchForm({ doesNotExample: e.target.value })} />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Por quê não soa</span>
              <textarea className="mk-input" rows={2} value={form.doesNotWhy} onChange={(e) => patchForm({ doesNotWhy: e.target.value })} />
            </label>
          </div>
        </fieldset>

        <fieldset className="mk-stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="mk-eyebrow">{copy.blockEvidence}</legend>
          <div className="mk-form-grid mk-form-grid--2">
            <label className="mk-field">
              <span className="mk-field__label">Tipo de evidência</span>
              <select
                className="mk-input"
                value={form.evidenceKind}
                onChange={(e) => patchForm({ evidenceKind: e.target.value as BrandProfileEvidenceKind })}
              >
                {EVIDENCE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>{kind}</option>
                ))}
              </select>
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Padrões observados</span>
              <input className="mk-input" value={form.evidencePatterns} onChange={(e) => patchForm({ evidencePatterns: e.target.value })} />
            </label>
          </div>
          <label className="mk-field">
            <span className="mk-field__label">Amostra autoral</span>
            <textarea
              className="mk-input"
              rows={3}
              value={form.evidenceText}
              onChange={(e) => patchForm({ evidenceText: e.target.value })}
              placeholder="Legenda, bio, atendimento…"
            />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Repertório</span>
            <textarea className="mk-input" rows={2} value={form.repertoireNotes} onChange={(e) => patchForm({ repertoireNotes: e.target.value })} />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Limites de exposição (um por linha)</span>
            <textarea className="mk-input" rows={2} value={form.exposureLimits} onChange={(e) => patchForm({ exposureLimits: e.target.value })} />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Instruções para agentes</span>
            <textarea className="mk-input" rows={2} value={form.instructionsForAgents} onChange={(e) => patchForm({ instructionsForAgents: e.target.value })} />
          </label>
        </fieldset>

        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.loadCta}
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {isMock ? copy.saveCtaMock : copy.saveCta}
          </button>
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void onValidate()} disabled={busy || !profile}>
            {copy.validateCta}
          </button>
          {!isMock ? (
            <button type="button" className="mk-button mk-button--quiet" onClick={() => void loadHistory()} disabled={busy || historyBusy}>
              {copy.historyLoad}
            </button>
          ) : null}
        </div>
      </form>

      {!isMock && versions.length > 0 ? (
        <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
          <p className="mk-eyebrow">{copy.historyTitle}</p>
          <ul className="mk-stack" style={{ listStyle: 'none', padding: 0 }}>
            {versions.map((item) => (
              <li key={item.version} className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
                <span>
                  v{item.version} · {item.status}
                  {item.current ? ` · ${copy.historyCurrent}` : null}
                  <small className="mk-muted"> · {new Date(item.archivedAt).toLocaleString('pt-BR')}</small>
                </span>
                {!item.current && profile ? (
                  <button
                    type="button"
                    className="mk-button mk-button--quiet"
                    disabled={historyBusy}
                    onClick={() => void showDiff(item.version)}
                  >
                    {copy.historyDiff}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {diffLines.length > 0 ? (
            <ul className="mk-stack" style={{ listStyle: 'none', padding: 0 }}>
              {diffLines.map((change) => (
                <li key={change.path} className="mk-muted">
                  <strong>{change.path}</strong>
                  {': '}
                  <span>{change.before ?? '∅'}</span>
                  {' → '}
                  <span>{change.after ?? '∅'}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </section>
  )
}
