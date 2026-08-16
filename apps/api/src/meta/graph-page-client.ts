/**
 * Owned Facebook Page snapshot for brand enrichment (read-only).
 */
const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

export type GraphPageSnapshot = {
  pageId: string
  name?: string
  about?: string
  description?: string
  website?: string
  category?: string
  fanCount?: number
  link?: string
}

export type GraphPageFetchInput = {
  pageId: string
  accessToken: string
}

export type GraphPageClient = {
  fetchOwnedPage(input: GraphPageFetchInput): Promise<GraphPageSnapshot>
}

export type GraphPageClientOptions = {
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

type GraphPageBody = {
  error?: { message?: string }
  id?: string
  name?: string
  about?: string
  description?: string
  website?: string
  category?: string
  fan_count?: number
  link?: string
}

export function createGraphPageClient(
  options: GraphPageClientOptions = {},
): GraphPageClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = options.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  return {
    async fetchOwnedPage(input) {
      const pageId = input.pageId.trim()
      if (!pageId) throw new Error('pageId é obrigatório.')

      const fields = [
        'id',
        'name',
        'about',
        'description',
        'website',
        'category',
        'fan_count',
        'link',
      ].join(',')
      const params = new URLSearchParams({
        fields,
        access_token: input.accessToken,
      })
      const url = `${baseUrl}/${graphVersion}/${encodeURIComponent(pageId)}?${params}`
      const response = await fetchImpl(url)
      const body = (await readJson(response) ?? {}) as GraphPageBody

      if (!response.ok || body.error?.message) {
        const message = body.error?.message
          ? `Page Graph HTTP ${response.status}: ${body.error.message}`
          : `Page Graph HTTP ${response.status}`
        throw new Error(redact(message, input.accessToken))
      }

      return {
        pageId: body.id ? String(body.id) : pageId,
        name: body.name ? String(body.name) : undefined,
        about: body.about ? String(body.about) : undefined,
        description: body.description ? String(body.description) : undefined,
        website: body.website ? String(body.website) : undefined,
        category: body.category ? String(body.category) : undefined,
        fanCount: typeof body.fan_count === 'number' ? body.fan_count : undefined,
        link: body.link ? String(body.link) : undefined,
      }
    },
  }
}

export class FakeGraphPageClient implements GraphPageClient {
  constructor(private readonly snapshot: GraphPageSnapshot) {}

  async fetchOwnedPage(_input: GraphPageFetchInput): Promise<GraphPageSnapshot> {
    return this.snapshot
  }
}
