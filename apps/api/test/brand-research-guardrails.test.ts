import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BrandResearchReport } from '@forma/contracts'
import {
  isHeavilyContaminatedReport,
  looksLikeModelScratchpad,
  sanitizeBrandResearchReport,
  sanitizeDraftMarkdown,
  sanitizeStringList,
  sanitizeUserFacingText,
} from '../src/brand-research-guardrails.js'

describe('brand-research guardrails', () => {
  it('detecta scratchpad típico do modelo', () => {
    assert.equal(
      looksLikeModelScratchpad(
        'Need not include malformed. We need final answer only valid JSON.',
      ),
      true,
    )
    assert.equal(
      looksLikeModelScratchpad('A marca compete por autoridade editorial no nicho.'),
      false,
    )
  })

  it('corta conteúdo útil antes do vazamento de pensamento', () => {
    const cleaned = sanitizeUserFacingText(
      [
        'Padrão da categoria: promessas amplas e pouca prova.',
        'Need final valid JSON. Let\'s prepare complete object.',
      ].join(' '),
      'fallback',
    )
    assert.match(cleaned, /Padrão da categoria/)
    assert.doesNotMatch(cleaned, /valid JSON|Let's prepare/i)
  })

  it('remove itens contaminados de listas', () => {
    const cleaned = sanitizeStringList([
      'Isso parece golpe.',
      'Não tenho dinheiro para começar.',
      'buyingTriggers made invalid? Need check. I accidentally inserted newline',
    ])
    assert.deepEqual(cleaned, [
      'Isso parece golpe.',
      'Não tenho dinheiro para começar.',
    ])
  })

  it('para o markdown no primeiro marcador de scratchpad', () => {
    const cleaned = sanitizeDraftMarkdown([
      '## Resumo executivo',
      'Diagnóstico parcial da marca.',
      'Let\'s create final from scratch, valid JSON.',
      '## Posicionamento',
      'Não deveria aparecer.',
    ].join('\n'))
    assert.match(cleaned, /Diagnóstico parcial/)
    assert.doesNotMatch(cleaned, /valid JSON|Não deveria aparecer/)
  })

  it('sanitiza campos do brief v3 e detecta contaminação pesada', () => {
    const report = {
      schemaVersion: 3,
      executiveSummary: 'Need ensure valid. Let\'s compose in final.',
      positioning: {
        summary: 'Posicionamento observado no site.',
        insights: [{
          statement: 'Posicionamento observado no site.',
          evidence: 'inference',
          sourceUrls: [],
        }],
      },
      offers: {
        summary: 'Oferta descrita.',
        insights: [{
          statement: 'Oferta descrita.',
          evidence: 'inference',
          sourceUrls: [],
        }],
      },
      voiceAndContent: {
        summary: 'Voz descrita.',
        insights: [{
          statement: 'Voz descrita.',
          evidence: 'inference',
          sourceUrls: [],
        }],
      },
      visualIdentity: {
        summary: 'Visual descrito.',
        insights: [{
          statement: 'Visual descrito.',
          evidence: 'inference',
          sourceUrls: [],
        }],
      },
      audienceSegments: [{
        id: 'iniciante',
        name: 'Iniciante',
        summary: 'Pessoa sem audiência.',
        pains: ['Medo'],
        objections: [
          'Isso parece golpe.',
          'buyingTriggers made invalid? Need check.',
        ],
        buyingTriggers: ['Prova social'],
        sourceUrls: [],
      }],
      competitorAnalysis: {
        summary: 'We need final answer only valid JSON. Need snake IDs.',
        competitors: [],
        whitespace: [],
      },
      channelAnalysis: [],
      priorities: [{
        id: 'validar_prova',
        title: 'Validar prova',
        rationale: 'Reduzir objeções.',
        horizon: 'now',
        nextStep: 'Coletar depoimentos.',
        channels: ['Instagram'],
      }],
      watchouts: ['Decidir sem prova pública.'],
      openQuestions: ['Quais concorrentes diretos?'],
      sources: [],
    } satisfies BrandResearchReport

    assert.equal(isHeavilyContaminatedReport(report), true)

    const cleaned = sanitizeBrandResearchReport(report)
    assert.doesNotMatch(cleaned.executiveSummary, /Need ensure|valid JSON/i)
    assert.doesNotMatch(cleaned.competitorAnalysis.summary, /valid JSON|snake/i)
    assert.deepEqual(cleaned.audienceSegments[0]?.objections, ['Isso parece golpe.'])
    assert.equal(isHeavilyContaminatedReport(cleaned), false)
  })
})
