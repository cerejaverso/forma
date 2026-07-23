import type { PersonaMap } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { contentStudioCopy } from './copy'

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

      <form className="mk-stack" onSubmit={(event) => void onCreate(event)}>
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
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.reloadCta}
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {copy.createCta}
          </button>
        </div>
      </form>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {personas.length === 0 ? (
        <p className="mk-muted">{copy.empty}</p>
      ) : (
        <ul className="mk-stack" style={{ listStyle: 'none', padding: 0, marginTop: '1.5rem' }}>
          {personas.map((persona) => (
            <li key={persona.id} className="mk-panel" style={{ padding: '1rem' }}>
              <strong>{persona.name}</strong>
              <p className="mk-muted">{persona.summary}</p>
              {persona.centralMessage ? <p>{persona.centralMessage}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
