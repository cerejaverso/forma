import { useEffect, useState } from 'react'
import type { BrandResearchCompetitor } from '@forma/contracts'
import { marketingApi, toMessage } from '../api'
import type { BrandResearchSnapshot } from '../types'
import { Link } from '../routes'
import { identityCopy } from './copy'

type Props = {
  brandId: string
}

const KIND_LABEL: Record<BrandResearchCompetitor['kind'], string> = {
  direct: 'Direto',
  indirect: 'Indireto',
  aspirational: 'Aspiracional',
}

/**
 * Concorrentes da pesquisa aprovada — fonte primária em Conexões.
 * Ad Library / importações Meta ficam em CompetitorIntelPanel (secundário).
 */
export function ResearchCompetitorsPanel({ brandId }: Props) {
  const [research, setResearch] = useState<BrandResearchSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const copy = identityCopy.researchCompetitors

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError(null)
      try {
        const next = await marketingApi.brandResearch(brandId)
        if (!cancelled) setResearch(next)
      } catch (err) {
        if (!cancelled) setError(toMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [brandId])

  const analysis = research?.report?.competitorAnalysis
  const competitors = analysis?.competitors ?? []
  const hasResearch = Boolean(research?.report)

  return (
    <section className="mk-identity-block" aria-labelledby="research-competitors-title">
      <header className="mk-identity-block__header">
        <div>
          <h3 id="research-competitors-title">{copy.title}</h3>
          <p className="mk-muted">{copy.lede}</p>
        </div>
        <Link href={`/app/brands/${brandId}/research`} className="mk-button mk-button--quiet">
          {copy.openResearch}
        </Link>
      </header>

      {loading ? <p className="mk-muted">{copy.loading}</p> : null}
      {error ? <p role="alert" className="mk-field__error">{error}</p> : null}

      {!loading && !hasResearch ? (
        <p className="mk-muted">
          {copy.noResearch}{' '}
          <Link href={`/app/brands/${brandId}/research`}>{copy.startResearch}</Link>
        </p>
      ) : null}

      {!loading && hasResearch && competitors.length === 0 ? (
        <p className="mk-muted">{copy.empty}</p>
      ) : null}

      {analysis?.summary ? <p className="mk-identity-competitors__summary">{analysis.summary}</p> : null}

      {competitors.length > 0 ? (
        <ul className="mk-identity-competitors">
          {competitors.map((competitor) => (
            <li key={competitor.id}>
              <div className="mk-identity-competitors__head">
                <strong>{competitor.name}</strong>
                <span>{KIND_LABEL[competitor.kind]}</span>
              </div>
              <p>{competitor.positioning}</p>
              {competitor.whitespace?.length ? (
                <p className="mk-muted">
                  Espaço: {competitor.whitespace.slice(0, 3).join(' · ')}
                </p>
              ) : null}
              {competitor.website ? (
                <a href={competitor.website} target="_blank" rel="noreferrer">
                  {competitor.website}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {analysis?.whitespace?.length ? (
        <p className="mk-muted">
          {copy.whitespaceLabel}: {analysis.whitespace.slice(0, 4).join(' · ')}
        </p>
      ) : null}
    </section>
  )
}
