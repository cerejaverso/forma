/**
 * Discover Page / IG / Ad Accounts after OAuth via Graph.
 * Partial failures are tolerated — returns whatever was found.
 */
import {
  metaConnectedAssetsSchema,
  type MetaConnectedAssets,
} from '@forma/contracts'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

export type DiscoverMetaConnectedAssetsInput = {
  accessToken: string
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
}

type GraphListResponse<T> = {
  data?: T[]
  error?: { message?: string }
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

async function graphGet(
  fetchImpl: typeof fetch,
  url: string,
  accessToken: string,
): Promise<unknown> {
  const response = await fetchImpl(url)
  const body = await readJson(response)
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && (body as GraphListResponse<unknown>).error?.message
        ? `Meta Graph HTTP ${response.status}: ${(body as GraphListResponse<unknown>).error!.message}`
        : `Meta Graph HTTP ${response.status}`
    throw new Error(redact(message, accessToken))
  }
  return body
}

export async function discoverMetaConnectedAssets(
  input: DiscoverMetaConnectedAssetsInput,
): Promise<MetaConnectedAssets> {
  const accessToken = input.accessToken.trim()
  if (accessToken.length < 8) {
    throw new Error('access_token inválido para descobrir assets Meta.')
  }

  const fetchImpl = input.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = input.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (input.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')
  const tokenParam = `access_token=${encodeURIComponent(accessToken)}`

  let pageId: string | undefined
  let pageName: string | undefined
  let igUserId: string | undefined
  let igUsername: string | undefined
  const adAccountIds: string[] = []

  try {
    const pagesBody = await graphGet(
      fetchImpl,
      `${baseUrl}/${graphVersion}/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=25&${tokenParam}`,
      accessToken,
    ) as GraphListResponse<{
      id?: string
      name?: string
      instagram_business_account?: { id?: string; username?: string }
    }>
    const page = pagesBody.data?.[0]
    if (page?.id) {
      pageId = String(page.id)
      pageName = page.name ? String(page.name) : undefined
      const ig = page.instagram_business_account
      if (ig?.id) {
        igUserId = String(ig.id)
        igUsername = ig.username ? String(ig.username) : undefined
      }
    }
  } catch {
    // tolerate — pages optional if ad accounts exist
  }

  try {
    const adsBody = await graphGet(
      fetchImpl,
      `${baseUrl}/${graphVersion}/me/adaccounts?fields=id,account_id&limit=25&${tokenParam}`,
      accessToken,
    ) as GraphListResponse<{ id?: string; account_id?: string }>
    for (const account of adsBody.data ?? []) {
      const raw = account.id ?? (account.account_id ? `act_${account.account_id}` : '')
      const id = String(raw).trim()
      if (!id) continue
      const normalized = id.startsWith('act_') ? id : `act_${id}`
      if (!adAccountIds.includes(normalized) && adAccountIds.length < 20) {
        adAccountIds.push(normalized)
      }
    }
  } catch {
    // tolerate
  }

  return metaConnectedAssetsSchema.parse({
    pageId,
    pageName,
    igUserId,
    igUsername,
    adAccountIds,
  })
}

export function hasDiscoverableAssets(assets: MetaConnectedAssets): boolean {
  return Boolean(
    assets.pageId
    || assets.igUserId
    || (Array.isArray(assets.adAccountIds) && assets.adAccountIds.length > 0),
  )
}
