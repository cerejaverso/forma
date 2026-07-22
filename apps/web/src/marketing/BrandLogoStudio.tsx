import {
  Check,
  ImagePlus,
  LoaderCircle,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { useId, useState, type ChangeEvent } from 'react'
import { marketingApi, toMessage } from './api'
import { Button, Textarea, type Notify } from './ui'
import type { Asset } from './types'

export type PendingLogo = {
  localId: string
  file: File
  name: string
  notes: string
  previewUrl: string
}

function logoSource(asset: Asset) {
  return asset.url ?? asset.contentUrl ?? asset.dataUrl
}

function logoFileType(asset: Asset) {
  const mime = asset.mimeType?.split('/').at(-1)?.replace('svg+xml', 'svg')
  return mime?.toUpperCase() ?? 'IMAGEM'
}

function fileLabel(file: File) {
  return file.name.replace(/\.[^.]+$/, '').trim() || file.name
}

async function readPreview(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(file)
  })
}

async function filesToPendingLogos(files: File[]) {
  const images = files.filter((file) => file.type.startsWith('image/'))
  return Promise.all(images.map(async (file) => ({
    localId: crypto.randomUUID(),
    file,
    name: fileLabel(file),
    notes: '',
    previewUrl: await readPreview(file),
  } satisfies PendingLogo)))
}

export function BrandLogoStudio({
  brandName,
  pending,
  saved,
  loadingSaved,
  savedError,
  principalId,
  notify,
  onPendingChange,
  onSavedChange,
}: {
  brandName: string
  pending: PendingLogo[]
  saved: Asset[]
  loadingSaved: boolean
  savedError: string
  principalId?: string
  notify: Notify
  onPendingChange: (next: PendingLogo[]) => void
  onSavedChange: (next: Asset[]) => void
}) {
  const inputId = useId()
  const [describingLocal, setDescribingLocal] = useState<string | null>(null)
  const [describingSaved, setDescribingSaved] = useState<string | null>(null)
  const [savingNotes, setSavingNotes] = useState<string | null>(null)
  const [promoting, setPromoting] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})

  const notesFor = (asset: Asset) => draftNotes[asset.id] ?? asset.notes ?? ''
  const notesDirty = (asset: Asset) => (
    Object.prototype.hasOwnProperty.call(draftNotes, asset.id) &&
    draftNotes[asset.id] !== (asset.notes ?? '')
  )

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    try {
      const next = await filesToPendingLogos(files)
      onPendingChange([...pending, ...next])
    } catch (error) {
      notify(toMessage(error), 'error')
    }
  }

  const describePending = async (item: PendingLogo) => {
    setDescribingLocal(item.localId)
    try {
      const description = await marketingApi.describeAssetImage({
        dataUrl: item.previewUrl,
        brandName: brandName || undefined,
      })
      onPendingChange(pending.map((entry) => (
        entry.localId === item.localId ? { ...entry, notes: description } : entry
      )))
      notify('Descrição técnica pronta. Ajuste se quiser antes de salvar.')
    } catch (error) {
      notify(toMessage(error), 'error')
    } finally {
      setDescribingLocal(null)
    }
  }

  const describeSaved = async (asset: Asset) => {
    setDescribingSaved(asset.id)
    try {
      const description = await marketingApi.describeAsset(asset.id, brandName || undefined)
      const updated = await marketingApi.updateAsset(asset.id, { notes: description })
      setDraftNotes((current) => {
        const next = { ...current }
        delete next[asset.id]
        return next
      })
      onSavedChange(saved.map((entry) => (entry.id === asset.id ? updated : entry)))
      notify('Descrição da logo atualizada com IA.')
    } catch (error) {
      notify(toMessage(error), 'error')
    } finally {
      setDescribingSaved(null)
    }
  }

  const saveNotes = async (asset: Asset) => {
    if (!notesDirty(asset)) return
    const notes = notesFor(asset).trim()
    setSavingNotes(asset.id)
    try {
      const updated = await marketingApi.updateAsset(asset.id, { notes })
      setDraftNotes((current) => {
        const next = { ...current }
        delete next[asset.id]
        return next
      })
      onSavedChange(saved.map((entry) => (entry.id === asset.id ? updated : entry)))
      notify('Descrição salva.')
    } catch (error) {
      notify(toMessage(error), 'error')
    } finally {
      setSavingNotes(null)
    }
  }

  const promote = async (asset: Asset) => {
    if (asset.id === principalId) return
    setPromoting(asset.id)
    try {
      const updated = await marketingApi.updateAsset(asset.id, { kind: 'logo' })
      onSavedChange(saved.map((entry) => {
        if (entry.id === updated.id) return updated
        if (entry.kind === 'logo') return { ...entry, kind: 'logo-variation' }
        return entry
      }))
      notify('Assinatura principal atualizada.')
    } catch (error) {
      notify(toMessage(error), 'error')
    } finally {
      setPromoting(null)
    }
  }

  const removeSaved = async (asset: Asset) => {
    setDeleting(asset.id)
    try {
      await marketingApi.deleteAsset(asset.id)
      onSavedChange(saved.filter((entry) => entry.id !== asset.id))
      notify('Logo removida.')
    } catch (error) {
      notify(toMessage(error), 'error')
    } finally {
      setDeleting(null)
    }
  }

  const total = pending.length + saved.length

  return (
    <div className="mk-logo-studio">
      <header className="mk-logo-studio__intro">
        <div>
          <strong>Logomarcas oficiais</strong>
          <small>
            Envie quantas variações precisar — símbolo, horizontal, clara ou escura.
            Cada uma leva uma descrição de uso para o assistente escolher a certa nos criativos.
          </small>
        </div>
        {total ? <span className="mk-logo-studio__count">{total} {total === 1 ? 'arquivo' : 'arquivos'}</span> : null}
      </header>

      <div className="mk-upload-zone mk-brand-logo-upload">
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          multiple
          onChange={(event) => { void handleFiles(event) }}
        />
        <label htmlFor={inputId}>
          <span><UploadCloud aria-hidden="true" /></span>
          <strong>Adicionar logomarcas</strong>
          <small>PNG, JPG, WebP ou SVG · várias de uma vez</small>
        </label>
      </div>

      {pending.length ? (
        <div className="mk-logo-studio__list" aria-label="Logos prontas para salvar">
          {pending.map((item, index) => {
            const becomesPrincipal = !saved.some((asset) => asset.kind === 'logo') && index === 0
            return (
              <article className="mk-logo-editor" key={item.localId}>
                <div className="mk-logo-editor__preview">
                  <img src={item.previewUrl} alt="" />
                  <span>{becomesPrincipal ? 'Principal ao salvar' : 'Variação'}</span>
                </div>
                <div className="mk-logo-editor__body">
                  <label className="mk-logo-editor__name">
                    <span>Nome</span>
                    <input
                      value={item.name}
                      onChange={(event) => onPendingChange(pending.map((entry) => (
                        entry.localId === item.localId ? { ...entry, name: event.target.value } : entry
                      )))}
                      placeholder="Ex.: Símbolo monocromático"
                    />
                  </label>
                  <label className="mk-logo-editor__notes">
                    <span>Descrição de uso</span>
                    <Textarea
                      rows={3}
                      value={item.notes}
                      onChange={(event) => onPendingChange(pending.map((entry) => (
                        entry.localId === item.localId ? { ...entry, notes: event.target.value } : entry
                      )))}
                      placeholder="Quando usar, fundo ideal, restrições… ou gere com IA."
                    />
                  </label>
                  <div className="mk-logo-editor__actions">
                    <Button
                      type="button"
                      variant="secondary"
                      className="mk-logo-describe"
                      loading={describingLocal === item.localId}
                      onClick={() => { void describePending(item) }}
                    >
                      <Sparkles aria-hidden="true" className="mk-logo-describe__spark" />
                      Descrever com IA
                    </Button>
                    <button
                      type="button"
                      className="mk-logo-editor__remove"
                      onClick={() => onPendingChange(pending.filter((entry) => entry.localId !== item.localId))}
                      aria-label={`Remover ${item.name}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : null}

      {loadingSaved ? (
        <div className="mk-saved-logo-loading" aria-label="Carregando logos salvas">
          <span /><span /><span />
        </div>
      ) : saved.length ? (
        <div className="mk-logo-studio__saved">
          <div className="mk-saved-logo-heading">
            <span><Check aria-hidden="true" /></span>
            <div>
              <strong>Já na marca</strong>
              <small>Edite a descrição ou regenere com IA — o assistente usa isso na hora do criativo.</small>
            </div>
          </div>
          <div className="mk-logo-studio__list">
            {saved.map((asset) => {
              const source = logoSource(asset)
              const isPrincipal = asset.id === principalId
              const dirty = notesDirty(asset)
              return (
                <article className={`mk-logo-editor${isPrincipal ? ' is-principal' : ''}`} key={asset.id}>
                  <div className="mk-logo-editor__preview">
                    {source ? (
                      <img
                        src={source}
                        alt={asset.name}
                        data-previewable="true"
                        data-preview-src={source}
                        data-preview-name={asset.name}
                        data-preview-meta={`${isPrincipal ? 'Logo principal' : 'Variação'} · ${logoFileType(asset)}`}
                        data-download-url={source}
                      />
                    ) : <ImagePlus aria-hidden="true" />}
                    {isPrincipal ? <span>Principal</span> : null}
                  </div>
                  <div className="mk-logo-editor__body">
                    <div className="mk-logo-editor__meta">
                      <strong title={asset.name}>{asset.name}</strong>
                      <small>{isPrincipal ? 'Assinatura principal' : 'Variação oficial'} · {logoFileType(asset)}</small>
                    </div>
                    <label className="mk-logo-editor__notes">
                      <span>Descrição de uso</span>
                      <Textarea
                        rows={3}
                        value={notesFor(asset)}
                        onChange={(event) => setDraftNotes((current) => ({
                          ...current,
                          [asset.id]: event.target.value,
                        }))}
                        onBlur={() => { void saveNotes(asset) }}
                        placeholder="Quando usar esta variação nos criativos."
                      />
                    </label>
                    <div className="mk-logo-editor__actions">
                      <Button
                        type="button"
                        variant="secondary"
                        className="mk-logo-describe"
                        loading={describingSaved === asset.id}
                        onClick={() => { void describeSaved(asset) }}
                      >
                        <Sparkles aria-hidden="true" className="mk-logo-describe__spark" />
                        {asset.notes?.trim() ? 'Regenerar descrição' : 'Descrever com IA'}
                      </Button>
                      {dirty ? (
                        <Button
                          type="button"
                          variant="quiet"
                          loading={savingNotes === asset.id}
                          onClick={() => { void saveNotes(asset) }}
                        >
                          Salvar
                        </Button>
                      ) : null}
                      {!isPrincipal ? (
                        <Button
                          type="button"
                          variant="quiet"
                          loading={promoting === asset.id}
                          onClick={() => { void promote(asset) }}
                        >
                          <Star aria-hidden="true" />
                          Tornar principal
                        </Button>
                      ) : null}
                      <button
                        type="button"
                        className="mk-logo-editor__remove"
                        disabled={deleting === asset.id}
                        onClick={() => { void removeSaved(asset) }}
                        aria-label={`Remover ${asset.name}`}
                      >
                        {deleting === asset.id
                          ? <LoaderCircle className="mk-spin" aria-hidden="true" />
                          : <Trash2 aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      ) : null}

      {savedError ? (
        <p className="mk-saved-logo-error">
          As logos foram salvas, mas a prévia não atualizou. Salve novamente para tentar recarregar.
        </p>
      ) : null}
    </div>
  )
}
