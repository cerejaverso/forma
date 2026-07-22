import { createHash, randomBytes } from 'node:crypto'
import {
  metaOAuthStateSchema,
  type MetaConnectScope,
  type MetaOAuthState,
} from '@forma/contracts'
import { assertReadOnlyScopes } from './scopes.js'

export type OAuthStateStore = {
  put(state: MetaOAuthState): Promise<void>
  get(state: string): Promise<MetaOAuthState | null>
  save(state: MetaOAuthState): Promise<void>
}

export class InMemoryOAuthStateStore implements OAuthStateStore {
  private readonly states = new Map<string, MetaOAuthState>()

  async put(state: MetaOAuthState): Promise<void> {
    this.states.set(state.state, state)
  }

  async get(state: string): Promise<MetaOAuthState | null> {
    return this.states.get(state) ?? null
  }

  async save(state: MetaOAuthState): Promise<void> {
    this.states.set(state.state, state)
  }
}

const DEFAULT_TTL_SECONDS = 600
const MIN_TTL_SECONDS = 1
const MAX_TTL_SECONDS = 3_600

/**
 * Creates a CSRF OAuth state (one-time, TTL-bound). Scopes must be v1 read-only.
 */
export async function createOAuthState(input: {
  brandId: string
  userId: string
  scopes: MetaConnectScope[] | string[]
  now: Date
  ttlSeconds?: number
  store: OAuthStateStore
}): Promise<MetaOAuthState> {
  const scopes = assertReadOnlyScopes(input.scopes)
  const ttlSeconds = input.ttlSeconds ?? DEFAULT_TTL_SECONDS
  if (!Number.isFinite(ttlSeconds) || ttlSeconds < MIN_TTL_SECONDS || ttlSeconds > MAX_TTL_SECONDS) {
    throw new Error(`TTL OAuth inválido (use ${MIN_TTL_SECONDS}–${MAX_TTL_SECONDS}s).`)
  }

  const createdAt = input.now.toISOString()
  const expiresAt = new Date(input.now.getTime() + ttlSeconds * 1_000).toISOString()
  const state = createHash('sha256')
    .update(randomBytes(32))
    .digest('hex')
    .slice(0, 48)

  const record = metaOAuthStateSchema.parse({
    state,
    brandId: input.brandId,
    userId: input.userId,
    scopes,
    createdAt,
    expiresAt,
    consumedAt: null,
  })

  await input.store.put(record)
  return record
}

/**
 * Consumes OAuth state exactly once. Rejects missing, already-consumed, or expired states.
 */
export async function consumeOAuthState(input: {
  state: string
  now: Date
  store: OAuthStateStore
}): Promise<MetaOAuthState> {
  const raw = typeof input.state === 'string' ? input.state.trim() : ''
  if (!raw) throw new Error('OAuth state inválido.')

  const record = await input.store.get(raw)
  if (!record) throw new Error('OAuth state inválido.')
  if (record.consumedAt) throw new Error('OAuth state já consumido.')

  const expiresAtMs = Date.parse(record.expiresAt)
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= input.now.getTime()) {
    throw new Error('OAuth state expirado.')
  }

  const consumed = metaOAuthStateSchema.parse({
    ...record,
    consumedAt: input.now.toISOString(),
  })
  await input.store.save(consumed)
  return consumed
}
