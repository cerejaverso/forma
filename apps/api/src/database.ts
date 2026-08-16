import { createClient, type Client, type InStatement, type Row } from '@libsql/client'

export const MAX_ASSET_BYTES = 8 * 1024 * 1024

type DatabaseOptions = {
  url: string
  authToken?: string
}

type Migration = {
  version: number
  statements: string[]
}

const migrations: Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        issued_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS sessions_user_expires_idx
        ON sessions(user_id, expires_at)`,
      `CREATE TABLE IF NOT EXISTS brands (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        website TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        industry TEXT NOT NULL DEFAULT '',
        audience TEXT NOT NULL DEFAULT '',
        offer TEXT NOT NULL DEFAULT '',
        voice TEXT NOT NULL DEFAULT '',
        differentiators TEXT NOT NULL DEFAULT '',
        proof_points TEXT NOT NULL DEFAULT '',
        visual_style TEXT NOT NULL DEFAULT '',
        guardrails TEXT NOT NULL DEFAULT '',
        preferred_terms_json TEXT NOT NULL DEFAULT '[]',
        forbidden_terms_json TEXT NOT NULL DEFAULT '[]',
        country TEXT NOT NULL DEFAULT 'BR',
        language TEXT NOT NULL DEFAULT 'pt-BR',
        timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
        channels_json TEXT NOT NULL DEFAULT '[]',
        default_cta TEXT NOT NULL DEFAULT '',
        palette_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS brands_user_updated_idx
        ON brands(user_id, updated_at DESC)`,
      `CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        brand_id TEXT,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        filename TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        mime_type TEXT NOT NULL CHECK (mime_type IN (
          'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'
        )),
        byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= ${MAX_ASSET_BYTES}),
        sha256 TEXT NOT NULL,
        content BLOB NOT NULL,
        width INTEGER,
        height INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS assets_user_created_idx
        ON assets(user_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS assets_brand_created_idx
        ON assets(brand_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS assets_user_sha_idx
        ON assets(user_id, sha256)`,
      `CREATE TABLE IF NOT EXISTS campaigns (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        brand_id TEXT NOT NULL,
        title TEXT NOT NULL,
        theme TEXT NOT NULL,
        objective TEXT NOT NULL,
        offer TEXT NOT NULL DEFAULT '',
        channels_json TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        timezone TEXT NOT NULL,
        posts_per_week INTEGER NOT NULL,
        frequency TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'draft',
        engine TEXT NOT NULL DEFAULT 'preview',
        plan_summary TEXT NOT NULL DEFAULT '',
        big_idea TEXT NOT NULL DEFAULT '',
        audience_insight TEXT NOT NULL DEFAULT '',
        conversion_strategy TEXT NOT NULL DEFAULT '',
        cadence_rationale TEXT NOT NULL DEFAULT '',
        creative_direction TEXT NOT NULL DEFAULT '',
        content_pillars_json TEXT NOT NULL DEFAULT '[]',
        kpis_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS campaigns_user_updated_idx
        ON campaigns(user_id, updated_at DESC)`,
      `CREATE INDEX IF NOT EXISTS campaigns_brand_dates_idx
        ON campaigns(brand_id, start_date, end_date)`,
      `CREATE TABLE IF NOT EXISTS campaign_assets (
        campaign_id TEXT NOT NULL,
        asset_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (campaign_id, asset_id),
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS campaign_assets_asset_idx
        ON campaign_assets(asset_id)`,
      `CREATE TABLE IF NOT EXISTS campaign_posts (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        publish_at TEXT NOT NULL,
        channel TEXT NOT NULL,
        format TEXT NOT NULL,
        pillar TEXT NOT NULL,
        title TEXT NOT NULL,
        objective TEXT NOT NULL,
        hook TEXT NOT NULL,
        caption TEXT NOT NULL,
        cta TEXT NOT NULL,
        hashtags_json TEXT NOT NULL DEFAULT '[]',
        creative_brief TEXT NOT NULL,
        asset_ids_json TEXT NOT NULL DEFAULT '[]',
        alt_text TEXT NOT NULL DEFAULT '',
        utm_json TEXT NOT NULL DEFAULT '{}',
        creative_asset_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
        FOREIGN KEY (creative_asset_id) REFERENCES assets(id) ON DELETE SET NULL
      )`,
      `CREATE INDEX IF NOT EXISTS campaign_posts_campaign_publish_idx
        ON campaign_posts(campaign_id, publish_at, position)`,
    ],
  },
  {
    version: 2,
    statements: [
      `CREATE TABLE IF NOT EXISTS campaign_post_creatives (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        post_id TEXT NOT NULL,
        placement TEXT NOT NULL,
        aspect_ratio TEXT NOT NULL CHECK (aspect_ratio IN (
          '1:1', '16:9', '9:16', '4:5', '2:3', '4:3', '3:4'
        )),
        asset_id TEXT NOT NULL,
        include_logo INTEGER NOT NULL DEFAULT 1 CHECK (include_logo IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES campaign_posts(id) ON DELETE CASCADE,
        FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
        UNIQUE (post_id, placement, aspect_ratio)
      )`,
      `CREATE INDEX IF NOT EXISTS campaign_post_creatives_campaign_idx
        ON campaign_post_creatives(campaign_id, post_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS campaign_post_creatives_asset_idx
        ON campaign_post_creatives(asset_id)`,
    ],
  },
  {
    version: 3,
    statements: [
      `ALTER TABLE campaign_assets ADD COLUMN role TEXT NOT NULL DEFAULT 'reference'
        CHECK (role IN ('product', 'reference', 'logo', 'creative'))`,
      `ALTER TABLE campaign_assets ADD COLUMN notes TEXT NOT NULL DEFAULT ''`,
      `UPDATE campaign_assets SET role = CASE (
        SELECT a.kind FROM assets a WHERE a.id = campaign_assets.asset_id
      )
        WHEN 'product' THEN 'product'
        WHEN 'logo' THEN 'logo'
        WHEN 'logo-variation' THEN 'logo'
        WHEN 'generated' THEN 'creative'
        WHEN 'campaign-creative' THEN 'creative'
        ELSE 'reference'
      END`,
    ],
  },
  {
    version: 4,
    statements: [
      `ALTER TABLE brands ADD COLUMN social_links_json TEXT NOT NULL DEFAULT '[]'`,
      `ALTER TABLE brands ADD COLUMN research_status TEXT NOT NULL DEFAULT 'idle'
        CHECK (research_status IN ('idle', 'running', 'ready', 'failed'))`,
      `ALTER TABLE brands ADD COLUMN research_report_json TEXT`,
      `ALTER TABLE brands ADD COLUMN research_error TEXT`,
      `ALTER TABLE brands ADD COLUMN research_started_at TEXT`,
      `ALTER TABLE brands ADD COLUMN research_generated_at TEXT`,
      `ALTER TABLE brands ADD COLUMN research_provider_response_id TEXT`,
      `CREATE INDEX IF NOT EXISTS brands_research_status_idx
        ON brands(research_status, research_started_at)`,
    ],
  },
  {
    version: 5,
    statements: [
      `ALTER TABLE brands ADD COLUMN research_revision INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE brands ADD COLUMN research_review_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (research_review_status IN ('pending', 'approved'))`,
      `ALTER TABLE brands ADD COLUMN research_reviewed_at TEXT`,
      `ALTER TABLE brands ADD COLUMN research_edited_at TEXT`,
      `UPDATE brands SET
        research_review_status = 'approved',
        research_reviewed_at = research_generated_at
        WHERE research_status = 'ready' AND research_report_json IS NOT NULL`,
    ],
  },
  {
    version: 6,
    statements: [
      `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin'))`,
      `CREATE INDEX IF NOT EXISTS users_role_created_idx
        ON users(role, created_at DESC)`,
    ],
  },
  {
    version: 7,
    statements: [
      // Break cleanly to the campaign/creative brief (schema v3): wipe legacy dossiers.
      `UPDATE brands SET
        research_status = 'idle',
        research_report_json = NULL,
        research_error = NULL,
        research_started_at = NULL,
        research_generated_at = NULL,
        research_provider_response_id = NULL,
        research_revision = 0,
        research_review_status = 'pending',
        research_reviewed_at = NULL,
        research_edited_at = NULL`,
    ],
  },
  {
    version: 8,
    statements: [
      `CREATE TABLE IF NOT EXISTS brand_profiles (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL UNIQUE,
        version INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('provisional', 'validated')),
        profile_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS brand_profiles_brand_id_idx
        ON brand_profiles(brand_id)`,
      `CREATE TABLE IF NOT EXISTS meta_connections (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'connected', 'needs_reauth', 'revoked')),
        scopes_json TEXT NOT NULL DEFAULT '[]',
        assets_json TEXT NOT NULL DEFAULT '{}',
        connected_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS meta_connections_brand_id_idx
        ON meta_connections(brand_id)`,
      `CREATE INDEX IF NOT EXISTS meta_connections_user_id_idx
        ON meta_connections(user_id)`,
      `CREATE TABLE IF NOT EXISTS meta_tokens (
        connection_id TEXT PRIMARY KEY,
        access_token TEXT NOT NULL,
        token_type TEXT NOT NULL CHECK (token_type IN ('user', 'long_lived', 'system')),
        expires_at TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (connection_id) REFERENCES meta_connections(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS competitor_ads (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('ads_archive_api', 'assisted_import')),
        page_id TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        imported_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS competitor_ads_brand_imported_idx
        ON competitor_ads(brand_id, imported_at DESC)`,
      `CREATE TABLE IF NOT EXISTS meta_insight_rows (
        id TEXT PRIMARY KEY,
        connection_id TEXT NOT NULL,
        row_json TEXT NOT NULL,
        external_id TEXT NOT NULL,
        level TEXT NOT NULL,
        date_start TEXT NOT NULL,
        date_stop TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (connection_id) REFERENCES meta_connections(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS meta_insight_rows_connection_date_idx
        ON meta_insight_rows(connection_id, date_start)`,
    ],
  },
  {
    version: 9,
    statements: [
      `CREATE TABLE IF NOT EXISTS persona_maps (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        map_json TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS persona_maps_brand_id_idx
        ON persona_maps(brand_id)`,
      `CREATE TABLE IF NOT EXISTS bastidor_items (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        item_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('raw', 'usable', 'used')),
        score REAL NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS bastidor_items_brand_status_idx
        ON bastidor_items(brand_id, status)`,
      `CREATE TABLE IF NOT EXISTS content_pieces (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        piece_json TEXT NOT NULL,
        argument_id TEXT NOT NULL,
        format TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS content_pieces_brand_argument_idx
        ON content_pieces(brand_id, argument_id)`,
    ],
  },
  {
    version: 10,
    statements: [
      `CREATE TABLE IF NOT EXISTS ig_audits (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        audit_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('draft', 'completed')),
        overall_score REAL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS ig_audits_brand_status_idx
        ON ig_audits(brand_id, status)`,
    ],
  },
  {
    version: 11,
    statements: [
      // Forma performance lifecycle — orthogonal to campaigns.status (planning).
      `ALTER TABLE campaigns ADD COLUMN lifecycle TEXT NOT NULL DEFAULT 'draft'
        CHECK (lifecycle IN ('draft', 'exported', 'published', 'measured'))`,
      `CREATE INDEX IF NOT EXISTS campaigns_lifecycle_idx
        ON campaigns(lifecycle)`,
    ],
  },
  {
    version: 12,
    statements: [
      `CREATE TABLE IF NOT EXISTS brand_profile_versions (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('provisional', 'validated')),
        profile_json TEXT NOT NULL,
        archived_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
        UNIQUE (brand_id, version)
      )`,
      `CREATE INDEX IF NOT EXISTS brand_profile_versions_brand_idx
        ON brand_profile_versions(brand_id, version DESC)`,
    ],
  },
  {
    version: 13,
    statements: [
      `CREATE TABLE IF NOT EXISTS business_discovery_snapshots (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        username TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        fetched_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
        FOREIGN KEY (connection_id) REFERENCES meta_connections(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS business_discovery_brand_fetched_idx
        ON business_discovery_snapshots(brand_id, fetched_at DESC)`,
    ],
  },
  {
    version: 14,
    statements: [
      `CREATE TABLE IF NOT EXISTS editorial_slots (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        date TEXT NOT NULL,
        format TEXT NOT NULL,
        mix_pillar TEXT NOT NULL CHECK (mix_pillar IN ('brand', 'edu', 'community')),
        status TEXT NOT NULL,
        slot_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS editorial_slots_brand_date_idx
        ON editorial_slots(brand_id, date)`,
      `CREATE TABLE IF NOT EXISTS brand_aesthetic_guides (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        guide_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
        UNIQUE (brand_id, version)
      )`,
      `CREATE INDEX IF NOT EXISTS brand_aesthetic_guides_brand_idx
        ON brand_aesthetic_guides(brand_id, version DESC)`,
      `CREATE TABLE IF NOT EXISTS hook_library_items (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('raw', 'usable', 'used')),
        item_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS hook_library_brand_status_idx
        ON hook_library_items(brand_id, status)`,
      `CREATE TABLE IF NOT EXISTS reel_scripts (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        platform TEXT NOT NULL CHECK (platform IN ('reel', 'tiktok')),
        script_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS reel_scripts_brand_idx
        ON reel_scripts(brand_id, updated_at DESC)`,
      `CREATE TABLE IF NOT EXISTS creative_test_cells (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        status TEXT NOT NULL,
        cell_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS creative_test_cells_brand_idx
        ON creative_test_cells(brand_id, updated_at DESC)`,
      `CREATE TABLE IF NOT EXISTS next_content_ideas (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('proposed', 'accepted', 'dismissed')),
        idea_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS next_content_ideas_brand_idx
        ON next_content_ideas(brand_id, status)`,
    ],
  },
  {
    version: 15,
    statements: [
      `ALTER TABLE campaign_posts ADD COLUMN content_piece_id TEXT`,
      `ALTER TABLE campaigns ADD COLUMN strategy_brief_json TEXT`,
      `CREATE TABLE IF NOT EXISTS carousel_narratives (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        narrative_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS carousel_narratives_brand_idx
        ON carousel_narratives(brand_id, version DESC)`,
    ],
  },
]

export type Database = Client

export function createDatabase(options: DatabaseOptions): Database {
  return createClient({
    url: options.url,
    authToken: options.authToken || undefined,
  })
}

export async function migrateDatabase(database: Database) {
  await database.execute('PRAGMA foreign_keys = ON')
  await database.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`)

  const appliedResult = await database.execute('SELECT version FROM schema_migrations')
  const applied = new Set(appliedResult.rows.map((row) => rowNumber(row, 'version')))

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue

    const appliedAt = new Date().toISOString()
    const statements: InStatement[] = migration.statements.map((sql) => ({ sql, args: [] }))
    statements.push({
      sql: 'INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (?, ?)',
      args: [migration.version, appliedAt],
    })
    await database.batch(statements, 'write')
  }
}

export function rowString(row: Row, key: string) {
  const value = row[key]
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint') return String(value)
  return ''
}

export function rowNullableString(row: Row, key: string) {
  const value = row[key]
  if (value === null || value === undefined) return null
  return rowString(row, key)
}

export function rowNumber(row: Row, key: string) {
  const value = row[key]
  if (typeof value === 'number') return value
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'string') return Number(value)
  return 0
}

export function rowNullableNumber(row: Row, key: string) {
  const value = row[key]
  if (value === null || value === undefined) return null
  return rowNumber(row, key)
}

export function rowBytes(row: Row, key: string) {
  const value: unknown = row[key]
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (value instanceof Uint8Array) return value
  throw new Error(`A coluna ${key} não contém bytes.`)
}

export function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}
