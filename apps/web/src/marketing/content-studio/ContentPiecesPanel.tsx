import type { ContentFormat, ContentFunction, ContentPiece, PersonaMap } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import type { Campaign } from '../types'
import { Link } from '../routes'
import type { Notify } from '../ui'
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
  notify?: Notify
}

export function ContentPiecesPanel({ brandId, notify }: Props) {
  const [pieces, setPieces] = useState<ContentPiece[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [personas, setPersonas] = useState<PersonaMap[]>([])
  const [campaignId, setCampaignId] = useState('')
  const [personaId, setPersonaId] = useState('')
  const [reviewNotes, setReviewNotes] = useState<Record<string, string[]>>({})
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
      const [nextPieces, allCampaigns, nextPersonas] = await Promise.all([
        marketingApi.listContentPieces(brandId),
        marketingApi.campaigns(),
        marketingApi.listPersonas(brandId).catch(() => [] as PersonaMap[]),
      ])
      setPieces(nextPieces)
      const brandCampaigns = allCampaigns.filter((campaign) => campaign.brandId === brandId)
      setCampaigns(brandCampaigns)
      if (!campaignId && brandCampaigns[0]) setCampaignId(brandCampaigns[0].id)
      setPersonas(nextPersonas)
      if (!personaId && nextPersonas[0]) setPersonaId(nextPersonas[0].id)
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
        const [nextPieces, allCampaigns, nextPersonas] = await Promise.all([
          marketingApi.listContentPieces(brandId),
          marketingApi.campaigns(),
          marketingApi.listPersonas(brandId).catch(() => [] as PersonaMap[]),
        ])
        if (cancelled) return
        setPieces(nextPieces)
        const brandCampaigns = allCampaigns.filter((campaign) => campaign.brandId === brandId)
        setCampaigns(brandCampaigns)
        setCampaignId((current) => current || brandCampaigns[0]?.id || '')
        setPersonas(nextPersonas)
        setPersonaId((current) => current || nextPersonas[0]?.id || '')
      } catch (err) {
        if (!cancelled) setError(toMessage(err))
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  async function onDraftWithAi() {
    if (!argument.trim()) {
      setError('Informe o argumento para rascunhar com IA.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'draft_content_piece', {
        argument: argument.trim(),
        format,
        function: fn,
      })
      const out = result.output as {
        title: string
        body: string
        format: ContentFormat
        function: ContentFunction
        cta?: string
        nextStepLegitimate: boolean
        visualDirection?: string
        screens?: ContentPiece['screens']
      }
      const created = await marketingApi.createContentPiece(brandId, {
        argumentId: argumentId.trim() || `draft-${Date.now()}`,
        format: out.format,
        function: out.function,
        title: out.title,
        body: out.body,
        cta: out.cta,
        nextStepLegitimate: out.nextStepLegitimate,
        visualDirection: out.visualDirection,
        screens: out.screens,
      })
      setPieces((current) => [created, ...current])
      notify?.(copy.draftDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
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

  async function onAttachToCampaign(piece: ContentPiece) {
    if (!campaignId) {
      setError('Escolha uma campanha para anexar a peça.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await marketingApi.createPostFromPiece(campaignId, piece.id)
      setPieces((current) => current.map((item) => (
        item.id === piece.id ? result.piece : item
      )))
      notify?.('Peça anexada como post da campanha.', 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function onPersonaWalkthrough(piece: ContentPiece) {
    if (!personaId) {
      setError('Escolha uma persona para o review.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'persona_walkthrough', {
        personaId,
        pieceId: piece.id,
        title: piece.title,
        body: piece.body,
        screens: piece.screens,
      })
      const out = result.output as {
        summary: string
        frictions: Array<{ issue: string; rewrite?: string }>
        keep: string[]
      }
      setReviewNotes((current) => ({
        ...current,
        [piece.id]: [
          out.summary,
          ...out.frictions.map((item) => `Atrito: ${item.issue}${item.rewrite ? ` → ${item.rewrite}` : ''}`),
          ...out.keep.map((item) => `Manter: ${item}`),
        ],
      }))
      notify?.('Review com persona pronto.', 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function onFinalVoiceGate(piece: ContentPiece) {
    setBusy(true)
    setError(null)
    try {
      const result = await marketingApi.runMarketingSkill(
        brandId,
        'brand_consistency_check',
        {
          texts: [piece.title, piece.body, piece.cta].filter(Boolean) as string[],
          labels: ['título', 'corpo', 'cta'],
        },
        { voiceIntent: 'final' },
      )
      const out = result.output as {
        score: number
        summary: string
        violations: Array<{ severity: string; message: string }>
      }
      const blocking = out.violations.filter((item) => item.severity === 'error')
      setReviewNotes((current) => ({
        ...current,
        [piece.id]: [
          `Consistência ${out.score}/100 · ${out.summary}`,
          ...out.violations.map((item) => `[${item.severity}] ${item.message}`),
        ],
      }))
      if (blocking.length) {
        setError('Copy final bloqueada pelo Brand Guardian — revise os alertas.')
        notify?.('Copy final bloqueada — corrija violações.', 'error')
      } else {
        notify?.('Copy final ok para export.', 'success')
      }
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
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

      <div className="mk-wizard-fields">
        <form className="mk-wizard-fields" onSubmit={(event) => void onAdapt(event)}>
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
            <button type="button" className="mk-button mk-button--secondary" onClick={() => void onDraftWithAi()} disabled={busy}>
              {busy ? copy.draftBusy : copy.draftCta}
            </button>
            <button type="submit" className="mk-button mk-button--primary" disabled={busy}>
              {copy.adaptCta}
            </button>
          </div>
        </form>

        <details className="mk-advanced-fields mk-brand-disclosure">
          <summary>
            <span>
              <strong>Peça avulsa</strong>
              <small>Registre um formato específico sem adaptar</small>
            </span>
          </summary>
          <form className="mk-brand-disclosure__content mk-wizard-fields" onSubmit={(event) => void onCreate(event)}>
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

        {campaigns.length > 0 || personas.length > 0 ? (
          <div className="mk-form-grid mk-form-grid--2 mk-brand-field-grid">
            {campaigns.length > 0 ? (
              <label className="mk-field">
                <span className="mk-field__label">Campanha para anexar peça</span>
                <select
                  className="mk-input"
                  value={campaignId}
                  onChange={(event) => setCampaignId(event.target.value)}
                >
                  {campaigns.map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {campaign.name || campaign.title || campaign.id}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {personas.length > 0 ? (
              <label className="mk-field">
                <span className="mk-field__label">Persona para review</span>
                <select
                  className="mk-input"
                  value={personaId}
                  onChange={(event) => setPersonaId(event.target.value)}
                >
                  {personas.map((persona) => (
                    <option key={persona.id} value={persona.id}>{persona.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}

        {pieces.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list">
            {pieces.map((piece) => (
              <li key={piece.id}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between' }}>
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
                {piece.campaignPostId && piece.campaignId ? (
                  <p className="mk-muted">
                    Anexada à campanha ·{' '}
                    <Link href={`/app/campaigns/${piece.campaignId}`}>abrir</Link>
                  </p>
                ) : null}
                <div className="mk-page-actions">
                  <button
                    type="button"
                    className="mk-button mk-button--secondary"
                    disabled={busy || !campaignId || Boolean(piece.campaignPostId)}
                    onClick={() => void onAttachToCampaign(piece)}
                  >
                    Anexar à campanha
                  </button>
                  <button
                    type="button"
                    className="mk-button mk-button--secondary"
                    disabled={busy || !personaId}
                    onClick={() => void onPersonaWalkthrough(piece)}
                  >
                    Revisar com persona
                  </button>
                  <button
                    type="button"
                    className="mk-button mk-button--quiet"
                    disabled={busy}
                    onClick={() => void onFinalVoiceGate(piece)}
                  >
                    Checar copy final
                  </button>
                </div>
                {reviewNotes[piece.id]?.length ? (
                  <ul className="mk-stack--list">
                    {reviewNotes[piece.id].map((note) => (
                      <li key={note} className="mk-muted">{note}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
