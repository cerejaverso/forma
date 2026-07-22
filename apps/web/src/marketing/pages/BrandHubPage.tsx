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

  useEffect(() => {
    let active = true
    setApproved(null)
    setError('')
    marketingApi.brand(brandId)
      .then((brand) => {
        if (!active) return
        setApproved(isBrandApproved(brand))
      })
      .catch((loadError) => {
        if (!active) return
        setError(toMessage(loadError))
        setApproved(false)
      })
    return () => { active = false }
  }, [brandId])

  if (error) {
    return (
      <div className="mk-page">
        <InlineError
          message={error}
          retry={() => {
            setError('')
            setApproved(null)
            marketingApi.brand(brandId)
              .then((brand) => setApproved(isBrandApproved(brand)))
              .catch((loadError) => {
                setError(toMessage(loadError))
                setApproved(false)
              })
          }}
        />
      </div>
    )
  }

  if (approved === null) return <div className="mk-page"><Skeleton rows={8} /></div>
  if (approved) return <BrandDashboardPage brandId={brandId} notify={notify} />
  return <BrandEditorPage brandId={brandId} notify={notify} />
}
