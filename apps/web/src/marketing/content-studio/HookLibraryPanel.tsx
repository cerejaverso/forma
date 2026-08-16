import type { HookLibraryItem } from '@forma/contracts'
import { useEffect, useState, type FormEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { Button, InlineError, Input, type Notify } from '../ui'
import { contentStudioCopy } from './copy'

type Props = {
  brandId: string
  notify?: Notify
}

export function HookLibraryPanel({ brandId, notify }: Props) {
  const [hooks, setHooks] = useState<HookLibraryItem[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const copy = contentStudioCopy.hooks

  async function refresh() {
    setHooks(await marketingApi.listHooks(brandId))
  }

  useEffect(() => {
    let active = true
    refresh()
      .catch((err) => { if (active) setError(toMessage(err)) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId])

  async function onSave(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    setBusy(true)
    setError('')
    try {
      await marketingApi.upsertHook(brandId, {
        hook: draft.trim(),
        source: 'manual',
        status: 'usable',
      })
      setDraft('')
      await refresh()
      notify?.(copy.saved, 'success')
    } catch (err) {
      const message = toMessage(err)
      setError(message)
      notify?.(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel mk-reveal" aria-labelledby="hook-library-title">
      <header className="mk-page-header">
        <div>
          <p className="mk-eyebrow">{copy.eyebrow}</p>
          <h2 id="hook-library-title">{copy.title}</h2>
          <p className="mk-page-lede">{copy.lede}</p>
        </div>
      </header>

      <div className="mk-wizard-fields">
        {error ? <InlineError message={error} /> : null}
        <form className="mk-page-actions" onSubmit={(event) => void onSave(event)}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={copy.placeholder}
          />
          <Button type="submit" disabled={busy}>{copy.saveCta}</Button>
        </form>
        {hooks.length === 0 ? (
          <p className="mk-muted">{copy.empty}</p>
        ) : (
          <ul className="mk-stack--list">
            {hooks.map((hook) => (
              <li key={hook.id}>
                {hook.hook}
                <small className="mk-muted"> · {hook.status}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
