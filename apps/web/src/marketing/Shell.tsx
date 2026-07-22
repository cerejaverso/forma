import {
  CalendarPlus,
  ChevronDown,
  Home,
  Images,
  LoaderCircle,
  LogOut,
  Megaphone,
  Palette,
  Plus,
  Shapes,
  Shield,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useActiveBrand } from './activeBrand'
import { Link } from './routes'
import type { User } from './types'

const navItems = [
  { href: '/app', label: 'Início', icon: Home, exact: true },
  { href: '/app/brands', label: 'Marcas', icon: Shapes },
  { href: '/app/library', label: 'Biblioteca', icon: Images },
  { href: '/app/campaigns', label: 'Campanhas', icon: Megaphone },
]

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname.startsWith(href)
}

export function AppShell({ pathname, user, children, onLogout }: {
  pathname: string
  user: User
  children: ReactNode
  onLogout: () => void
}) {
  const activeBrand = useActiveBrand()
  const initials = (user.name || user.email).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const researchBusy = activeBrand?.researchStatus === 'running'
  const researchReady = activeBrand?.researchStatus === 'ready' && activeBrand.researchReviewStatus !== 'approved'
  const researchTone = researchBusy ? 'running' : researchReady ? 'ready' : activeBrand?.researchReviewStatus === 'approved' ? 'approved' : null
  const researchHref = activeBrand ? `/app/brands/${activeBrand.id}/research` : '/app/brands'
  const researchHint = researchBusy
    ? 'Processando contexto'
    : researchReady
      ? 'Pronto para revisar'
      : researchTone === 'approved'
        ? 'Contexto aprovado'
        : 'A marca ativa acompanha campanhas e criativos'

  return (
    <div className="mk-app-shell">
      <aside className="mk-sidebar">
        <Link href="/app" className="mk-logo" aria-label="Forma, início">
          <span className="mk-logo__mark"><img src="/forma-mark.svg" alt="" /></span>
          <span><strong>forma</strong><small>campaign studio</small></span>
        </Link>

        <nav className="mk-sidebar__nav" aria-label="Principal">
          <p className="mk-nav-label">Trabalho</p>
          {navItems.map(({ href, label, icon: Icon, exact }) => (
            <Link key={href} href={href} className={`mk-nav-item ${isActive(pathname, href, exact) ? 'is-active' : ''}`}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
          <div className="mk-sidebar__rule" />
          <Link href="/app/studio" className={`mk-nav-item mk-nav-item--studio ${pathname.startsWith('/app/studio') ? 'is-active' : ''}`}>
            <WandSparkles aria-hidden="true" />
            <span>Image Studio</span>
            <small>beta</small>
          </Link>
          {user.role === 'admin' ? (
            <>
              <div className="mk-sidebar__rule" />
              <p className="mk-nav-label">Operação</p>
              <Link href="/admin" className={`mk-nav-item ${pathname.startsWith('/admin') ? 'is-active' : ''}`}>
                <Shield aria-hidden="true" />
                <span>Admin</span>
              </Link>
            </>
          ) : null}
        </nav>

        <div className="mk-sidebar__foot">
          <button type="button" className="mk-profile" onClick={onLogout} title="Sair da conta">
            <span>{initials}</span>
            <span><strong>{user.name || 'Sua conta'}</strong><small>{user.email}</small></span>
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="mk-workspace">
        <header className="mk-topbar">
          <Link href="/app" className="mk-mobile-logo" aria-label="Forma, início">
            <img src="/forma-mark.svg" alt="" /><strong>forma</strong>
          </Link>

          <Link
            href={researchHref}
            className={`mk-brand-context ${activeBrand ? 'has-brand' : ''}${researchTone ? ` is-${researchTone}` : ''}`}
            title={researchHint}
          >
            <span className="mk-brand-context__signal">
              {researchBusy
                ? <LoaderCircle className="mk-spin" aria-hidden="true" />
                : <Palette aria-hidden="true" />}
            </span>
            <span>
              <small>{researchBusy || researchReady ? researchHint : 'Contexto de marca'}</small>
              <strong>{activeBrand?.name || 'Escolha uma marca'}</strong>
            </span>
            {researchBusy || researchReady
              ? <span className="mk-brand-context__pulse" aria-hidden="true" />
              : <Sparkles className="mk-brand-context__spark" aria-hidden="true" />}
          </Link>

          <details className="mk-create-menu">
            <summary className="mk-button mk-button--primary"><Plus aria-hidden="true" /><span>Criar</span><ChevronDown aria-hidden="true" /></summary>
            <div className="mk-create-menu__panel">
              <Link href="/app/studio">
                <span><WandSparkles /></span>
                <span><strong>Imagem</strong><small>Abra o canvas criativo</small></span>
              </Link>
              <Link href="/app/campaigns/new">
                <span><CalendarPlus /></span>
                <span><strong>Campanha</strong><small>Planeje conteúdo e agenda</small></span>
              </Link>
            </div>
          </details>
        </header>

        <main className="mk-main" key={pathname}>{children}</main>

        <nav className="mk-mobile-nav" aria-label="Principal">
          {navItems.map(({ href, label, icon: Icon, exact }) => (
            <Link key={href} href={href} className={isActive(pathname, href, exact) ? 'is-active' : ''}>
              <Icon aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}
