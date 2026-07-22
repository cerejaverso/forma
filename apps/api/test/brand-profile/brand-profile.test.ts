import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildAgentInstructions,
  canValidateBrandProfile,
  collectBrandProfileValidationIssues,
  createBrandProfile,
  nextBrandProfileVersion,
} from '../../src/domain/index.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

describe('brand profile', () => {
  it('incrementa versão', () => {
    assert.equal(nextBrandProfileVersion(null), 1)
    assert.equal(nextBrandProfileVersion(3), 4)
  })

  it('bloqueia validação incompleta', () => {
    const draft = minimalDraft({ evidenceSamples: [], soundsLike: [] })
    assert.equal(canValidateBrandProfile(draft), false)
    const codes = collectBrandProfileValidationIssues(draft).map((issue) => issue.code)
    assert.ok(codes.includes('insufficient_evidence'))
    assert.ok(codes.includes('missing_sounds_like'))
  })

  it('cria perfil provisional e validated', () => {
    const provisional = createBrandProfile(minimalDraft(), {
      id: 'bp1',
      now: NOW,
      previousVersion: null,
      validate: false,
    })
    assert.equal(provisional.status, 'provisional')
    assert.equal(provisional.version, 1)
    assert.match(provisional.instructionsForAgents ?? '', /Termos proibidos/)

    const validated = createBrandProfile(minimalDraft(), {
      id: 'bp2',
      now: NOW,
      previousVersion: 1,
      validate: true,
    })
    assert.equal(validated.status, 'validated')
    assert.equal(validated.version, 2)
  })

  it('buildAgentInstructions inclui exemplos, oferta e forbidden terms', () => {
    const profile = createBrandProfile(minimalDraft(), {
      id: 'bp3',
      now: NOW,
      validate: true,
    })
    const instructions = buildAgentInstructions(profile)
    assert.match(instructions, /Peças de cerâmica/)
    assert.match(instructions, /Soa como/)
    assert.match(instructions, /Não soa como/)
    assert.match(instructions, /Termos proibidos/)
    assert.match(instructions, /luxo acessível/)
    assert.match(instructions, /escassez fabricada/)
  })

  it('validate incompleto lança', () => {
    assert.throws(
      () => createBrandProfile(minimalDraft({ synthesis: '' }), {
        id: 'bp4',
        now: NOW,
        validate: true,
      }),
      /Perfil incompleto/,
    )
  })
})
