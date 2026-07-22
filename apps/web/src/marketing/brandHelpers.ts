import type { Brand, BrandResearchSnapshot } from './types'

export function isBrandApproved(brand: Pick<Brand, 'research'> | null | undefined) {
  return brand?.research?.reviewStatus === 'approved'
}

export function isResearchRunning(research?: BrandResearchSnapshot | null) {
  return research?.status === 'running'
}

export function needsResearchReview(research?: BrandResearchSnapshot | null) {
  return research?.status === 'ready' && research.reviewStatus !== 'approved'
}

export function researchStatusLabel(research?: BrandResearchSnapshot | null) {
  if (!research) return 'Pesquisa pendente'
  if (research.reviewStatus === 'approved') return 'Contexto aprovado'
  if (research.status === 'running') return 'Processando contexto'
  if (research.status === 'ready') return 'Pronto para revisar'
  if (research.status === 'failed') return 'Falha na pesquisa'
  return 'Pesquisa pendente'
}

export function researchStatusTone(research?: BrandResearchSnapshot | null): 'idle' | 'running' | 'ready' | 'failed' | 'approved' {
  if (!research) return 'idle'
  if (research.reviewStatus === 'approved') return 'approved'
  if (research.status === 'running') return 'running'
  if (research.status === 'ready') return 'ready'
  if (research.status === 'failed') return 'failed'
  return 'idle'
}
