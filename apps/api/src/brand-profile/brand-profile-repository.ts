import { randomUUID } from 'node:crypto'
import type { Row } from '@libsql/client'
import { brandProfileSchema, type BrandProfile } from '@forma/contracts'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function profileFromRow(row: Row): BrandProfile {
  const parsed = brandProfileSchema.safeParse(parseJson(rowString(row, 'profile_json'), null))
  if (!parsed.success) {
    throw new Error('Perfil de marca persistido é inválido.')
  }
  return parsed.data
}

/**
 * Persistence for BrandProfile rows. All reads/writes require brand ownership
 * (`brands.user_id = userId`).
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
