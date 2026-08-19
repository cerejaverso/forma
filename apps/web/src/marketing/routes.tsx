/* eslint-disable react-refresh/only-export-components */
import {
  Link as RouterLink,
  createBrowserRouter,
  useLocation,
  type LinkProps,
  type NavigateOptions,
} from 'react-router'

export const BRAND_SETTINGS_TABS = [
  'essencial',
  'publico',
  'identidade',
  'canais',
  'conteudo',
  'conexoes',
  'ig-audit',
] as const

export type BrandSettingsTab = (typeof BRAND_SETTINGS_TABS)[number]

const HASH_ALIASES: Record<string, BrandSettingsTab> = {
  essencial: 'essencial',
  publico: 'publico',
  identidade: 'identidade',
  canais: 'canais',
  conexoes: 'conexoes',
  meta: 'conexoes',
  identity: 'conexoes',
  conteudo: 'conteudo',
  'content-studio': 'conteudo',
  skills: 'conteudo',
  'marketing-skills': 'conteudo',
  'ig-audit': 'ig-audit',
  'auditoria-ig': 'ig-audit',
}

type AppRouter = ReturnType<typeof createBrowserRouter>

let router: AppRouter | null = null

export function attachRouter(instance: AppRouter) {
  router = instance
}

export function navigate(path: string, replace = false) {
  const options: NavigateOptions = { replace }
  if (router) return router.navigate(path, options)
  if (replace) history.replaceState({}, '', path)
  else history.pushState({}, '', path)
  return undefined
}

export function usePathname() {
  return useLocation().pathname
}

export function isBrandSettingsTab(value: string | undefined): value is BrandSettingsTab {
  return BRAND_SETTINGS_TABS.includes(value as BrandSettingsTab)
}

export function tabFromHash(hash: string): BrandSettingsTab | null {
  const key = hash.replace(/^#/, '').trim()
  if (!key) return null
  return HASH_ALIASES[key] ?? null
}

export function brandEditPath(brandId: string, tab: BrandSettingsTab = 'essencial') {
  return `/app/brands/${brandId}/edit/${tab}`
}

export function workspaceOutletKey(pathname: string) {
  return pathname.replace(
    /\/edit\/(?:essencial|publico|identidade|canais|conteudo|conexoes|ig-audit)\/?$/,
    '/edit',
  )
}

type AppLinkProps = Omit<LinkProps, 'to'> & {
  href?: string
  to?: LinkProps['to']
}

export function Link({ href, to, ...props }: AppLinkProps) {
  const destination = to ?? href
  if (destination == null) {
    throw new Error('Link precisa de href ou to')
  }
  return <RouterLink {...props} to={destination} />
}
