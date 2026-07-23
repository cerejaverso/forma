import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { coachCreativeDirection } from '../../src/prompt-coach/coach-creative-direction.js'

describe('coachCreativeDirection', () => {
  it('bloqueia quando o briefing usa termo proibido da marca', () => {
    const result = coachCreativeDirection(
      {
        objective: 'Vender mentoria para fotógrafas iniciantes este mês',
        hook: 'Chega de hack revolucionário',
        caption: 'Post revolucionário com hack de crescimento',
        cta: 'Clique e compre',
        creativeBrief: 'Peça com vibe revolucionária e hack visual',
      },
      { forbiddenTerms: ['revolucionário', 'hack'] },
    )

    assert.equal(result.blocked, true)
    assert.ok(result.blockReasons.some((reason) => /termo proibido/i.test(reason)))
  })

  it('devolve diretrizes curtas sem bloquear quando o brief é fraco mas limpo', () => {
    const result = coachCreativeDirection(
      {
        objective: 'otimizar',
        hook: 'algo legal',
        caption: 'melhorar engajamento ASAP',
        cta: '',
        creativeBrief: 'Fazer um post bonito',
      },
      {
        voice: 'direta e próxima',
        preferredTerms: ['bastidores'],
      },
    )

    assert.equal(result.blocked, false)
    assert.ok(result.directives.some((line) => /CTA/i.test(line)))
    assert.ok(result.directives.some((line) => /tom de voz/i.test(line)))
    assert.ok(result.directives.every((line) => !line.startsWith('##')))
  })

  it('não trata improvedBrief markdown como prompt — só directives', () => {
    const result = coachCreativeDirection({
      objective: 'Captar leads de donas de salão com carrossel educativo',
      hook: 'Seu ritual matinal decide o faturamento',
      caption: 'Comente QUIZ; próximo passo: DM com link do diagnóstico.',
      cta: 'Comente QUIZ',
      creativeBrief: 'Carrossel 5 slides, sem emoji, prova real de bastidores',
    }, {
      voice: 'direta e próxima',
      preferredTerms: ['bastidores', 'prova real'],
    })

    assert.equal(result.blocked, false)
    assert.ok(result.directives.some((line) => /tom de voz/i.test(line)))
    assert.ok(!result.directives.some((line) => /Escopo do coach|Briefing refinado|## /i.test(line)))
  })
})

