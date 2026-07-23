import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  exchangeForLongLivedUserToken,
  exchangeMetaAuthorizationCode,
} from '../../src/meta/oauth-token-exchange.js'

const APP_SECRET = 'app_secret_value_do_not_leak'
const CODE = 'oauth_code_secret_abc'
const TOKEN = 'EAAB_user_token_secret_xyz'

describe('oauth-token-exchange', () => {
  it('troca code por access_token', async () => {
    const result = await exchangeMetaAuthorizationCode({
      code: CODE,
      redirectUri: 'https://localhost/meta/oauth/callback',
      appId: 'app_123',
      appSecret: APP_SECRET,
      fetch: async (input) => {
        const url = String(input)
        assert.match(url, /oauth\/access_token/)
        assert.match(url, /client_id=app_123/)
        assert.match(url, /code=oauth_code_secret_abc/)
        return Response.json({
          access_token: TOKEN,
          token_type: 'bearer',
          expires_in: 5_184_000,
        })
      },
    })

    assert.equal(result.accessToken, TOKEN)
    assert.equal(result.tokenType, 'bearer')
    assert.equal(result.expiresIn, 5_184_000)
  })

  it('exige META_APP_ID/SECRET', async () => {
    const previousId = process.env.META_APP_ID
    const previousSecret = process.env.META_APP_SECRET
    delete process.env.META_APP_ID
    delete process.env.META_APP_SECRET
    try {
      await assert.rejects(
        () => exchangeMetaAuthorizationCode({
          code: CODE,
          redirectUri: 'https://localhost/callback',
          fetch: async () => new Response('{}'),
        }),
        /META_APP_ID/,
      )
    } finally {
      if (previousId === undefined) delete process.env.META_APP_ID
      else process.env.META_APP_ID = previousId
      if (previousSecret === undefined) delete process.env.META_APP_SECRET
      else process.env.META_APP_SECRET = previousSecret
    }
  })

  it('não vaza segredos em erro Graph', async () => {
    await assert.rejects(
      () => exchangeMetaAuthorizationCode({
        code: CODE,
        redirectUri: 'https://localhost/callback',
        appId: 'app_123',
        appSecret: APP_SECRET,
        fetch: async () => Response.json(
          { error: { message: `bad secret ${APP_SECRET} code ${CODE}` } },
          { status: 400 },
        ),
      }),
      (error: unknown) => {
        assert.ok(error instanceof Error)
        assert.equal(error.message.includes(APP_SECRET), false)
        assert.equal(error.message.includes(CODE), false)
        assert.match(error.message, /\[redacted\]/)
        return true
      },
    )
  })

  it('faz upgrade para long-lived token', async () => {
    const result = await exchangeForLongLivedUserToken({
      shortLivedToken: 'short_token',
      appId: 'app_123',
      appSecret: APP_SECRET,
      fetch: async (input) => {
        assert.match(String(input), /fb_exchange_token/)
        return Response.json({ access_token: TOKEN, expires_in: 5_184_000 })
      },
    })
    assert.equal(result.accessToken, TOKEN)
  })
})
