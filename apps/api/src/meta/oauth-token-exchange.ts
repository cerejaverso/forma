/**
 * Meta OAuth authorization-code → access_token exchange (Graph).
 * Uses META_APP_ID / META_APP_SECRET when args omitted. Never log secrets/tokens.
 */
const DEFAULT_GRAPH_VERSION = 'v21.0'
const DEFAULT_BASE = 'https://graph.facebook.com'

export type MetaTokenExchangeResult = {
  accessToken: string
  tokenType?: string
  expiresIn?: number
}

export type ExchangeMetaAuthorizationCodeInput = {
  code: string
  redirectUri: string
  appId?: string
  appSecret?: string
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
}

export type ExchangeLongLivedTokenInput = {
  shortLivedToken: string
  appId?: string
  appSecret?: string
  fetch?: typeof fetch
  graphVersion?: string
  baseUrl?: string
}

type GraphTokenResponse = {
  access_token?: string
  token_type?: string
  expires_in?: number
  error?: { message?: string; type?: string; code?: number }
}

function redact(text: string, secrets: string[]): string {
  let out = text
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('[redacted]')
  }
  return out
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function resolveAppCredentials(appId?: string, appSecret?: string) {
  const id = (appId ?? process.env.META_APP_ID ?? '').trim()
  const secret = (appSecret ?? process.env.META_APP_SECRET ?? '').trim()
  if (!id || !secret) {
    throw new Error(
      'META_APP_ID e META_APP_SECRET são obrigatórios para trocar o código OAuth.',
    )
  }
  return { appId: id, appSecret: secret }
}

function parseTokenResponse(
  status: number,
  body: unknown,
  secrets: string[],
): MetaTokenExchangeResult {
  const payload = (body ?? {}) as GraphTokenResponse
  if (status < 200 || status >= 300 || payload.error || !payload.access_token) {
    const message = payload.error?.message
      ? `Meta OAuth exchange HTTP ${status}: ${payload.error.message}`
      : `Meta OAuth exchange HTTP ${status}`
    throw new Error(redact(message, secrets))
  }
  return {
    accessToken: payload.access_token,
    tokenType: payload.token_type,
    expiresIn: typeof payload.expires_in === 'number' ? payload.expires_in : undefined,
  }
}

export async function exchangeMetaAuthorizationCode(
  input: ExchangeMetaAuthorizationCodeInput,
): Promise<MetaTokenExchangeResult> {
  const code = input.code.trim()
  const redirectUri = input.redirectUri.trim()
  if (!code) throw new Error('Código OAuth Meta ausente.')
  if (!redirectUri) throw new Error('redirectUri é obrigatório para trocar o código OAuth.')

  const { appId, appSecret } = resolveAppCredentials(input.appId, input.appSecret)
  const fetchImpl = input.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = input.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (input.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  const params = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code,
  })
  const url = `${baseUrl}/${graphVersion}/oauth/access_token?${params.toString()}`
  const response = await fetchImpl(url)
  const body = await readJson(response)
  return parseTokenResponse(response.status, body, [appSecret, code, appId])
}

/** Optional upgrade: short-lived user token → long-lived. */
export async function exchangeForLongLivedUserToken(
  input: ExchangeLongLivedTokenInput,
): Promise<MetaTokenExchangeResult> {
  const shortLivedToken = input.shortLivedToken.trim()
  if (!shortLivedToken) throw new Error('Token de curta duração ausente.')

  const { appId, appSecret } = resolveAppCredentials(input.appId, input.appSecret)
  const fetchImpl = input.fetch ?? globalThis.fetch.bind(globalThis)
  const graphVersion = input.graphVersion ?? DEFAULT_GRAPH_VERSION
  const baseUrl = (input.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')

  const params = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken,
  })
  const url = `${baseUrl}/${graphVersion}/oauth/access_token?${params.toString()}`
  const response = await fetchImpl(url)
  const body = await readJson(response)
  return parseTokenResponse(response.status, body, [appSecret, shortLivedToken, appId])
}
