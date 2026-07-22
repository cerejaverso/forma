import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  coverageBadgeLabel,
  coverageHonestCopy,
  isEuCommercialCoverage,
  normalizeCountryCode,
  resolveAdLibraryCoverage,
} from '../../src/meta/coverage-policy.js'

describe('ad library coverage policy', () => {
  it('BR → assisted_recommended (nunca eu_commercial)', () => {
    assert.equal(resolveAdLibraryCoverage('BR'), 'assisted_recommended')
    assert.equal(resolveAdLibraryCoverage('br'), 'assisted_recommended')
    assert.equal(resolveAdLibraryCoverage('  br  '), 'assisted_recommended')
    assert.notEqual(resolveAdLibraryCoverage('BR'), 'eu_commercial')
  })

  it('DE/FR → eu_commercial', () => {
    assert.equal(resolveAdLibraryCoverage('DE'), 'eu_commercial')
    assert.equal(resolveAdLibraryCoverage('FR'), 'eu_commercial')
    assert.equal(resolveAdLibraryCoverage('de'), 'eu_commercial')
    assert.ok(isEuCommercialCoverage('FR'))
    assert.equal(isEuCommercialCoverage('BR'), false)
  })

  it('UK/GB e outros UE comerciais; US/CA assisted; vazio unsupported', () => {
    assert.equal(resolveAdLibraryCoverage('GB'), 'eu_commercial')
    assert.equal(resolveAdLibraryCoverage('UK'), 'eu_commercial')
    assert.equal(resolveAdLibraryCoverage('PT'), 'eu_commercial')
    assert.equal(resolveAdLibraryCoverage('US'), 'assisted_recommended')
    assert.equal(resolveAdLibraryCoverage('CA'), 'assisted_recommended')
    assert.equal(resolveAdLibraryCoverage('AR'), 'assisted_recommended')
    assert.equal(resolveAdLibraryCoverage(''), 'unsupported')
    assert.equal(resolveAdLibraryCoverage('   '), 'unsupported')
    assert.equal(normalizeCountryCode(' jp '), 'JP')
    assert.equal(resolveAdLibraryCoverage('JP'), 'political_issue')
    assert.equal(resolveAdLibraryCoverage('IN'), 'political_issue')
  })

  it('badges e copy honesta sem gasto exato de concorrente como claim', () => {
    assert.match(coverageBadgeLabel('assisted_recommended'), /assistida/i)
    assert.match(coverageBadgeLabel('eu_commercial'), /UE\/UK/i)
    assert.match(coverageHonestCopy('assisted_recommended'), /limitada/i)
    assert.match(coverageHonestCopy('eu_commercial'), /transparência/i)
    assert.doesNotMatch(coverageHonestCopy('assisted_recommended'), /\bROAS\b/i)
    assert.doesNotMatch(coverageHonestCopy('eu_commercial'), /gasto confirmado/i)
  })
})
