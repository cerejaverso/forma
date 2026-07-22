import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  InMemoryOAuthStateStore,
  consumeOAuthState,
  createOAuthState,
} from '../../src/meta/oauth-state.js'

describe('meta oauth state', () => {
  it('cria state com TTL e consome uma única vez', async () => {
    const store = new InMemoryOAuthStateStore()
    const now = new Date('2026-07-22T15:00:00.000Z')
    const created = await createOAuthState({
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: ['ads_read', 'pages_show_list'],
      now,
      ttlSeconds: 60,
      store,
    })
    assert.equal(created.consumedAt, null)
    assert.equal(created.brandId, 'brand_1')
    assert.ok(created.state.length >= 16)

    const consumed = await consumeOAuthState({ state: created.state, now, store })
    assert.ok(consumed.consumedAt)
    assert.deepEqual(consumed.scopes, ['ads_read', 'pages_show_list'])

    await assert.rejects(
      () => consumeOAuthState({ state: created.state, now, store }),
      /já consumido/,
    )
  })

  it('rejeita state inválido, em branco e expirado', async () => {
    const store = new InMemoryOAuthStateStore()
    const now = new Date('2026-07-22T15:00:00.000Z')

    await assert.rejects(
      () => consumeOAuthState({ state: 'does-not-exist-state-xx', now, store }),
      /inválido/,
    )
    await assert.rejects(
      () => consumeOAuthState({ state: '   ', now, store }),
      /inválido/,
    )

    const expired = await createOAuthState({
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: ['ads_read'],
      now,
      ttlSeconds: 1,
      store,
    })
    await assert.rejects(
      () => consumeOAuthState({
        state: expired.state,
        now: new Date(now.getTime() + 5_000),
        store,
      }),
      /expirado/,
    )

    // Exact boundary: expiresAt <= now → expired
    const boundary = await createOAuthState({
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: ['instagram_basic'],
      now,
      ttlSeconds: 10,
      store,
    })
    await assert.rejects(
      () => consumeOAuthState({
        state: boundary.state,
        now: new Date(boundary.expiresAt),
        store,
      }),
      /expirado/,
    )
  })

  it('rejeita scopes proibidos e TTL inválido na criação', async () => {
    const store = new InMemoryOAuthStateStore()
    const now = new Date('2026-07-22T15:00:00.000Z')

    await assert.rejects(
      () => createOAuthState({
        brandId: 'brand_1',
        userId: 'user_1',
        scopes: ['ads_management'],
        now,
        store,
      }),
      /proibidos/,
    )
    await assert.rejects(
      () => createOAuthState({
        brandId: 'brand_1',
        userId: 'user_1',
        scopes: ['ads_read'],
        now,
        ttlSeconds: 0,
        store,
      }),
      /TTL OAuth inválido/,
    )
    await assert.rejects(
      () => createOAuthState({
        brandId: 'brand_1',
        userId: 'user_1',
        scopes: ['ads_read'],
        now,
        ttlSeconds: 9_999,
        store,
      }),
      /TTL OAuth inválido/,
    )
  })
})
