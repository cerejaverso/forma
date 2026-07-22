import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  advanceBastidorStatus,
  createBastidor,
  scoreBastidor,
} from '../../src/content-studio/content-studio-service.js'
import { NOW } from '../domain/fixtures.js'

describe('bastidor', () => {
  it('score prioriza detalhe + vínculo sobre exposição', () => {
    const detailLink = scoreBastidor({
      scene: 'Decidi refazer o esmalte depois que o cliente pediu o tom do fim de tarde na estante.',
      whyItMatters: 'Mostra critério estético sem romantizar o processo.',
      detailsToCapture: ['tom do esmalte', 'pedido do cliente', 'luz da estante'],
    })
    const exposureOnly = scoreBastidor({
      scene: 'Café na oficina.',
      detailsToCapture: [],
      exposureLimit: 'não mostrar rostos de clientes nem endereço do ateliê',
    })
    const detailsNoLink = scoreBastidor({
      scene: 'Aprendi a aceitar o craquelado irregular no segundo lote do mês passado na oficina.',
      detailsToCapture: ['lote', 'craquelado'],
    })

    assert.ok(detailLink > exposureOnly)
    assert.ok(detailLink > detailsNoLink)
    assert.ok(detailLink >= 60)
    assert.ok(detailsNoLink < 60)
  })

  it('transiciona raw → usable → used e bloqueia atalhos/regressão', () => {
    const raw = createBastidor({
      id: 'b_raw',
      brandId: 'brand_1',
      category: 'learning',
      scene: 'Curto.',
      detailsToCapture: [],
      status: 'raw',
      now: NOW,
    })
    assert.equal(raw.status, 'raw')
    assert.ok(raw.score < 50)

    assert.throws(() => advanceBastidorStatus(raw, 'used', NOW), /passar por usable/)
    assert.throws(() => advanceBastidorStatus(raw, 'usable', NOW), /score baixo/)

    const rich = createBastidor({
      id: 'b_ok',
      brandId: 'brand_1',
      category: 'work',
      scene: 'Aprendi a aceitar o craquelado irregular no segundo lote do mês.',
      whyItMatters: 'Processo real que o público reconhece.',
      detailsToCapture: ['lote', 'craquelado'],
      exposureLimit: 'sem clientes',
      now: NOW,
    })
    assert.equal(rich.status, 'usable')

    const used = advanceBastidorStatus(rich, 'used', NOW)
    assert.equal(used.status, 'used')
    assert.throws(() => advanceBastidorStatus(used, 'usable', NOW), /voltar bastidor/)
    assert.throws(() => advanceBastidorStatus(used, 'raw', NOW), /voltar bastidor/)
  })

  it('usable exige vínculo e detalhe mesmo com score alto forçado', () => {
    const item = createBastidor({
      id: 'b_force',
      brandId: 'brand_1',
      category: 'win',
      scene: 'Decidi mostrar o erro do torno depois que o cliente pediu transparência no processo completo.',
      detailsToCapture: [],
      status: 'raw',
      now: NOW,
    })
    // bump score via parse path: re-score would be mid; force advance from a high-score raw without details
    const highScoreRaw = {
      ...item,
      score: 80,
      whyItMatters: undefined,
      detailsToCapture: [] as string[],
    }
    assert.throws(
      () => advanceBastidorStatus(highScoreRaw, 'usable', NOW),
      /vínculo/,
    )
  })
})
