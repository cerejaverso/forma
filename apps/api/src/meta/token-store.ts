import { inspect } from 'node:util'

export type StoredMetaToken = {
  connectionId: string
  accessToken: string
  tokenType: 'user' | 'long_lived' | 'system'
  expiresAt: string | null
}

export interface MetaTokenStore {
  save(token: StoredMetaToken): Promise<void>
  get(connectionId: string): Promise<StoredMetaToken | null>
  delete(connectionId: string): Promise<void>
}

function assertSafeToken(token: StoredMetaToken): StoredMetaToken {
  if (typeof token.accessToken !== 'string' || token.accessToken.trim().length < 8) {
    throw new Error('access_token inválido para persistência.')
  }
  return {
    connectionId: token.connectionId,
    accessToken: token.accessToken,
    tokenType: token.tokenType,
    expiresAt: token.expiresAt,
  }
}

/** Redacts access_token for logs / diagnostics. Never pass raw tokens to loggers. */
export function redactToken(token: string): string {
  if (!token || token.length <= 8) return '***'
  return `${token.slice(0, 4)}…${token.slice(-4)}`
}

export function tokenDebugSummary(token: StoredMetaToken): {
  connectionId: string
  tokenType: StoredMetaToken['tokenType']
  expiresAt: string | null
  accessToken: string
} {
  return {
    connectionId: token.connectionId,
    tokenType: token.tokenType,
    expiresAt: token.expiresAt,
    accessToken: redactToken(token.accessToken),
  }
}

/**
 * In-memory store for tests.
 * Never logs accessToken; inspect/JSON helpers redact the secret.
 */
export class InMemoryMetaTokenStore implements MetaTokenStore {
  private readonly tokens = new Map<string, StoredMetaToken>()

  async save(token: StoredMetaToken): Promise<void> {
    const safe = assertSafeToken(token)
    this.tokens.set(safe.connectionId, { ...safe })
  }

  async get(connectionId: string): Promise<StoredMetaToken | null> {
    const stored = this.tokens.get(connectionId)
    return stored ? { ...stored } : null
  }

  async delete(connectionId: string): Promise<void> {
    this.tokens.delete(connectionId)
  }

  /** Custom inspect — never dumps raw access_token. */
  [inspect.custom](): string {
    const entries = [...this.tokens.values()].map(tokenDebugSummary)
    return `InMemoryMetaTokenStore(${inspect(entries, { depth: 2, breakLength: 120 })})`
  }

  toJSON(): ReturnType<typeof tokenDebugSummary>[] {
    return [...this.tokens.values()].map(tokenDebugSummary)
  }
}
