import {
  businessDiscoverySnapshotSchema,
  type BusinessDiscoverySnapshot,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function fromRow(row: Row): BusinessDiscoverySnapshot {
  const parsed = businessDiscoverySnapshotSchema.safeParse(
    parseJson(rowString(row, 'snapshot_json'), null),
  )
  if (!parsed.success) {
    throw new Error('Business Discovery snapshot inválido.')
  }
  return parsed.data
}

export class BusinessDiscoveryRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async save(snapshot: BusinessDiscoverySnapshot): Promise<BusinessDiscoverySnapshot> {
    const validated = businessDiscoverySnapshotSchema.parse(snapshot)
    await this.#database.execute({
      sql: `INSERT INTO business_discovery_snapshots (
        id, brand_id, connection_id, username, snapshot_json, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username = excluded.username,
        snapshot_json = excluded.snapshot_json,
        fetched_at = excluded.fetched_at`,
      args: [
        validated.id,
        validated.brandId,
        validated.connectionId,
        validated.username,
        JSON.stringify(validated),
        validated.fetchedAt,
      ],
    })
    return validated
  }

  async listForBrand(brandId: string, limit = 50): Promise<BusinessDiscoverySnapshot[]> {
    const result = await this.#database.execute({
      sql: `SELECT snapshot_json FROM business_discovery_snapshots
        WHERE brand_id = ?
        ORDER BY fetched_at DESC
        LIMIT ?`,
      args: [brandId, Math.max(1, Math.min(100, limit))],
    })
    return result.rows.map(fromRow)
  }
}
