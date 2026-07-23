import {
  IG_AUDIT_DIMENSIONS,
  type IgAudit,
  type IgAuditDimension,
  type IgAuditScoreItem,
} from '@forma/contracts'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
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
 * Painel leve de auditoria IG manual — listar/criar draft, editar scores, completar.
 */
export function IgAuditPanel({ brandId }: Props) {
  const [audits, setAudits] = useState<IgAudit[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [handle, setHandle] = useState('')
  const [notes, setNotes] = useState('')
  const [scores, setScores] = useState<ScoreDraft>(emptyScores)
  const [newHandle, setNewHandle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = igAuditCopy

  const selected = useMemo(
    () => audits.find((audit) => audit.id === selectedId) ?? null,
    [audits, selectedId],
  )
  const isCompleted = selected?.status === 'completed'

  async function load() {
    setBusy(true)
    setError(null)
    try {
      const next = await marketingApi.listIgAudits(brandId)
      setAudits(next)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setBusy(true)
      setError(null)
      try {
        const next = await marketingApi.listIgAudits(brandId)
        if (!cancelled) setAudits(next)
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

  function selectAudit(audit: IgAudit) {
    setSelectedId(audit.id)
    setHandle(audit.handle ?? '')
    setNotes(audit.notes ?? '')
    setScores(scoresFromAudit(audit))
    setError(null)
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const created = await marketingApi.createIgAudit(brandId, {
        handle: newHandle.trim() || undefined,
        scores: [],
        status: 'draft',
      })
      setAudits((current) => [created, ...current])
      setNewHandle('')
      selectAudit(created)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onSeedFromGraph() {
    setBusy(true)
    setError(null)
    try {
      const created = await marketingApi.seedIgAuditFromGraph(brandId)
      setAudits((current) => [created, ...current])
      selectAudit(created)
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

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="ig-audit-title" data-ig-audit={brandId}>
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="ig-audit-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <form className="mk-stack" onSubmit={(event) => void onCreate(event)}>
        <label className="mk-field">
          <span className="mk-field__label">{copy.handleLabel}</span>
          <input
            className="mk-input"
            value={newHandle}
            onChange={(event) => setNewHandle(event.target.value)}
            placeholder={copy.handlePlaceholder}
          />
        </label>
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.reloadCta}
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {copy.createCta}
          </button>
          <button
            type="button"
            className="mk-button mk-button--secondary"
            disabled={busy}
            onClick={() => void onSeedFromGraph()}
          >
            {copy.seedGraphCta}
          </button>
        </div>
        <p className="mk-muted">{copy.seedGraphHint}</p>
      </form>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
        <p className="mk-eyebrow">{copy.listTitle}</p>
        {audits.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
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
        <div className="mk-stack" style={{ marginTop: '1.5rem' }}>
          <p className="mk-eyebrow">{copy.editorTitle}</p>
          {isCompleted ? <p className="mk-muted">{copy.completedLocked}</p> : null}

          <label className="mk-field">
            <span className="mk-field__label">{copy.handleLabel}</span>
            <input
              className="mk-input"
              value={handle}
              onChange={(event) => setHandle(event.target.value)}
              placeholder={copy.handlePlaceholder}
              disabled={isCompleted || busy}
            />
          </label>

          {IG_AUDIT_DIMENSIONS.map((dimension) => (
            <div key={dimension} className="mk-form-grid mk-form-grid--2" style={{ alignItems: 'end' }}>
              <label className="mk-field">
                <span className="mk-field__label">{igAuditDimensionLabel[dimension]} (0–10)</span>
                <input
                  className="mk-input"
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  value={scores[dimension].score}
                  onChange={(event) => {
                    const value = event.target.value
                    setScores((current) => ({
                      ...current,
                      [dimension]: { ...current[dimension], score: value },
                    }))
                  }}
                  disabled={isCompleted || busy}
                />
              </label>
              <label className="mk-field">
                <span className="mk-field__label">Nota</span>
                <input
                  className="mk-input"
                  value={scores[dimension].note}
                  onChange={(event) => {
                    const value = event.target.value
                    setScores((current) => ({
                      ...current,
                      [dimension]: { ...current[dimension], note: value },
                    }))
                  }}
                  disabled={isCompleted || busy}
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
              onChange={(event) => setNotes(event.target.value)}
              placeholder={copy.notesPlaceholder}
              disabled={isCompleted || busy}
            />
          </label>

          {!isCompleted ? (
            <div className="mk-page-actions">
              <button
                type="button"
                className="mk-button mk-button--secondary"
                disabled={busy}
                onClick={() => void saveScores(false)}
              >
                {copy.saveCta}
              </button>
              <button
                type="button"
                className="mk-button mk-button--primary"
                disabled={busy}
                onClick={() => void saveScores(true)}
              >
                {copy.completeCta}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mk-muted" style={{ marginTop: '1.5rem' }}>{copy.selectHint}</p>
      )}
    </section>
  )
}
