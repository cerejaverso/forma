/**
 * Real Marketing API Insights client (Graph).
 * Wired from server when Meta user token is available — no META_APP_ID required here.
 */
import type { InsightsClient, InsightsFetchInput } from './insights-sync.js'
import type { GraphInsightLike } from './insights-normalizer.js'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'
const MAX_PAGES = 10

const DEFAULT_FIELDS = [
  'impressions',
  'reach',
  'clicks',
  'spend',
  'cpc',
  'cpm',
  'ctr',
  'actions',
  'campaign_id',
  'adset_id',
  'ad_id',
  'date_start',
  'date_stop',
  'account_currency',
].join(',')

export type GraphInsightsClientOptions = {
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
  maxPages?: number
}

type GraphErrorBody = {
  error?: { message?: string; type?: string; code?: number }
}

type GraphInsightsPage = {
  data?: unknown[]
  paging?: { next?: string }
  error?: GraphErrorBody['error']
}

function normalizeAdAccountId(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return trimmed
  return trimmed.startsWith('act_') ? trimmed : `act_${trimmed}`
}

function redactSecrets(text: string, accessToken: string): string {
  if (!accessToken) return text
  return text.split(accessToken).join('[redacted]')
}

function asGraphInsightLike(row: unknown): GraphInsightLike | null {
  if (!row || typeof row !== 'object') return null
  const record = row as Record<string, unknown>
  const dateStart = record.date_start
  const dateStop = record.date_stop
  if (typeof dateStart !== 'string' || typeof dateStop !== 'string') return null
  return row as GraphInsightLike
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function graphErrorMessage(status: number, body: unknown): string {
  if (body && typeof body === 'object') {
    const err = (body as GraphErrorBody).error
    if (err?.message) return `Meta Insights HTTP ${status}: ${err.message}`
  }
  return `Meta Insights HTTP ${status}`
}

export function createGraphInsightsClient(
  options: GraphInsightsClientOptions = {},
): InsightsClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')
  const maxPages = Math.max(1, options.maxPages ?? MAX_PAGES)

  return {
    async fetchInsights(input: InsightsFetchInput): Promise<GraphInsightLike[]> {
      const adAccountId = input.adAccountId?.trim()
      if (!adAccountId) {
        throw new Error('adAccountId é obrigatório para buscar Insights na Marketing API.')
      }

      const account = normalizeAdAccountId(adAccountId)
      const level = input.level ?? 'campaign'
      const params = new URLSearchParams({
        fields: DEFAULT_FIELDS,
        level,
        time_range: JSON.stringify({
          since: input.dateStart,
          until: input.dateStop,
        }),
        limit: '100',
        access_token: input.accessToken,
      })

      let nextUrl: string | null =
        `${baseUrl}/${graphVersion}/${account}/insights?${params.toString()}`
      const rows: GraphInsightLike[] = []
      let pages = 0

      while (nextUrl && pages < maxPages) {
        pages += 1
        const response = await fetchImpl(nextUrl)
        const body = await readJson(response)

        if (!response.ok) {
          throw new Error(
            redactSecrets(graphErrorMessage(response.status, body), input.accessToken),
          )
        }

        const page = (body ?? {}) as GraphInsightsPage
        if (page.error?.message) {
          throw new Error(
            redactSecrets(
              `Meta Insights: ${page.error.message}`,
              input.accessToken,
            ),
          )
        }

        for (const item of page.data ?? []) {
          const mapped = asGraphInsightLike(item)
          if (mapped) rows.push(mapped)
        }

        const pagingNext = page.paging?.next
        nextUrl = typeof pagingNext === 'string' && pagingNext.trim()
          ? pagingNext
          : null
      }

      return rows
    },
  }
}
