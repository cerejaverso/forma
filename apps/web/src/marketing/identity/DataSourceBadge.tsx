import type { IdentityCoverageBadge, IdentityDataSourceBadge, IdentityDataSourceKind } from './types'
import { dataSourceBadge } from './identityApi'

/** Map spike tones onto existing research-badge CSS (no new styles). */
function visualTone(
  tone: IdentityDataSourceBadge['tone'] | IdentityCoverageBadge['tone'],
): 'ready' | 'running' | 'approved' {
  switch (tone) {
    case 'owned':
      return 'ready'
    case 'public':
      return 'running'
    case 'assisted':
      return 'approved'
    case 'unsupported':
      return 'approved'
  }
}

/** Lightweight badge — uses existing mk-* classes; no new CSS required. */
export function DataSourceBadge({
  kind,
  badge,
  className = '',
}: {
  kind?: IdentityDataSourceKind
  badge?: IdentityDataSourceBadge
  className?: string
}) {
  const resolved = badge ?? (kind ? dataSourceBadge(kind) : null)
  if (!resolved) return null

  return (
    <span
      className={`mk-research-badge mk-research-badge--${visualTone(resolved.tone)} ${className}`.trim()}
      title={resolved.hint}
      data-identity-source={resolved.kind}
      data-identity-tone={resolved.tone}
    >
      <span>{resolved.label}</span>
    </span>
  )
}

/** Coverage badge — orthogonal to source (`ad.coverage`). */
export function CoverageBadge({
  badge,
  className = '',
}: {
  badge: IdentityCoverageBadge
  className?: string
}) {
  return (
    <span
      className={`mk-research-badge mk-research-badge--${visualTone(badge.tone)} ${className}`.trim()}
      title={badge.hint}
      data-identity-coverage={badge.coverage}
      data-identity-tone={badge.tone}
    >
      <span>{badge.label}</span>
    </span>
  )
}
