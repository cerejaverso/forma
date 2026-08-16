const OAUTH_RETURN_KEY = 'forma.meta_oauth_return'
const ENRICHMENT_NOTICE_KEY = 'forma.meta_enrichment_notice'

export type MetaEnrichmentNotice = {
  brandId: string
  applied: string[]
  llmUsed: boolean
}

export type MetaOAuthReturn = {
  brandId: string
  state: string
  redirectUri: string
  /** Where to land after OAuth (defaults to Conexões). */
  returnPath?: string
}

export function metaOAuthRedirectUri() {
  return `${window.location.origin}/app/meta/oauth/callback`
}

export function defaultMetaOAuthReturnPath(brandId: string) {
  return `/app/brands/${brandId}/edit#conexoes`
}

export function saveMetaOAuthReturn(input: MetaOAuthReturn) {
  sessionStorage.setItem(OAUTH_RETURN_KEY, JSON.stringify(input))
}

export function readMetaOAuthReturn(): MetaOAuthReturn | null {
  try {
    const raw = sessionStorage.getItem(OAUTH_RETURN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MetaOAuthReturn>
    if (!parsed.brandId || !parsed.state || !parsed.redirectUri) return null
    return {
      brandId: parsed.brandId,
      state: parsed.state,
      redirectUri: parsed.redirectUri,
      returnPath: typeof parsed.returnPath === 'string' && parsed.returnPath.startsWith('/app/')
        ? parsed.returnPath
        : undefined,
    }
  } catch {
    return null
  }
}

export function clearMetaOAuthReturn() {
  sessionStorage.removeItem(OAUTH_RETURN_KEY)
}

export function saveMetaEnrichmentNotice(notice: MetaEnrichmentNotice) {
  sessionStorage.setItem(ENRICHMENT_NOTICE_KEY, JSON.stringify(notice))
}

export function takeMetaEnrichmentNotice(brandId: string): MetaEnrichmentNotice | null {
  try {
    const raw = sessionStorage.getItem(ENRICHMENT_NOTICE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MetaEnrichmentNotice>
    sessionStorage.removeItem(ENRICHMENT_NOTICE_KEY)
    if (parsed.brandId !== brandId || !Array.isArray(parsed.applied)) return null
    return {
      brandId: parsed.brandId,
      applied: parsed.applied,
      llmUsed: Boolean(parsed.llmUsed),
    }
  } catch {
    sessionStorage.removeItem(ENRICHMENT_NOTICE_KEY)
    return null
  }
}
