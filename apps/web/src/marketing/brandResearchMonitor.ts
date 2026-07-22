import { marketingApi } from './api'
import { readActiveBrand, setActiveBrand } from './activeBrand'
import type { BrandResearchSnapshot, BrandResearchStatus } from './types'

export type BrandResearchWatchUpdate = {
  brandId: string
  brandName?: string
  research: BrandResearchSnapshot
  previousStatus: BrandResearchStatus | null
}

type Listener = (update: BrandResearchWatchUpdate) => void

type WatchedBrand = {
  name?: string
  lastStatus: BrandResearchStatus | null
}

const POLL_MS = 4_000
const watched = new Map<string, WatchedBrand>()
const listeners = new Set<Listener>()
let pollTimer: number | null = null
let polling = false

function emit(update: BrandResearchWatchUpdate) {
  for (const listener of listeners) listener(update)
}

function syncActiveBrand(brandId: string, brandName: string | undefined, research: BrandResearchSnapshot) {
  const active = readActiveBrand()
  if (!active || active.id !== brandId) return
  setActiveBrand({
    id: brandId,
    name: brandName || active.name,
    researchStatus: research.status,
    researchReviewStatus: research.reviewStatus,
  })
}

async function pollOnce() {
  if (polling || watched.size === 0) return
  polling = true
  try {
    await Promise.all([...watched.entries()].map(async ([brandId, entry]) => {
      try {
        const research = await marketingApi.brandResearch(brandId)
        const previousStatus = entry.lastStatus
        entry.lastStatus = research.status
        syncActiveBrand(brandId, entry.name, research)
        emit({ brandId, brandName: entry.name, research, previousStatus })
        if (research.status !== 'running') watched.delete(brandId)
      } catch {
        // Keep watching — transient network/DB blips should not drop the job.
      }
    }))
  } finally {
    polling = false
    if (watched.size === 0) stopPolling()
  }
}

function startPolling() {
  if (pollTimer !== null || typeof window === 'undefined') return
  pollTimer = window.setInterval(() => {
    void pollOnce()
  }, POLL_MS)
  void pollOnce()
}

function stopPolling() {
  if (pollTimer === null) return
  window.clearInterval(pollTimer)
  pollTimer = null
}

export function watchBrandResearch(brandId: string, brandName?: string) {
  const existing = watched.get(brandId)
  watched.set(brandId, {
    name: brandName ?? existing?.name,
    lastStatus: existing?.lastStatus ?? 'running',
  })
  const active = readActiveBrand()
  if (active?.id === brandId) {
    setActiveBrand({
      ...active,
      name: brandName || active.name,
      researchStatus: 'running',
      researchReviewStatus: active.researchReviewStatus ?? 'pending',
    })
  }
  startPolling()
}

export function unwatchBrandResearch(brandId: string) {
  watched.delete(brandId)
  if (watched.size === 0) stopPolling()
}

export function isWatchingBrandResearch(brandId: string) {
  return watched.has(brandId)
}

export function subscribeBrandResearch(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Bootstrap watches from the brands list (e.g. after login / refresh). */
export function syncBrandResearchWatches(brands: Array<{ id: string; name: string; research?: BrandResearchSnapshot | null }>) {
  for (const brand of brands) {
    if (brand.research?.status === 'running') watchBrandResearch(brand.id, brand.name)
    else if (watched.has(brand.id) && brand.research) {
      unwatchBrandResearch(brand.id)
    }

    const active = readActiveBrand()
    if (active?.id === brand.id && brand.research) {
      setActiveBrand({
        id: brand.id,
        name: brand.name,
        researchStatus: brand.research.status,
        researchReviewStatus: brand.research.reviewStatus,
      })
    }
  }
}
