import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { promptCoachOutputSchema } from '@forma/contracts'
import { coachPrompt } from '../../src/prompt-coach/prompt-coach-service.js'

describe('prompt coach', () => {
  it('sempre devolve didNotExecute: true e schema válido', () => {
    const result = coachPrompt({
      briefing: 'Quero um post legal sobre o produto.',
    })

    assert.equal(result.didNotExecute, true)
    const parsed = promptCoachOutputSchema.safeParse(result)
    assert.equal(parsed.success, true)
    assert.match(result.improvedBrief, /não executa|Nenhuma geração/i)
    assert.ok(result.coachingNotes.some((note) => /n[aã]o executa/i.test(note)))
  })

  it('flagra objetivo vago, CTA ausente e ambiguidade', () => {
    const result = coachPrompt({
      briefing: 'Melhorar engajamento com algo legal ASAP.',
      goal: 'otimizar',
    })

    assert.equal(result.didNotExecute, true)
    assert.ok(result.risks.some((r) => /objetivo/i.test(r)))
    assert.ok(result.risks.some((r) => /CTA/i.test(r)))
    assert.ok(result.risks.some((r) => /Ambiguidade/i.test(r)))
    assert.match(result.improvedBrief, /Objetivo/)
    assert.match(result.improvedBrief, /CTA/)
  })

  it('reconhece CTA com próximo passo e preserva restrições', () => {
    const result = coachPrompt({
      briefing:
        'Gerar carrossel educativo para donas de salão. CTA: comente QUIZ; próximo passo: DM com link do diagnóstico gratuito.',
      goal: 'Captar leads qualificados de donas de salão via carrossel no Instagram',
      constraints: ['Sem emoji', 'Máx. 5 slides', 'Não prometer resultado garantido'],
    })

    assert.equal(result.didNotExecute, true)
    assert.ok(result.coachingNotes.some((n) => /CTA.*pr[oó]ximo passo/i.test(n)))
    assert.ok(!result.risks.some((r) => /CTA ausente/i.test(r)))
    assert.match(result.improvedBrief, /Sem emoji/)
    assert.match(result.improvedBrief, /M[aá]x\. 5 slides/)
    assert.ok(result.coachingNotes.some((n) => /3 restri/i.test(n)))
  })

  it('aplica heurísticas de voz quando BrandProfile parcial é passado', () => {
    const result = coachPrompt({
      briefing:
        'Lançar oferta de mentoria para fotógrafas. CTA: acesse o link na bio; próximo passo: agenda aberta.',
      goal: 'Vender 10 vagas da mentoria este mês para fotógrafas iniciantes',
      brandProfile: {
        voice: { formality: 'direta e próxima', rhythm: 'frases curtas', contextLevel: 'médio' },
        preferredTerms: ['bastidores', 'prova real'],
        forbiddenTerms: ['revolucionário', 'hack'],
        synthesis: 'Autoridade prática sem hype.',
      },
    })

    assert.equal(result.didNotExecute, true)
    assert.ok(result.coachingNotes.some((n) => /formalidade/i.test(n)))
    assert.ok(result.coachingNotes.some((n) => /Termos preferidos/i.test(n)))
    assert.match(result.improvedBrief, /Formalidade: direta e próxima/)

    const withForbidden = coachPrompt({
      briefing: 'Post revolucionário com hack de crescimento. CTA: clique e próximo passo para comprar.',
      goal: 'Converter audiência fria em compra da mentoria este trimestre',
      brandProfile: {
        forbiddenTerms: ['revolucionário', 'hack'],
      },
    })
    assert.ok(withForbidden.risks.some((r) => /termo proibido/i.test(r) && /revolucion/i.test(r)))
    assert.ok(withForbidden.risks.some((r) => /hack/i.test(r)))
  })
})
