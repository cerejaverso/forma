import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { softWarnImagePrompt } from './promptSoftWarnings.ts'

describe('softWarnImagePrompt', () => {
  it('marca termo proibido como risk', () => {
    const blocked = softWarnImagePrompt(
      'Peça revolucionário para o feed com vibe milagre.',
      { forbiddenTerms: ['revolucionário', 'milagre'] },
    )
    assert.ok(blocked.some((item) => item.kind === 'risk' && /revolucionário/i.test(item.message)))
    assert.ok(blocked.some((item) => item.kind === 'risk' && /milagre/i.test(item.message)))
  })

  it('avisa quando não há marca ativa', () => {
    const warnings = softWarnImagePrompt(
      'Um prompt bem concreto com sujeito e ação claros no quadro.',
    )
    assert.ok(warnings.some((item) => /Sem marca ativa/i.test(item.message)))
  })
})
