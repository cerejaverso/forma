/**
 * Instagram Business Discovery — public @ benchmark (followers/media).
 * Never returns ads spend or ROAS.
 */
import {
  businessDiscoverySnapshotSchema,
  type BusinessDiscoverySnapshot,
} from '@forma/contracts'

const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

export type BusinessDiscoveryFetchInput = {
  /** Connected IG user id used as the discovery root. */
  igUserId: string
  accessToken: string
  username: string
}

export type BusinessDiscoveryClient = {
  fetchPublicProfile(input: BusinessDiscoveryFetchInput): Promise<{
    igUserId?: string
    username: string
    followersCount?: number
    mediaCount?: number
    recentMediaLikes: number[]
    recentMediaComments: number[]
  }>
}

export type GraphBusinessDiscoveryClientOptions = {
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
}

function redact(text: string, token: string): string {
  return token ? text.split(token).join('[redacted]') : text
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase()
}

function avg(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sum = values.reduce((acc, n) => acc + n, 0)
  return Math.round((sum / values.length) * 10) / 10
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

export function createGraphBusinessDiscoveryClient(
  options: GraphBusinessDiscoveryClientOptions = {},
): BusinessDiscoveryClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  return {
    async fetchPublicProfile(input) {
      const username = normalizeUsername(input.username)
      const rootIg = input.igUserId.trim()
      if (!username) throw new Error('Informe um @ público para Business Discovery.')
      if (!rootIg) throw new Error('igUserId da conexão é obrigatório para Business Discovery.')

      const fields =
        `business_discovery.username(${username}){id,username,followers_count,media_count,media.limit(12){like_count,comments_count}}`
      const params = new URLSearchParams({
        fields,
        access_token: input.accessToken,
      })
      const url = `${baseUrl}/${graphVersion}/${encodeURIComponent(rootIg)}?${params}`
      const response = await fetchImpl(url)
      const body = await readJson(response) as {
        error?: { message?: string }
        business_discovery?: {
          id?: string
          username?: string
          followers_count?: number
          media_count?: number
          media?: { data?: Array<{ like_count?: number; comments_count?: number }> }
        }
      }

      if (!response.ok || body.error?.message) {
        const message = body.error?.message
          ? `Business Discovery HTTP ${response.status}: ${body.error.message}`
          : `Business Discovery HTTP ${response.status}`
        throw new Error(redact(message, input.accessToken))
      }

      const discovery = body.business_discovery
      if (!discovery) {
        throw new Error('Business Discovery não retornou o perfil público solicitado.')
      }

      const media = discovery.media?.data ?? []
      return {
        igUserId: discovery.id ? String(discovery.id) : undefined,
        username: discovery.username ? String(discovery.username) : username,
        followersCount: typeof discovery.followers_count === 'number'
          ? discovery.followers_count
          : undefined,
        mediaCount: typeof discovery.media_count === 'number'
          ? discovery.media_count
          : undefined,
        recentMediaLikes: media
          .map((item) => item.like_count)
          .filter((n): n is number => typeof n === 'number' && n >= 0),
        recentMediaComments: media
          .map((item) => item.comments_count)
          .filter((n): n is number => typeof n === 'number' && n >= 0),
      }
    },
  }
}

export class FakeBusinessDiscoveryClient implements BusinessDiscoveryClient {
  constructor(
    private readonly profile: Awaited<ReturnType<BusinessDiscoveryClient['fetchPublicProfile']>>,
  ) {}

  async fetchPublicProfile(input: BusinessDiscoveryFetchInput) {
    void input
    return this.profile
  }
}

export async function fetchBusinessDiscoverySnapshot(input: {
  client: BusinessDiscoveryClient
  brandId: string
  connectionId: string
  igUserId: string
  accessToken: string
  username: string
  id: string
  now: string
}): Promise<BusinessDiscoverySnapshot> {
  const profile = await input.client.fetchPublicProfile({
    igUserId: input.igUserId,
    accessToken: input.accessToken,
    username: input.username,
  })

  return businessDiscoverySnapshotSchema.parse({
    id: input.id,
    brandId: input.brandId,
    connectionId: input.connectionId,
    username: profile.username,
    igUserId: profile.igUserId,
    followersCount: profile.followersCount,
    mediaCount: profile.mediaCount,
    recentMediaLikesAvg: avg(profile.recentMediaLikes),
    recentMediaCommentsAvg: avg(profile.recentMediaComments),
    fetchedAt: input.now,
    notes: 'Benchmark público (Business Discovery). Não é gasto/ROAS de anúncios.',
  })
}
