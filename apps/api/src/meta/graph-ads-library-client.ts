/**
 * Real Meta Ad Library API client (`/ads_archive`).
 * Official API only — never scrapes the Ad Library UI.
 */
import type { AdsArchiveLikeAd, AdsLibraryClient } from './ads-library-client.js'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'
const MAX_PAGES = 5

const DEFAULT_FIELDS = [
  'id',
  'page_id',
  'page_name',
  'ad_creative_bodies',
  'publisher_platforms',
  'ad_delivery_start_time',
  'ad_delivery_stop_time',
  'ad_snapshot_url',
  'eu_total_reach',
].join(',')

export type GraphAdsLibraryClientOptions = {
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
  maxPages?: number
}

type GraphErrorBody = {
  error?: { message?: string }
}

type AdsArchivePage = {
  data?: unknown[]
  paging?: { next?: string }
  error?: GraphErrorBody['error']
}

function redact(text: string, token: string): string {
  return token ? text.split(token).join('[redacted]') : text
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function asArchiveAd(row: unknown): AdsArchiveLikeAd | null {
  if (!row || typeof row !== 'object') return null
  const record = row as Record<string, unknown>
  if (typeof record.id !== 'string' || !record.id.trim()) return null
  return row as AdsArchiveLikeAd
}

export function createGraphAdsLibraryClient(
  options: GraphAdsLibraryClientOptions = {},
): AdsLibraryClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')
  const maxPages = Math.max(1, options.maxPages ?? MAX_PAGES)

  return {
    async searchByPageIds(input: {
      pageIds: string[]
      countries: string[]
      accessToken: string
    }): Promise<AdsArchiveLikeAd[]> {
      const pageIds = input.pageIds.map((id) => id.trim()).filter(Boolean)
      const countries = input.countries.map((code) => code.trim().toUpperCase()).filter(Boolean)
      if (pageIds.length === 0) {
        throw new Error('Informe ao menos um pageId para Ad Library.')
      }
      if (countries.length === 0) {
        throw new Error('Informe ao menos um country para Ad Library.')
      }

      const params = new URLSearchParams({
        search_page_ids: pageIds.join(','),
        ad_reached_countries: JSON.stringify(countries),
        ad_type: 'ALL',
        fields: DEFAULT_FIELDS,
        limit: '25',
        access_token: input.accessToken,
      })

      let nextUrl: string | null =
        `${baseUrl}/${graphVersion}/ads_archive?${params.toString()}`
      const ads: AdsArchiveLikeAd[] = []
      let pages = 0

      while (nextUrl && pages < maxPages) {
        pages += 1
        const response = await fetchImpl(nextUrl)
        const body = await readJson(response)
        if (!response.ok) {
          const message =
            body && typeof body === 'object' && (body as GraphErrorBody).error?.message
              ? `Ad Library HTTP ${response.status}: ${(body as GraphErrorBody).error!.message}`
              : `Ad Library HTTP ${response.status}`
          throw new Error(redact(message, input.accessToken))
        }

        const page = (body ?? {}) as AdsArchivePage
        if (page.error?.message) {
          throw new Error(redact(`Ad Library: ${page.error.message}`, input.accessToken))
        }

        for (const item of page.data ?? []) {
          const mapped = asArchiveAd(item)
          if (mapped) ads.push(mapped)
        }

        const pagingNext = page.paging?.next
        nextUrl = typeof pagingNext === 'string' && pagingNext.trim()
          ? pagingNext
          : null
      }

      return ads
    },
  }
}
