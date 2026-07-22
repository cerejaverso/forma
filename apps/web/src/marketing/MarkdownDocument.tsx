import { Streamdown } from 'streamdown'
import 'streamdown/styles.css'

type MarkdownDocumentProps = {
  markdown: string
  animating?: boolean
  className?: string
  'aria-label'?: string
}

export function MarkdownDocument({
  markdown,
  animating = false,
  className = '',
  'aria-label': ariaLabel,
}: MarkdownDocumentProps) {
  return (
    <div className={`mkr-prose ${className}`.trim()} aria-label={ariaLabel}>
      <Streamdown
        mode={animating ? 'streaming' : 'static'}
        isAnimating={animating}
        caret={animating ? 'block' : undefined}
        parseIncompleteMarkdown={animating}
        controls={false}
      >
        {markdown}
      </Streamdown>
    </div>
  )
}
