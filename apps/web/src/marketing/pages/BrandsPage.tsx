import { ArrowRight, Globe2, Plus, Shapes } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { ResearchStatusBadge } from '../ResearchStatusBadge'
import { subscribeBrandResearch, syncBrandResearchWatches } from '../brandResearchMonitor'
import { Link } from '../routes'
import type { Brand } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton } from '../ui'

export function BrandsPage() {
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    marketingApi.brands()
      .then((next) => {
        setBrands(next)
        syncBrandResearchWatches(next)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    marketingApi.brands()
      .then((next) => {
        setBrands(next)
        syncBrandResearchWatches(next)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => subscribeBrandResearch(({ brandId, research }) => {
    setBrands((current) => current.map((brand) => (
      brand.id === brandId ? { ...brand, research } : brand
    )))
  }), [])

  return (
    <div className="mk-page">
      <PageHeader
        eyebrow="Identidade antes da escala"
        title="Marcas"
        description="Cada contexto reúne a voz, o público e as regras que deixam a criação coerente."
        actions={<Link href="/app/brands/new" className="mk-button mk-button--primary"><Plus /><span>Nova marca</span></Link>}
      />

      {error ? <InlineError message={error} retry={load} /> : null}
      {loading ? <Skeleton rows={4} /> : brands.length ? (
        <div className="mk-brand-grid mk-reveal mk-reveal--delay">
          {brands.map((brand, index) => {
            const palette = brand.palette?.length ? brand.palette : [['#8d6cec', '#e9d7ff'], ['#f06f5b', '#ffbf86'], ['#287c63', '#a8e0bf']][index % 3]
            const completeness = [brand.website, brand.description, brand.audience, brand.offer, brand.voice, brand.palette?.length, brand.channels?.length].filter(Boolean).length
            return (
              <Link
                href={
                  brand.research?.status === 'running' || (brand.research?.status === 'ready' && brand.research.reviewStatus !== 'approved')
                    ? `/app/brands/${brand.id}/research`
                    : `/app/brands/${brand.id}`
                }
                key={brand.id}
                className="mk-brand-card"
                onClick={() => setActiveBrand({
                  id: brand.id,
                  name: brand.name,
                  researchStatus: brand.research?.status,
                  researchReviewStatus: brand.research?.reviewStatus,
                })}
              >
                <div className="mk-brand-card__visual" style={{ '--brand-a': palette[0], '--brand-b': palette[1] ?? palette[0] } as CSSProperties}>
                  <span className="mk-brand-card__index">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{brand.name.slice(0, 2).toUpperCase()}</strong>
                  <div className="mk-brand-card__swatches">{palette.slice(0, 5).map((color) => <i key={color} style={{ backgroundColor: color }} />)}</div>
                </div>
                <div className="mk-brand-card__body">
                  <span>
                    <strong>{brand.name}</strong>
                    <small>{brand.industry || 'Segmento ainda não definido'}</small>
                    <ResearchStatusBadge research={brand.research} />
                  </span>
                  <p>{brand.description || 'Adicione uma descrição para dar mais contexto ao agente.'}</p>
                  <div className="mk-brand-card__meta">
                    <span>{brand.website ? <><Globe2 /> site conectado</> : <><Shapes /> identidade inicial</>}</span>
                    <span>{Math.round((completeness / 7) * 100)}% completa</span>
                  </div>
                  <span className="mk-brand-card__open">
                    {brand.research?.status === 'running'
                      ? 'Ver progresso'
                      : brand.research?.status === 'ready' && brand.research.reviewStatus !== 'approved'
                        ? 'Revisar pesquisa'
                        : brand.research?.reviewStatus === 'approved'
                          ? 'Abrir marca'
                          : 'Continuar setup'}
                    {' '}<ArrowRight />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState icon={Shapes} title="Sua primeira marca começa pelo essencial" description="Conte ao agente quem você é, com quem fala e o que nunca pode sair do tom." action={{ href: '/app/brands/new', label: 'Criar primeira marca' }} />
      )}
    </div>
  )
}
