import { useEffect, useMemo, useState } from 'react'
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
import type { Brand, BrandResearchSnapshot } from '../types'
import { Link } from '../routes'
import { Button, Field, Input, Select, Textarea } from '../ui'
import {
  mergeProposalIntoProfile,
  proposeProfileFromSources,
  sourceLabel,
  type ProfileFieldSource,
  type ProfileProposal,
} from './proposeProfileFromSources'

type Props = {
  brandId: string
  client: IdentityMarketingClient
  initial?: BrandProfile | null
}

type CalibrationState = {
  soundsLikeExample: string
  soundsLikeWhy: string
  doesNotExample: string
  doesNotWhy: string
  evidenceKind: BrandProfileEvidenceKind
  evidenceText: string
  evidencePatterns: string
  evidenceKind2: BrandProfileEvidenceKind
  evidenceText2: string
}

const EVIDENCE_KIND_LABELS: Record<BrandProfileEvidenceKind, string> = {
  caption: 'Legenda',
  bio: 'Bio',
  support_message: 'Atendimento',
  transcript: 'Transcrição',
  other: 'Outro',
}

function emptyCalibration(): CalibrationState {
  return {
    soundsLikeExample: '',
    soundsLikeWhy: '',
    doesNotExample: '',
    doesNotWhy: '',
    evidenceKind: 'caption',
    evidenceText: '',
    evidencePatterns: '',
    evidenceKind2: 'bio',
    evidenceText2: '',
  }
}

function calibrationFromProfile(profile: BrandProfile): CalibrationState {
  const sounds = profile.soundsLike[0]
  const doesNot = profile.doesNotSoundLike[0]
  const evidence = profile.evidenceSamples[0]
  const evidence2 = profile.evidenceSamples[1]
  return {
    soundsLikeExample: sounds?.example ?? '',
    soundsLikeWhy: sounds?.why ?? '',
    doesNotExample: doesNot?.example ?? '',
    doesNotWhy: doesNot?.why ?? '',
    evidenceKind: evidence?.kind ?? 'caption',
    evidenceText: evidence?.text ?? '',
    evidencePatterns: (evidence?.patternsObserved ?? []).join('\n'),
    evidenceKind2: evidence2?.kind ?? 'bio',
    evidenceText2: evidence2?.text ?? '',
  }
}

function buildExamples(example: string, why: string): BrandProfileExample[] {
  const ex = example.trim()
  const reason = why.trim()
  if (!ex || !reason) return []
  return [{ example: ex, why: reason }]
}

function buildEvidence(form: CalibrationState, existing: BrandProfileEvidenceSample[]): BrandProfileEvidenceSample[] {
  const samples: BrandProfileEvidenceSample[] = []
  const text1 = form.evidenceText.trim()
  if (text1) {
    samples.push({
      id: existing[0]?.id ?? `ev_${Date.now()}`,
      kind: form.evidenceKind,
      text: text1,
      patternsObserved: form.evidencePatterns
        .split(/\r?\n|,/)
        .map((item) => item.trim())
        .filter(Boolean),
      evidence: existing[0]?.evidence ?? 'fact',
    })
  }
  const text2 = form.evidenceText2.trim()
  if (text2) {
    samples.push({
      id: existing[1]?.id ?? `ev2_${Date.now()}`,
      kind: form.evidenceKind2,
      text: text2,
      patternsObserved: [],
      evidence: existing[1]?.evidence ?? 'fact',
    })
  }
  return samples.length ? samples : existing
}

function provisionalFromProposal(brandId: string, proposal: ProfileProposal): BrandProfile {
  const now = new Date().toISOString()
  return {
    id: `bp_pending_${brandId}`,
    brandId,
    version: 1,
    status: 'provisional',
    synthesis: proposal.synthesis,
    business: {
      offer: proposal.offer,
      audience: proposal.audience,
      stage: proposal.stage,
      differentiators: proposal.differentiators,
      constraints: proposal.exposureLimits[0],
    },
    positioning: proposal.beliefs
      ? { beliefs: proposal.beliefs, tensions: proposal.tensions }
      : undefined,
    voice: {
      formality: proposal.formality,
      rhythm: proposal.rhythm,
      contextLevel: proposal.contextLevel,
      vocabulary: [],
      colloquialisms: [],
      humor: proposal.humor,
    },
    preferredTerms: proposal.preferredTerms,
    forbiddenTerms: proposal.forbiddenTerms,
    repertoireNotes: proposal.repertoireNotes,
    exposureLimits: proposal.exposureLimits,
    evidenceSamples: [],
    soundsLike: [],
    doesNotSoundLike: [],
    createdAt: now,
    updatedAt: now,
  }
}

function ReviewRow({
  label,
  value,
  source,
}: {
  label: string
  value: string
  source?: ProfileFieldSource
}) {
  if (!value.trim()) return null
  return (
    <div className="mk-profile-review__row">
      <div className="mk-profile-review__meta">
        <strong>{label}</strong>
        {source ? <span className="mk-muted">{sourceLabel(source)}</span> : null}
      </div>
      <p>{value}</p>
    </div>
  )
}

/**
 * Perfil para agentes: conferência do que veio da pesquisa/marca + calibração humana.
 * Sem re-digitar oferta/público/voz — isso mora em Settings + pesquisa.
 */
export function BrandProfilePanel({ brandId, client, initial = null }: Props) {
  const [profile, setProfile] = useState<BrandProfile | null>(initial)
  const [brand, setBrand] = useState<Brand | null>(null)
  const [research, setResearch] = useState<BrandResearchSnapshot | null>(null)
  const [proposal, setProposal] = useState<ProfileProposal | null>(null)
  const [calibration, setCalibration] = useState<CalibrationState>(() =>
    initial ? calibrationFromProfile(initial) : emptyCalibration(),
  )
  const [showCalibration, setShowCalibration] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [consistencyNotes, setConsistencyNotes] = useState<string[]>([])
  const copy = identityCopy.brandProfile
  const isMock = client.mode === 'memory'

  const hasResearch = Boolean(research?.report && (research.status === 'ready' || research.reviewStatus === 'approved'))

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      try {
        const [nextProfile, nextBrand, nextResearch] = await Promise.all([
          client.getBrandProfile(brandId),
          isMock ? Promise.resolve(null) : marketingApi.brand(brandId),
          isMock ? Promise.resolve(null) : marketingApi.brandResearch(brandId).catch(() => null),
        ])
        if (cancelled) return
        setBrand(nextBrand)
        setResearch(nextResearch)
        const nextProposal = nextBrand ? proposeProfileFromSources(nextBrand, nextResearch) : null
        setProposal(nextProposal)
        setCalibration(nextProfile ? calibrationFromProfile(nextProfile) : emptyCalibration())

        if (nextProfile) {
          setProfile(nextProfile)
        } else if (nextProposal && !isMock) {
          const base = provisionalFromProposal(brandId, nextProposal)
          const saved = await client.saveBrandProfile(mergeProposalIntoProfile(base, nextProposal, {
            soundsLike: [],
            doesNotSoundLike: [],
            evidenceSamples: [],
          }))
          if (cancelled) return
          setProfile(saved)
          setMessage(copy.autoSaved)
        } else {
          setProfile(null)
          setMessage(isMock ? copy.emptyMock : copy.empty)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha ao carregar perfil.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId, client, copy.autoSaved, copy.empty, copy.emptyMock, isMock])

  const reviewRows = useMemo(() => {
    if (!proposal) return []
    return [
      { label: 'Síntese', value: proposal.synthesis, source: proposal.sources.synthesis },
      { label: 'Oferta', value: proposal.offer, source: proposal.sources.offer },
      { label: 'Público', value: proposal.audience, source: proposal.sources.audience },
      { label: 'Diferenciais', value: proposal.differentiators ?? '', source: proposal.sources.differentiators },
      { label: 'Crenças', value: proposal.beliefs ?? '', source: proposal.sources.beliefs },
      { label: 'Tensões', value: proposal.tensions ?? '', source: proposal.sources.tensions },
      { label: 'Voz', value: [proposal.formality, proposal.rhythm, proposal.contextLevel].filter(Boolean).join(' · '), source: proposal.sources.formality },
      { label: 'Termos preferidos', value: proposal.preferredTerms.join(', '), source: proposal.sources.preferredTerms },
      { label: 'Termos proibidos', value: proposal.forbiddenTerms.join(', '), source: proposal.sources.forbiddenTerms },
      { label: 'Limites', value: proposal.exposureLimits.join(' · '), source: proposal.sources.exposureLimits },
    ].filter((row) => row.value.trim())
  }, [proposal])

  function patchCalibration(patch: Partial<CalibrationState>) {
    setCalibration((current) => ({ ...current, ...patch }))
  }

  function refreshProposal() {
    if (!brand) {
      setError('Carregue a marca antes de aplicar a pesquisa.')
      return
    }
    const next = proposeProfileFromSources(brand, research)
    setProposal(next)
    setMessage(copy.appliedFromResearch)
    setError(null)
  }

  async function onSave() {
    if (!proposal) {
      setError(copy.needSources)
      return
    }
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const base = profile
        ?? (isMock ? fixtureBrandProfile(brandId) : provisionalFromProposal(brandId, proposal))
      const calibrationPayload = {
        soundsLike: buildExamples(calibration.soundsLikeExample, calibration.soundsLikeWhy),
        doesNotSoundLike: buildExamples(calibration.doesNotExample, calibration.doesNotWhy),
        evidenceSamples: buildEvidence(calibration, base.evidenceSamples),
      }
      const next = mergeProposalIntoProfile(
        { ...base, brandId },
        proposal,
        calibrationPayload,
      )
      const saved = await client.saveBrandProfile(next)
      setProfile(saved)
      setCalibration(calibrationFromProfile(saved))
      setMessage(`Salvo · v${saved.version}`)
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
      setCalibration(calibrationFromProfile(saved))
      setMessage(`Validado · v${saved.version}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validação rejeitada — complete evidências e exemplos de voz.')
    } finally {
      setBusy(false)
    }
  }

  async function onConsistencyCheck() {
    const texts = [
      calibration.soundsLikeExample,
      calibration.doesNotExample,
      calibration.evidenceText,
      calibration.evidenceText2,
      proposal?.synthesis,
      brand?.voice,
    ].map((value) => value?.trim()).filter((value): value is string => Boolean(value))

    if (texts.length === 0) {
      setError(copy.consistencyNeedText)
      return
    }

    setBusy(true)
    setMessage(null)
    setError(null)
    setConsistencyNotes([])
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'brand_consistency_check', {
        texts,
        labels: ['soa como', 'não soa', 'evidência 1', 'evidência 2', 'síntese', 'voz da marca'].slice(0, texts.length),
      })
      const out = result.output as {
        score: number
        summary: string
        violations: Array<{ severity: string; message: string; fix?: string }>
        strengths: string[]
      }
      setConsistencyNotes([
        out.summary,
        ...out.violations.map((item) => `[${item.severity}] ${item.message}${item.fix ? ` → ${item.fix}` : ''}`),
        ...out.strengths.map((item) => `+ ${item}`),
      ])
      setMessage(copy.consistencyDone(out.score))
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const statusLine = profile
    ? `${profile.status === 'validated' ? copy.statusValidated : copy.statusProvisional}${profile.version ? ` · v${profile.version}` : ''}`
    : null

  return (
    <section className="mk-identity-block" aria-labelledby="identity-brand-profile-title">
      <header className="mk-identity-block__header">
        <div>
          <h3 id="identity-brand-profile-title">{copy.title}</h3>
          <p className="mk-muted">{statusLine ?? copy.lede}</p>
        </div>
        <div className="mk-page-actions">
          {!isMock ? (
            <Link href={`/app/brands/${brandId}/research`} className="mk-button mk-button--quiet">
              {hasResearch ? copy.openResearch : copy.startResearch}
            </Link>
          ) : null}
          <Button type="button" variant="secondary" onClick={refreshProposal} disabled={busy || !brand}>
            {copy.applyResearchCta}
          </Button>
        </div>
      </header>

      {!hasResearch && !isMock ? (
        <p className="mk-muted" role="status">
          {copy.researchHint}{' '}
          <Link href={`/app/brands/${brandId}/research`}>{copy.startResearch}</Link>
        </p>
      ) : null}

      <div className="mk-wizard-fields">
        <div className="mk-profile-review">
          <h4>{copy.reviewTitle}</h4>
          {reviewRows.length === 0 ? (
            <p className="mk-muted">{copy.reviewEmpty}</p>
          ) : (
            reviewRows.map((row) => (
              <ReviewRow key={row.label} label={row.label} value={row.value} source={row.source} />
            ))
          )}
          <p className="mk-muted">{copy.reviewHint}</p>
        </div>

        <details
          className="mk-advanced-fields mk-brand-disclosure"
          open={showCalibration}
          onToggle={(event) => setShowCalibration((event.target as HTMLDetailsElement).open)}
        >
          <summary>
            <span>
              <strong>{copy.calibrateTitle}</strong>
              <small>{copy.calibrateHint}</small>
            </span>
          </summary>
          <div className="mk-brand-disclosure__content mk-wizard-fields">
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Soa como a marca">
                <Textarea
                  rows={3}
                  value={calibration.soundsLikeExample}
                  onChange={(e) => patchCalibration({ soundsLikeExample: e.target.value })}
                  placeholder="Exemplo de frase autoral"
                />
              </Field>
              <Field label="Por quê soa">
                <Textarea
                  rows={3}
                  value={calibration.soundsLikeWhy}
                  onChange={(e) => patchCalibration({ soundsLikeWhy: e.target.value })}
                />
              </Field>
              <Field label="Não soa como">
                <Textarea
                  rows={3}
                  value={calibration.doesNotExample}
                  onChange={(e) => patchCalibration({ doesNotExample: e.target.value })}
                />
              </Field>
              <Field label="Por quê não soa">
                <Textarea
                  rows={3}
                  value={calibration.doesNotWhy}
                  onChange={(e) => patchCalibration({ doesNotWhy: e.target.value })}
                />
              </Field>
            </div>
            <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
              <Field label="Evidência 1 — tipo">
                <Select
                  value={calibration.evidenceKind}
                  onChange={(e) => patchCalibration({ evidenceKind: e.target.value as BrandProfileEvidenceKind })}
                >
                  {(Object.keys(EVIDENCE_KIND_LABELS) as BrandProfileEvidenceKind[]).map((kind) => (
                    <option key={kind} value={kind}>{EVIDENCE_KIND_LABELS[kind]}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Padrões observados">
                <Input
                  value={calibration.evidencePatterns}
                  onChange={(e) => patchCalibration({ evidencePatterns: e.target.value })}
                  placeholder="frases curtas, tom direto"
                />
              </Field>
            </div>
            <Field label="Evidência 1 — amostra">
              <Textarea
                rows={3}
                value={calibration.evidenceText}
                onChange={(e) => patchCalibration({ evidenceText: e.target.value })}
                placeholder="Legenda, bio ou atendimento real"
              />
            </Field>
            <Field label="Evidência 2 — tipo">
              <Select
                value={calibration.evidenceKind2}
                onChange={(e) => patchCalibration({ evidenceKind2: e.target.value as BrandProfileEvidenceKind })}
              >
                {(Object.keys(EVIDENCE_KIND_LABELS) as BrandProfileEvidenceKind[]).map((kind) => (
                  <option key={kind} value={kind}>{EVIDENCE_KIND_LABELS[kind]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Evidência 2 — amostra">
              <Textarea
                rows={3}
                value={calibration.evidenceText2}
                onChange={(e) => patchCalibration({ evidenceText2: e.target.value })}
                placeholder="Segunda evidência (obrigatória para validar)"
              />
            </Field>
          </div>
        </details>

        <div className="mk-page-actions">
          <Button type="button" onClick={() => void onSave()} disabled={busy || !proposal}>
            {isMock ? copy.saveCtaMock : copy.saveCta}
          </Button>
          {!isMock ? (
            <Button type="button" variant="secondary" onClick={() => void onConsistencyCheck()} disabled={busy}>
              {busy ? copy.consistencyBusy : copy.consistencyCta}
            </Button>
          ) : null}
          {showCalibration ? (
            <Button type="button" variant="secondary" onClick={() => void onValidate()} disabled={busy || !profile}>
              {copy.validateCta}
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
      {message ? <p role="status" className="mk-muted">{message}</p> : null}
      {consistencyNotes.length > 0 ? (
        <ul className="mk-stack--list">
          {consistencyNotes.map((note) => (
            <li key={note} className="mk-muted">{note}</li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
