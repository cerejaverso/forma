import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDatabase, migrateDatabase } from '../../src/database.js'
import { MetaConnectRepository } from '../../src/meta/meta-connect-repository.js'
import {
  decryptMetaAccessToken,
  encryptMetaAccessToken,
  isEncryptedMetaAccessToken,
  META_TOKEN_CIPHER_PREFIX,
} from '../../src/meta/token-crypto.js'

const KEY = 'test-meta-token-encryption-key-32b!!'
const TOKEN = 'EAAB_plain_secret_token_value_xx'

describe('token-crypto', () => {
  it('cifra e recupera access_token', () => {
    const sealed = encryptMetaAccessToken(TOKEN, KEY)
    assert.ok(sealed.startsWith(META_TOKEN_CIPHER_PREFIX))
    assert.equal(isEncryptedMetaAccessToken(sealed), true)
    assert.equal(sealed.includes(TOKEN), false)
    assert.equal(decryptMetaAccessToken(sealed, KEY), TOKEN)
  })

  it('aceita plaintext legado sem prefixo', () => {
    assert.equal(decryptMetaAccessToken(TOKEN, KEY), TOKEN)
  })
})

describe('MetaConnectRepository encrypt-at-rest', () => {
  it('persiste cifrado e devolve plaintext via get()', async () => {
    const database = createDatabase({ url: ':memory:' })
    await migrateDatabase(database)
    const now = '2026-07-23T12:00:00.000Z'

    await database.execute({
      sql: `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
      args: ['user_enc', 'enc@example.com', 'Enc', 'hash', now, now],
    })
    await database.execute({
      sql: `INSERT INTO brands (
        id, user_id, name, website, description, social_links_json, industry, audience,
        offer, voice, differentiators, proof_points, visual_style, guardrails,
        preferred_terms_json, forbidden_terms_json, country, language, timezone,
        channels_json, default_cta, palette_json, created_at, updated_at
      ) VALUES (?, ?, ?, '', '', '[]', '', '', '', '', '', '', '', '', '[]', '[]', '', '', '', '[]', '', '[]', ?, ?)`,
      args: ['brand_enc', 'user_enc', 'Brand Enc', now, now],
    })

    const repo = new MetaConnectRepository(database, { encryptionKey: KEY })
    await repo.saveConnection({
      id: 'conn_enc',
      brandId: 'brand_enc',
      userId: 'user_enc',
      status: 'connected',
      scopes: ['ads_read'],
      assets: { adAccountIds: ['act_1'] },
      connectedAt: now,
      updatedAt: now,
      lastError: null,
    })
    await repo.save({
      connectionId: 'conn_enc',
      accessToken: TOKEN,
      tokenType: 'long_lived',
      expiresAt: null,
    })

    const raw = await database.execute({
      sql: 'SELECT access_token FROM meta_tokens WHERE connection_id = ?',
      args: ['conn_enc'],
    })
    const stored = String(raw.rows[0]?.access_token ?? '')
    assert.ok(isEncryptedMetaAccessToken(stored))
    assert.equal(stored.includes(TOKEN), false)

    const loaded = await repo.get('conn_enc')
    assert.equal(loaded?.accessToken, TOKEN)

    database.close()
  })
})
