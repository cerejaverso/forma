export type CreativeIdMap = {
  /** metaAdId -> formaCreativeAssetId */
  byMetaAdId: Record<string, string>
  /** formaCreativeAssetId -> metaAdId */
  byFormaAssetId: Record<string, string>
}

const FORMA_CREATIVE_ID = /^[a-zA-Z0-9_-]{1,64}$/
const FORMA_CREATIVE_UTM = /^forma_creative_([a-zA-Z0-9_-]{1,64})$/

export function createCreativeIdMap(
  pairs: Array<{ metaAdId: string; formaCreativeAssetId: string }>,
): CreativeIdMap {
  const byMetaAdId: Record<string, string> = {}
  const byFormaAssetId: Record<string, string> = {}
  for (const pair of pairs) {
    const metaAdId = pair.metaAdId.trim()
    const formaCreativeAssetId = pair.formaCreativeAssetId.trim()
    if (!metaAdId || !formaCreativeAssetId) continue
    byMetaAdId[metaAdId] = formaCreativeAssetId
    byFormaAssetId[formaCreativeAssetId] = metaAdId
  }
  return { byMetaAdId, byFormaAssetId }
}

export function resolveFormaCreative(
  map: CreativeIdMap,
  metaAdId: string,
): string | undefined {
  return map.byMetaAdId[metaAdId]
}

export function resolveMetaAd(
  map: CreativeIdMap,
  formaCreativeAssetId: string,
): string | undefined {
  return map.byFormaAssetId[formaCreativeAssetId]
}

/** Build utm_content value `forma_creative_<id>`. Returns undefined if id is invalid. */
export function buildFormaCreativeUtm(formaCreativeAssetId: string): string | undefined {
  const id = formaCreativeAssetId.trim()
  if (!FORMA_CREATIVE_ID.test(id)) return undefined
  return `forma_creative_${id}`
}

/**
 * Extract Forma creative id from:
 * - bare utm_content `forma_creative_<id>`
 * - query string / URL containing utm_content=
 */
export function parseFormaCreativeFromUtm(utmContent: string | undefined): string | undefined {
  if (!utmContent) return undefined
  const trimmed = utmContent.trim()
  if (!trimmed) return undefined

  const direct = FORMA_CREATIVE_UTM.exec(trimmed)
  if (direct?.[1]) return direct[1]

  const query = extractQueryPart(trimmed)
  if (!query) return undefined

  try {
    const params = new URLSearchParams(query)
    const fromParam = params.get('utm_content')
    if (!fromParam) return undefined
    const nested = FORMA_CREATIVE_UTM.exec(fromParam.trim())
    return nested?.[1]
  } catch {
    return undefined
  }
}

function extractQueryPart(value: string): string | undefined {
  const qIndex = value.indexOf('?')
  if (qIndex >= 0) return value.slice(qIndex + 1)
  if (value.includes('utm_content=')) return value
  return undefined
}

/**
 * Resolve formaCreativeAssetId preferring explicit map, then UTM forma_creative_*.
 */
export function resolveFormaCreativeFromUtmOrMap(input: {
  map: CreativeIdMap
  metaAdId?: string
  utmContent?: string
}): string | undefined {
  if (input.metaAdId) {
    const mapped = resolveFormaCreative(input.map, input.metaAdId)
    if (mapped) return mapped
  }
  return parseFormaCreativeFromUtm(input.utmContent)
}
