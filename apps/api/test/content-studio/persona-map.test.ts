import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createPersonaMap,
  linkPersonaToResearchSegments,
  partitionPersonaClaims,
} from '../../src/content-studio/persona-service.js'
import { NOW } from '../domain/fixtures.js'

describe('persona map', () => {
  it('mapeia claims supported vs hypothesis', () => {
    const map = createPersonaMap({
      id: 'persona_1',
      brandId: 'brand_1',
      name: 'Montadora de mesa',
      summary: 'Pessoa que escolhe peças com critério tátil.',
      context: [{
        text: 'Mora em apto pequeno e valoriza poucas peças boas.',
        status: 'supported',
        evidenceNote: 'Recorrente em DMs de encomenda.',
      }],
      problems: [{
        text: 'Tem medo de comprar peça frágil sem uso diário.',
        status: 'hypothesis',
      }],
      desires: [{
        text: 'Quer mesa com presença sem parecer showroom.',
        status: 'supported',
        evidenceNote: 'Bio + legendas de clientes.',
      }],
      objections: [],
      buyingBehavior: [],
      languageNotes: [{
        text: 'Prefere “feito à mão” a “artesanal premium”.',
        status: 'hypothesis',
      }],
      now: NOW,
    })

    const { supported, hypothesis } = partitionPersonaClaims(map)
    assert.equal(supported.length, 2)
    assert.equal(hypothesis.length, 2)
    assert.ok(supported.every((claim) => claim.status === 'supported'))
    assert.ok(hypothesis.every((claim) => claim.status === 'hypothesis'))
  })

  it('exige evidenceNote em claim supported', () => {
    assert.throws(
      () => createPersonaMap({
        id: 'persona_bad',
        brandId: 'brand_1',
        name: 'X',
        summary: 'Y',
        context: [{ text: 'Sem evidência', status: 'supported' }],
        problems: [],
        desires: [],
        objections: [],
        buyingBehavior: [],
        languageNotes: [],
        now: NOW,
      }),
      /evidenceNote/,
    )
  })

  it('liga persona a segmentos de research', () => {
    const map = createPersonaMap({
      id: 'persona_2',
      brandId: 'brand_1',
      name: 'Colecionadora cautelosa',
      summary: 'Compra pouco e compara acabamento.',
      context: [],
      problems: [{ text: 'Insegurança com frete', status: 'hypothesis' }],
      desires: [],
      objections: [],
      buyingBehavior: [],
      languageNotes: [],
      researchSegmentIds: ['seg_a'],
      now: NOW,
    })
    const linked = linkPersonaToResearchSegments(map, ['seg_b', 'seg_a'], NOW)
    assert.deepEqual(linked.researchSegmentIds, ['seg_a', 'seg_b'])
  })
})
