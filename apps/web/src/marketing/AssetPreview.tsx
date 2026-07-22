import { Download, ExternalLink, Maximize2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from './routes'

type PreviewAsset = {
  src: string
  name: string
  downloadUrl?: string
  studioUrl?: string
  meta?: string
}

function filenameFor(name: string, blob: Blob) {
  const safeName = name.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'criativo'
  if (/\.[a-z0-9]{2,5}$/i.test(safeName)) return safeName
  const subtype = blob.type.split('/')[1]
  const extension = blob.type === 'image/jpeg' ? 'jpg' : subtype === 'svg+xml' ? 'svg' : subtype || 'png'
  return `${safeName}.${extension}`
}

async function downloadAsset(url: string, name: string) {
  const response = await fetch(url, { credentials: 'include' })
  if (!response.ok) throw new Error('Não foi possível preparar o download.')
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filenameFor(name, blob)
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000)
}

function previewFromElement(element: HTMLElement): PreviewAsset | null {
  const image = element instanceof HTMLImageElement ? element : element.querySelector('img')
  const src = element.dataset.previewSrc || image?.currentSrc || image?.src
  if (!src) return null
  return {
    src,
    name: element.dataset.previewName || image?.alt || 'Criativo',
    downloadUrl: element.dataset.downloadUrl || src,
    studioUrl: element.dataset.studioUrl,
    meta: element.dataset.previewMeta,
  }
}

export function AssetPreviewProvider({ children }: { children: ReactNode }) {
  const [preview, setPreview] = useState<PreviewAsset | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)

  const close = useCallback(() => {
    dialogRef.current?.close()
    setPreview(null)
    setError('')
  }, [])

  useEffect(() => {
    const openFromEvent = (event: MouseEvent, mode: 'click' | 'double') => {
      if (!(event.target instanceof Element)) return
      const trigger = event.target.closest<HTMLElement>('[data-previewable="true"]')
      if (!trigger) return
      const previewMode = trigger.dataset.previewOn === 'double' ? 'double' : 'click'
      if (previewMode !== mode) return
      const next = previewFromElement(trigger)
      if (!next) return
      event.preventDefault()
      event.stopPropagation()
      setPreview(next)
    }
    const handleClick = (event: MouseEvent) => openFromEvent(event, 'click')
    const handleDoubleClick = (event: MouseEvent) => openFromEvent(event, 'double')
    document.addEventListener('click', handleClick, true)
    document.addEventListener('dblclick', handleDoubleClick, true)
    return () => {
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('dblclick', handleDoubleClick, true)
    }
  }, [])

  useEffect(() => {
    if (!preview || !dialogRef.current || dialogRef.current.open) return
    dialogRef.current.showModal()
  }, [preview])

  const download = async () => {
    if (!preview?.downloadUrl) return
    setDownloading(true)
    setError('')
    try {
      await downloadAsset(preview.downloadUrl, preview.name)
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Não foi possível baixar este criativo.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      {children}
      <dialog
        ref={dialogRef}
        className="mk-lightbox"
        onClose={() => { setPreview(null); setError('') }}
        onClick={(event) => { if (event.target === event.currentTarget) close() }}
        aria-labelledby="mk-lightbox-title"
      >
        {preview ? (
          <div className="mk-lightbox__panel">
            <header>
              <span className="mk-lightbox__mark"><Maximize2 aria-hidden="true" /></span>
              <span><small>Prévia do criativo</small><strong id="mk-lightbox-title">{preview.name}</strong>{preview.meta ? <em>{preview.meta}</em> : null}</span>
              <button type="button" onClick={close} aria-label="Fechar prévia"><X /></button>
            </header>
            <div className="mk-lightbox__stage"><img src={preview.src} alt={preview.name} /></div>
            <footer>
              <span>{error || 'Imagem em resolução original.'}</span>
              <div>
                {preview.studioUrl ? <Link href={preview.studioUrl} className="mk-button mk-button--secondary" onClick={close}><ExternalLink /><span>Editar no Studio</span></Link> : null}
                <button type="button" className="mk-button mk-button--primary" onClick={() => void download()} disabled={downloading}><Download /><span>{downloading ? 'Preparando…' : 'Baixar criativo'}</span></button>
              </div>
            </footer>
          </div>
        ) : null}
      </dialog>
    </>
  )
}
