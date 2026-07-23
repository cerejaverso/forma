import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDatabase, migrateDatabase, rowNumber, rowString } from '../src/database.js'

const ALL_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]

describe('database migrations', () => {
  it('applies identity/meta DDL as schema version 8', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    const applied = versions.rows.map((row) => rowNumber(row, 'version'))
    assert.deepEqual(applied, ALL_VERSIONS)

    const tables = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'table'
         AND name IN (
           'brand_profiles',
           'meta_connections',
           'meta_tokens',
           'competitor_ads',
           'meta_insight_rows'
         )
       ORDER BY name`,
    )
    assert.deepEqual(
      tables.rows.map((row) => rowString(row, 'name')),
      [
        'brand_profiles',
        'competitor_ads',
        'meta_connections',
        'meta_insight_rows',
        'meta_tokens',
      ],
    )

    const indexes = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'index'
         AND name IN (
           'brand_profiles_brand_id_idx',
           'meta_connections_brand_id_idx',
           'meta_connections_user_id_idx',
           'competitor_ads_brand_imported_idx',
           'meta_insight_rows_connection_date_idx'
         )
       ORDER BY name`,
    )
    assert.deepEqual(
      indexes.rows.map((row) => rowString(row, 'name')),
      [
        'brand_profiles_brand_id_idx',
        'competitor_ads_brand_imported_idx',
        'meta_connections_brand_id_idx',
        'meta_connections_user_id_idx',
        'meta_insight_rows_connection_date_idx',
      ],
    )
  })

  it('applies content studio DDL as schema version 9', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    assert.deepEqual(
      versions.rows.map((row) => rowNumber(row, 'version')),
      ALL_VERSIONS,
    )

    const tables = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'table'
         AND name IN (
           'persona_maps',
           'bastidor_items',
           'content_pieces'
         )
       ORDER BY name`,
    )
    assert.deepEqual(
      tables.rows.map((row) => rowString(row, 'name')),
      [
        'bastidor_items',
        'content_pieces',
        'persona_maps',
      ],
    )
  })

  it('applies ig audit DDL as schema version 10', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    assert.deepEqual(
      versions.rows.map((row) => rowNumber(row, 'version')),
      ALL_VERSIONS,
    )

    const tables = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name = 'ig_audits'`,
    )
    assert.equal(tables.rows.length, 1)

    const indexes = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND name = 'ig_audits_brand_status_idx'`,
    )
    assert.equal(indexes.rows.length, 1)
  })

  it('applies campaign lifecycle DDL as schema version 11', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    assert.deepEqual(
      versions.rows.map((row) => rowNumber(row, 'version')),
      ALL_VERSIONS,
    )

    const columns = await database.execute(`PRAGMA table_info(campaigns)`)
    const names = columns.rows.map((row) => rowString(row, 'name'))
    assert.ok(names.includes('lifecycle'), 'campaigns.lifecycle column')

    const indexes = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND name = 'campaigns_lifecycle_idx'`,
    )
    assert.equal(indexes.rows.length, 1)
  })

  it('applies brand profile versions DDL as schema version 12', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    assert.deepEqual(
      versions.rows.map((row) => rowNumber(row, 'version')),
      ALL_VERSIONS,
    )

    const tables = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name = 'brand_profile_versions'`,
    )
    assert.equal(tables.rows.length, 1)

    const indexes = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND name = 'brand_profile_versions_brand_idx'`,
    )
    assert.equal(indexes.rows.length, 1)
  })

  it('applies business discovery snapshots DDL as schema version 13', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)

    const versions = await database.execute(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
    assert.deepEqual(
      versions.rows.map((row) => rowNumber(row, 'version')),
      ALL_VERSIONS,
    )

    const tables = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name = 'business_discovery_snapshots'`,
    )
    assert.equal(tables.rows.length, 1)

    const indexes = await database.execute(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND name = 'business_discovery_brand_fetched_idx'`,
    )
    assert.equal(indexes.rows.length, 1)
  })
})
