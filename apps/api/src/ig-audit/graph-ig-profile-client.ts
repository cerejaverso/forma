/**
 * Owned Instagram profile snapshot for Graph-seeded IG audits.
 * Read-only; never competitor ads/ROAS.
 */
const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

export type GraphIgMediaItem = {
  id: string
  caption?: string
  mediaType?: string
  timestamp?: string
  likeCount?: number
  commentsCount?: number
  permalink?: string
}

export type GraphIgProfileSnapshot = {
  igUserId: string
  username?: string
  biography?: string
  website?: string
  profilePictureUrl?: string
  mediaCount?: number
  followersCount?: number
  media: GraphIgMediaItem[]
}

export type GraphIgProfileFetchInput = {
  igUserId: string
  accessToken: string
}

export type GraphIgProfileClient = {
  fetchOwnedProfile(input: GraphIgProfileFetchInput): Promise<GraphIgProfileSnapshot>
}

export type GraphIgProfileClientOptions = {
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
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

type GraphUserBody = {
  error?: { message?: string }
  id?: string
  username?: string
  biography?: string
  website?: string
  profile_picture_url?: string
  media_count?: number
  followers_count?: number
  media?: {
    data?: Array<{
      id?: string
      caption?: string
      media_type?: string
      timestamp?: string
      like_count?: number
      comments_count?: number
      permalink?: string
    }>
  }
}

export function createGraphIgProfileClient(
  options: GraphIgProfileClientOptions = {},
): GraphIgProfileClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  return {
    async fetchOwnedProfile(input) {
      const igUserId = input.igUserId.trim()
      if (!igUserId) throw new Error('igUserId é obrigatório para auditoria Graph.')

      const fields = [
        'id',
        'username',
        'biography',
        'website',
        'profile_picture_url',
        'media_count',
        'followers_count',
        'media.limit(24){id,caption,media_type,timestamp,like_count,comments_count,permalink}',
      ].join(',')
      const params = new URLSearchParams({
        fields,
        access_token: input.accessToken,
      })
      const url = `${baseUrl}/${graphVersion}/${encodeURIComponent(igUserId)}?${params}`
      const response = await fetchImpl(url)
      const body = (await readJson(response) ?? {}) as GraphUserBody

      if (!response.ok || body.error?.message) {
        const message = body.error?.message
          ? `IG Profile HTTP ${response.status}: ${body.error.message}`
          : `IG Profile HTTP ${response.status}`
        throw new Error(redact(message, input.accessToken))
      }

      const media = (body.media?.data ?? [])
        .filter((item) => item.id)
        .map((item) => ({
          id: String(item.id),
          caption: item.caption ? String(item.caption) : undefined,
          mediaType: item.media_type ? String(item.media_type) : undefined,
          timestamp: item.timestamp ? String(item.timestamp) : undefined,
          likeCount: typeof item.like_count === 'number' ? item.like_count : undefined,
          commentsCount: typeof item.comments_count === 'number' ? item.comments_count : undefined,
          permalink: item.permalink ? String(item.permalink) : undefined,
        }))

      return {
        igUserId: body.id ? String(body.id) : igUserId,
        username: body.username ? String(body.username) : undefined,
        biography: body.biography ? String(body.biography) : undefined,
        website: body.website ? String(body.website) : undefined,
        profilePictureUrl: body.profile_picture_url
          ? String(body.profile_picture_url)
          : undefined,
        mediaCount: typeof body.media_count === 'number' ? body.media_count : undefined,
        followersCount: typeof body.followers_count === 'number' ? body.followers_count : undefined,
        media,
      }
    },
  }
}

export class FakeGraphIgProfileClient implements GraphIgProfileClient {
  constructor(private readonly snapshot: GraphIgProfileSnapshot) {}

  async fetchOwnedProfile(_input: GraphIgProfileFetchInput): Promise<GraphIgProfileSnapshot> {
    return this.snapshot
  }
}
