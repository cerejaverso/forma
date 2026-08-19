import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { Notify } from '../ui'
import { BastidoresPanel } from './BastidoresPanel'
import { ContentPiecesPanel } from './ContentPiecesPanel'
import { EditorialPlanningPanel } from './EditorialPlanningPanel'
import { FormatsStudioPanel } from './FormatsStudioPanel'
import { GridAestheticPanel } from './GridAestheticPanel'
import { HookLibraryPanel } from './HookLibraryPanel'
import { InsightsNextContentPanel } from './InsightsNextContentPanel'
import { PersonasPanel } from './PersonasPanel'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

type StudioGroup = 'pieces' | 'plan' | 'backstage'

/**
 * Superfícies de conteúdo da marca. Skills LLM rodam atrás das ações — sem aba Skills.
 * Personas ficam abertas; o restante monta só quando o grupo abre.
 */
export function ContentStudioSection({ brandId, notify }: Props) {
  const hub = contentStudioCopy.hub
  const [mounted, setMounted] = useState<Record<StudioGroup, boolean>>({
    pieces: false,
    plan: false,
    backstage: false,
  })

  const openGroup = (group: StudioGroup) => {
    setMounted((current) => (current[group] ? current : { ...current, [group]: true }))
  }

  return (
    <div className="mk-wizard-fields" data-content-studio-section={brandId}>
      <header className="mk-brand-settings__panel-heading">
        <h2>{hub.title}</h2>
        <p className="mk-muted">{hub.lede}</p>
      </header>
      <PersonasPanel brandId={brandId} />
      <details className="mk-advanced-fields mk-brand-disclosure" onToggle={(event) => { if (event.currentTarget.open) openGroup('pieces') }}>
        <summary>
          <span>
            <strong>Peças e formatos</strong>
            <small>Feed, reel, carrossel e ganchos</small>
          </span>
          <Plus aria-hidden="true" />
        </summary>
        {mounted.pieces ? (
          <div className="mk-brand-disclosure__content">
            <ContentPiecesPanel brandId={brandId} notify={notify} />
            <FormatsStudioPanel brandId={brandId} notify={notify} />
            <HookLibraryPanel brandId={brandId} notify={notify} />
          </div>
        ) : null}
      </details>
      <details className="mk-advanced-fields mk-brand-disclosure" onToggle={(event) => { if (event.currentTarget.open) openGroup('plan') }}>
        <summary>
          <span>
            <strong>Planejamento e grid</strong>
            <small>Calendário editorial e prévia do feed</small>
          </span>
          <Plus aria-hidden="true" />
        </summary>
        {mounted.plan ? (
          <div className="mk-brand-disclosure__content">
            <EditorialPlanningPanel brandId={brandId} notify={notify} />
            <GridAestheticPanel brandId={brandId} notify={notify} />
          </div>
        ) : null}
      </details>
      <details className="mk-advanced-fields mk-brand-disclosure" onToggle={(event) => { if (event.currentTarget.open) openGroup('backstage') }}>
        <summary>
          <span>
            <strong>Bastidores e insights</strong>
            <small>Cenas reais e ideias a partir da Meta</small>
          </span>
          <Plus aria-hidden="true" />
        </summary>
        {mounted.backstage ? (
          <div className="mk-brand-disclosure__content">
            <BastidoresPanel brandId={brandId} />
            <InsightsNextContentPanel brandId={brandId} notify={notify} />
          </div>
        ) : null}
      </details>
    </div>
  )
}
