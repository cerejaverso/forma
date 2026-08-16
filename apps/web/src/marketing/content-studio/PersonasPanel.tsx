import type { PersonaMap } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { Link } from '../routes'
import { contentStudioCopy } from './copy'
import { seedPersonasFromResearch } from './seedPersonasFromResearch'

type Props = {
  brandId: string
}

export function PersonasPanel({ brandId }: Props) {
  const [personas, setPersonas] = useState<PersonaMap[]>([])
  const [name, setName] = useState('')
  const [summary, setSummary] = useState('')
  const [centralMessage, setCentralMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const copy = contentStudioCopy.personas

  async function load() {
    setBusy(true)
    setError(null)
    try {
      setPersonas(await marketingApi.listPersonas(brandId))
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
        const next = await marketingApi.listPersonas(brandId)
        if (!cancelled) setPersonas(next)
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

  async function onSuggestFromResearch() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (personas.length > 0) {
        setNotice(copy.suggestHasExisting)
        return
      }
      const research = await marketingApi.brandResearch(brandId)
      if (!research.report || (research.status !== 'ready' && research.reviewStatus !== 'approved')) {
        setError(copy.noResearch)
        return
      }
      const created = await seedPersonasFromResearch(brandId, research.report)
      setPersonas(created)
      setNotice(created.length ? copy.suggestDone(created.length) : copy.suggestEmpty)
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !summary.trim()) {
      setError('Informe nome e resumo da persona.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await marketingApi.createPersona(brandId, {
        name: name.trim(),
        summary: summary.trim(),
        centralMessage: centralMessage.trim() || undefined,
        context: [],
        problems: [],
        desires: [],
        objections: [],
        buyingBehavior: [],
        languageNotes: [],
      })
      setPersonas((current) => [created, ...current])
      setName('')
      setSummary('')
      setCentralMessage('')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="content-studio-personas-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="content-studio-personas-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--primary" onClick={() => void onSuggestFromResearch()} disabled={busy}>
            {busy ? copy.suggestBusy : copy.suggestCta}
          </button>
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.reloadCta}
          </button>
          <Link href={`/app/brands/${brandId}/research`} className="mk-button mk-button--quiet">
            Ver pesquisa
          </Link>
        </div>

        {error ? <p role="alert" className="mk-field__error">{error}</p> : null}
        {notice ? <p role="status" className="mk-muted">{notice}</p> : null}

        {personas.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list mk-persona-list">
            {personas.map((persona) => (
              <li key={persona.id}>
                <strong>{persona.name}</strong>
                <p>{persona.summary}</p>
                {persona.centralMessage ? <p className="mk-muted">{persona.centralMessage}</p> : null}
                {persona.problems.length ? (
                  <p className="mk-muted">Dores: {persona.problems.slice(0, 3).map((item) => item.text).join(' · ')}</p>
                ) : null}
                {persona.objections.length ? (
                  <p className="mk-muted">Objeções: {persona.objections.slice(0, 3).map((item) => item.text).join(' · ')}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <details className="mk-advanced-fields mk-brand-disclosure">
          <summary>
            <span>
              <strong>Adicionar persona manualmente</strong>
              <small>Só se a pesquisa não cobriu alguém importante</small>
            </span>
          </summary>
          <form className="mk-brand-disclosure__content mk-wizard-fields" onSubmit={(event) => void onCreate(event)}>
            <label className="mk-field">
              <span className="mk-field__label">Nome</span>
              <input
                className="mk-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Montadora de mesa"
                required
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Resumo</span>
              <textarea
                className="mk-input"
                rows={3}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder="Quem é, em que momento vive e o que busca."
                required
              />
            </label>
            <label className="mk-field">
              <span className="mk-field__label">Mensagem central (opcional)</span>
              <input
                className="mk-input"
                value={centralMessage}
                onChange={(event) => setCentralMessage(event.target.value)}
                placeholder="A ideia que mais ressoa com esta persona"
              />
            </label>
            <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
              {copy.createCta}
            </button>
          </form>
        </details>
      </div>
    </section>
  )
}
