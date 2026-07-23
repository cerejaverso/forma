import { randomUUID } from 'node:crypto'
import type { Row } from '@libsql/client'
import { brandProfileSchema, type BrandProfile } from '@forma/contracts'
import type { Database } from '../database.js'
import { parseJson, rowNumber, rowString } from '../database.js'

function profileFromRow(row: Row): BrandProfile {
  const parsed = brandProfileSchema.safeParse(parseJson(rowString(row, 'profile_json'), null))
  if (!parsed.success) {
    throw new Error('Perfil de marca persistido é inválido.')
  }
  return parsed.data
}

export type BrandProfileVersionSummary = {
  brandId: string
  version: number
  status: BrandProfile['status']
  archivedAt: string
  current: boolean
}

/**
 * Persistence for BrandProfile rows. All reads/writes require brand ownership
 * (`brands.user_id = userId`). On version bump, archives the previous snapshot.
 */
export class BrandProfileRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async getByBrandId(userId: string, brandId: string): Promise<BrandProfile | null> {
    const result = await this.#database.execute({
      sql: `SELECT bp.* FROM brand_profiles bp
        INNER JOIN brands b ON b.id = bp.brand_id
        WHERE bp.brand_id = ? AND b.user_id = ?
        LIMIT 1`,
      args: [brandId, userId],
    })
    const row = result.rows[0]
    return row ? profileFromRow(row) : null
  }

  async listVersions(userId: string, brandId: string): Promise<BrandProfileVersionSummary[]> {
    const owned = await this.#database.execute({
      sql: 'SELECT id FROM brands WHERE id = ? AND user_id = ? LIMIT 1',
      args: [brandId, userId],
    })
    if (!owned.rows[0]) return []

    const current = await this.getByBrandId(userId, brandId)
    const archived = await this.#database.execute({
      sql: `SELECT brand_id, version, status, archived_at
        FROM brand_profile_versions
        WHERE brand_id = ?
        ORDER BY version DESC`,
      args: [brandId],
    })

    const summaries: BrandProfileVersionSummary[] = archived.rows.map((row) => ({
      brandId: rowString(row, 'brand_id'),
      version: rowNumber(row, 'version'),
      status: rowString(row, 'status') as BrandProfile['status'],
      archivedAt: rowString(row, 'archived_at'),
      current: false,
    }))

    if (current) {
      summaries.unshift({
        brandId: current.brandId,
        version: current.version,
        status: current.status,
        archivedAt: current.updatedAt,
        current: true,
      })
      // Deduplicate if current was somehow also archived with same version
      const seen = new Set<number>()
      return summaries.filter((item) => {
        if (seen.has(item.version)) return false
        seen.add(item.version)
        return true
      })
    }

    return summaries
  }

  async getVersion(
    userId: string,
    brandId: string,
    version: number,
  ): Promise<BrandProfile | null> {
    const current = await this.getByBrandId(userId, brandId)
    if (current?.version === version) return current

    const owned = await this.#database.execute({
      sql: 'SELECT id FROM brands WHERE id = ? AND user_id = ? LIMIT 1',
      args: [brandId, userId],
    })
    if (!owned.rows[0]) return null

    const result = await this.#database.execute({
      sql: `SELECT profile_json FROM brand_profile_versions
        WHERE brand_id = ? AND version = ?
        LIMIT 1`,
      args: [brandId, version],
    })
    const row = result.rows[0]
    return row ? profileFromRow(row) : null
  }

  async #archiveVersion(profile: BrandProfile, archivedAt: string): Promise<void> {
    await this.#database.execute({
      sql: `INSERT INTO brand_profile_versions (
        id, brand_id, version, status, profile_json, archived_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(brand_id, version) DO UPDATE SET
        status = excluded.status,
        profile_json = excluded.profile_json,
        archived_at = excluded.archived_at`,
      args: [
        randomUUID(),
        profile.brandId,
        profile.version,
        profile.status,
        JSON.stringify(profile),
        archivedAt,
      ],
    })
  }

  async save(userId: string, profile: BrandProfile): Promise<BrandProfile> {
    const owned = await this.#database.execute({
      sql: 'SELECT id FROM brands WHERE id = ? AND user_id = ? LIMIT 1',
      args: [profile.brandId, userId],
    })
    if (!owned.rows[0]) {
      throw new Error('Marca não encontrada para o usuário.')
    }

    const validated = brandProfileSchema.parse(profile)
    const existing = await this.getByBrandId(userId, validated.brandId)
    const id = existing?.id ?? validated.id ?? randomUUID()
    const createdAt = existing?.createdAt ?? validated.createdAt
    const stamped: BrandProfile = brandProfileSchema.parse({
      ...validated,
      id,
      createdAt,
      updatedAt: validated.updatedAt,
    })

    if (existing && existing.version !== stamped.version) {
      await this.#archiveVersion(existing, stamped.updatedAt)
    }

    if (existing) {
      await this.#database.execute({
        sql: `UPDATE brand_profiles SET
          version = ?,
          status = ?,
          profile_json = ?,
          updated_at = ?
          WHERE brand_id = ?`,
        args: [
          stamped.version,
          stamped.status,
          JSON.stringify(stamped),
          stamped.updatedAt,
          stamped.brandId,
        ],
      })
    } else {
      await this.#database.execute({
        sql: `INSERT INTO brand_profiles (
          id, brand_id, version, status, profile_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          stamped.id,
          stamped.brandId,
          stamped.version,
          stamped.status,
          JSON.stringify(stamped),
          stamped.createdAt,
          stamped.updatedAt,
        ],
      })
    }

    const saved = await this.getByBrandId(userId, stamped.brandId)
    if (!saved) throw new Error('O perfil foi salvo, mas não pôde ser carregado.')
    return saved
  }
}
