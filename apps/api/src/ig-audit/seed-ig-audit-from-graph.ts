/**
 * Seeds a draft IG audit from Graph profile signals.
 * Heuristic suggestions only — never auto-completes; human review required.
 */
import type { IgAuditScoreItem } from '@forma/contracts'
import type { GraphIgProfileSnapshot } from './graph-ig-profile-client.js'

const CTA_HINT = /\b(link|bio|compre|agende|saiba|whatsapp|dm|clique|inscreva)\b/i

function clampScore(value: number): number {
  return Math.min(10, Math.max(0, Math.round(value * 10) / 10))
}

function scoreBio(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  const bio = profile.biography?.trim() ?? ''
  let score = 2
  let note = 'Bio vazia no Graph — revise manualmente.'
  if (bio.length > 0) {
    score = 4
    note = `Bio com ${bio.length} caracteres (sugerido pelo Graph).`
    if (bio.length >= 40 && bio.length <= 160) score = 7
    if (CTA_HINT.test(bio) || profile.website) score = Math.max(score, 8)
  }
  return { dimension: 'bio', score: clampScore(score), note }
}

function scoreProfilePhoto(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  if (profile.profilePictureUrl) {
    return {
      dimension: 'profile_photo',
      score: 7,
      note: 'Foto de perfil presente no Graph — julgue qualidade visual à mão.',
    }
  }
  return {
    dimension: 'profile_photo',
    score: 2,
    note: 'Graph não retornou profile_picture_url.',
  }
}

function scoreCta(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  if (profile.website?.trim()) {
    return {
      dimension: 'cta',
      score: 8,
      note: `Website no perfil: ${profile.website.trim().slice(0, 80)}`,
    }
  }
  if (profile.biography && CTA_HINT.test(profile.biography)) {
    return {
      dimension: 'cta',
      score: 6,
      note: 'Bio sugere CTA textual; confirme se o botão/ação do perfil está clara.',
    }
  }
  return {
    dimension: 'cta',
    score: 3,
    note: 'Sem website no Graph — CTA provavelmente fraco.',
  }
}

function scoreGrid(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  const count = profile.mediaCount ?? profile.media.length
  if (count >= 9) {
    return {
      dimension: 'grid',
      score: 7,
      note: `${count} mídias no perfil — grid aparenta preenchido; revise estética.`,
    }
  }
  if (count >= 3) {
    return {
      dimension: 'grid',
      score: 5,
      note: `${count} mídias — grid ainda ralo; revise visual.`,
    }
  }
  return {
    dimension: 'grid',
    score: 3,
    note: `${count} mídias — grid incompleto segundo Graph.`,
  }
}

function scoreContentMix(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  const types = new Set(
    profile.media.map((item) => (item.mediaType ?? 'UNKNOWN').toUpperCase()),
  )
  const n = types.size
  if (n >= 3) {
    return {
      dimension: 'content_mix',
      score: 8,
      note: `Mix recente: ${[...types].join(', ')} (amostra Graph).`,
    }
  }
  if (n === 2) {
    return {
      dimension: 'content_mix',
      score: 6,
      note: `Dois tipos na amostra: ${[...types].join(', ')}.`,
    }
  }
  if (n === 1) {
    return {
      dimension: 'content_mix',
      score: 4,
      note: `Só ${[...types][0]} na amostra recente — diversifique?`,
    }
  }
  return {
    dimension: 'content_mix',
    score: 3,
    note: 'Sem mídia recente no Graph para avaliar mix.',
  }
}

function scorePostingCadence(profile: GraphIgProfileSnapshot): IgAuditScoreItem {
  const times = profile.media
    .map((item) => (item.timestamp ? Date.parse(item.timestamp) : NaN))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => b - a)

  if (times.length < 3) {
    return {
      dimension: 'posting_cadence',
      score: 3,
      note: 'Poucas timestamps no Graph — cadência exige revisão manual.',
    }
  }

  const gaps: number[] = []
  for (let i = 0; i < times.length - 1; i += 1) {
    gaps.push((times[i]! - times[i + 1]!) / (1000 * 60 * 60 * 24))
  }
  const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length
  const rounded = Math.round(avgGap * 10) / 10

  if (avgGap <= 4) {
    return {
      dimension: 'posting_cadence',
      score: 8,
      note: `Gap médio ~${rounded} dias entre posts recentes (Graph).`,
    }
  }
  if (avgGap <= 10) {
    return {
      dimension: 'posting_cadence',
      score: 6,
      note: `Gap médio ~${rounded} dias — cadência ok, dá para apertar.`,
    }
  }
  return {
    dimension: 'posting_cadence',
    score: 4,
    note: `Gap médio ~${rounded} dias — cadência irregular/baixa.`,
  }
}

/**
 * Builds provisional scores for dimensions Graph can approximate.
 * Leaves highlights + voice_consistency for humans (hard to judge via API).
 */
export function seedIgAuditScoresFromGraph(
  profile: GraphIgProfileSnapshot,
): IgAuditScoreItem[] {
  return [
    scoreBio(profile),
    scoreProfilePhoto(profile),
    scoreCta(profile),
    scoreGrid(profile),
    scoreContentMix(profile),
    scorePostingCadence(profile),
  ]
}

export function buildGraphSeedNotes(profile: GraphIgProfileSnapshot): string {
  const parts = [
    'Rascunho semeado pelo Instagram Graph — scores são heurísticas, não veredito.',
    'Dimensões highlights e voice_consistency ficam para revisão humana.',
  ]
  if (profile.followersCount != null) {
    parts.push(`Seguidores (Graph): ${profile.followersCount}.`)
  }
  if (profile.mediaCount != null) {
    parts.push(`Mídias totais: ${profile.mediaCount}.`)
  }
  return parts.join(' ')
}
