import type { MetaInsightSyncResult } from '@forma/contracts'
import {
  aggregateSpendByFormaCampaign,
  syncInsights,
  type GraphInsightLike,
} from './insights-normalizer.js'

export type InsightsFetchInput = {
  connectionId: string
  accessToken: string
  dateStart: string
  dateStop: string
  level?: 'account' | 'campaign' | 'adset' | 'ad'
  /** Required by Graph Marketing API client (`act_…`). Optional for FakeInsightsClient. */
  adAccountId?: string
}

/**
 * Injectable Insights client — implementations must not require real network
 * in spike tests (use FakeInsightsClient).
 */
export interface InsightsClient {
  fetchInsights(input: InsightsFetchInput): Promise<GraphInsightLike[]>
}

/** In-memory client for tests — never hits the network. */
export class FakeInsightsClient implements InsightsClient {
  constructor(private readonly rows: GraphInsightLike[] = []) {}

  async fetchInsights(_input: InsightsFetchInput): Promise<GraphInsightLike[]> {
    void _input
    return this.rows
  }
}

export type SyncOwnedInsightsInput = {
  client: InsightsClient
  connectionId: string
  accessToken: string
  dateStart: string
  dateStop: string
  level?: InsightsFetchInput['level']
  adAccountId?: string
  syncedAt: string
  idFactory: (index: number) => string
  /** metaAdId -> formaCreativeAssetId */
  creativeMap?: Record<string, string>
  /** metaCampaignId -> formaCampaignId */
  campaignMap?: Record<string, string>
}

/**
 * Fetch via injectable client, normalize to MetaInsightRow (accountScope: owned),
 * return sync result with warnings (never throws on missing spend).
 */
export async function syncOwnedInsights(
  input: SyncOwnedInsightsInput,
): Promise<MetaInsightSyncResult> {
  const graphRows = await input.client.fetchInsights({
    connectionId: input.connectionId,
    accessToken: input.accessToken,
    dateStart: input.dateStart,
    dateStop: input.dateStop,
    level: input.level,
    adAccountId: input.adAccountId,
  })

  return syncInsights({
    connectionId: input.connectionId,
    graphRows,
    syncedAt: input.syncedAt,
    idFactory: input.idFactory,
    creativeMap: input.creativeMap,
    campaignMap: input.campaignMap,
  })
}

export { aggregateSpendByFormaCampaign, syncInsights }
export type { GraphInsightLike }
