import type { CreativeTestCell, CreativeTestStatus } from '@forma/contracts'
import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, Input, type Notify } from '../ui'
import { Link } from '../routes'

type Props = {
  brandId: string
  campaignId?: string
  notify?: Notify
}

const copy = {
  title: 'Board de testes',
  lede: 'Cada célula é uma hipótese (hook × formato × CTA) com critério de winner e status no ciclo.',
  generateCta: 'Propor matriz de testes',
  generateBusy: 'Montando matriz…',
  generateDone: 'Matriz salva no board.',
  empty: 'Ainda sem células. Proponha uma matriz a partir do briefing da marca.',
  markWinner: 'Marcar winner',
  criteriaPlaceholder: 'Critério de sucesso (ex.: CTR > 1,2%)',
} as const

const statuses: CreativeTestStatus[] = [
  'hypothesis',
  'creative_ready',
  'exported',
  'published',
  'measured',
]

const statusLabel: Record<CreativeTestStatus, string> = {
  hypothesis: 'Hipótese',
  creative_ready: 'Criativo pronto',
  exported: 'Exportada',
  published: 'Publicada',
  measured: 'Resultados',
}

/**
 * Board de testes criativos — skill creative_test_matrix + lifecycle científico.
 */
export function CreativeTestBoardPanel({ brandId, campaignId, notify }: Props) {
  const [tests, setTests] = useState<CreativeTestCell[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [criteriaDraft, setCriteriaDraft] = useState<Record<string, string>>({})

  async function refresh() {
    setTests(await marketingApi.listCreativeTests(brandId))
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function generate() {
    setBusy(true)
    setError('')
    try {
      const result = await marketingApi.runMarketingSkill(brandId, 'creative_test_matrix', {
        campaignId,
      })
      const cells = (result.output as { cells: unknown[] }).cells
      await marketingApi.applyCreativeTestMatrix(brandId, cells, campaignId)
      await refresh()
      notify?.(copy.generateDone, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function patch(cellId: string, patch: Parameters<typeof marketingApi.patchCreativeTest>[2]) {
    setBusy(true)
    setError('')
    try {
      await marketingApi.patchCreativeTest(brandId, cellId, patch)
      await refresh()
    } catch (err) {
      setError(toMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="creative-test-board-title">
      <header className="mk-page-header">
        <div>
          <h2 id="creative-test-board-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}
        <div className="mk-page-actions">
          <Button type="button" disabled={busy} onClick={() => void generate()}>
            {busy ? copy.generateBusy : copy.generateCta}
          </Button>
        </div>
        {tests.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list">
            {tests.slice(0, 16).map((cell) => (
              <li key={cell.id}>
                <div className="mk-page-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span>
                    {cell.isWinner ? <strong>Winner · </strong> : null}
                    [{cell.priority}] {cell.hook} · {cell.format} · CTA “{cell.cta}”
                    <small className="mk-muted" style={{ display: 'block' }}>{cell.hypothesis}</small>
                    {cell.winnerCriteria ? (
                      <small className="mk-muted" style={{ display: 'block' }}>
                        Critério: {cell.winnerCriteria}
                      </small>
                    ) : null}
                  </span>
                  <select
                    className="mk-input"
                    value={cell.status}
                    disabled={busy}
                    onChange={(event) => void patch(cell.id, {
                      status: event.target.value as CreativeTestStatus,
                    })}
                    aria-label="Status do teste"
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>{statusLabel[status]}</option>
                    ))}
                  </select>
                </div>
                <div className="mk-page-actions" style={{ marginTop: '0.5rem' }}>
                  <Input
                    value={criteriaDraft[cell.id] ?? cell.winnerCriteria ?? ''}
                    onChange={(e) => setCriteriaDraft((current) => ({
                      ...current,
                      [cell.id]: e.target.value,
                    }))}
                    placeholder={copy.criteriaPlaceholder}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void patch(cell.id, {
                      winnerCriteria: (criteriaDraft[cell.id] ?? cell.winnerCriteria ?? '').trim() || undefined,
                    })}
                  >
                    Salvar critério
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || cell.isWinner}
                    onClick={() => void patch(cell.id, { isWinner: true, status: 'measured' })}
                  >
                    {copy.markWinner}
                  </Button>
                  {cell.postId && campaignId ? (
                    <Link
                      href={`/app/campaigns/${campaignId}`}
                      className="mk-button mk-button--quiet"
                    >
                      Ver campanha
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
