import {
  metaConnectedAssetsSchema,
  metaConnectionSchema,
  metaConnectScopeSchema,
  type MetaConnection,
  type MetaConnectScope,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowNullableString, rowString } from '../database.js'
import {
  decryptMetaAccessToken,
  encryptMetaAccessToken,
} from './token-crypto.js'
import type { MetaTokenStore, StoredMetaToken } from './token-store.js'

function scopesFromJson(raw: string): MetaConnectScope[] {
  const parsed = parseJson<unknown[]>(raw, [])
  return parsed
    .map((scope) => metaConnectScopeSchema.safeParse(scope))
    .filter((result): result is { success: true; data: MetaConnectScope } => result.success)
    .map((result) => result.data)
}

function connectionFromRow(row: Row): MetaConnection {
  const assetsRaw = parseJson<unknown>(rowString(row, 'assets_json'), { adAccountIds: [] })
  const assets = metaConnectedAssetsSchema.safeParse(assetsRaw)
  return metaConnectionSchema.parse({
    id: rowString(row, 'id'),
    brandId: rowString(row, 'brand_id'),
    userId: rowString(row, 'user_id'),
    status: rowString(row, 'status'),
    scopes: scopesFromJson(rowString(row, 'scopes_json')),
    assets: assets.success ? assets.data : { adAccountIds: [] },
    connectedAt: rowNullableString(row, 'connected_at'),
    updatedAt: rowString(row, 'updated_at'),
    lastError: rowNullableString(row, 'last_error'),
  })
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

export type MetaConnectRepositoryOptions = {
  /** When set, access_token is AES-GCM encrypted at rest. */
  encryptionKey?: string | null
}

/**
 * Persists Meta connections + tokens. Implements MetaTokenStore for domain helpers.
 * Never returns access_token from connection serializers — use get()/save()/delete() only.
 */
export class MetaConnectRepository implements MetaTokenStore {
  readonly #database: Database
  readonly #encryptionKey: string | null

  constructor(database: Database, options: MetaConnectRepositoryOptions = {}) {
    this.#database = database
    const key = options.encryptionKey?.trim()
    this.#encryptionKey = key || null
  }

  async saveConnection(connection: MetaConnection): Promise<void> {
    const createdAt = connection.connectedAt ?? connection.updatedAt
    await this.#database.execute({
      sql: `INSERT INTO meta_connections (
        id, brand_id, user_id, status, scopes_json, assets_json,
        connected_at, last_error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        scopes_json = excluded.scopes_json,
        assets_json = excluded.assets_json,
        connected_at = excluded.connected_at,
        last_error = excluded.last_error,
        updated_at = excluded.updated_at`,
      args: [
        connection.id,
        connection.brandId,
        connection.userId,
        connection.status,
        JSON.stringify(connection.scopes),
        JSON.stringify(connection.assets),
        connection.connectedAt,
        connection.lastError,
        createdAt,
        connection.updatedAt,
      ],
    })
  }

  async getConnection(connectionId: string): Promise<MetaConnection | null> {
    const result = await this.#database.execute({
      sql: 'SELECT * FROM meta_connections WHERE id = ? LIMIT 1',
      args: [connectionId],
    })
    const row = result.rows[0]
    return row ? connectionFromRow(row) : null
  }

  /** Latest non-revoked connection for a brand (connected > needs_reauth > pending by updated_at). */
  async getConnectionForBrand(brandId: string): Promise<MetaConnection | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM meta_connections
        WHERE brand_id = ? AND status != 'revoked'
        ORDER BY
          CASE status
            WHEN 'connected' THEN 0
            WHEN 'needs_reauth' THEN 1
            WHEN 'pending' THEN 2
            ELSE 3
          END,
          updated_at DESC
        LIMIT 1`,
      args: [brandId],
    })
    const row = result.rows[0]
    return row ? connectionFromRow(row) : null
  }

  async save(token: StoredMetaToken): Promise<void> {
    const safe = assertSafeToken(token)
    const accessToken = this.#encryptionKey
      ? encryptMetaAccessToken(safe.accessToken, this.#encryptionKey)
      : safe.accessToken
    const updatedAt = new Date().toISOString()
    await this.#database.execute({
      sql: `INSERT INTO meta_tokens (
        connection_id, access_token, token_type, expires_at, updated_at
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(connection_id) DO UPDATE SET
        access_token = excluded.access_token,
        token_type = excluded.token_type,
        expires_at = excluded.expires_at,
        updated_at = excluded.updated_at`,
      args: [
        safe.connectionId,
        accessToken,
        safe.tokenType,
        safe.expiresAt,
        updatedAt,
      ],
    })
  }

  async get(connectionId: string): Promise<StoredMetaToken | null> {
    const result = await this.#database.execute({
      sql: 'SELECT connection_id, access_token, token_type, expires_at FROM meta_tokens WHERE connection_id = ? LIMIT 1',
      args: [connectionId],
    })
    const row = result.rows[0]
    if (!row) return null
    const tokenType = rowString(row, 'token_type')
    if (tokenType !== 'user' && tokenType !== 'long_lived' && tokenType !== 'system') {
      return null
    }
    const stored = rowString(row, 'access_token')
    const accessToken = this.#encryptionKey
      ? decryptMetaAccessToken(stored, this.#encryptionKey)
      : stored
    return {
      connectionId: rowString(row, 'connection_id'),
      accessToken,
      tokenType,
      expiresAt: rowNullableString(row, 'expires_at'),
    }
  }

  async delete(connectionId: string): Promise<void> {
    await this.#database.execute({
      sql: 'DELETE FROM meta_tokens WHERE connection_id = ?',
      args: [connectionId],
    })
  }
}
