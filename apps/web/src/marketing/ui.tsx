/* eslint-disable react-refresh/only-export-components */
import {
  ArrowRight,
  Check,
  CircleAlert,
  LoaderCircle,
  Plus,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link } from './routes'

export type Notice = {
  id: number
  message: string
  tone?: 'success' | 'error'
  href?: string
  actionLabel?: string
  sticky?: boolean
}
export type NotifyOptions = Pick<Notice, 'href' | 'actionLabel' | 'sticky'>
export type Notify = (message: string, tone?: Notice['tone'], options?: NotifyOptions) => void

export function Button({ className = '', variant = 'primary', loading, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
  loading?: boolean
}) {
  return (
    <button
      className={`mk-button mk-button--${variant} ${className}`}
      {...props}
      data-loading={loading || undefined}
      aria-busy={loading || props['aria-busy']}
      disabled={loading || props.disabled}
    >
      {loading ? <LoaderCircle className="mk-spin mk-button__loader" aria-hidden="true" /> : null}
      <span className="mk-button__content">{children}</span>
    </button>
  )
}

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="mk-page-header mk-reveal">
      <div>
        {eyebrow ? <p className="mk-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p className="mk-page-lede">{description}</p> : null}
      </div>
      {actions ? <div className="mk-page-actions">{actions}</div> : null}
    </header>
  )
}

export function Field({ label, hint, error, children, required }: {
  label: string
  hint?: string
  error?: string
  children: ReactNode
  required?: boolean
}) {
  return (
    <label className={`mk-field${error ? ' mk-field--invalid' : ''}`}>
      <span className="mk-field__label">{label}{required ? <sup> *</sup> : null}</span>
      {children}
      {error ? <span className="mk-field__error" role="alert">{error}</span> : null}
      {!error && hint ? <span className="mk-field__hint">{hint}</span> : null}
    </label>
  )
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="mk-input" {...props} />
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className="mk-input mk-textarea" {...props} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="mk-input mk-select" {...props} />
}

export function ChannelPicker({ value, options, onChange }: {
  value: string[]
  options: readonly string[]
  onChange: (next: string[]) => void
}) {
  return (
    <div className="mk-choice-grid">
      {options.map((item) => {
        const active = value.includes(item)
        return (
          <button
            type="button"
            key={item}
            className={`mk-choice ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange(active ? value.filter((entry) => entry !== item) : [...value, item])}
          >
            <span className="mk-choice__check">{active ? <Check aria-hidden="true" /> : null}</span>
            {item}
          </button>
        )
      })}
    </div>
  )
}

export function EmptyState({ icon: Icon = Sparkles, title, description, action, compact = false }: {
  icon?: LucideIcon
  title: string
  description: string
  action?: { href: string; label: string }
  compact?: boolean
}) {
  return (
    <div className={`mk-empty ${compact ? 'mk-empty--compact' : ''}`}>
      <div className="mk-empty__orbit" aria-hidden="true"><Icon /></div>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action ? (
        <Link href={action.href} className="mk-button mk-button--primary">
          <Plus aria-hidden="true" /><span>{action.label}</span>
        </Link>
      ) : null}
    </div>
  )
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="mk-skeleton" aria-label="Carregando">
      {Array.from({ length: rows }, (_, index) => <span key={index} />)}
    </div>
  )
}

export function InlineError({ message, details, retry }: {
  message: string
  details?: string[]
  retry?: () => void
}) {
  return (
    <div className="mk-inline-error" role="alert">
      <CircleAlert aria-hidden="true" />
      <div className="mk-inline-error__body">
        <span>{message}</span>
        {details?.length ? (
          <ul className="mk-inline-error__list">
            {details.map((detail) => <li key={detail}>{detail}</li>)}
          </ul>
        ) : null}
      </div>
      {retry ? <button type="button" onClick={retry}>Tentar de novo <ArrowRight /></button> : null}
    </div>
  )
}

export function ToastRegion({ notices, dismiss }: { notices: Notice[]; dismiss: (id: number) => void }) {
  return (
    <div className="mk-toast-region" aria-live="polite" aria-atomic="true">
      {notices.map((notice) => (
        <div key={notice.id} className={`mk-toast mk-toast--${notice.tone ?? 'success'}${notice.href ? ' has-action' : ''}`}>
          <span className="mk-toast__icon">{notice.tone === 'error' ? <CircleAlert /> : <Check />}</span>
          <div className="mk-toast__body">
            <span>{notice.message}</span>
            {notice.href && notice.actionLabel ? (
              <Link href={notice.href} className="mk-toast__action" onClick={() => dismiss(notice.id)}>
                {notice.actionLabel}
                <ArrowRight aria-hidden="true" />
              </Link>
            ) : null}
          </div>
          <button type="button" aria-label="Fechar aviso" onClick={() => dismiss(notice.id)}>×</button>
        </div>
      ))}
    </div>
  )
}

export function useAutoDismiss(notices: Notice[], dismiss: (id: number) => void) {
  useEffect(() => {
    const timers = notices
      .filter((notice) => !notice.sticky)
      .map((notice) => window.setTimeout(() => dismiss(notice.id), notice.href ? 10_000 : 4_200))
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [notices, dismiss])
}

export function Segmented({ value, onChange, options, idPrefix }: {
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  idPrefix?: string
}) {
  const generatedId = useId().replace(/:/g, '')
  const id = idPrefix ?? `segmented-${generatedId}`
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    onChange(options[nextIndex].value)
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus()
  }
  return (
    <div className="mk-segmented" role="tablist" aria-label="Visualização da campanha">
      {options.map((option, index) => (
        <button
          type="button"
          role="tab"
          id={`${id}-${option.value}-tab`}
          aria-controls={`${id}-${option.value}-panel`}
          aria-selected={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          key={option.value}
          className={value === option.value ? 'is-active' : ''}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
