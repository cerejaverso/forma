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

/**
 * Superfícies de conteúdo da marca. Skills LLM rodam atrás das ações — sem aba Skills.
 */
export function ContentStudioSection({ brandId, notify }: Props) {
  const hub = contentStudioCopy.hub

  return (
    <div className="mk-wizard-fields" data-content-studio-section={brandId}>
      <header className="mk-brand-settings__panel-heading">
        <p className="mk-eyebrow">{hub.eyebrow}</p>
        <h2>{hub.title}</h2>
        <p className="mk-muted">{hub.lede}</p>
      </header>
      <PersonasPanel brandId={brandId} />
      <BastidoresPanel brandId={brandId} />
      <ContentPiecesPanel brandId={brandId} notify={notify} />
      <EditorialPlanningPanel brandId={brandId} notify={notify} />
      <FormatsStudioPanel brandId={brandId} notify={notify} />
      <HookLibraryPanel brandId={brandId} notify={notify} />
      <GridAestheticPanel brandId={brandId} notify={notify} />
      <InsightsNextContentPanel brandId={brandId} notify={notify} />
    </div>
  )
}
