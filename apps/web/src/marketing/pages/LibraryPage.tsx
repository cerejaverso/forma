import { Images, Plus, Trash2, UploadCloud, WandSparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { marketingApi, toMessage } from '../api'
import { setActiveBrand } from '../activeBrand'
import { ACCEPTED_IMAGE_TYPES, prepareAsset } from '../files'
import { Link } from '../routes'
import { ASSET_KIND_LABEL, type Asset, type AssetKind, type Brand } from '../types'
import { Button, EmptyState, InlineError, PageHeader, Select, Skeleton, type Notify } from '../ui'

const FILTERS: Array<'all' | AssetKind> = ['all', 'product', 'reference', 'logo', 'generated', 'campaign-creative']

function assetSource(asset: Asset) {
  return asset.url ?? asset.contentUrl ?? asset.dataUrl
}

export function LibraryPage({ notify }: { notify: Notify }) {
  const [brands, setBrands] = useState<Brand[]>([])
  const [brandId, setBrandId] = useState(() => new URLSearchParams(location.search).get('brand') ?? '')
  const [assets, setAssets] = useState<Asset[]>([])
  const [filter, setFilter] = useState<'all' | AssetKind>('all')
  const [uploadKind, setUploadKind] = useState<AssetKind>('product')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    marketingApi.brands()
      .then((loaded) => {
        setBrands(loaded)
        setBrandId((current) => current || loaded[0]?.id || '')
      })
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [])

  const loadAssets = () => {
    if (!brandId) {
      setAssets([])
      return
    }
    setLoading(true)
    setError('')
    const active = brands.find((brand) => brand.id === brandId)
    if (active) setActiveBrand({ id: active.id, name: active.name })
    marketingApi.assets(brandId)
      .then(setAssets)
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!brandId) return
    const active = brands.find((brand) => brand.id === brandId)
    if (active) setActiveBrand({ id: active.id, name: active.name })
    marketingApi.assets(brandId)
      .then(setAssets)
      .catch((loadError) => setError(toMessage(loadError)))
      .finally(() => setLoading(false))
  }, [brandId, brands])

  const upload = async (files: File[]) => {
    if (!brandId || !files.length) return
    setUploading(true)
    setError('')
    try {
      const created = await Promise.all(files.map(async (file) => marketingApi.createAsset(brandId, await prepareAsset(file, uploadKind))))
      setAssets((current) => [...created, ...current])
      notify(`${created.length} ${created.length === 1 ? 'ativo encontrou' : 'ativos encontraram'} seu lugar.`)
    } catch (uploadError) {
      const message = toMessage(uploadError)
      setError(message)
      notify(message, 'error')
    } finally {
      setUploading(false)
      setDragging(false)
    }
  }

  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    void upload(Array.from(event.target.files ?? []))
    event.target.value = ''
  }

  const remove = async (asset: Asset) => {
    if (!confirm(`Remover “${asset.name}” da biblioteca?`)) return
    try {
      await marketingApi.deleteAsset(asset.id)
      setAssets((current) => current.filter((entry) => entry.id !== asset.id))
      notify('Ativo removido da biblioteca.')
    } catch (removeError) {
      notify(toMessage(removeError), 'error')
    }
  }

  const visibleAssets = useMemo(() => filter === 'all' ? assets : assets.filter((asset) => asset.kind === filter), [assets, filter])

  return (
    <div className="mk-page">
      <PageHeader
        eyebrow="Memória visual"
        title="Biblioteca"
        description="Produtos, referências e resultados do estúdio prontos para entrar em campanha."
        actions={brands.length ? <Button type="button" onClick={() => fileInput.current?.click()} loading={uploading}><Plus /><span>Adicionar ativos</span></Button> : undefined}
      />

      {error ? <InlineError message={error} retry={loadAssets} /> : null}

      {!loading && !brands.length ? (
        <EmptyState icon={Images} title="Ativos precisam de uma casa" description="Crie uma marca primeiro; depois reúna produtos, logos e referências nela." action={{ href: '/app/brands/new', label: 'Criar marca' }} />
      ) : (
        <>
          <div className="mk-library-toolbar mk-reveal mk-reveal--delay">
            <label><span>Marca</span><Select value={brandId} onChange={(event) => { setLoading(true); setBrandId(event.target.value) }}>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</Select></label>
            <div className="mk-filter-tabs" role="tablist" aria-label="Tipo de ativo">
              {FILTERS.map((kind) => <button type="button" role="tab" aria-selected={filter === kind} className={filter === kind ? 'is-active' : ''} onClick={() => setFilter(kind)} key={kind}>{kind === 'all' ? `Todos · ${assets.length}` : ASSET_KIND_LABEL[kind]}</button>)}
            </div>
          </div>

          <div
            className={`mk-asset-drop ${dragging ? 'is-dragging' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); void upload(Array.from(event.dataTransfer.files)) }}
          >
            <input ref={fileInput} type="file" accept={ACCEPTED_IMAGE_TYPES} multiple onChange={handleFiles} />
            <UploadCloud />
            <span><strong>{dragging ? 'Pode soltar — a gente organiza.' : 'Arraste imagens para adicionar'}</strong><small>ou escolha o tipo e selecione no seu dispositivo</small></span>
            <Select value={uploadKind} onChange={(event) => setUploadKind(event.target.value as AssetKind)} onClick={(event) => event.stopPropagation()}>{Object.entries(ASSET_KIND_LABEL).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</Select>
          </div>

          {loading ? <Skeleton rows={6} /> : visibleAssets.length ? (
            <div className="mk-asset-grid mk-reveal">
              {visibleAssets.map((asset) => (
                <article className="mk-asset-card" key={asset.id}>
                  <div className="mk-asset-card__image">
                    {assetSource(asset) ? <img
                      src={assetSource(asset)}
                      alt={asset.name}
                      data-previewable="true"
                      data-preview-src={assetSource(asset)}
                      data-preview-name={asset.name}
                      data-preview-meta={`${ASSET_KIND_LABEL[asset.kind] ?? asset.kind}${asset.width && asset.height ? ` · ${asset.width} × ${asset.height}` : ''}`}
                      data-download-url={assetSource(asset)}
                      data-studio-url={`/app/studio?brand=${brandId}&creative=${asset.id}`}
                    /> : <div className="mk-asset-card__fallback"><Images /></div>}
                    <span>{ASSET_KIND_LABEL[asset.kind] ?? asset.kind}</span>
                    <button type="button" onClick={() => void remove(asset)} aria-label={`Remover ${asset.name}`}><Trash2 /></button>
                  </div>
                  <div><strong title={asset.name}>{asset.name}</strong><small>{asset.width && asset.height ? `${asset.width} × ${asset.height}` : asset.mimeType ?? 'imagem'}</small></div>
                </article>
              ))}
              <button type="button" className="mk-asset-card mk-asset-card--add" onClick={() => fileInput.current?.click()}><span><Plus /></span><strong>Adicionar mais</strong><small>Produtos ou referências</small></button>
            </div>
          ) : (
            <EmptyState compact icon={Images} title={filter === 'all' ? 'O primeiro ativo abre possibilidades' : `Nenhum item em ${filter === 'generated' ? 'gerados' : ASSET_KIND_LABEL[filter].toLowerCase()}`} description="Envie fotos de produto, referências ou logos; elas ficam prontas para qualquer campanha." />
          )}

          {assets.length ? <div className="mk-library-studio-cta"><span><WandSparkles /><span><strong>Quer criar algo novo com esses ativos?</strong><small>Abra o canvas e combine referências, produto, câmera e luz.</small></span></span><Link href="/app/studio" className="mk-button mk-button--secondary"><span>Abrir Image Studio</span></Link></div> : null}
        </>
      )}
    </div>
  )
}
