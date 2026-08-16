import type { BastidorCategory, BastidorItem, BastidorStatus } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { bastidorCategoryLabel, bastidorStatusLabel, contentStudioCopy } from './copy'

const categories: BastidorCategory[] = ['work', 'personal', 'learning', 'inspiration', 'win']

type Props = {
  brandId: string
}

function nextStatus(status: BastidorStatus): BastidorStatus | null {
  if (status === 'raw') return 'usable'
  if (status === 'usable') return 'used'
  return null
}

export function BastidoresPanel({ brandId }: Props) {
  const [items, setItems] = useState<BastidorItem[]>([])
  const [category, setCategory] = useState<BastidorCategory>('work')
  const [scene, setScene] = useState('')
  const [whyItMatters, setWhyItMatters] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = contentStudioCopy.bastidores

  async function load() {
    setBusy(true)
    setError(null)
    try {
      setItems(await marketingApi.listBastidores(brandId))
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
        const next = await marketingApi.listBastidores(brandId)
        if (!cancelled) setItems(next)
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
    if (!scene.trim()) {
      setError('Descreva a cena do bastidor.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const detailsToCapture = details
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
      const created = await marketingApi.createBastidor(brandId, {
        category,
        scene: scene.trim(),
        whyItMatters: whyItMatters.trim() || undefined,
        detailsToCapture,
      })
      setItems((current) => [created, ...current])
      setScene('')
      setWhyItMatters('')
      setDetails('')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function advance(item: BastidorItem) {
    const status = nextStatus(item.status)
    if (!status) return
    setBusy(true)
    setError(null)
    try {
      const updated = await marketingApi.updateBastidorStatus(brandId, item.id, status)
      setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)))
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="content-studio-bastidores-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="content-studio-bastidores-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        <form className="mk-wizard-fields" onSubmit={(event) => void onCreate(event)}>
          <label className="mk-field">
            <span className="mk-field__label">Categoria</span>
            <select
              className="mk-input"
              value={category}
              onChange={(event) => setCategory(event.target.value as BastidorCategory)}
            >
              {categories.map((value) => (
                <option key={value} value={value}>{bastidorCategoryLabel[value] ?? value}</option>
              ))}
            </select>
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Cena</span>
            <textarea
              className="mk-input"
              rows={3}
              value={scene}
              onChange={(event) => setScene(event.target.value)}
              placeholder="O que aconteceu — concreto, observável, sem polimento."
              required
            />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Por que importa (opcional)</span>
            <input
              className="mk-input"
              value={whyItMatters}
              onChange={(event) => setWhyItMatters(event.target.value)}
              placeholder="O que o público reconhece nessa cena"
            />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Detalhes a capturar (opcional)</span>
            <input
              className="mk-input"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              placeholder="Separe por vírgulas: lote, craquelado, luz da manhã"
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

        {items.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list">
            {items.map((item) => {
              const next = nextStatus(item.status)
              return (
                <li key={item.id}>
                  <div className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
                    <span className="mk-status">
                      {bastidorCategoryLabel[item.category] ?? item.category}
                      {' · '}
                      {bastidorStatusLabel[item.status] ?? item.status}
                      {typeof item.score === 'number' ? ` · score ${item.score}` : null}
                    </span>
                    {next ? (
                      <button
                        type="button"
                        className="mk-button mk-button--secondary"
                        disabled={busy}
                        onClick={() => void advance(item)}
                      >
                        {next === 'usable' ? copy.markUsable : copy.markUsed}
                      </button>
                    ) : null}
                  </div>
                  <p>{item.scene}</p>
                  {item.whyItMatters ? <p className="mk-muted">{item.whyItMatters}</p> : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
