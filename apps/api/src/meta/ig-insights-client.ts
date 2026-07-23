/**
 * Instagram Graph Insights (organic, owned account only).
 * Maps to MetaInsightRow with accountScope: owned — never competitor metrics.
 */
import {
  metaInsightRowSchema,
  metaInsightSyncResultSchema,
  type MetaInsightRow,
  type MetaInsightSyncResult,
} from '@forma/contracts'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

/** IG insight metrics we map into MetaInsightRow fields. */
const IG_METRICS = ['impressions', 'reach', 'profile_views'] as const

export type IgInsightsFetchInput = {
  igUserId: string
  accessToken: string
  dateStart: string
  dateStop: string
}

export type IgInsightsClient = {
  fetchDailyInsights(input: IgInsightsFetchInput): Promise<IgInsightDay[]>
}

export type IgInsightDay = {
  date: string
  impressions?: number
  reach?: number
  profileViews?: number
}

export type GraphIgInsightsClientOptions = {
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
}

type GraphMetricValue = {
  value?: number | string
  end_time?: string
}

type GraphMetric = {
  name?: string
  values?: GraphMetricValue[]
}

type GraphInsightsResponse = {
  data?: GraphMetric[]
  error?: { message?: string }
}

function redact(text: string, token: string): string {
  return token ? text.split(token).join('[redacted]') : text
}

function toNumber(value: number | string | undefined): number | undefined {
  if (value === undefined) return undefined
  const n = typeof value === 'number' ? value : Number(String(value).trim())
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

function dayFromEndTime(endTime: string | undefined): string | null {
  if (!endTime) return null
  // Graph returns ISO; take YYYY-MM-DD in UTC
  const match = endTime.match(/^(\d{4}-\d{2}-\d{2})/)
  return match?.[1] ?? null
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

export function createGraphIgInsightsClient(
  options: GraphIgInsightsClientOptions = {},
): IgInsightsClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  return {
    async fetchDailyInsights(input: IgInsightsFetchInput): Promise<IgInsightDay[]> {
      const igUserId = input.igUserId.trim()
      if (!igUserId) throw new Error('igUserId é obrigatório para Instagram Insights.')

      const since = Math.floor(new Date(`${input.dateStart}T00:00:00.000Z`).getTime() / 1000)
      const until = Math.floor(new Date(`${input.dateStop}T23:59:59.000Z`).getTime() / 1000)
      if (!Number.isFinite(since) || !Number.isFinite(until) || since > until) {
        throw new Error('Intervalo de datas inválido para Instagram Insights.')
      }

      const params = new URLSearchParams({
        metric: IG_METRICS.join(','),
        period: 'day',
        since: String(since),
        until: String(until),
        access_token: input.accessToken,
      })
      const url = `${baseUrl}/${graphVersion}/${encodeURIComponent(igUserId)}/insights?${params}`
      const response = await fetchImpl(url)
      const body = await readJson(response)
      if (!response.ok) {
        const message =
          body && typeof body === 'object' && (body as GraphInsightsResponse).error?.message
            ? `IG Insights HTTP ${response.status}: ${(body as GraphInsightsResponse).error!.message}`
            : `IG Insights HTTP ${response.status}`
        throw new Error(redact(message, input.accessToken))
      }

      const payload = (body ?? {}) as GraphInsightsResponse
      if (payload.error?.message) {
        throw new Error(redact(`IG Insights: ${payload.error.message}`, input.accessToken))
      }

      const byDate = new Map<string, IgInsightDay>()
      for (const metric of payload.data ?? []) {
        const name = metric.name
        for (const point of metric.values ?? []) {
          const date = dayFromEndTime(point.end_time)
          if (!date) continue
          const day = byDate.get(date) ?? { date }
          const value = toNumber(point.value)
          if (name === 'impressions') day.impressions = value
          if (name === 'reach') day.reach = value
          if (name === 'profile_views') day.profileViews = value
          byDate.set(date, day)
        }
      }

      return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
    },
  }
}

export class FakeIgInsightsClient implements IgInsightsClient {
  constructor(private readonly days: IgInsightDay[] = []) {}

  async fetchDailyInsights(_input: IgInsightsFetchInput): Promise<IgInsightDay[]> {
    void _input
    return this.days
  }
}

export type SyncOwnedIgInsightsInput = {
  client: IgInsightsClient
  connectionId: string
  igUserId: string
  accessToken: string
  dateStart: string
  dateStop: string
  syncedAt: string
  idFactory: (index: number) => string
}

/**
 * Normalize IG organic days into owned MetaInsightRow (level: account).
 * profile_views is noted in warnings when present (no dedicated field on MetaInsightRow).
 */
export async function syncOwnedIgInsights(
  input: SyncOwnedIgInsightsInput,
): Promise<MetaInsightSyncResult> {
  const days = await input.client.fetchDailyInsights({
    igUserId: input.igUserId,
    accessToken: input.accessToken,
    dateStart: input.dateStart,
    dateStop: input.dateStop,
  })

  const warnings: string[] = []
  const rows: MetaInsightRow[] = []

  for (let index = 0; index < days.length; index++) {
    const day = days[index]!
    const rawMissing: string[] = []
    if (day.impressions === undefined) rawMissing.push('impressions')
    if (day.reach === undefined) rawMissing.push('reach')
    if (day.profileViews !== undefined) {
      warnings.push(
        `${day.date}: profile_views=${day.profileViews} (orgânico IG; sem campo dedicado no schema ads).`,
      )
    }

    rows.push(metaInsightRowSchema.parse({
      id: input.idFactory(index),
      connectionId: input.connectionId,
      accountScope: 'owned',
      level: 'account',
      externalId: `ig:${input.igUserId}:${day.date}`,
      dateStart: day.date,
      dateStop: day.date,
      impressions: day.impressions,
      reach: day.reach,
      rawMissing,
    }))
  }

  if (days.length === 0) {
    warnings.push('Nenhum insight orgânico IG no intervalo — verifique igUserId e permissões.')
  }

  return metaInsightSyncResultSchema.parse({
    connectionId: input.connectionId,
    syncedAt: input.syncedAt,
    rows,
    warnings,
  })
}
