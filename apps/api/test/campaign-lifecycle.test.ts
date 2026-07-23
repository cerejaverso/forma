import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertCampaignLifecycleTransition,
  FORMA_CAMPAIGN_LIFECYCLE_ORDER,
  nextCampaignLifecycle,
} from '../src/campaign-lifecycle.js'

describe('campaign lifecycle Forma', () => {
  it('ordem canônica draft → exported → published → measured', () => {
    assert.deepEqual([...FORMA_CAMPAIGN_LIFECYCLE_ORDER], [
      'draft',
      'exported',
      'published',
      'measured',
    ])
    assert.equal(nextCampaignLifecycle('draft'), 'exported')
    assert.equal(nextCampaignLifecycle('exported'), 'published')
    assert.equal(nextCampaignLifecycle('published'), 'measured')
    assert.equal(nextCampaignLifecycle('measured'), null)
  })

  it('assertCampaignLifecycleTransition aceita só um passo à frente', () => {
    assert.deepEqual(assertCampaignLifecycleTransition('draft', 'exported'), { ok: true })
    assert.deepEqual(assertCampaignLifecycleTransition('exported', 'published'), { ok: true })
    assert.deepEqual(assertCampaignLifecycleTransition('published', 'measured'), { ok: true })
  })

  it('rejeita noop, regressão, skip e terminal', () => {
    const noop = assertCampaignLifecycleTransition('draft', 'draft')
    assert.equal(noop.ok, false)
    if (!noop.ok) assert.equal(noop.code, 'campaign_lifecycle_noop')

    const regress = assertCampaignLifecycleTransition('published', 'exported')
    assert.equal(regress.ok, false)
    if (!regress.ok) assert.equal(regress.code, 'campaign_lifecycle_regress')

    const skip = assertCampaignLifecycleTransition('draft', 'published')
    assert.equal(skip.ok, false)
    if (!skip.ok) {
      assert.equal(skip.code, 'campaign_lifecycle_skip')
      assert.match(skip.message, /exported/)
    }

    const skipToMeasured = assertCampaignLifecycleTransition('draft', 'measured')
    assert.equal(skipToMeasured.ok, false)
    if (!skipToMeasured.ok) assert.equal(skipToMeasured.code, 'campaign_lifecycle_skip')

    const terminal = assertCampaignLifecycleTransition('measured', 'draft')
    assert.equal(terminal.ok, false)
    if (!terminal.ok) assert.equal(terminal.code, 'campaign_lifecycle_terminal')
  })
})
