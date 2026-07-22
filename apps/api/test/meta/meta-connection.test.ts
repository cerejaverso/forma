import assert from 'node:assert/strict'
import { inspect } from 'node:util'
import { describe, it } from 'node:test'
import { META_CONNECT_V1_SCOPES } from '@forma/contracts'
import {
  completeConnection,
  createPendingConnection,
  disconnectConnection,
  markNeedsReauth,
} from '../../src/meta/connection-service.js'
import {
  InMemoryMetaTokenStore,
  redactToken,
  tokenDebugSummary,
} from '../../src/meta/token-store.js'
import { NOW } from '../domain/fixtures.js'

const SECRET = 'EAAB_test_token_value_secret_do_not_log'

describe('meta connection + token store', () => {
  it('pending → connected marca assets selecionados e persiste token', async () => {
    const tokens = new InMemoryMetaTokenStore()
    const pending = createPendingConnection({
      id: 'conn1',
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: [...META_CONNECT_V1_SCOPES],
      now: NOW,
    })
    assert.equal(pending.status, 'pending')
    assert.deepEqual(pending.assets.adAccountIds, [])

    const connected = await completeConnection({
      connection: pending,
      assets: {
        pageId: 'page_1',
        pageName: 'Ateliê',
        igUserId: 'ig_1',
        igUsername: 'atelie',
        adAccountIds: ['act_1', 'act_2'],
      },
      now: NOW,
      tokenStore: tokens,
      accessToken: SECRET,
    })
    assert.equal(connected.status, 'connected')
    assert.equal(connected.assets.pageId, 'page_1')
    assert.equal(connected.assets.igUserId, 'ig_1')
    assert.deepEqual(connected.assets.adAccountIds, ['act_1', 'act_2'])
    assert.equal(connected.connectedAt, NOW)

    const stored = await tokens.get('conn1')
    assert.ok(stored)
    assert.equal(stored.accessToken, SECRET)
  })

  it('aceita connect só com Page, só IG ou só Ad Account', async () => {
    const tokens = new InMemoryMetaTokenStore()
    const base = createPendingConnection({
      id: 'conn_page',
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: ['ads_read'],
      now: NOW,
    })

    const withPage = await completeConnection({
      connection: { ...base, id: 'conn_page' },
      assets: { pageId: 'page_only', adAccountIds: [] },
      now: NOW,
      tokenStore: tokens,
      accessToken: 'token_page_only_xx',
    })
    assert.equal(withPage.assets.pageId, 'page_only')

    const withIg = await completeConnection({
      connection: { ...base, id: 'conn_ig', status: 'pending' },
      assets: { igUserId: 'ig_only', adAccountIds: [] },
      now: NOW,
      tokenStore: tokens,
      accessToken: 'token_ig_only_xxxx',
    })
    assert.equal(withIg.assets.igUserId, 'ig_only')

    const withAd = await completeConnection({
      connection: { ...base, id: 'conn_ad', status: 'pending' },
      assets: { adAccountIds: ['act_only'] },
      now: NOW,
      tokenStore: tokens,
      accessToken: 'token_ad_only_xxxx',
    })
    assert.deepEqual(withAd.assets.adAccountIds, ['act_only'])
  })

  it('rejeita complete sem assets, token curto, scopes write e status inválido', async () => {
    const tokens = new InMemoryMetaTokenStore()
    const pending = createPendingConnection({
      id: 'conn_bad',
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: ['ads_read'],
      now: NOW,
    })

    await assert.rejects(
      () => completeConnection({
        connection: pending,
        assets: { adAccountIds: [] },
        now: NOW,
        tokenStore: tokens,
        accessToken: SECRET,
      }),
      /Selecione ao menos/,
    )
    await assert.rejects(
      () => completeConnection({
        connection: pending,
        assets: { pageId: 'p1', adAccountIds: [] },
        now: NOW,
        tokenStore: tokens,
        accessToken: 'short',
      }),
      /access_token inválido/,
    )
    await assert.rejects(
      () => completeConnection({
        connection: pending,
        assets: { pageId: 'p1', adAccountIds: [] },
        scopes: ['ads_management'],
        now: NOW,
        tokenStore: tokens,
        accessToken: SECRET,
      }),
      /proibidos/,
    )

    const revoked = await disconnectConnection({
      connection: await completeConnection({
        connection: pending,
        assets: { pageId: 'p1', adAccountIds: [] },
        now: NOW,
        tokenStore: tokens,
        accessToken: SECRET,
      }),
      now: NOW,
      tokenStore: tokens,
    })
    await assert.rejects(
      () => completeConnection({
        connection: revoked,
        assets: { pageId: 'p1', adAccountIds: [] },
        now: NOW,
        tokenStore: tokens,
        accessToken: SECRET,
      }),
      /pending\|needs_reauth/,
    )
  })

  it('disconnect limpa tokens; reauth limpa token e permite reconnect', async () => {
    const tokens = new InMemoryMetaTokenStore()
    const pending = createPendingConnection({
      id: 'conn_reauth',
      brandId: 'brand_1',
      userId: 'user_1',
      scopes: [...META_CONNECT_V1_SCOPES],
      now: NOW,
    })
    const connected = await completeConnection({
      connection: pending,
      assets: { pageId: 'page_1', adAccountIds: ['act_1'] },
      now: NOW,
      tokenStore: tokens,
      accessToken: SECRET,
    })
    assert.ok(await tokens.get('conn_reauth'))

    const needsReauth = await markNeedsReauth({
      connection: connected,
      now: '2026-07-22T16:00:00.000Z',
      reason: 'OAuthException: session expired',
      tokenStore: tokens,
    })
    assert.equal(needsReauth.status, 'needs_reauth')
    assert.match(needsReauth.lastError ?? '', /session expired/)
    assert.equal(await tokens.get('conn_reauth'), null)

    const reconnected = await completeConnection({
      connection: needsReauth,
      assets: {
        pageId: 'page_1',
        igUserId: 'ig_new',
        adAccountIds: ['act_1'],
      },
      now: '2026-07-22T16:05:00.000Z',
      tokenStore: tokens,
      accessToken: 'EAAB_new_long_lived_token_xx',
    })
    assert.equal(reconnected.status, 'connected')
    assert.equal(reconnected.connectedAt, NOW) // preserved from first connect
    assert.equal(reconnected.assets.igUserId, 'ig_new')
    assert.equal((await tokens.get('conn_reauth'))?.accessToken, 'EAAB_new_long_lived_token_xx')

    const revoked = await disconnectConnection({
      connection: reconnected,
      now: '2026-07-22T17:00:00.000Z',
      tokenStore: tokens,
    })
    assert.equal(revoked.status, 'revoked')
    assert.equal(await tokens.get('conn_reauth'), null)

    await assert.rejects(
      () => disconnectConnection({ connection: revoked, now: NOW, tokenStore: tokens }),
      /desconectar/,
    )
    await assert.rejects(
      () => markNeedsReauth({ connection: revoked, now: NOW, reason: 'x' }),
      /connected/,
    )
  })

  it('token store nunca expõe access_token em inspect/JSON/redact', async () => {
    const tokens = new InMemoryMetaTokenStore()
    await tokens.save({
      connectionId: 'conn_log',
      accessToken: SECRET,
      tokenType: 'long_lived',
      expiresAt: null,
    })

    const dumped = inspect(tokens)
    assert.equal(dumped.includes(SECRET), false)
    assert.ok(dumped.includes('EAAB'))
    assert.ok(dumped.includes('…'))

    const json = JSON.stringify(tokens)
    assert.equal(json.includes(SECRET), false)
    assert.equal(JSON.parse(json)[0].accessToken, redactToken(SECRET))

    const summary = tokenDebugSummary({
      connectionId: 'conn_log',
      accessToken: SECRET,
      tokenType: 'long_lived',
      expiresAt: null,
    })
    assert.equal(summary.accessToken, redactToken(SECRET))
    assert.equal(redactToken(SECRET), 'EAAB…_log')
    assert.equal(redactToken('short'), '***')
  })
})
