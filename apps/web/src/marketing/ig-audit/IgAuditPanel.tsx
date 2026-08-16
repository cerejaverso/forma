import {
  IG_AUDIT_DIMENSIONS,
  type ContentMixSnapshot,
  type GridPreview,
  type IgAudit,
  type IgAuditDimension,
  type IgAuditScoreItem,
  type MetaConnection,
} from '@forma/contracts'
import { useEffect, useMemo, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Link } from '../routes'
import { igAuditCopy, igAuditDimensionLabel, igAuditStatusLabel } from './copy'

type Props = {
  brandId: string
}

type ScoreDraft = Record<IgAuditDimension, { score: string; note: string }>

function emptyScores(): ScoreDraft {
  return Object.fromEntries(
    IG_AUDIT_DIMENSIONS.map((dimension) => [dimension, { score: '', note: '' }]),
  ) as ScoreDraft
}

function scoresFromAudit(audit: IgAudit): ScoreDraft {
  const next = emptyScores()
  for (const item of audit.scores) {
    next[item.dimension] = {
      score: String(item.score),
      note: item.note ?? '',
    }
  }
  return next
}

function buildScoreItems(draft: ScoreDraft): IgAuditScoreItem[] {
  const items: IgAuditScoreItem[] = []
  for (const dimension of IG_AUDIT_DIMENSIONS) {
    const raw = draft[dimension].score.trim()
    if (!raw) continue
    const score = Number(raw)
    if (!Number.isFinite(score)) continue
    items.push({
      dimension,
      score: Math.min(10, Math.max(0, score)),
      note: draft[dimension].note.trim() || undefined,
    })
  }
  return items
}

/**
 * Auditoria IG: só com Meta conectada. Geração sob demanda (não dispara sozinha).
 */
export function IgAuditPanel({ brandId }: Props) {
  const [connection, setConnection] = useState<MetaConnection | null>(null)
  const [audits, setAudits] = useState<IgAudit[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [handle, setHandle] = useState('')
  const [notes, setNotes] = useState('')
  const [scores, setScores] = useState<ScoreDraft>(emptyScores)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [mix, setMix] = useState<ContentMixSnapshot | null>(null)
  const [grid, setGrid] = useState<GridPreview | null>(null)
  const [cadenceNote, setCadenceNote] = useState<string | null>(null)
  const copy = igAuditCopy

  const selected = useMemo(
    () => audits.find((audit) => audit.id === selectedId) ?? null,
    [audits, selectedId],
  )
  const isCompleted = selected?.status === 'completed'
  const metaReady = connection?.status === 'connected'

  function selectAudit(audit: IgAudit) {
    setSelectedId(audit.id)
    setHandle(audit.handle ?? '')
    setNotes(audit.notes ?? '')
    setScores(scoresFromAudit(audit))
    setError(null)
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      setNotice(null)
      try {
        const [conn, nextAudits] = await Promise.all([
          marketingApi.metaConnection(brandId),
          marketingApi.listIgAudits(brandId),
        ])
        if (cancelled) return
        setConnection(conn)
        setAudits(nextAudits)
        if (nextAudits[0]) selectAudit(nextAudits[0])
      } catch (err) {
        if (!cancelled) setError(toMessage(err))
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId])

  async function onGenerateFromAccount() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const enriched = await marketingApi.enrichBrandFromMeta(brandId)
      const created = enriched.audit
      if (created) {
        setAudits((current) => [created, ...current.filter((item) => item.id !== created.id)])
        selectAudit(created)
      } else {
        const listed = await marketingApi.listIgAudits(brandId)
        setAudits(listed)
        if (listed[0]) selectAudit(listed[0])
      }
      setNotice(enriched.llmUsed ? copy.generatedWithLlm : copy.generated)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function saveScores(complete: boolean) {
    if (!selected) return
    const items = buildScoreItems(scores)
    if (complete && items.length < IG_AUDIT_DIMENSIONS.length) {
      setError(copy.missingScores)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const updated = await marketingApi.updateIgAudit(brandId, selected.id, {
        handle: handle.trim() || undefined,
        notes: notes.trim() || undefined,
        scores: items,
        status: complete ? 'completed' : 'draft',
      })
      setAudits((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)))
      selectAudit(updated)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onProposeEditorialPlan() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const postsPerWeek = Math.max(
        3,
        10 - Math.round(Number(selected?.scores.find((s) => s.dimension === 'posting_cadence')?.score ?? 5)),
      )
      const result = await marketingApi.runMarketingSkill(brandId, 'ig_content_plan', {
        days: 14,
        postsPerWeek,
      })
      await marketingApi.applyIgContentPlan(brandId, result.output)
      const plan = result.output as { aestheticNotes?: string; slots?: unknown[] }
      const [mixSnap, gridSnap] = await Promise.all([
        marketingApi.getContentMix(brandId),
        marketingApi.getGridPreview(brandId),
      ])
      setMix(mixSnap)
      setGrid(gridSnap)
      setCadenceNote(
        `Cadência proposta: ~${postsPerWeek} posts/semana · ${plan.slots?.length ?? 0} slots · ${plan.aestheticNotes ?? ''}`.trim(),
      )
      setNotice(copy.planDone)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="ig-audit-title" data-ig-audit={brandId}>
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="ig-audit-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {!metaReady ? (
          <div className="mk-wizard-fields">
            <p className="mk-muted">{copy.needsMeta}</p>
            <Link href={`/app/brands/${brandId}/edit#conexoes`} className="mk-button mk-button--primary">
              {copy.connectMetaCta}
            </Link>
          </div>
        ) : (
          <div className="mk-page-actions">
            <button type="button" className="mk-button mk-button--primary" disabled={busy} onClick={() => void onGenerateFromAccount()}>
              {copy.generateCta}
            </button>
            <button
              type="button"
              className="mk-button mk-button--secondary"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void marketingApi.listIgAudits(brandId)
                  .then((next) => setAudits(next))
                  .catch((err) => setError(toMessage(err)))
                  .finally(() => setBusy(false))
              }}
            >
              {copy.reloadCta}
            </button>
          </div>
        )}

        {metaReady ? <p className="mk-muted">{copy.generateHint}</p> : null}
        {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
        {notice ? <p role="status" className="mk-muted">{notice}</p> : null}

        {metaReady ? (
          <>
            <div className="mk-wizard-fields">
              <p className="mk-eyebrow">{copy.listTitle}</p>
              {audits.length === 0 ? (
                <p className="mk-muted">{copy.empty}</p>
              ) : (
                <ul className="mk-stack--list">
                  {audits.map((audit) => (
                    <li key={audit.id}>
                      <button
                        type="button"
                        className="mk-button mk-button--quiet"
                        style={{
                          width: '100%',
                          justifyContent: 'space-between',
                          textAlign: 'left',
                          outline: audit.id === selectedId ? '2px solid currentColor' : undefined,
                        }}
                        onClick={() => selectAudit(audit)}
                      >
                        <span>
                          <strong>{audit.handle || 'Sem handle'}</strong>
                          <small className="mk-muted" style={{ display: 'block' }}>
                            {igAuditStatusLabel[audit.status]}
                            {audit.overallScore != null ? ` · ${copy.overallLabel} ${audit.overallScore}` : ''}
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selected ? (
              <div className="mk-wizard-fields">
                <p className="mk-eyebrow">{copy.editorTitle}</p>
                {isCompleted ? <p className="mk-muted">{copy.completedLocked}</p> : null}

                <label className="mk-field">
                  <span className="mk-field__label">{copy.handleLabel}</span>
                  <input
                    className="mk-input"
                    value={handle}
                    onChange={(event) => setHandle(event.target.value)}
                    disabled={isCompleted}
                    placeholder={copy.handlePlaceholder}
                  />
                </label>

                {IG_AUDIT_DIMENSIONS.map((dimension) => (
                  <div key={dimension} className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
                    <label className="mk-field">
                      <span className="mk-field__label">{igAuditDimensionLabel[dimension]} (0–10)</span>
                      <input
                        className="mk-input"
                        type="number"
                        min={0}
                        max={10}
                        step={1}
                        value={scores[dimension].score}
                        disabled={isCompleted}
                        onChange={(event) => setScores((current) => ({
                          ...current,
                          [dimension]: { ...current[dimension], score: event.target.value },
                        }))}
                      />
                    </label>
                    <label className="mk-field">
                      <span className="mk-field__label">Nota</span>
                      <input
                        className="mk-input"
                        value={scores[dimension].note}
                        disabled={isCompleted}
                        onChange={(event) => setScores((current) => ({
                          ...current,
                          [dimension]: { ...current[dimension], note: event.target.value },
                        }))}
                      />
                    </label>
                  </div>
                ))}

                <label className="mk-field">
                  <span className="mk-field__label">{copy.notesLabel}</span>
                  <textarea
                    className="mk-input"
                    rows={3}
                    value={notes}
                    disabled={isCompleted}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={copy.notesPlaceholder}
                  />
                </label>

                {!isCompleted ? (
                  <div className="mk-page-actions">
                    <button type="button" className="mk-button mk-button--secondary" disabled={busy} onClick={() => void saveScores(false)}>
                      {copy.saveCta}
                    </button>
                    <button type="button" className="mk-button mk-button--primary" disabled={busy} onClick={() => void saveScores(true)}>
                      {copy.completeCta}
                    </button>
                  </div>
                ) : (
                  <div className="mk-wizard-fields">
                    <p className="mk-muted">{copy.planHint}</p>
                    <div className="mk-page-actions">
                      <button
                        type="button"
                        className="mk-button mk-button--primary"
                        disabled={busy}
                        onClick={() => void onProposeEditorialPlan()}
                      >
                        {busy ? copy.planBusy : copy.planCta}
                      </button>
                      <Link href={`/app/brands/${brandId}/edit#conteudo`} className="mk-button mk-button--secondary">
                        Ver calendário em Conteúdo
                      </Link>
                    </div>
                    {cadenceNote ? <p className="mk-muted">{cadenceNote}</p> : null}
                    {mix ? (
                      <p>
                        Mix: marca {mix.actual.brand}% · edu {mix.actual.edu}% · comunidade {mix.actual.community}%
                      </p>
                    ) : null}
                    {mix?.gaps?.length ? (
                      <ul className="mk-stack--list">
                        {mix.gaps.map((gap) => (
                          <li key={gap.mixPillar}>{gap.suggestion}</li>
                        ))}
                      </ul>
                    ) : null}
                    {grid?.items?.length ? (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                          gap: '0.5rem',
                        }}
                      >
                        {grid.items.map((item, index) => (
                          <div key={`${item.slotId || item.pieceId || index}`} className="mk-muted">
                            <small>{item.mixPillar} · {item.format}</small>
                            <div><strong>{item.title}</strong></div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ) : audits.length > 0 ? (
              <p className="mk-muted">{copy.selectHint}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  )
}
