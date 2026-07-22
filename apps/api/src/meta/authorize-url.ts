import type { MetaConnectScope } from '@forma/contracts'

/**
 * Builds a Meta OAuth dialog URL.
 * When META_APP_ID is unset, returns a placeholder URL (no real Meta call).
 */
export function buildMetaAuthorizeUrl(input: {
  state: string
  scopes: MetaConnectScope[] | string[]
  redirectUri?: string
  appId?: string | null
}): string {
  const appId = (input.appId ?? process.env.META_APP_ID ?? '').trim()
  const redirectUri = (
    input.redirectUri
    ?? process.env.META_REDIRECT_URI
    ?? 'https://localhost/meta/oauth/callback'
  ).trim()
  const scope = input.scopes.join(',')
  const params = new URLSearchParams({
    state: input.state,
    scope,
    response_type: 'code',
    redirect_uri: redirectUri,
  })

  if (!appId) {
    params.set('placeholder', '1')
    return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`
  }

  params.set('client_id', appId)
  return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`
}
