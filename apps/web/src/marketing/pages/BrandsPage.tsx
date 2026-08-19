import { ArrowRight, Plus, Shapes } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { ResearchStatusBadge } from '../ResearchStatusBadge'
import { subscribeBrandResearch, syncBrandResearchWatches } from '../brandResearchMonitor'
import { Link } from '../routes'
import type { Brand } from '../types'
import { EmptyState, InlineError, PageHeader, Skeleton } from '../ui'

function brandHref(brand: Brand) {
  if (brand.research?.status === 'running' || (brand.research?.status === 'ready' && brand.research.reviewStatus !== 'approved')) {
    return `/app/brands/${brand.id}/research`
  }
  return `/app/brands/${brand.id}`
}

function brandAction(brand: Brand) {
  if (brand.research?.status === 'running') return 'Ver progresso'
  if (brand.research?.status === 'ready' && brand.research.reviewStatus !== 'approved') return 'Revisar pesquisa'
  if (brand.research?.reviewStatus === 'approved') return 'Abrir marca'
  return 'Continuar setup'
}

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
    document.title = 'Marcas · Forma'
    let active = true
    marketingApi.brands()
      .then((next) => {
        if (!active) return
        setBrands(next)
        syncBrandResearchWatches(next)
      })
      .catch((loadError) => {
        if (active) setError(toMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      document.title = 'Forma'
    }
  }, [])

  useEffect(() => subscribeBrandResearch(({ brandId, research }) => {
    setBrands((current) => current.map((brand) => (
      brand.id === brandId ? { ...brand, research } : brand
    )))
  }), [])

  return (
    <div className="mk-page">
      <PageHeader
        title="Marcas"
        description="Escolha o contexto da próxima campanha."
        actions={<Link href="/app/brands/new" className="mk-button mk-button--primary"><Plus /><span>Nova marca</span></Link>}
      />

      {error ? <InlineError message={error} retry={load} /> : null}
      {loading ? <Skeleton rows={4} /> : brands.length ? (
        <div className="mk-brand-grid mk-reveal mk-reveal--delay">
          {brands.map((brand, index) => {
            const palette = brand.palette?.length ? brand.palette : [['#8d6cec', '#e9d7ff'], ['#f06f5b', '#ffbf86'], ['#287c63', '#a8e0bf']][index % 3]
            return (
              <Link
                href={brandHref(brand)}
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
                  <strong>{brand.name.slice(0, 2).toUpperCase()}</strong>
                  <div className="mk-brand-card__swatches">{palette.slice(0, 5).map((color) => <i key={color} style={{ backgroundColor: color }} />)}</div>
                </div>
                <div className="mk-brand-card__body">
                  <span>
                    <strong>{brand.name}</strong>
                    {brand.industry ? <small>{brand.industry}</small> : null}
                    <ResearchStatusBadge research={brand.research} />
                  </span>
                  <p>{brand.description || '\u00a0'}</p>
                  <span className="mk-brand-card__open">
                    {brandAction(brand)}
                    {' '}<ArrowRight />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon={Shapes}
          title="Nenhuma marca ainda"
          description="Registre voz, paleta e público para a campanha nascer com contexto."
          action={{ href: '/app/brands/new', label: 'Criar primeira marca' }}
        />
      )}
    </div>
  )
}
