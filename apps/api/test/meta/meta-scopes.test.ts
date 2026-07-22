import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  META_CONNECT_FORBIDDEN_SCOPES,
  META_CONNECT_V1_SCOPES,
} from '@forma/contracts'
import {
  META_CONNECT_DEFAULT_SCOPES,
  assertReadOnlyScopes,
  isForbiddenMetaScope,
  isMetaConnectV1Scope,
} from '../../src/meta/scopes.js'

describe('meta scopes', () => {
  it('v1 scopes são exatamente os 5 read-only', () => {
    assert.deepEqual([...META_CONNECT_V1_SCOPES], [
      'ads_read',
      'instagram_basic',
      'instagram_manage_insights',
      'pages_show_list',
      'pages_read_engagement',
    ])
    assert.deepEqual(
      assertReadOnlyScopes([...META_CONNECT_DEFAULT_SCOPES]),
      [...META_CONNECT_V1_SCOPES],
    )
    assert.equal(META_CONNECT_DEFAULT_SCOPES.includes('ads_management' as never), false)
  })

  it('rejeita ads_management e todos os publish scopes', () => {
    assert.throws(
      () => assertReadOnlyScopes(['ads_read', 'ads_management']),
      /proibidos.*ads_management/,
    )
    for (const scope of META_CONNECT_FORBIDDEN_SCOPES) {
      assert.ok(isForbiddenMetaScope(scope))
      assert.throws(() => assertReadOnlyScopes([scope]), /proibidos/)
    }
    assert.throws(
      () => assertReadOnlyScopes(['instagram_content_publish', 'pages_manage_posts']),
      /proibidos/,
    )
  })

  it('rejeita escopos desconhecidos e lista vazia', () => {
    assert.throws(() => assertReadOnlyScopes([]), /ao menos um escopo/)
    assert.throws(() => assertReadOnlyScopes(['business_management']), /não suportados/)
    assert.throws(
      () => assertReadOnlyScopes(['ads_read', 'pages_manage_metadata']),
      /não suportados.*pages_manage_metadata/,
    )
  })

  it('deduplica preservando ordem e tipa guards', () => {
    assert.deepEqual(
      assertReadOnlyScopes(['ads_read', 'pages_show_list', 'ads_read']),
      ['ads_read', 'pages_show_list'],
    )
    assert.equal(isMetaConnectV1Scope('ads_read'), true)
    assert.equal(isMetaConnectV1Scope('ads_management'), false)
    assert.equal(isForbiddenMetaScope('ads_read'), false)
  })
})
