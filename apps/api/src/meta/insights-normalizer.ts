import {
  metaInsightRowSchema,
  metaInsightSyncResultSchema,
  type MetaInsightRow,
  type MetaInsightSyncResult,
} from '@forma/contracts'
import { parseFormaCreativeFromUtm } from './creative-mapper.js'

/** Graph Insights payload shape (Marketing API–like, fake-friendly). */
export type GraphInsightLike = {
  campaign_id?: string
  adset_id?: string
  ad_id?: string
  date_start: string
  date_stop: string
  impressions?: string | number | null
  reach?: string | number | null
  clicks?: string | number | null
  spend?: string | number | null
  cpc?: string | number | null
  cpm?: string | number | null
  ctr?: string | number | null
  actions?: Array<{ action_type: string; value: string | number | null }>
  account_currency?: string
  /** utm_content or full query/URL containing utm_content=forma_creative_* */
  utm_content?: string
}

const PURCHASE_ACTION_TYPES = new Set([
  'purchase',
  'omni_purchase',
  'offsite_conversion.fb_pixel_purchase',
  'onsite_conversion.purchase',
])

const LEVEL_RANK: Record<MetaInsightRow['level'], number> = {
  account: 0,
  campaign: 1,
  adset: 2,
  ad: 3,
  creative: 3,
}

function toNumber(value: string | number | null | undefined): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string' && value.trim() === '') return undefined
  const parsed = typeof value === 'number' ? value : Number(value.trim())
  return Number.isFinite(parsed) ? parsed : undefined
}

function extractPurchases(
  actions: GraphInsightLike['actions'],
): number | undefined {
  if (!actions?.length) return undefined
  // Prefer omni_purchase, then purchase, then pixel/onsite variants.
  const preferredOrder = [
    'omni_purchase',
    'purchase',
    'offsite_conversion.fb_pixel_purchase',
    'onsite_conversion.purchase',
  ]
  for (const actionType of preferredOrder) {
    const hit = actions.find((action) => action.action_type === actionType)
    const value = toNumber(hit?.value ?? undefined)
    if (value !== undefined) return value
  }
  const fallback = actions.find((action) => PURCHASE_ACTION_TYPES.has(action.action_type))
  return toNumber(fallback?.value ?? undefined)
}

function resolveLevel(row: GraphInsightLike): {
  level: MetaInsightRow['level']
  externalId: string
  connectionFallback: boolean
} {
  if (row.ad_id) {
    return { level: 'ad', externalId: String(row.ad_id), connectionFallback: false }
  }
  if (row.adset_id) {
    return { level: 'adset', externalId: String(row.adset_id), connectionFallback: false }
  }
  if (row.campaign_id) {
    return { level: 'campaign', externalId: String(row.campaign_id), connectionFallback: false }
  }
  return { level: 'account', externalId: '', connectionFallback: true }
}

export function normalizeGraphInsight(input: {
  connectionId: string
  row: GraphInsightLike
  id: string
  formaCampaignId?: string
  formaCreativeAssetId?: string
}): { row: MetaInsightRow; warnings: string[] } {
  const warnings: string[] = []
  const rawMissing: string[] = []

  const impressions = toNumber(input.row.impressions)
  const reach = toNumber(input.row.reach)
  const clicks = toNumber(input.row.clicks)
  const spend = toNumber(input.row.spend)
  const cpc = toNumber(input.row.cpc)
  const cpm = toNumber(input.row.cpm)
  const ctr = toNumber(input.row.ctr)

  if (spend === undefined) {
    rawMissing.push('spend')
    warnings.push(`Insight ${input.id}: spend ausente.`)
  }

  const purchases = extractPurchases(input.row.actions)
  const { level, externalId, connectionFallback } = resolveLevel(input.row)

  const row = metaInsightRowSchema.parse({
    id: input.id,
    connectionId: input.connectionId,
    accountScope: 'owned',
    level,
    externalId: connectionFallback ? input.connectionId : externalId,
    formaCampaignId: input.formaCampaignId,
    formaCreativeAssetId: input.formaCreativeAssetId,
    dateStart: input.row.date_start,
    dateStop: input.row.date_stop,
    impressions,
    reach,
    clicks,
    spend,
    cpc,
    cpm,
    ctr,
    purchases,
    currency: input.row.account_currency,
    rawMissing,
  })

  return { row, warnings }
}

/**
 * Pure sync from already-fetched Graph-like rows.
 * Never throws on missing metrics — emits warnings instead.
 */
export function syncInsights(input: {
  connectionId: string
  graphRows: GraphInsightLike[]
  syncedAt: string
  idFactory: (index: number) => string
  creativeMap?: Record<string, string>
  campaignMap?: Record<string, string>
}): MetaInsightSyncResult {
  const rows: MetaInsightRow[] = []
  const warnings: string[] = []

  input.graphRows.forEach((graphRow, index) => {
    const adId = graphRow.ad_id ? String(graphRow.ad_id) : undefined
    const campaignId = graphRow.campaign_id ? String(graphRow.campaign_id) : undefined
    const fromMap = adId ? input.creativeMap?.[adId] : undefined
    const fromUtm = parseFormaCreativeFromUtm(graphRow.utm_content)

    const normalized = normalizeGraphInsight({
      connectionId: input.connectionId,
      row: graphRow,
      id: input.idFactory(index),
      formaCreativeAssetId: fromMap ?? fromUtm,
      formaCampaignId: campaignId ? input.campaignMap?.[campaignId] : undefined,
    })
    rows.push(normalized.row)
    warnings.push(...normalized.warnings)
  })

  return metaInsightSyncResultSchema.parse({
    connectionId: input.connectionId,
    syncedAt: input.syncedAt,
    rows,
    warnings,
  })
}

/**
 * Sum spend by formaCampaignId using the finest grain present per campaign
 * (ad > adset > campaign > account) to avoid double-counting mixed levels.
 */
export function aggregateSpendByFormaCampaign(rows: MetaInsightRow[]): Record<string, number> {
  const groups = new Map<string, MetaInsightRow[]>()

  for (const row of rows) {
    if (!row.formaCampaignId || row.spend === undefined) continue
    const list = groups.get(row.formaCampaignId) ?? []
    list.push(row)
    groups.set(row.formaCampaignId, list)
  }

  const totals: Record<string, number> = {}
  for (const [campaignId, group] of groups) {
    const maxRank = Math.max(...group.map((row) => LEVEL_RANK[row.level] ?? 0))
    totals[campaignId] = group
      .filter((row) => (LEVEL_RANK[row.level] ?? 0) === maxRank)
      .reduce((sum, row) => sum + (row.spend ?? 0), 0)
  }
  return totals
}
