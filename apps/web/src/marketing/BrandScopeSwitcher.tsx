import { Check, ChevronDown, Layers, LoaderCircle, Palette } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import {
  ALL_BRANDS_SCOPE,
  isAllBrandsScope,
  setActiveBrand,
  setAllBrandsScope,
  useActiveBrand,
} from './activeBrand'
import { marketingApi } from './api'
import { Link } from './routes'
import type { Brand } from './types'

export function BrandScopeSwitcher() {
  const activeBrand = useActiveBrand()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const rootRef = useRef<HTMLDetailsElement>(null)
  const optionsRef = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIdRef = useRef('')
  const brandsRef = useRef<Brand[]>([])
  const [open, setOpen] = useState(false)
  const [brands, setBrands] = useState<Brand[]>([])
  const listId = useId()
  const concrete = Boolean(activeBrand && !isAllBrandsScope(activeBrand))
  const researchBusy = concrete && activeBrand?.researchStatus === 'running'
  const researchReady = concrete && activeBrand?.researchStatus === 'ready' && activeBrand.researchReviewStatus !== 'approved'
  const researchTone = researchBusy ? 'running' : researchReady ? 'ready' : null
  const selectedId = activeBrand?.id ?? ''
  const selectedName = activeBrand?.name || 'Escolha uma marca'
  const label = researchBusy
    ? 'Processando contexto'
    : researchReady
      ? 'Pronto para revisar'
      : 'Marca selecionada'
  const lastIndex = brands.length
  selectedIdRef.current = selectedId
  brandsRef.current = brands

  useEffect(() => {
    let active = true
    marketingApi.brands()
      .then((loaded) => { if (active) setBrands(loaded) })
      .catch(() => { if (active) setBrands([]) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!open) return
    let active = true
    marketingApi.brands()
      .then((loaded) => { if (active) setBrands(loaded) })
      .catch(() => undefined)
    document.querySelectorAll('details[open]').forEach((node) => {
      if (node !== rootRef.current) node.removeAttribute('open')
    })
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    const currentId = selectedIdRef.current
    const currentBrands = brandsRef.current
    const selectedIndex = !currentId || currentId === ALL_BRANDS_SCOPE.id
      ? 0
      : Math.max(0, currentBrands.findIndex((brand) => brand.id === currentId) + 1)
    const focusTimer = window.setTimeout(() => optionsRef.current[selectedIndex]?.focus(), 20)
    return () => {
      active = false
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(focusTimer)
    }
  }, [open])

  const clearLibraryBrandQuery = () => {
    if (!pathname.startsWith('/app/library') || !searchParams.has('brand')) return
    const next = new URLSearchParams(searchParams)
    next.delete('brand')
    setSearchParams(next, { replace: true })
  }

  const chooseBrand = (brand: Brand) => {
    setActiveBrand({
      id: brand.id,
      name: brand.name,
      researchStatus: brand.research?.status,
      researchReviewStatus: brand.research?.reviewStatus,
    })
    clearLibraryBrandQuery()
    setOpen(false)
  }

  const chooseAll = () => {
    setAllBrandsScope()
    clearLibraryBrandQuery()
    setOpen(false)
  }

  const moveFocus = (from: number, delta: number) => {
    const count = lastIndex + 1
    const next = (from + delta + count) % count
    optionsRef.current[next]?.focus()
  }

  const onOptionKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(index, 1) }
    if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(index, -1) }
    if (event.key === 'Home') { event.preventDefault(); optionsRef.current[0]?.focus() }
    if (event.key === 'End') { event.preventDefault(); optionsRef.current[lastIndex]?.focus() }
  }

  return (
    <details
      ref={rootRef}
      className={`mk-brand-scope has-brand${researchTone ? ` is-${researchTone}` : ''}`}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary
        className={`mk-brand-context${researchTone ? ` is-${researchTone}` : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Selecionar marca. Atual: ${selectedName}`}
        title={label}
      >
        <span className="mk-brand-context__signal">
          {researchBusy
            ? <LoaderCircle className="mk-spin" aria-hidden="true" />
            : isAllBrandsScope(activeBrand)
              ? <Layers aria-hidden="true" />
              : <Palette aria-hidden="true" />}
        </span>
        <span>
          <small>{label}</small>
          <strong key={selectedId || 'empty'} className="mk-brand-context__name">{selectedName}</strong>
        </span>
        <span className="mk-brand-context__meta">
          {researchBusy || researchReady ? <span className="mk-brand-context__pulse" aria-hidden="true" /> : null}
          <ChevronDown className="mk-brand-context__chevron" aria-hidden="true" />
        </span>
      </summary>

      <div className="mk-brand-scope__panel" id={listId} role="menu" aria-label="Marcas">
        <button
          type="button"
          role="menuitemradio"
          aria-checked={isAllBrandsScope(activeBrand)}
          className={`mk-brand-scope__option${isAllBrandsScope(activeBrand) ? ' is-selected' : ''}`}
          style={{ '--i': 0 } as CSSProperties}
          ref={(node) => { optionsRef.current[0] = node }}
          onClick={chooseAll}
          onKeyDown={(event) => onOptionKey(event, 0)}
        >
          <span className="mk-brand-scope__glyph mk-brand-scope__glyph--all"><Layers aria-hidden="true" /></span>
          <span className="mk-brand-scope__copy">
            <strong>Todas as marcas</strong>
            <small>Biblioteca e campanhas juntas</small>
          </span>
          {isAllBrandsScope(activeBrand) ? <Check aria-hidden="true" /> : <span className="mk-brand-scope__check" aria-hidden="true" />}
        </button>

        {brands.length ? <div className="mk-brand-scope__rule" /> : null}

        {brands.map((brand, index) => {
          const selected = selectedId === brand.id
          const optionIndex = index + 1
          return (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              className={`mk-brand-scope__option${selected ? ' is-selected' : ''}`}
              style={{ '--i': optionIndex } as CSSProperties}
              key={brand.id}
              ref={(node) => { optionsRef.current[optionIndex] = node }}
              onClick={() => chooseBrand(brand)}
              onKeyDown={(event) => onOptionKey(event, optionIndex)}
            >
              <span className="mk-brand-scope__glyph">{brand.name.slice(0, 2).toUpperCase()}</span>
              <span className="mk-brand-scope__copy">
                <strong>{brand.name}</strong>
                {brand.industry ? <small>{brand.industry}</small> : null}
              </span>
              {selected ? <Check aria-hidden="true" /> : <span className="mk-brand-scope__check" aria-hidden="true" />}
            </button>
          )
        })}

        {!brands.length ? (
          <p className="mk-brand-scope__empty">
            Nenhuma marca ainda.{' '}
            <Link href="/app/brands/new">Criar a primeira</Link>
          </p>
        ) : null}
      </div>
    </details>
  )
}
