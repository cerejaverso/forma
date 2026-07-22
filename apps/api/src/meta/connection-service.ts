import {
  metaConnectionSchema,
  type MetaConnectedAssets,
  type MetaConnection,
  type MetaConnectionStatus,
  type MetaConnectScope,
} from '@forma/contracts'
import { assertReadOnlyScopes } from './scopes.js'
import type { MetaTokenStore } from './token-store.js'

const COMPLETABLE: ReadonlySet<MetaConnectionStatus> = new Set(['pending', 'needs_reauth'])
const DISCONNECTABLE: ReadonlySet<MetaConnectionStatus> = new Set([
  'pending',
  'connected',
  'needs_reauth',
])
const REAUTHABLE: ReadonlySet<MetaConnectionStatus> = new Set(['connected'])

function hasSelectedAssets(assets: MetaConnectedAssets): boolean {
  return Boolean(
    assets.pageId
    || assets.igUserId
    || (Array.isArray(assets.adAccountIds) && assets.adAccountIds.length > 0),
  )
}

export function createPendingConnection(input: {
  id: string
  brandId: string
  userId: string
  scopes: string[]
  now: string
}): MetaConnection {
  const scopes = assertReadOnlyScopes(input.scopes)
  return metaConnectionSchema.parse({
    id: input.id,
    brandId: input.brandId,
    userId: input.userId,
    status: 'pending',
    scopes,
    assets: { adAccountIds: [] },
    connectedAt: null,
    updatedAt: input.now,
    lastError: null,
  })
}

/**
 * Completes OAuth: pending|needs_reauth → connected, persists token, marks selected assets.
 */
export async function completeConnection(input: {
  connection: MetaConnection
  assets: MetaConnectedAssets
  scopes?: MetaConnectScope[] | string[]
  now: string
  tokenStore: MetaTokenStore
  accessToken: string
}): Promise<MetaConnection> {
  if (!COMPLETABLE.has(input.connection.status)) {
    throw new Error(
      `Não é possível completar conexão com status '${input.connection.status}' (use pending|needs_reauth).`,
    )
  }

  if (!hasSelectedAssets(input.assets)) {
    throw new Error('Selecione ao menos Page, Instagram ou Ad Account.')
  }

  const accessToken = typeof input.accessToken === 'string' ? input.accessToken.trim() : ''
  if (accessToken.length < 8) {
    throw new Error('access_token inválido.')
  }

  const scopes = assertReadOnlyScopes(input.scopes ?? input.connection.scopes)

  const connected = metaConnectionSchema.parse({
    ...input.connection,
    status: 'connected',
    scopes,
    assets: input.assets,
    connectedAt: input.connection.connectedAt ?? input.now,
    updatedAt: input.now,
    lastError: null,
  })

  await input.tokenStore.save({
    connectionId: connected.id,
    accessToken,
    tokenType: 'long_lived',
    expiresAt: null,
  })

  return connected
}

export async function disconnectConnection(input: {
  connection: MetaConnection
  now: string
  tokenStore: MetaTokenStore
}): Promise<MetaConnection> {
  if (!DISCONNECTABLE.has(input.connection.status)) {
    throw new Error(
      `Não é possível desconectar com status '${input.connection.status}'.`,
    )
  }

  await input.tokenStore.delete(input.connection.id)
  return metaConnectionSchema.parse({
    ...input.connection,
    status: 'revoked',
    updatedAt: input.now,
    lastError: null,
  })
}

/**
 * Marks connection as needing reauth and clears stored tokens (invalid/expired).
 * Accepts either positional args (legacy) or a single input object.
 */
export async function markNeedsReauth(
  connectionOrInput:
    | MetaConnection
    | {
      connection: MetaConnection
      now: string
      reason: string
      tokenStore?: MetaTokenStore
    },
  now?: string,
  reason?: string,
  tokenStore?: MetaTokenStore,
): Promise<MetaConnection> {
  const input = typeof connectionOrInput === 'object' && 'connection' in connectionOrInput
    ? connectionOrInput
    : {
      connection: connectionOrInput,
      now: now!,
      reason: reason!,
      tokenStore,
    }

  if (!REAUTHABLE.has(input.connection.status)) {
    throw new Error(
      `Só conexões 'connected' podem ir para needs_reauth (atual: '${input.connection.status}').`,
    )
  }

  if (input.tokenStore) {
    await input.tokenStore.delete(input.connection.id)
  }

  return metaConnectionSchema.parse({
    ...input.connection,
    status: 'needs_reauth',
    updatedAt: input.now,
    lastError: input.reason.slice(0, 500),
  })
}
