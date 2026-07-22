import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BRAND_PROFILE_EVIDENCE_MAX,
  BRAND_PROFILE_INSTRUCTIONS_MAX,
  brandProfileDraftSchema,
  brandProfileSchema,
  type BrandProfileEvidenceSample,
} from '@forma/contracts'
import {
  buildAgentInstructions,
  canValidateBrandProfile,
  collectBrandProfileValidationIssues,
  createBrandProfile,
  mergeBrandProfileEvidence,
  nextBrandProfileVersion,
} from '../../src/brand-profile/brand-profile-service.js'
import { NOW, minimalDraft } from '../domain/fixtures.js'

describe('brand profile validation edges', () => {
  it('rejeita validate incompleto com todos os códigos relevantes', () => {
    const draft = minimalDraft({
      synthesis: '   ',
      business: {
        offer: '',
        audience: 'público',
        stage: 'início',
      },
      voice: {
        formality: '',
        rhythm: '  ',
        contextLevel: '',
        vocabulary: [],
        colloquialisms: [],
      },
      evidenceSamples: [{
        id: 'ev-empty',
        kind: 'other',
        text: '   ',
        patternsObserved: [],
        evidence: 'fact',
      }],
      soundsLike: [{ example: '  ', why: 'x' }],
      doesNotSoundLike: [],
    })

    assert.equal(canValidateBrandProfile(draft), false)
    const codes = new Set(collectBrandProfileValidationIssues(draft).map((issue) => issue.code))
    assert.deepEqual(
      [...codes].sort(),
      [
        'insufficient_evidence',
        'missing_does_not_sound_like',
        'missing_offer',
        'missing_sounds_like',
        'missing_synthesis',
        'missing_voice',
      ],
    )
  })

  it('aceita validate completo', () => {
    const draft = minimalDraft()
    assert.equal(canValidateBrandProfile(draft), true)
    assert.equal(collectBrandProfileValidationIssues(draft).length, 0)

    const profile = createBrandProfile(draft, {
      id: 'bp-valid',
      now: NOW,
      previousVersion: null,
      validate: true,
    })
    assert.equal(profile.status, 'validated')
    assert.doesNotThrow(() => brandProfileSchema.parse(profile))
  })

  it('version bump a partir de validated', () => {
    const v1 = createBrandProfile(minimalDraft(), {
      id: 'bp-v1',
      now: NOW,
      previousVersion: null,
      validate: true,
    })
    assert.equal(v1.status, 'validated')
    assert.equal(v1.version, 1)

    const v2 = createBrandProfile(minimalDraft({ synthesis: 'Síntese revisada com mais clareza.' }), {
      id: 'bp-v2',
      now: NOW,
      previousVersion: v1.version,
      validate: true,
    })
    assert.equal(v2.status, 'validated')
    assert.equal(v2.version, 2)
    assert.equal(nextBrandProfileVersion(v2.version), 3)
  })

  it('nextBrandProfileVersion trata bordas numéricas', () => {
    assert.equal(nextBrandProfileVersion(null), 1)
    assert.equal(nextBrandProfileVersion(undefined), 1)
    assert.equal(nextBrandProfileVersion(0), 1)
    assert.equal(nextBrandProfileVersion(-4), 1)
    assert.equal(nextBrandProfileVersion(Number.NaN), 1)
    assert.equal(nextBrandProfileVersion(Number.POSITIVE_INFINITY), 1)
    assert.equal(nextBrandProfileVersion(2.9), 3)
    assert.equal(nextBrandProfileVersion(7), 8)
  })

  it('instructions incluem forbiddenTerms e exemplos soa/não-soa', () => {
    const profile = createBrandProfile(minimalDraft({
      forbiddenTerms: ['luxo acessível', 'revolucionário'],
      preferredTerms: ['feito à mão'],
    }), {
      id: 'bp-instr',
      now: NOW,
      validate: true,
    })

    const instructions = buildAgentInstructions(profile)
    assert.match(instructions, /Termos proibidos: luxo acessível, revolucionário/)
    assert.match(instructions, /Termos preferidos: feito à mão/)
    assert.match(instructions, /Soa como:/)
    assert.match(instructions, /Não soa como:/)
    assert.match(instructions, /Descubra o luxo acessível/)
    assert.ok((profile.instructionsForAgents ?? '').includes('Termos proibidos'))
    assert.ok(instructions.length <= BRAND_PROFILE_INSTRUCTIONS_MAX)
  })

  it('cria provisional a partir de partial draft sem evidências', () => {
    const partial = brandProfileDraftSchema.parse({
      brandId: 'brand_partial',
      synthesis: 'Marca em formação, tom ainda provisório.',
      business: {
        offer: 'Consultoria inicial',
        audience: 'Empreendedores locais',
        stage: 'descoberta',
      },
      voice: {
        formality: 'próxima',
        rhythm: 'curto',
        contextLevel: 'direto',
        vocabulary: ['oficina'],
        colloquialisms: [],
      },
    })

    assert.equal(canValidateBrandProfile(partial), false)

    const provisional = createBrandProfile(partial, {
      id: 'bp-partial',
      now: NOW,
      previousVersion: null,
      validate: false,
    })
    assert.equal(provisional.status, 'provisional')
    assert.equal(provisional.version, 1)
    assert.deepEqual(provisional.evidenceSamples, [])
    assert.deepEqual(provisional.soundsLike, [])
    assert.deepEqual(provisional.forbiddenTerms, [])
    assert.match(provisional.instructionsForAgents ?? '', /Consultoria inicial/)
  })

  it('merge de evidências por id sem inventar conteúdo', () => {
    const existing: BrandProfileEvidenceSample[] = [
      {
        id: 'ev1',
        kind: 'caption',
        text: 'Texto original',
        patternsObserved: ['processo'],
        evidence: 'fact',
      },
      {
        id: 'ev2',
        kind: 'bio',
        text: 'Bio antiga',
        patternsObserved: ['direta'],
        evidence: 'signal',
      },
    ]
    const incoming: BrandProfileEvidenceSample[] = [
      {
        id: 'ev1',
        kind: 'caption',
        text: 'Texto revisado',
        patternsObserved: ['processo', 'vulnerabilidade'],
        evidence: 'fact',
      },
      {
        id: 'ev3',
        kind: 'transcript',
        text: 'Nova evidência',
        patternsObserved: ['oral'],
        evidence: 'inference',
      },
    ]

    const merged = mergeBrandProfileEvidence(existing, incoming)
    assert.equal(merged.length, 3)
    const ev1 = merged.find((sample) => sample.id === 'ev1')
    assert.equal(ev1?.text, 'Texto revisado')
    assert.deepEqual(ev1?.patternsObserved, ['processo', 'vulnerabilidade'])
    assert.ok(merged.some((sample) => sample.id === 'ev2' && sample.text === 'Bio antiga'))
    assert.ok(merged.some((sample) => sample.id === 'ev3'))

    const capped = mergeBrandProfileEvidence(
      Array.from({ length: BRAND_PROFILE_EVIDENCE_MAX }, (_, index) => ({
        id: `keep-${index}`,
        kind: 'other' as const,
        text: `e${index}`,
        patternsObserved: [],
        evidence: 'fact' as const,
      })),
      [{
        id: 'overflow',
        kind: 'other',
        text: 'não deve caber se já cheio sem slot',
        patternsObserved: [],
        evidence: 'fact',
      }],
    )
    assert.equal(capped.length, BRAND_PROFILE_EVIDENCE_MAX)
  })

  it('createBrandProfile mescla previousEvidence quando informado', () => {
    const previous: BrandProfileEvidenceSample[] = [{
      id: 'ev-keep',
      kind: 'support_message',
      text: 'Mensagem de suporte real',
      patternsObserved: ['cuidado'],
      evidence: 'fact',
    }]

    const profile = createBrandProfile(minimalDraft(), {
      id: 'bp-merge',
      now: NOW,
      validate: true,
      previousEvidence: previous,
    })

    assert.ok(profile.evidenceSamples.some((sample) => sample.id === 'ev-keep'))
    assert.ok(profile.evidenceSamples.some((sample) => sample.id === 'ev1'))
  })

  it('schemas .strict() rejeitam chaves desconhecidas', () => {
    assert.throws(
      () => brandProfileDraftSchema.parse({
        ...minimalDraft(),
        unexpectedField: true,
      }),
      /unrecognized_keys|Unexpected/,
    )
  })
})
