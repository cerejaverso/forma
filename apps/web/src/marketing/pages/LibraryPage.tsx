import { Images, Trash2, UploadCloud, WandSparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useSearchParams } from 'react-router'
import { marketingApi, toMessage } from '../api'
import { isAllBrandsScope, setActiveBrand, useActiveBrand } from '../activeBrand'
import { ACCEPTED_IMAGE_TYPES, prepareAsset } from '../files'
import { Link } from '../routes'
import { ASSET_KIND_LABEL, type Asset, type AssetKind, type Brand } from '../types'
import { EmptyState, InlineError, PageHeader, Select, Skeleton, type Notify } from '../ui'

const FILTERS: Array<'all' | AssetKind> = ['all', 'product', 'reference', 'logo', 'generated', 'campaign-creative']

function assetSource(asset: Asset) {
  return asset.url ?? asset.contentUrl ?? asset.dataUrl
}

export function LibraryPage({ notify }: { notify: Notify }) {
  const selectedBrand = useActiveBrand()
  const [searchParams] = useSearchParams()
  const [brands, setBrands] = useState<Brand[]>([])
  const [brandsReady, setBrandsReady] = useState(false)
  const queryBrand = searchParams.get('brand') ?? ''
  const allBrands = !queryBrand && (!selectedBrand || isAllBrandsScope(selectedBrand))
  const brandId = queryBrand || (isAllBrandsScope(selectedBrand) ? '' : selectedBrand?.id) || ''
  const canUpload = Boolean(brandId) && !allBrands
  const [assets, setAssets] = useState<Asset[]>([])
  const [assetsBrandId, setAssetsBrandId] = useState('')
  const brandIdsKey = brands.map((brand) => brand.id).join(',')
  const scopeKey = queryBrand || brandId || (allBrands && brandsReady ? `all:${brandIdsKey}` : '')
  const [filter, setFilter] = useState<'all' | AssetKind>('all')
  const [uploadKind, setUploadKind] = useState<AssetKind>('product')
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = 'Biblioteca · Forma'
    return () => {
      document.title = 'Forma'
    }
  }, [])

  useEffect(() => {
    let active = true
    marketingApi.brands()
      .then((loaded) => {
        if (!active) return
        setBrands(loaded)
        setBrandsReady(true)
      })
      .catch((loadError) => {
        if (!active) return
        setError(toMessage(loadError))
        setBrandsReady(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!brandsReady || !scopeKey) return
    let active = true
    const load = allBrands
      ? Promise.all(brands.map((brand) => marketingApi.assets(brand.id))).then((groups) => groups.flat())
      : marketingApi.assets(brandId)
    load
      .then((next) => {
        if (!active) return
        setAssets(next)
        setAssetsBrandId(scopeKey)
        setError('')
      })
      .catch((loadError) => {
        if (!active) return
        setError(toMessage(loadError))
        setAssetsBrandId(scopeKey)
      })
    return () => { active = false }
  }, [allBrands, brandId, brands, brandsReady, scopeKey])

  useEffect(() => {
    if (!queryBrand) return
    const pinned = brands.find((brand) => brand.id === queryBrand)
    if (!pinned) return
    setActiveBrand({
      id: pinned.id,
      name: pinned.name,
      researchStatus: pinned.research?.status,
      researchReviewStatus: pinned.research?.reviewStatus,
    })
  }, [queryBrand, brands])

  const retryAssets = () => {
    if (!scopeKey) return
    setError('')
    setAssetsBrandId('')
    const load = allBrands
      ? Promise.all(brands.map((brand) => marketingApi.assets(brand.id))).then((groups) => groups.flat())
      : marketingApi.assets(brandId)
    load
      .then((next) => {
        setAssets(next)
        setAssetsBrandId(scopeKey)
      })
      .catch((loadError) => {
        setError(toMessage(loadError))
        setAssetsBrandId(scopeKey)
      })
  }

  const upload = async (files: File[]) => {
    if (!canUpload || !files.length) return
    setUploading(true)
    setError('')
    try {
      const created = await Promise.all(files.map(async (file) => marketingApi.createAsset(brandId, await prepareAsset(file, uploadKind))))
      setAssets((current) => [...created, ...current])
      notify(created.length === 1 ? '1 imagem adicionada.' : `${created.length} imagens adicionadas.`)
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
      notify('Ativo removido.')
    } catch (removeError) {
      notify(toMessage(removeError), 'error')
    }
  }

  const visibleAssets = useMemo(() => filter === 'all' ? assets : assets.filter((asset) => asset.kind === filter), [assets, filter])
  const assetsPending = Boolean(scopeKey) && assetsBrandId !== scopeKey
  const loading = !brandsReady || assetsPending
  const emptyFilterLabel = filter === 'all'
    ? null
    : (ASSET_KIND_LABEL[filter] ?? filter).toLowerCase()

  return (
    <div className="mk-page">
      <PageHeader
        title="Biblioteca"
        description={allBrands
          ? 'Produtos, logos e referências de todas as marcas — prontos para campanha e estúdio.'
          : 'Produtos, logos e referências desta marca — prontos para campanha e estúdio.'}
      />

      {error ? <InlineError message={error} retry={retryAssets} /> : null}

      {!loading && !brands.length ? (
        <EmptyState
          icon={Images}
          title="A biblioteca precisa de uma marca"
          description="Crie a primeira marca; depois reúna produtos, logos e referências nela."
          action={{ href: '/app/brands/new', label: 'Criar primeira marca' }}
        />
      ) : (
        <>
          <div className="mk-library-toolbar mk-reveal">
            <div className="mk-filter-tabs" role="tablist" aria-label="Tipo de ativo">
              {FILTERS.map((kind) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === kind}
                  className={filter === kind ? 'is-active' : ''}
                  onClick={() => setFilter(kind)}
                  key={kind}
                >
                  {kind === 'all' ? `Todos · ${assets.length}` : ASSET_KIND_LABEL[kind]}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`mk-asset-drop${dragging ? ' is-dragging' : ''}${uploading ? ' is-busy' : ''}${canUpload ? '' : ' is-locked'}`}
            onDragOver={(event) => { if (!canUpload) return; event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); if (canUpload) void upload(Array.from(event.dataTransfer.files)) }}
            onClick={(event) => {
              if (!canUpload || (event.target as HTMLElement).closest('select, button')) return
              fileInput.current?.click()
            }}
          >
            <input ref={fileInput} type="file" accept={ACCEPTED_IMAGE_TYPES} multiple onChange={handleFiles} disabled={uploading || !canUpload} />
            <UploadCloud aria-hidden="true" />
            <span>
              <strong>{uploading ? 'Enviando…' : dragging ? 'Solte para adicionar' : canUpload ? 'Arraste imagens ou clique para escolher' : 'Selecione uma marca para enviar'}</strong>
              <small>{canUpload ? 'Produto, logo ou referência — escolha o tipo ao lado.' : 'Escolha uma marca no seletor acima para enviar arquivos.'}</small>
            </span>
            <Select
              value={uploadKind}
              aria-label="Tipo do ativo"
              disabled={!canUpload}
              onChange={(event) => setUploadKind(event.target.value as AssetKind)}
              onClick={(event) => event.stopPropagation()}
            >
              {Object.entries(ASSET_KIND_LABEL).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            </Select>
          </div>

          {loading ? <Skeleton rows={6} /> : visibleAssets.length ? (
            <div className="mk-asset-grid mk-reveal">
              {visibleAssets.map((asset) => {
                const src = assetSource(asset)
                return (
                  <article className="mk-asset-card" key={asset.id}>
                    <div className="mk-asset-card__image">
                      {src ? (
                        <img
                          src={src}
                          alt={asset.name}
                          loading="lazy"
                          decoding="async"
                          data-previewable="true"
                          data-preview-src={src}
                          data-preview-name={asset.name}
                          data-preview-meta={`${ASSET_KIND_LABEL[asset.kind] ?? asset.kind}${asset.width && asset.height ? ` · ${asset.width} × ${asset.height}` : ''}`}
                          data-download-url={src}
                          data-studio-url={`/app/studio?brand=${asset.brandId}&creative=${asset.id}`}
                        />
                      ) : <div className="mk-asset-card__fallback"><Images /></div>}
                      <span>{ASSET_KIND_LABEL[asset.kind] ?? asset.kind}</span>
                      <button type="button" onClick={() => void remove(asset)} aria-label={`Remover ${asset.name}`}><Trash2 /></button>
                    </div>
                    <div>
                      <strong title={asset.name}>{asset.name}</strong>
                      <small>{asset.width && asset.height ? `${asset.width} × ${asset.height}` : asset.mimeType ?? 'imagem'}</small>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <EmptyState
              compact
              icon={Images}
              title={filter === 'all' ? 'Nenhum ativo ainda' : `Nenhum item em ${emptyFilterLabel}`}
              description="Envie fotos de produto, logo ou referências. Elas entram nas campanhas e no Image Studio."
            />
          )}

          {assets.length ? (
            <p className="mk-library-studio-cta">
              <Link href={brandId ? `/app/studio?brand=${brandId}` : '/app/studio'} className="mk-button mk-button--quiet">
                <WandSparkles aria-hidden="true" /><span>Image Studio</span>
              </Link>
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
