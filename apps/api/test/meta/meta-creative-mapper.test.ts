import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildFormaCreativeUtm,
  createCreativeIdMap,
  parseFormaCreativeFromUtm,
  resolveFormaCreative,
  resolveFormaCreativeFromUtmOrMap,
  resolveMetaAd,
} from '../../src/meta/creative-mapper.js'

describe('meta creative mapper', () => {
  it('mapeia metaAdId ↔ formaCreativeAssetId bidirecional', () => {
    const map = createCreativeIdMap([
      { metaAdId: 'ad_1', formaCreativeAssetId: 'asset_1' },
      { metaAdId: ' ad_2 ', formaCreativeAssetId: ' asset_2 ' },
    ])

    assert.equal(resolveFormaCreative(map, 'ad_1'), 'asset_1')
    assert.equal(resolveMetaAd(map, 'asset_1'), 'ad_1')
    assert.equal(resolveFormaCreative(map, 'ad_2'), 'asset_2')
    assert.equal(resolveMetaAd(map, 'asset_2'), 'ad_2')
    assert.equal(resolveFormaCreative(map, 'missing'), undefined)
  })

  it('parse / build UTM forma_creative_*', () => {
    assert.equal(buildFormaCreativeUtm('abc_12'), 'forma_creative_abc_12')
    assert.equal(parseFormaCreativeFromUtm('forma_creative_abc_12'), 'abc_12')
    assert.equal(parseFormaCreativeFromUtm('  forma_creative_xyz  '), 'xyz')
    assert.equal(parseFormaCreativeFromUtm('other'), undefined)
    assert.equal(parseFormaCreativeFromUtm(''), undefined)
    assert.equal(parseFormaCreativeFromUtm(undefined), undefined)
    assert.equal(buildFormaCreativeUtm('bad id!'), undefined)
    assert.equal(parseFormaCreativeFromUtm('forma_creative_bad id'), undefined)
  })

  it('extrai utm_content de query/URL', () => {
    assert.equal(
      parseFormaCreativeFromUtm('utm_source=meta&utm_content=forma_creative_q1'),
      'q1',
    )
    assert.equal(
      parseFormaCreativeFromUtm('https://example.com/l?utm_content=forma_creative_landing'),
      'landing',
    )
  })

  it('resolveFormaCreativeFromUtmOrMap prefere mapa explícito', () => {
    const map = createCreativeIdMap([
      { metaAdId: 'ad_1', formaCreativeAssetId: 'asset_map' },
    ])

    assert.equal(
      resolveFormaCreativeFromUtmOrMap({
        map,
        metaAdId: 'ad_1',
        utmContent: 'forma_creative_from_utm',
      }),
      'asset_map',
    )
    assert.equal(
      resolveFormaCreativeFromUtmOrMap({
        map,
        metaAdId: 'ad_unknown',
        utmContent: 'forma_creative_from_utm',
      }),
      'from_utm',
    )
    assert.equal(
      resolveFormaCreativeFromUtmOrMap({
        map,
        utmContent: 'forma_creative_only_utm',
      }),
      'only_utm',
    )
  })

  it('ignora pares vazios ao criar mapa', () => {
    const map = createCreativeIdMap([
      { metaAdId: '', formaCreativeAssetId: 'asset_x' },
      { metaAdId: 'ad_ok', formaCreativeAssetId: 'asset_ok' },
    ])
    assert.equal(Object.keys(map.byMetaAdId).length, 1)
    assert.equal(resolveFormaCreative(map, 'ad_ok'), 'asset_ok')
  })
})
