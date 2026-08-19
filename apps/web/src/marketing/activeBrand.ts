import { useEffect, useState } from 'react'
import type { BrandResearchStatus } from './types'

const storageKey = 'forma-active-brand'

export type ActiveBrand = {
  id: string
  name: string
  researchStatus?: BrandResearchStatus
  researchReviewStatus?: 'pending' | 'approved'
}

export const ALL_BRANDS_SCOPE: ActiveBrand = {
  id: '*',
  name: 'Todas as marcas',
}

export function isAllBrandsScope(brand: ActiveBrand | null | undefined) {
  return brand?.id === ALL_BRANDS_SCOPE.id
}

export function concreteBrandId(brand: ActiveBrand | null | undefined) {
  return brand && !isAllBrandsScope(brand) ? brand.id : undefined
}

function readActiveBrand(): ActiveBrand | null {
  const value = localStorage.getItem(storageKey)
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as ActiveBrand
    return parsed.id && parsed.name ? parsed : null
  } catch {
    return null
  }
}

export { readActiveBrand }

export function setActiveBrand(brand: ActiveBrand) {
  localStorage.setItem(storageKey, JSON.stringify(brand))
  window.dispatchEvent(new CustomEvent('forma:active-brand', { detail: brand }))
}

export function setAllBrandsScope() {
  setActiveBrand(ALL_BRANDS_SCOPE)
}

export function clearActiveBrand() {
  localStorage.removeItem(storageKey)
  window.dispatchEvent(new CustomEvent('forma:active-brand', { detail: null }))
}

export function useActiveBrand() {
  const [brand, setBrand] = useState<ActiveBrand | null>(readActiveBrand)

  useEffect(() => {
    const update = (event: Event) => setBrand((event as CustomEvent<ActiveBrand | null>).detail)
    const syncStorage = () => setBrand(readActiveBrand())
    window.addEventListener('forma:active-brand', update)
    window.addEventListener('storage', syncStorage)
    return () => {
      window.removeEventListener('forma:active-brand', update)
      window.removeEventListener('storage', syncStorage)
    }
  }, [])

  return brand
}
