import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Navigate, Outlet, useLocation, useParams, useSearchParams } from 'react-router'
import { ApiError, marketingApi } from './marketing/api'
import { clearActiveBrand, concreteBrandId, useActiveBrand } from './marketing/activeBrand'
import { subscribeBrandResearch, syncBrandResearchWatches } from './marketing/brandResearchMonitor'
import { navigate } from './marketing/routes'
import { AppShell } from './marketing/Shell'
import type { User } from './marketing/types'
import { Skeleton, ToastRegion, useAutoDismiss, type Notice, type Notify, type NotifyOptions } from './marketing/ui'
import { AuthPage } from './marketing/pages/AuthPage'
import { AssetPreviewProvider } from './marketing/AssetPreview'

const StudioApp = lazy(() => import('./App'))
const AdminPage = lazy(() => import('./marketing/pages/AdminPage').then((module) => ({ default: module.AdminPage })))
const BrandEditorPage = lazy(() => import('./marketing/pages/BrandEditorPage').then((module) => ({ default: module.BrandEditorPage })))
const BrandHubPage = lazy(() => import('./marketing/pages/BrandHubPage').then((module) => ({ default: module.BrandHubPage })))
const BrandSettingsPage = lazy(() => import('./marketing/pages/BrandSettingsPage').then((module) => ({ default: module.BrandSettingsPage })))
const BrandsPage = lazy(() => import('./marketing/pages/BrandsPage').then((module) => ({ default: module.BrandsPage })))
const CampaignDetailPage = lazy(() => import('./marketing/pages/CampaignDetailPage').then((module) => ({ default: module.CampaignDetailPage })))
const CampaignEditorPage = lazy(() => import('./marketing/pages/CampaignEditorPage').then((module) => ({ default: module.CampaignEditorPage })))
const CampaignsPage = lazy(() => import('./marketing/pages/CampaignsPage').then((module) => ({ default: module.CampaignsPage })))
const DashboardPage = lazy(() => import('./marketing/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const LibraryPage = lazy(() => import('./marketing/pages/LibraryPage').then((module) => ({ default: module.LibraryPage })))
const MetaOAuthCallbackPage = lazy(() => import('./marketing/pages/MetaOAuthCallbackPage').then((module) => ({ default: module.MetaOAuthCallbackPage })))

type AppSession = {
  user: User | null
  authLoading: boolean
  notify: Notify
  setUser: (user: User | null) => void
  logout: () => Promise<void>
}

const AppSessionContext = createContext<AppSession | null>(null)

function useAppSession() {
  const value = useContext(AppSessionContext)
  if (!value) throw new Error('useAppSession precisa estar dentro do RootLayout')
  return value
}

function useAuthedSession() {
  const session = useAppSession()
  if (!session.user) throw new Error('Sessão autenticada esperada')
  return { ...session, user: session.user }
}

export function RootLoader() {
  return (
    <div className="mk-root-loader">
      <span><img src="/forma-mark.svg" alt="" /></span>
      <p>Preparando seu estúdio…</p>
    </div>
  )
}

function PageFallback() {
  return <div className="mk-page"><Skeleton rows={8} /></div>
}

function NotFound() {
  return (
    <div className="mk-not-found">
      <span>404</span>
      <h1>Esta página saiu do calendário.</h1>
      <button type="button" onClick={() => navigate('/app')}>Voltar ao início</button>
    </div>
  )
}

function Forbidden() {
  return (
    <div className="mk-not-found">
      <span>403</span>
      <h1>Área restrita a administradores.</h1>
      <button type="button" onClick={() => navigate('/app')}>Voltar ao início</button>
    </div>
  )
}

export function RootLayout() {
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [notices, setNotices] = useState<Notice[]>([])

  const dismiss = useCallback((id: number) => setNotices((current) => current.filter((notice) => notice.id !== id)), [])
  const notify = useCallback<Notify>((message, tone = 'success', options?: NotifyOptions) => {
    const id = Date.now() + Math.random()
    setNotices((current) => [...current.slice(-2), { id, message, tone, ...options }])
  }, [])
  useAutoDismiss(notices, dismiss)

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

  const logout = useCallback(async () => {
    try {
      await marketingApi.logout()
    } catch {
      // A sessão local ainda deve ser encerrada se o servidor já a invalidou.
    }
    clearActiveBrand()
    setUser(null)
    navigate('/login', true)
  }, [])

  const session = useMemo<AppSession>(() => ({
    user,
    authLoading,
    notify,
    setUser,
    logout,
  }), [authLoading, logout, notify, user])

  return (
    <AppSessionContext.Provider value={session}>
      <AssetPreviewProvider>
        <Outlet />
        <ToastRegion notices={notices} dismiss={dismiss} />
      </AssetPreviewProvider>
    </AppSessionContext.Provider>
  )
}

export function IndexRedirect() {
  const { user, authLoading } = useAppSession()
  if (authLoading) return <RootLoader />
  return <Navigate to={user ? '/app' : '/login'} replace />
}

export function LoginRoute() {
  const { user, authLoading, setUser } = useAppSession()
  if (authLoading) return <RootLoader />
  if (user) return <Navigate to="/app" replace />
  return <AuthPage mode="login" onAuthenticated={setUser} />
}

export function RegisterRoute() {
  const { user, authLoading, setUser } = useAppSession()
  if (authLoading) return <RootLoader />
  if (user) return <Navigate to="/app" replace />
  return <AuthPage mode="register" onAuthenticated={setUser} />
}

export function RequireAuth({ children }: { children?: ReactNode }) {
  const { user, authLoading } = useAppSession()
  if (authLoading) return <RootLoader />
  if (!user) return <Navigate to="/login" replace />
  return children ?? <Outlet />
}

function ResearchReadyNotifier() {
  const { user, notify } = useAuthedSession()
  const { pathname } = useLocation()
  const pathnameRef = useRef(pathname)

  useEffect(() => {
    pathnameRef.current = pathname
  }, [pathname])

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

  return null
}

export function AppLayout() {
  const { user, logout } = useAuthedSession()
  return (
    <>
      <ResearchReadyNotifier />
      <AppShell user={user} onLogout={() => void logout()}>
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </AppShell>
    </>
  )
}

export function StudioRoute() {
  const [searchParams] = useSearchParams()
  const activeBrand = useActiveBrand()
  const campaignId = searchParams.get('campaign') ?? undefined
  const postId = searchParams.get('post') ?? undefined
  const assetId = searchParams.get('creative') ?? searchParams.get('asset') ?? undefined
  const brandId = searchParams.get('brand') ?? concreteBrandId(activeBrand)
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

export function DashboardRoute() {
  const { user } = useAuthedSession()
  return <DashboardPage user={user} />
}

export function AdminRoute() {
  const { user, notify } = useAuthedSession()
  if (user.role !== 'admin') return <Forbidden />
  return <AdminPage user={user} notify={notify} />
}

export function BrandsRoute() {
  return <BrandsPage />
}

export function BrandCreateRoute() {
  const { notify } = useAuthedSession()
  return <BrandEditorPage notify={notify} />
}

export function BrandResearchRoute() {
  const { brandId } = useParams()
  const { notify } = useAuthedSession()
  if (!brandId) return <NotFound />
  return <BrandEditorPage brandId={brandId} initialStep="research" notify={notify} />
}

export function BrandHubRoute() {
  const { brandId } = useParams()
  const { notify } = useAuthedSession()
  if (!brandId) return <NotFound />
  return <BrandHubPage brandId={brandId} notify={notify} />
}

export function BrandSettingsRoute() {
  const { brandId } = useParams()
  const { notify } = useAuthedSession()
  if (!brandId) return <NotFound />
  return <BrandSettingsPage brandId={brandId} notify={notify} />
}

export function LibraryRoute() {
  const { notify } = useAuthedSession()
  return <LibraryPage notify={notify} />
}

export function CampaignsRoute() {
  return <CampaignsPage />
}

export function CampaignCreateRoute() {
  const { notify } = useAuthedSession()
  return <CampaignEditorPage notify={notify} />
}

export function CampaignDetailRoute() {
  const { campaignId } = useParams()
  const { notify } = useAuthedSession()
  if (!campaignId) return <NotFound />
  return <CampaignDetailPage campaignId={campaignId} notify={notify} />
}

export function MetaOAuthCallbackRoute() {
  return <MetaOAuthCallbackPage />
}

export function NotFoundRoute() {
  return <NotFound />
}
