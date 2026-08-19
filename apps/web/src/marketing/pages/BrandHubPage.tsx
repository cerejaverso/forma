import { useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import { isBrandApproved } from '../brandHelpers'
import { InlineError, Skeleton, type Notify } from '../ui'
import { BrandDashboardPage } from './BrandDashboardPage'
import { BrandEditorPage } from './BrandEditorPage'

/** `/app/brands/:id` — dashboard when approved, setup wizard otherwise. */
export function BrandHubPage({ brandId, notify }: { brandId: string; notify: Notify }) {
  const [approved, setApproved] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [resolvedId, setResolvedId] = useState('')

  useEffect(() => {
    let active = true
    marketingApi.brand(brandId)
      .then((brand) => {
        if (!active) return
        setError('')
        setApproved(isBrandApproved(brand))
        setResolvedId(brandId)
      })
      .catch((loadError) => {
        if (!active) return
        setError(toMessage(loadError))
        setApproved(false)
        setResolvedId(brandId)
      })
    return () => { active = false }
  }, [brandId])

  const stale = resolvedId !== brandId

  if (error && !stale) {
    return (
      <div className="mk-page">
        <InlineError
          message={error}
          retry={() => {
            setError('')
            setResolvedId('')
            marketingApi.brand(brandId)
              .then((brand) => {
                setApproved(isBrandApproved(brand))
                setResolvedId(brandId)
              })
              .catch((loadError) => {
                setError(toMessage(loadError))
                setApproved(false)
                setResolvedId(brandId)
              })
          }}
        />
      </div>
    )
  }

  if (stale || approved === null) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (approved) return <BrandDashboardPage brandId={brandId} />
  return <BrandEditorPage brandId={brandId} notify={notify} />
}
