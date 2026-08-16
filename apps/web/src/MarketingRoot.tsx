import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, marketingApi } from './marketing/api'
import { clearActiveBrand, useActiveBrand } from './marketing/activeBrand'
import { subscribeBrandResearch, syncBrandResearchWatches } from './marketing/brandResearchMonitor'
import { navigate, usePathname } from './marketing/routes'
import { AppShell } from './marketing/Shell'
import type { User } from './marketing/types'
import { ToastRegion, useAutoDismiss, type Notice, type Notify, type NotifyOptions } from './marketing/ui'
import { AuthPage } from './marketing/pages/AuthPage'
import { AdminPage } from './marketing/pages/AdminPage'
import { BrandEditorPage } from './marketing/pages/BrandEditorPage'
import { BrandHubPage } from './marketing/pages/BrandHubPage'
import { BrandSettingsPage } from './marketing/pages/BrandSettingsPage'
import { BrandsPage } from './marketing/pages/BrandsPage'
import { CampaignDetailPage } from './marketing/pages/CampaignDetailPage'
import { CampaignEditorPage } from './marketing/pages/CampaignEditorPage'
import { CampaignsPage } from './marketing/pages/CampaignsPage'
import { DashboardPage } from './marketing/pages/DashboardPage'
import { LibraryPage } from './marketing/pages/LibraryPage'
import { MetaOAuthCallbackPage } from './marketing/pages/MetaOAuthCallbackPage'

const StudioApp = lazy(() => import('./App'))

function RootLoader() {
  return <div className="mk-root-loader"><span><img src="/forma-mark.svg" alt="" /></span><p>Preparando seu estúdio…</p></div>
}

export default function MarketingRoot() {
  const pathname = usePathname()
  const activeBrand = useActiveBrand()
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [notices, setNotices] = useState<Notice[]>([])

  const dismiss = useCallback((id: number) => setNotices((current) => current.filter((notice) => notice.id !== id)), [])
  const notify = useCallback<Notify>((message, tone = 'success', options?: NotifyOptions) => {
    const id = Date.now() + Math.random()
    setNotices((current) => [...current.slice(-2), { id, message, tone, ...options }])
  }, [])
  useAutoDismiss(notices, dismiss)
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  useEffect(() => {
    marketingApi.me()
      .then(setUser)
      .catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) console.warn('Sessão indisponível', error)
        clearActiveBrand()
        setUser(null)
      })
      .finally(() => setAuthLoading(false))
  }, [])

  useEffect(() => {
    if (!user) return
    let active = true
    marketingApi.brands()
      .then((brands) => {
        if (active) syncBrandResearchWatches(brands)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!user) return
    return subscribeBrandResearch(({ brandId, brandName, research, previousStatus }) => {
      if (previousStatus !== 'running') return
      if (research.status !== 'ready' && research.status !== 'failed') return

      const onResearchPage = pathnameRef.current.includes(`/app/brands/${brandId}/research`)
      if (onResearchPage) return

      const name = brandName || 'Sua marca'
      if (research.status === 'ready') {
        notify(
          `Pesquisa de ${name} pronta. Revise o contexto quando puder.`,
          'success',
          { href: `/app/brands/${brandId}/research`, actionLabel: 'Revisar agora', sticky: true },
        )
        return
      }
      notify(
        `A pesquisa de ${name} falhou. Tente de novo quando puder.`,
        'error',
        { href: `/app/brands/${brandId}/research`, actionLabel: 'Ver detalhes', sticky: true },
      )
    })
  }, [notify, user])

  useEffect(() => {
    if (authLoading || pathname !== '/') return
    navigate(user ? '/app' : '/login', true)
  }, [authLoading, pathname, user])

  const logout = async () => {
    try {
      await marketingApi.logout()
    } catch {
      // A sessão local ainda deve ser encerrada se o servidor já a invalidou.
    }
    clearActiveBrand()
    setUser(null)
    navigate('/login', true)
  }

  if (authLoading || pathname === '/') return <RootLoader />

  if (!user) {
    return <AuthPage mode={pathname === '/register' ? 'register' : 'login'} onAuthenticated={setUser} />
  }

  if (pathname === '/login' || pathname === '/register') {
    navigate('/app', true)
    return <RootLoader />
  }

  if (pathname === '/app/studio') {
    const query = new URLSearchParams(location.search)
    const campaignId = query.get('campaign') ?? undefined
    const postId = query.get('post') ?? undefined
    const assetId = query.get('creative') ?? query.get('asset') ?? undefined
    const brandId = query.get('brand') ?? activeBrand?.id
    const returnPath = campaignId ? `/app/campaigns/${campaignId}` : '/app'
    return (
      <div className="mk-studio-route">
        <Suspense fallback={<RootLoader />}>
          <StudioApp
            activeBrandId={brandId}
            activeBrandName={activeBrand && activeBrand.id === brandId ? activeBrand.name : undefined}
            activeCampaignId={campaignId}
            activePostId={postId}
            activeAssetId={assetId}
            onExit={() => navigate(returnPath)}
          />
        </Suspense>
      </div>
    )
  }

  let page
  const brandResearchMatch = pathname.match(/^\/app\/brands\/([^/]+)\/research$/)
  const brandEditMatch = pathname.match(/^\/app\/brands\/([^/]+)\/edit$/)
  const brandMatch = pathname.match(/^\/app\/brands\/([^/]+)$/)
  const campaignMatch = pathname.match(/^\/app\/campaigns\/([^/]+)$/)

  if (pathname === '/app') page = <DashboardPage user={user} />
  else if (pathname === '/app/meta/oauth/callback') page = <MetaOAuthCallbackPage />
  else if (pathname === '/admin') {
    if (user.role !== 'admin') {
      page = (
        <div className="mk-not-found">
          <span>403</span>
          <h1>Área restrita a administradores.</h1>
          <button type="button" onClick={() => navigate('/app')}>Voltar ao início</button>
        </div>
      )
    } else {
      page = <AdminPage user={user} notify={notify} />
    }
  }
  else if (pathname === '/app/brands') page = <BrandsPage />
  else if (pathname === '/app/brands/new') page = <BrandEditorPage notify={notify} />
  else if (brandResearchMatch) page = <BrandEditorPage brandId={brandResearchMatch[1]} initialStep="research" notify={notify} />
  else if (brandEditMatch) page = <BrandSettingsPage brandId={brandEditMatch[1]} notify={notify} />
  else if (brandMatch) page = <BrandHubPage brandId={brandMatch[1]} notify={notify} />
  else if (pathname === '/app/library') page = <LibraryPage notify={notify} />
  else if (pathname === '/app/campaigns') page = <CampaignsPage />
  else if (pathname === '/app/campaigns/new') page = <CampaignEditorPage notify={notify} />
  else if (campaignMatch) page = <CampaignDetailPage campaignId={campaignMatch[1]} notify={notify} />
  else page = <div className="mk-not-found"><span>404</span><h1>Esta página saiu do calendário.</h1><button type="button" onClick={() => navigate('/app')}>Voltar ao início</button></div>

  return (
    <>
      <AppShell pathname={pathname} user={user} onLogout={() => void logout()}>{page}</AppShell>
      <ToastRegion notices={notices} dismiss={dismiss} />
    </>
  )
}
