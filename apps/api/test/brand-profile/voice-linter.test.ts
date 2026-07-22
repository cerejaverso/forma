import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { lintBrandVoice } from '../../src/brand-profile/voice-linter.js'
import { createBrandProfile } from '../../src/domain/index.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

describe('voice linter', () => {
  const profile = createBrandProfile(minimalDraft(), { id: 'bp', now: NOW, validate: true })

  it('erro em termo proibido', () => {
    const result = lintBrandVoice({
      text: 'Nosso luxo acessível chegou.',
      profile,
    })
    assert.equal(result.ok, false)
    assert.ok(result.issues.some((issue) => issue.code === 'forbidden_term'))
  })

  it('erro em termo proibido no CTA', () => {
    const result = lintBrandVoice({
      text: 'Peça pronta na estante.',
      profile,
      cta: 'Garanta o luxo acessível',
      nextStepLegitimate: true,
    })
    assert.equal(result.ok, false)
    assert.ok(result.issues.some((issue) => issue.code === 'forbidden_term'))
  })

  it('warning em clichês', () => {
    const result = lintBrandVoice({
      text: 'Descubra o método. Não é marketing, é presença. Solução revolucionária.',
      profile: { forbiddenTerms: [] },
    })
    assert.equal(result.ok, true)
    assert.ok(result.issues.some((issue) => issue.code === 'cliche_descubra'))
    assert.ok(result.issues.some((issue) => issue.code === 'cliche_not_x_but_y'))
    assert.ok(result.issues.some((issue) => issue.code === 'cliche_revolucionario'))
  })

  it('warning CTA sem próximo passo', () => {
    const result = lintBrandVoice({
      text: 'Peça pronta na estante.',
      profile: { forbiddenTerms: [] },
      cta: 'Compre agora',
      nextStepLegitimate: false,
    })
    assert.ok(result.issues.some((issue) => issue.code === 'cta_without_next_step'))
    assert.equal(result.ok, true)
  })

  it('não marca CTA quando nextStepLegitimate', () => {
    const result = lintBrandVoice({
      text: 'Agenda aberta para encomendas de julho.',
      profile: { forbiddenTerms: [] },
      cta: 'Chama no direct com o tom desejado',
      nextStepLegitimate: true,
    })
    assert.equal(result.issues.length, 0)
  })
})
