import {
  competitorAdSnapshotSchema,
  type CompetitorAdSnapshot,
  type CompetitorAdSource,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function snapshotFromRow(row: Row): CompetitorAdSnapshot {
  const parsed = competitorAdSnapshotSchema.safeParse(
    parseJson(rowString(row, 'snapshot_json'), null),
  )
  if (!parsed.success) {
    throw new Error('Snapshot de anúncio concorrente persistido é inválido.')
  }

  const columnSource = rowString(row, 'source')
  if (columnSource !== 'ads_archive_api' && columnSource !== 'assisted_import') {
    throw new Error('Source de competitor_ads inválido.')
  }
  if (parsed.data.source !== columnSource) {
    throw new Error('Source do snapshot_json diverge da coluna competitor_ads.source.')
  }
  if (parsed.data.brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do snapshot_json diverge da coluna competitor_ads.brand_id.')
  }

  return parsed.data
}

function assertAllowedSource(source: CompetitorAdSource): CompetitorAdSource {
  if (source !== 'ads_archive_api' && source !== 'assisted_import') {
    throw new Error('Source de competitor ad inválido.')
  }
  return source
}

/**
 * Persistence for Ad Library / assisted-import snapshots (`competitor_ads`).
 * Serializes full CompetitorAdSnapshot into snapshot_json; denormalizes source/page/active.
 */
export class CompetitorAdsRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async save(snapshot: CompetitorAdSnapshot): Promise<CompetitorAdSnapshot> {
    const validated = competitorAdSnapshotSchema.parse(snapshot)
    const source = assertAllowedSource(validated.source)
    const createdAt = validated.importedAt

    await this.#database.execute({
      sql: `INSERT INTO competitor_ads (
        id, brand_id, snapshot_json, source, page_id, active, imported_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        snapshot_json = excluded.snapshot_json,
        source = excluded.source,
        page_id = excluded.page_id,
        active = excluded.active,
        imported_at = excluded.imported_at`,
      args: [
        validated.id,
        validated.brandId,
        JSON.stringify(validated),
        source,
        validated.pageId ?? null,
        validated.active ? 1 : 0,
        validated.importedAt,
        createdAt,
      ],
    })

    const saved = await this.getById(validated.brandId, validated.id)
    if (!saved) throw new Error('O anúncio concorrente foi salvo, mas não pôde ser carregado.')
    return saved
  }

  async listByBrandId(brandId: string): Promise<CompetitorAdSnapshot[]> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM competitor_ads
        WHERE brand_id = ?
        ORDER BY imported_at DESC, id ASC`,
      args: [brandId],
    })
    return result.rows.map(snapshotFromRow)
  }

  async getById(brandId: string, adId: string): Promise<CompetitorAdSnapshot | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM competitor_ads
        WHERE brand_id = ? AND id = ?
        LIMIT 1`,
      args: [brandId, adId],
    })
    const row = result.rows[0]
    return row ? snapshotFromRow(row) : null
  }

  /** Deletes by brand ownership. Returns true when a row was removed. */
  async deleteByBrandId(brandId: string, adId: string): Promise<boolean> {
    const result = await this.#database.execute({
      sql: 'DELETE FROM competitor_ads WHERE brand_id = ? AND id = ?',
      args: [brandId, adId],
    })
    return Number(result.rowsAffected ?? 0) > 0
  }
}
