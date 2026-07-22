import { AlertTriangle, CheckCircle2, LoaderCircle, Search } from 'lucide-react'
import { researchStatusLabel, researchStatusTone } from './brandHelpers'
import type { BrandResearchSnapshot } from './types'

export function ResearchStatusBadge({ research, compact = false }: {
  research?: BrandResearchSnapshot | null
  compact?: boolean
}) {
  const tone = researchStatusTone(research)
  const label = researchStatusLabel(research)
  const Icon = tone === 'running'
    ? LoaderCircle
    : tone === 'approved'
      ? CheckCircle2
      : tone === 'failed'
        ? AlertTriangle
        : Search

  return (
    <span className={`mk-research-badge mk-research-badge--${tone}${compact ? ' is-compact' : ''}`} title={label}>
      <Icon aria-hidden="true" className={tone === 'running' ? 'mk-spin' : undefined} />
      {compact ? null : <span>{label}</span>}
      {compact ? <span className="mk-sr-only">{label}</span> : null}
    </span>
  )
}
