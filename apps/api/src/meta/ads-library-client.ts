import {
  competitorAdSnapshotSchema,
  type CompetitorAdSnapshot,
} from '@forma/contracts'
import { resolveAdLibraryCoverage } from './coverage-policy.js'

/** Default Meta Ad Library API soft cap (~200 calls / hour / token). */
export const ADS_LIBRARY_DEFAULT_MAX_PER_HOUR = 200

export type AdsArchiveLikeAd = {
  id: string
  page_id?: string
  page_name?: string
  ad_creative_bodies?: string[]
  publisher_platforms?: string[]
  ad_delivery_start_time?: string
  ad_delivery_stop_time?: string | null
  ad_snapshot_url?: string
  eu_total_reach?: number
}

export interface AdsLibraryClient {
  searchByPageIds(input: {
    pageIds: string[]
    countries: string[]
    accessToken: string
  }): Promise<AdsArchiveLikeAd[]>
}

/**
 * In-memory fake for tests — no HTTP, no scraping.
 * Filters by page_id only; country is for coverage mapping upstream.
 */
export class FakeAdsLibraryClient implements AdsLibraryClient {
  constructor(private readonly ads: AdsArchiveLikeAd[] = []) {}

  async searchByPageIds(input: {
    pageIds: string[]
    countries: string[]
    accessToken: string
  }): Promise<AdsArchiveLikeAd[]> {
    void input.countries
    void input.accessToken
    if (input.pageIds.length === 0) return []
    const wanted = new Set(input.pageIds)
    return this.ads.filter((ad) => ad.page_id && wanted.has(ad.page_id))
  }
}

/**
 * Maps an official ads_archive-shaped payload into CompetitorAdSnapshot.
 * Coverage follows country policy (BR → assisted_recommended, never pretends eu_commercial).
 */
export function mapArchiveAdToSnapshot(input: {
  ad: AdsArchiveLikeAd
  brandId: string
  competitorName: string
  country: string
  now: string
  id: string
}): CompetitorAdSnapshot {
  const coverage = resolveAdLibraryCoverage(input.country)
  const stop = input.ad.ad_delivery_stop_time
  return competitorAdSnapshotSchema.parse({
    id: input.id,
    brandId: input.brandId,
    competitorName: input.competitorName,
    pageId: input.ad.page_id,
    source: 'ads_archive_api',
    coverage,
    adArchiveId: input.ad.id,
    snapshotUrl: input.ad.ad_snapshot_url,
    bodies: input.ad.ad_creative_bodies ?? [],
    platforms: input.ad.publisher_platforms ?? [],
    deliveryStart: input.ad.ad_delivery_start_time,
    deliveryStop: stop ?? null,
    euTotalReach: input.ad.eu_total_reach,
    active: stop == null || stop === '',
    importedAt: input.now,
  })
}

export type RateLimitDecision = {
  allowed: boolean
  remaining: number
  retryAfterMs: number
}

/** Sliding-window rate limit helper (~200 calls/hour per token). */
export class HourlyRateLimiter {
  private readonly timestamps: number[] = []

  constructor(private readonly maxPerHour = ADS_LIBRARY_DEFAULT_MAX_PER_HOUR) {
    if (maxPerHour < 1) {
      throw new Error('maxPerHour must be >= 1')
    }
  }

  get limit(): number {
    return this.maxPerHour
  }

  remaining(nowMs: number): number {
    this.prune(nowMs)
    return Math.max(0, this.maxPerHour - this.timestamps.length)
  }

  tryConsume(nowMs: number): boolean {
    return this.decide(nowMs).allowed
  }

  decide(nowMs: number): RateLimitDecision {
    this.prune(nowMs)
    if (this.timestamps.length >= this.maxPerHour) {
      const oldest = this.timestamps[0]!
      const retryAfterMs = Math.max(0, oldest + 60 * 60 * 1_000 - nowMs)
      return { allowed: false, remaining: 0, retryAfterMs }
    }
    this.timestamps.push(nowMs)
    return {
      allowed: true,
      remaining: this.maxPerHour - this.timestamps.length,
      retryAfterMs: 0,
    }
  }

  private prune(nowMs: number): void {
    const windowStart = nowMs - 60 * 60 * 1_000
    while (this.timestamps.length && this.timestamps[0]! < windowStart) {
      this.timestamps.shift()
    }
  }
}
