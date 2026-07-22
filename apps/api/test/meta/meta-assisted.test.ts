import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  importAssistedCompetitorAd,
  parseAdLibraryUrl,
} from '../../src/meta/assisted-import.js'
import { NOW } from '../domain/fixtures.js'

describe('assisted import', () => {
  it('URL Ad Library → source assisted_import + id', () => {
    const assisted = importAssistedCompetitorAd({
      brandId: 'brand_1',
      competitorName: 'Concorrente BR',
      country: 'BR',
      now: NOW,
      id: 'snap2',
      url: 'https://www.facebook.com/ads/library/?id=9876543210&active_status=all',
    })
    assert.equal(assisted.source, 'assisted_import')
    assert.equal(assisted.coverage, 'assisted_recommended')
    assert.equal(assisted.adArchiveId, '9876543210')
    assert.ok(assisted.snapshotUrl?.includes('9876543210'))
  })

  it('aceita variantes de host/query e URL sem protocolo', () => {
    const a = parseAdLibraryUrl(
      'https://m.facebook.com/ads/library/?active_status=all&id=11122233344',
    )
    assert.equal(a.adArchiveId, '11122233344')

    const b = parseAdLibraryUrl(
      'web.facebook.com/ads/library/?id=55566677788',
    )
    assert.equal(b.adArchiveId, '55566677788')
    assert.match(b.snapshotUrl, /^https:\/\//)

    const c = parseAdLibraryUrl(
      'https://facebook.com/ads/library/?media_type=all&id=99988877766&country=BR',
    )
    assert.equal(c.adArchiveId, '99988877766')
  })

  it('JSON mínimo → assisted_import sem URL', () => {
    const snap = importAssistedCompetitorAd({
      brandId: 'brand_1',
      competitorName: 'Loja X',
      country: 'BR',
      now: NOW,
      id: 'snap_json',
      json: {
        bodies: ['Frete grátis hoje'],
        platforms: ['INSTAGRAM'],
        pageId: 'page_x',
        adArchiveId: '12345678901',
        active: true,
        notes: 'colado da UI',
      },
    })
    assert.equal(snap.source, 'assisted_import')
    assert.equal(snap.coverage, 'assisted_recommended')
    assert.equal(snap.adArchiveId, '12345678901')
    assert.deepEqual(snap.bodies, ['Frete grátis hoje'])
    assert.equal(snap.notes, 'colado da UI')
  })

  it('URL + JSON mescla bodies; source permanece assisted_import', () => {
    const snap = importAssistedCompetitorAd({
      brandId: 'brand_1',
      competitorName: 'Y',
      country: 'DE',
      now: NOW,
      id: 'snap_mix',
      url: 'https://www.facebook.com/ads/library/?id=42424242424',
      json: {
        bodies: ['Copy EU'],
        platforms: ['FACEBOOK'],
        deliveryStart: '2026-01-01T00:00:00.000Z',
        deliveryStop: null,
      },
    })
    assert.equal(snap.source, 'assisted_import')
    assert.equal(snap.coverage, 'eu_commercial')
    assert.equal(snap.adArchiveId, '42424242424')
    assert.deepEqual(snap.bodies, ['Copy EU'])
  })

  it('rejeita URL inválida, id curto e input vazio', () => {
    assert.throws(
      () => parseAdLibraryUrl('https://example.com/ads?id=12345678901'),
      /Ad Library inválida/,
    )
    assert.throws(
      () => parseAdLibraryUrl('https://www.facebook.com/ads/library/?active_status=all'),
      /id=/,
    )
    assert.throws(
      () => importAssistedCompetitorAd({
        brandId: 'brand_1',
        competitorName: 'Z',
        country: 'BR',
        now: NOW,
        id: 'bad',
      }),
      /URL válida ou JSON/,
    )
    assert.throws(
      () => importAssistedCompetitorAd({
        brandId: 'brand_1',
        competitorName: 'Z',
        country: 'BR',
        now: NOW,
        id: 'bad2',
        json: { adArchiveId: '12' },
      }),
      /numérico/,
    )
  })
})
