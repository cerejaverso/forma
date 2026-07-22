import {
  Images,
  Megaphone,
  Shield,
  Shapes,
  Sparkles,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { marketingApi, toMessage } from '../api'
import type { AdminOverview, AdminUserSummary, User, UserRole } from '../types'
import { EmptyState, InlineError, Skeleton } from '../ui'

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function AdminPage({ user, notify }: {
  user: User
  notify: (message: string, tone?: 'success' | 'error') => void
}) {
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [users, setUsers] = useState<AdminUserSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([marketingApi.adminOverview(), marketingApi.adminUsers()])
      .then(([nextOverview, nextUsers]) => {
        setOverview(nextOverview)
        setUsers(nextUsers)
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const setRole = async (target: AdminUserSummary, role: UserRole) => {
    if (target.role === role) return
    setBusyUserId(target.id)
    try {
      const updated = await marketingApi.adminSetRole(target.id, role)
      setUsers((current) => current.map((entry) => (
        entry.id === updated.id
          ? { ...entry, role: updated.role }
          : entry
      )))
      setOverview((current) => current
        ? {
            ...current,
            admins: current.admins + (role === 'admin' ? 1 : -1),
          }
        : current)
      notify(
        role === 'admin'
          ? `${updated.name} agora é admin.`
          : `${updated.name} voltou a ser usuário comum.`,
      )
    } catch (actionError) {
      notify(toMessage(actionError), 'error')
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="mk-page mk-admin">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow"><Shield aria-hidden="true" /> Super admin</p>
          <h1>Uso da plataforma</h1>
          <p className="mk-page-lede">
            Visão geral de contas, conteúdo gerado e quem tem acesso administrativo.
          </p>
        </div>
      </header>

      {error ? <InlineError message={error} retry={load} /> : null}

      <section className="mk-overview mk-reveal">
        <div className="mk-section-heading">
          <div>
            <p className="mk-eyebrow">Snapshot</p>
            <h2>Números da operação</h2>
          </div>
        </div>
        {loading || !overview ? <Skeleton rows={3} /> : (
          <div className="mk-stat-strip mk-admin-stats">
            <div>
              <Users aria-hidden="true" />
              <span>
                <strong>{overview.users}</strong>
                <small>
                  usuários · {overview.usersLast7Days} em 7d · {overview.admins} admin
                  {overview.admins === 1 ? '' : 's'}
                </small>
              </span>
            </div>
            <div>
              <Shapes aria-hidden="true" />
              <span>
                <strong>{overview.brands}</strong>
                <small>
                  marcas · pesquisa ready {overview.research.ready} · running {overview.research.running}
                </small>
              </span>
            </div>
            <div>
              <Megaphone aria-hidden="true" />
              <span>
                <strong>{overview.campaigns}</strong>
                <small>campanhas ativas no banco</small>
              </span>
            </div>
            <div>
              <Images aria-hidden="true" />
              <span>
                <strong>{overview.assets}</strong>
                <small>{overview.creatives} criativos gerados</small>
              </span>
            </div>
            <div>
              <Sparkles aria-hidden="true" />
              <span>
                <strong>{overview.activeSessions}</strong>
                <small>sessões ativas agora</small>
              </span>
            </div>
          </div>
        )}
      </section>

      <section className="mk-dashboard-section mk-reveal mk-reveal--delay">
        <div className="mk-section-heading">
          <div>
            <p className="mk-eyebrow">Contas</p>
            <h2>Usuários e papéis</h2>
          </div>
        </div>

        {loading ? <Skeleton rows={5} /> : users.length === 0 ? (
          <EmptyState
            title="Nenhuma conta ainda"
            description="Assim que alguém se registrar, a lista aparece aqui."
          />
        ) : (
          <div className="mk-admin-table-wrap">
            <table className="mk-admin-table">
              <thead>
                <tr>
                  <th>Usuário</th>
                  <th>Desde</th>
                  <th>Marcas</th>
                  <th>Campanhas</th>
                  <th>Ativos</th>
                  <th>Criativos</th>
                  <th>Papel</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((entry) => {
                  const isSelf = entry.id === user.id
                  const busy = busyUserId === entry.id
                  return (
                    <tr key={entry.id}>
                      <td>
                        <strong>{entry.name}</strong>
                        <small>{entry.email}{isSelf ? ' · você' : ''}</small>
                      </td>
                      <td>{formatDate(entry.createdAt)}</td>
                      <td>{entry.brandCount}</td>
                      <td>{entry.campaignCount}</td>
                      <td>{entry.assetCount}</td>
                      <td>{entry.creativeCount}</td>
                      <td>
                        <span className={`mk-admin-role is-${entry.role}`}>
                          {entry.role === 'admin' ? 'Admin' : 'Usuário'}
                        </span>
                      </td>
                      <td>
                        {entry.role === 'admin' ? (
                          <button
                            type="button"
                            className="mk-button mk-button--quiet"
                            disabled={busy || isSelf}
                            title={isSelf ? 'Use o script promote/demote com cuidado para si mesmo' : undefined}
                            onClick={() => void setRole(entry, 'user')}
                          >
                            Remover admin
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="mk-button mk-button--secondary"
                            disabled={busy}
                            onClick={() => void setRole(entry, 'admin')}
                          >
                            Tornar admin
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
