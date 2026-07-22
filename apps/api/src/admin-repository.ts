import type { Database } from './database.js'
import { rowNumber, rowString } from './database.js'
import type { UserRole } from './auth.js'

export type AdminOverview = {
  users: number
  admins: number
  usersLast7Days: number
  usersLast30Days: number
  brands: number
  campaigns: number
  assets: number
  creatives: number
  activeSessions: number
  research: {
    idle: number
    running: number
    ready: number
    failed: number
  }
}

export type AdminUserSummary = {
  id: string
  email: string
  name: string
  role: UserRole
  createdAt: string
  brandCount: number
  campaignCount: number
  assetCount: number
  creativeCount: number
}

function daysAgoIso(days: number, now = new Date()) {
  const date = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  return date.toISOString()
}

export class AdminRepository {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async getOverview(now = new Date()): Promise<AdminOverview> {
    const since7 = daysAgoIso(7, now)
    const since30 = daysAgoIso(30, now)
    const nowSeconds = Math.floor(now.getTime() / 1000)

    const [totals, research, sessions] = await Promise.all([
      this.#database.execute({
        sql: `SELECT
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
          (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS users_7d,
          (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS users_30d,
          (SELECT COUNT(*) FROM brands) AS brands,
          (SELECT COUNT(*) FROM campaigns) AS campaigns,
          (SELECT COUNT(*) FROM assets) AS assets,
          (SELECT COUNT(*) FROM assets WHERE kind IN ('generated', 'campaign-creative')) AS creatives`,
        args: [since7, since30],
      }),
      this.#database.execute({
        sql: `SELECT research_status, COUNT(*) AS count
          FROM brands
          GROUP BY research_status`,
        args: [],
      }),
      this.#database.execute({
        sql: `SELECT COUNT(*) AS count FROM sessions
          WHERE revoked_at IS NULL AND expires_at > ?`,
        args: [nowSeconds],
      }),
    ])

    const row = totals.rows[0]
    const researchCounts = { idle: 0, running: 0, ready: 0, failed: 0 }
    for (const researchRow of research.rows) {
      const status = rowString(researchRow, 'research_status')
      if (status === 'idle' || status === 'running' || status === 'ready' || status === 'failed') {
        researchCounts[status] = rowNumber(researchRow, 'count')
      }
    }

    return {
      users: row ? rowNumber(row, 'users') : 0,
      admins: row ? rowNumber(row, 'admins') : 0,
      usersLast7Days: row ? rowNumber(row, 'users_7d') : 0,
      usersLast30Days: row ? rowNumber(row, 'users_30d') : 0,
      brands: row ? rowNumber(row, 'brands') : 0,
      campaigns: row ? rowNumber(row, 'campaigns') : 0,
      assets: row ? rowNumber(row, 'assets') : 0,
      creatives: row ? rowNumber(row, 'creatives') : 0,
      activeSessions: sessions.rows[0] ? rowNumber(sessions.rows[0], 'count') : 0,
      research: researchCounts,
    }
  }

  async listUsers(): Promise<AdminUserSummary[]> {
    const result = await this.#database.execute({
      sql: `SELECT
          u.id,
          u.email,
          u.name,
          u.role,
          u.created_at,
          (SELECT COUNT(*) FROM brands b WHERE b.user_id = u.id) AS brand_count,
          (SELECT COUNT(*) FROM campaigns c WHERE c.user_id = u.id) AS campaign_count,
          (SELECT COUNT(*) FROM assets a WHERE a.user_id = u.id) AS asset_count,
          (SELECT COUNT(*) FROM assets a
            WHERE a.user_id = u.id AND a.kind IN ('generated', 'campaign-creative')) AS creative_count
        FROM users u
        ORDER BY u.created_at DESC`,
      args: [],
    })

    return result.rows.map((row) => ({
      id: rowString(row, 'id'),
      email: rowString(row, 'email'),
      name: rowString(row, 'name'),
      role: rowString(row, 'role') === 'admin' ? 'admin' : 'user',
      createdAt: rowString(row, 'created_at'),
      brandCount: rowNumber(row, 'brand_count'),
      campaignCount: rowNumber(row, 'campaign_count'),
      assetCount: rowNumber(row, 'asset_count'),
      creativeCount: rowNumber(row, 'creative_count'),
    }))
  }
}
