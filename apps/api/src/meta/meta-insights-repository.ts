import {
  metaInsightRowSchema,
  type MetaInsightRow,
} from '@forma/contracts'
import type { Row } from '@libsql/client'
import type { Database } from '../database.js'
import { parseJson, rowString } from '../database.js'

function insightFromRow(row: Row): MetaInsightRow {
  const parsed = metaInsightRowSchema.safeParse(parseJson(rowString(row, 'row_json'), null))
  if (!parsed.success) {
    throw new Error('Insight Meta persistido é inválido.')
  }
  if (parsed.data.accountScope !== 'owned') {
    throw new Error('Insight Meta com accountScope inválido (somente owned).')
  }
  return parsed.data
}

export type ListInsightsFilters = {
  dateStart?: string
  dateStop?: string
}

/**
 * Persistence for owned Meta insight rows (`meta_insight_rows`).
 * Never stores competitor metrics — schema enforces accountScope: 'owned'.
 */
export class MetaInsightsRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  /**
   * Upsert rows by id. Rejects any row that is not accountScope owned.
   */
  async saveRows(rows: MetaInsightRow[]): Promise<void> {
    if (rows.length === 0) return

    const now = new Date().toISOString()
    for (const row of rows) {
      const validated = metaInsightRowSchema.parse(row)
      if (validated.accountScope !== 'owned') {
        throw new Error('Somente insights owned podem ser persistidos.')
      }
      await this.#database.execute({
        sql: `INSERT INTO meta_insight_rows (
          id, connection_id, row_json, external_id, level, date_start, date_stop, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          connection_id = excluded.connection_id,
          row_json = excluded.row_json,
          external_id = excluded.external_id,
          level = excluded.level,
          date_start = excluded.date_start,
          date_stop = excluded.date_stop`,
        args: [
          validated.id,
          validated.connectionId,
          JSON.stringify(validated),
          validated.externalId,
          validated.level,
          validated.dateStart,
          validated.dateStop,
          now,
        ],
      })
    }
  }

  /**
   * Replace rows for a connection whose dates fall within [dateStart, dateStop],
   * then persist the new set (idempotent re-sync for a window).
   */
  async replaceForDateRange(
    connectionId: string,
    dateStart: string,
    dateStop: string,
    rows: MetaInsightRow[],
  ): Promise<void> {
    await this.#database.execute({
      sql: `DELETE FROM meta_insight_rows
        WHERE connection_id = ?
          AND date_start >= ?
          AND date_stop <= ?`,
      args: [connectionId, dateStart, dateStop],
    })
    await this.saveRows(rows)
  }

  /** Replace only Instagram organic rows (`external_id` starts with `ig:`) in a window. */
  async replaceIgOrganicForDateRange(
    connectionId: string,
    dateStart: string,
    dateStop: string,
    rows: MetaInsightRow[],
  ): Promise<void> {
    await this.#database.execute({
      sql: `DELETE FROM meta_insight_rows
        WHERE connection_id = ?
          AND date_start >= ?
          AND date_stop <= ?
          AND external_id LIKE 'ig:%'`,
      args: [connectionId, dateStart, dateStop],
    })
    await this.saveRows(rows)
  }

  async listByConnection(
    connectionId: string,
    filters: ListInsightsFilters = {},
  ): Promise<MetaInsightRow[]> {
    const args: string[] = [connectionId]
    let sql = `SELECT * FROM meta_insight_rows WHERE connection_id = ?`
    if (filters.dateStart) {
      sql += ' AND date_start >= ?'
      args.push(filters.dateStart)
    }
    if (filters.dateStop) {
      sql += ' AND date_stop <= ?'
      args.push(filters.dateStop)
    }
    sql += ' ORDER BY date_start ASC, level ASC, external_id ASC'

    const result = await this.#database.execute({ sql, args })
    return result.rows.map(insightFromRow)
  }
}
