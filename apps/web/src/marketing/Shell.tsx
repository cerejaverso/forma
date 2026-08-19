import {
  CalendarPlus,
  ChevronDown,
  Home,
  Images,
  LogOut,
  Megaphone,
  Plus,
  Shapes,
  Shield,
  WandSparkles,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { BrandScopeSwitcher } from './BrandScopeSwitcher'
import { Link, workspaceOutletKey } from './routes'
import type { User } from './types'

const navItems = [
  { href: '/app', label: 'Início', icon: Home, exact: true },
  { href: '/app/brands', label: 'Marcas', icon: Shapes },
  { href: '/app/library', label: 'Biblioteca', icon: Images },
  { href: '/app/campaigns', label: 'Campanhas', icon: Megaphone },
]

export function AppShell({ user, children, onLogout }: {
  user: User
  children: ReactNode
  onLogout: () => void
}) {
  const { pathname } = useLocation()
  const initials = (user.name || user.email).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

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
            <NavLink
              key={href}
              to={href}
              end={exact}
              className={({ isActive }) => `mk-nav-item ${isActive ? 'is-active' : ''}`}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
          <div className="mk-sidebar__rule" />
          <NavLink
            to="/app/studio"
            className={({ isActive }) => `mk-nav-item mk-nav-item--studio ${isActive ? 'is-active' : ''}`}
          >
            <WandSparkles aria-hidden="true" />
            <span>Image Studio</span>
            <small>beta</small>
          </NavLink>
          {user.role === 'admin' ? (
            <>
              <div className="mk-sidebar__rule" />
              <p className="mk-nav-label">Operação</p>
              <NavLink
                to="/admin"
                className={({ isActive }) => `mk-nav-item ${isActive ? 'is-active' : ''}`}
              >
                <Shield aria-hidden="true" />
                <span>Admin</span>
              </NavLink>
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

          <BrandScopeSwitcher />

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

        <main className="mk-main" key={workspaceOutletKey(pathname)}>{children}</main>

        <nav className="mk-mobile-nav" aria-label="Principal">
          {navItems.map(({ href, label, icon: Icon, exact }) => (
            <NavLink
              key={href}
              to={href}
              end={exact}
              className={({ isActive }) => isActive ? 'is-active' : ''}
            >
              <Icon aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
