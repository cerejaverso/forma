import {
  igAuditSchema,
  type IgAudit,
  type IgAuditStatus,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function auditFromRow(row: Row): IgAudit {
  const parsed = igAuditSchema.safeParse(parseJson(rowString(row, 'audit_json'), null))
  if (!parsed.success) {
    throw new Error('Auditoria IG persistida é inválida.')
  }
  if (parsed.data.brandId !== rowString(row, 'brand_id')) {
    throw new Error('brandId do audit_json diverge da coluna ig_audits.brand_id.')
  }
  if (parsed.data.status !== rowString(row, 'status')) {
    throw new Error('status do audit_json diverge da coluna ig_audits.status.')
  }
  return parsed.data
}

/**
 * Persistence for manual Instagram audits (`ig_audits`).
 * Ownership is enforced at the route layer via DomainRepository.getBrand.
 */
export class IgAuditRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async save(audit: IgAudit): Promise<IgAudit> {
    const validated = igAuditSchema.parse(audit)
    await this.#database.execute({
      sql: `INSERT INTO ig_audits (
        id, brand_id, audit_json, status, overall_score, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand_id = excluded.brand_id,
        audit_json = excluded.audit_json,
        status = excluded.status,
        overall_score = excluded.overall_score,
        updated_at = excluded.updated_at`,
      args: [
        validated.id,
        validated.brandId,
        JSON.stringify(validated),
        validated.status,
        validated.overallScore,
        validated.createdAt,
        validated.updatedAt,
      ],
    })
    const saved = await this.get(validated.brandId, validated.id)
    if (!saved) throw new Error('A auditoria foi salva, mas não pôde ser carregada.')
    return saved
  }

  async get(brandId: string, auditId: string): Promise<IgAudit | null> {
    const result = await this.#database.execute({
      sql: `SELECT * FROM ig_audits
        WHERE brand_id = ? AND id = ?
        LIMIT 1`,
      args: [brandId, auditId],
    })
    const row = result.rows[0]
    return row ? auditFromRow(row) : null
  }

  async list(brandId: string, status?: IgAuditStatus): Promise<IgAudit[]> {
    if (status) {
      const result = await this.#database.execute({
        sql: `SELECT * FROM ig_audits
          WHERE brand_id = ? AND status = ?
          ORDER BY updated_at DESC, id ASC`,
        args: [brandId, status],
      })
      return result.rows.map(auditFromRow)
    }
    const result = await this.#database.execute({
      sql: `SELECT * FROM ig_audits
        WHERE brand_id = ?
        ORDER BY updated_at DESC, id ASC`,
      args: [brandId],
    })
    return result.rows.map(auditFromRow)
  }

  async delete(brandId: string, auditId: string): Promise<boolean> {
    const result = await this.#database.execute({
      sql: `DELETE FROM ig_audits
        WHERE brand_id = ? AND id = ?`,
      args: [brandId, auditId],
    })
    return (result.rowsAffected ?? 0) > 0
  }
}
