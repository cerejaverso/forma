import type { BrandAestheticGuide, GridPreview } from '@forma/contracts'
import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, Textarea, type Notify } from '../ui'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

export function GridAestheticPanel({ brandId, notify }: Props) {
  const [grid, setGrid] = useState<GridPreview | null>(null)
  const [guide, setGuide] = useState<BrandAestheticGuide | null>(null)
  const [photographyStyle, setPhotographyStyle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const copy = contentStudioCopy.aesthetic

  async function refresh() {
    const [gridSnap, aesthetic] = await Promise.all([
      marketingApi.getGridPreview(brandId),
      marketingApi.getAestheticGuide(brandId),
    ])
    setGrid(gridSnap)
    setGuide(aesthetic)
    if (aesthetic?.photographyStyle) setPhotographyStyle(aesthetic.photographyStyle)
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function saveGuide() {
    setBusy(true)
    setError('')
    try {
      const saved = await marketingApi.upsertAestheticGuide(brandId, {
        photographyStyle: photographyStyle.trim()
          || 'Luz natural, texturas reais, paleta da marca',
        gridDo: guide?.gridDo?.length ? guide.gridDo : ['Contraste legível', 'Alternar textura/respiração'],
        gridDont: guide?.gridDont?.length ? guide.gridDont : ['Colagem genérica', 'Texto demais no feed'],
        moodKeywords: guide?.moodKeywords?.length ? guide.moodKeywords : ['claro', 'humano', 'preciso'],
      })
      setGuide(saved)
      notify?.(copy.saved, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="grid-aesthetic-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="grid-aesthetic-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}

        {grid?.items?.length ? (
          <div
            className="mk-form-grid mk-form-grid--3"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}
          >
            {grid.items.map((item, index) => (
              <div key={`${item.slotId || item.pieceId || index}`} className="mk-muted">
                <small>{item.mixPillar} · {item.format}</small>
                <div><strong>{item.title}</strong></div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mk-muted">{copy.gridEmpty}</p>
        )}

        <label className="mk-field">
          <span className="mk-field__label">{copy.styleLabel}</span>
          <Textarea
            rows={3}
            value={photographyStyle}
            onChange={(e) => setPhotographyStyle(e.target.value)}
            placeholder={copy.stylePlaceholder}
          />
        </label>
        <div className="mk-page-actions">
          <Button type="button" disabled={busy} onClick={() => void saveGuide()}>
            {copy.saveCta}
          </Button>
        </div>
      </div>
    </section>
  )
}
