import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adaptArgumentToFormats,
  createContentPiece,
  resolveContentVoiceBrief,
} from '../../src/content-studio/content-studio-service.js'
import { createBrandProfile } from '../../src/domain/index.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

describe('content studio', () => {
  const profile = createBrandProfile(minimalDraft(), { id: 'bp', now: NOW, validate: true })

  it('rejeita stories sem progressão (1 tela, não-teaser)', () => {
    assert.throws(
      () => createContentPiece({
        id: 'c1',
        brandId: 'brand_1',
        argumentId: 'arg1',
        format: 'stories',
        function: 'education',
        title: 'Só uma tela',
        body: 'Sequência',
        screens: [{ index: 1, spokenOrWritten: 'Oi' }],
        profile,
        now: NOW,
      }),
      /pelo menos 2 telas/,
    )
  })

  it('permite teaser de stories com 1 tela', () => {
    const piece = createContentPiece({
      id: 'c_teaser',
      brandId: 'brand_1',
      argumentId: 'arg_teaser',
      format: 'stories',
      function: 'teaser',
      title: 'Teaser',
      body: 'Uma tela',
      screens: [{ index: 1, spokenOrWritten: 'Amanhã mostro o segundo lote.', intent: 'teaser' }],
      profile,
      now: NOW,
    })
    assert.equal(piece.screens?.length, 1)
  })

  it('rejeita stories sem progressão textual/intent', () => {
    assert.throws(
      () => createContentPiece({
        id: 'c2',
        brandId: 'brand_1',
        argumentId: 'arg2',
        format: 'stories',
        function: 'connection',
        title: 'Repetida',
        body: 'Sequência',
        screens: [
          { index: 1, spokenOrWritten: 'Mesmo texto', intent: 'abrir' },
          { index: 2, spokenOrWritten: 'Mesmo texto', intent: 'abrir' },
        ],
        profile,
        now: NOW,
      }),
      /progressão/,
    )
  })

  it('adapta argumento 1→N com mesmo argumentId e voiceBrief', () => {
    const brief = resolveContentVoiceBrief(profile)
    assert.ok(brief)
    assert.match(brief, /Termos proibidos/)

    const pieces = adaptArgumentToFormats({
      argumentId: 'arg42',
      brandId: 'brand_1',
      argument: 'O esmalte falhou duas vezes antes de encontrar o tom certo.',
      function: 'connection',
      profile,
      now: NOW,
      idFactory: (format) => `piece_${format}`,
    })
    assert.equal(pieces.length, 3)
    assert.deepEqual(
      pieces.map((piece) => piece.format).sort(),
      ['feed_static', 'reel', 'stories'].sort(),
    )
    assert.ok(pieces.every((piece) => piece.argumentId === 'arg42'))
    assert.ok(pieces.every((piece) => piece.voiceBrief === brief))
  })

  it('rejeita peça com termo proibido do BrandProfile', () => {
    assert.throws(
      () => createContentPiece({
        id: 'c_bad',
        brandId: 'brand_1',
        argumentId: 'arg_bad',
        format: 'feed_static',
        function: 'promotion',
        title: 'Hype',
        body: 'Chegou o luxo acessível da casa.',
        profile,
        now: NOW,
      }),
      /Voice lint falhou/,
    )
  })
})
