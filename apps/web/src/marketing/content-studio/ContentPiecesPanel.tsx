import type { ContentFormat, ContentFunction, ContentPiece } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { contentFormatLabel, contentFunctionLabel, contentStudioCopy } from './copy'

const functions: ContentFunction[] = [
  'connection',
  'education',
  'provocation',
  'authority',
  'promotion',
  'teaser',
]

const formats: ContentFormat[] = ['feed_static', 'carousel', 'reel', 'tiktok', 'stories']

type Props = {
  brandId: string
}

export function ContentPiecesPanel({ brandId }: Props) {
  const [pieces, setPieces] = useState<ContentPiece[]>([])
  const [argumentId, setArgumentId] = useState('')
  const [argument, setArgument] = useState('')
  const [fn, setFn] = useState<ContentFunction>('connection')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [format, setFormat] = useState<ContentFormat>('feed_static')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = contentStudioCopy.pieces

  async function load() {
    setBusy(true)
    setError(null)
    try {
      setPieces(await marketingApi.listContentPieces(brandId))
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
        const next = await marketingApi.listContentPieces(brandId)
        if (!cancelled) setPieces(next)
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

  async function onAdapt(event: FormEvent) {
    event.preventDefault()
    if (!argumentId.trim() || !argument.trim()) {
      setError('Informe o id do argumento e o texto a adaptar.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await marketingApi.adaptContentPieces(brandId, {
        argumentId: argumentId.trim(),
        argument: argument.trim(),
        function: fn,
      })
      setPieces((current) => [...created, ...current])
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    if (!argumentId.trim() || !title.trim() || !body.trim()) {
      setError('Preencha argumento, título e corpo da peça.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await marketingApi.createContentPiece(brandId, {
        argumentId: argumentId.trim(),
        format,
        function: fn,
        title: title.trim(),
        body: body.trim(),
      })
      setPieces((current) => [created, ...current])
      setTitle('')
      setBody('')
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="content-studio-pieces-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="content-studio-pieces-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <form className="mk-stack" onSubmit={(event) => void onAdapt(event)}>
        <label className="mk-field">
          <span className="mk-field__label">ID do argumento</span>
          <input
            className="mk-input"
            value={argumentId}
            onChange={(event) => setArgumentId(event.target.value)}
            placeholder="arg_1"
            required
          />
        </label>
        <label className="mk-field">
          <span className="mk-field__label">Função</span>
          <select
            className="mk-input"
            value={fn}
            onChange={(event) => setFn(event.target.value as ContentFunction)}
          >
            {functions.map((value) => (
              <option key={value} value={value}>{contentFunctionLabel[value] ?? value}</option>
            ))}
          </select>
        </label>
        <label className="mk-field">
          <span className="mk-field__label">Argumento</span>
          <textarea
            className="mk-input"
            rows={3}
            value={argument}
            onChange={(event) => setArgument(event.target.value)}
            placeholder="A ideia central a espalhar em formatos."
            required
          />
        </label>
        <div className="mk-page-actions">
          <button type="button" className="mk-button mk-button--secondary" onClick={() => void load()} disabled={busy}>
            {copy.reloadCta}
          </button>
          <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
            {copy.adaptCta}
          </button>
        </div>
      </form>

      <details className="mk-advanced-fields mk-brand-disclosure" style={{ marginTop: '1.25rem' }}>
        <summary>
          <span>
            <strong>Peça avulsa</strong>
            <small>Registre um formato específico sem adaptar</small>
          </span>
        </summary>
        <form className="mk-brand-disclosure__content mk-stack" onSubmit={(event) => void onCreate(event)}>
          <label className="mk-field">
            <span className="mk-field__label">Formato</span>
            <select
              className="mk-input"
              value={format}
              onChange={(event) => setFormat(event.target.value as ContentFormat)}
            >
              {formats.map((value) => (
                <option key={value} value={value}>{contentFormatLabel[value] ?? value}</option>
              ))}
            </select>
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Título</span>
            <input
              className="mk-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Título da peça"
            />
          </label>
          <label className="mk-field">
            <span className="mk-field__label">Corpo</span>
            <textarea
              className="mk-input"
              rows={4}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Texto completo da peça"
            />
          </label>
          <div className="mk-page-actions">
            <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
              {copy.createCta}
            </button>
          </div>
        </form>
      </details>

      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {pieces.length === 0 ? (
        <p className="mk-muted">{copy.empty}</p>
      ) : (
        <ul className="mk-stack" style={{ listStyle: 'none', padding: 0, marginTop: '1.5rem' }}>
          {pieces.map((piece) => (
            <li key={piece.id} className="mk-panel" style={{ padding: '1rem' }}>
              <div className="mk-page-actions" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong>{piece.title}</strong>
                <span className="mk-status">
                  {contentFormatLabel[piece.format] ?? piece.format}
                  {' · '}
                  {contentFunctionLabel[piece.function] ?? piece.function}
                </span>
              </div>
              <p className="mk-muted">arg: {piece.argumentId}</p>
              <p>{piece.body}</p>
              {piece.cta ? <p><strong>CTA:</strong> {piece.cta}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
