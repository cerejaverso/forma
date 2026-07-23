import { BastidoresPanel } from './BastidoresPanel'
import { ContentPiecesPanel } from './ContentPiecesPanel'
import { contentStudioCopy } from './copy'
import { PersonasPanel } from './PersonasPanel'

type Props = {
  brandId: string
}

/**
 * Seção leve de Content Studio no Brand Settings — personas, bastidores e peças.
 */
export function ContentStudioSection({ brandId }: Props) {
  const hub = contentStudioCopy.hub

  return (
    <div className="mk-stack" data-content-studio-section={brandId}>
      <header className="mk-brand-settings__panel-heading">
        <p className="mk-eyebrow">{hub.eyebrow}</p>
        <h2>{hub.title}</h2>
        <p className="mk-muted">{hub.lede}</p>
      </header>
      <PersonasPanel brandId={brandId} />
      <BastidoresPanel brandId={brandId} />
      <ContentPiecesPanel brandId={brandId} />
    </div>
  )
}
