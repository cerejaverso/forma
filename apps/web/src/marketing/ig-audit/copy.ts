import type { IgAuditDimension, IgAuditStatus } from '@forma/contracts'

export const igAuditCopy = {
  eyebrow: 'Auditoria IG',
  title: 'Checklist do Instagram',
  lede:
    'Avalie o perfil em 8 dimensões. Pode começar à mão ou semear um rascunho com heurísticas do Graph (sempre revise — não é veredito automático).',
  empty: 'Nenhuma auditoria ainda. Crie um rascunho ou semeie pelo Graph.',
  createCta: 'Novo rascunho',
  seedGraphCta: 'Semear com Graph',
  seedGraphHint:
    'Usa bio, foto, website e mídia recente da conta conectada. highlights e voz ficam para você.',
  reloadCta: 'Atualizar lista',
  saveCta: 'Salvar scores',
  completeCta: 'Marcar como concluída',
  handleLabel: 'Handle (opcional)',
  handlePlaceholder: '@sua_marca',
  notesLabel: 'Notas gerais',
  notesPlaceholder: 'Observações livres sobre o perfil…',
  listTitle: 'Auditorias',
  editorTitle: 'Editar checklist',
  selectHint: 'Selecione um rascunho na lista para editar os scores.',
  completedLocked: 'Esta auditoria já está concluída. Os scores ficam somente leitura.',
  overallLabel: 'Média',
  missingScores: 'Preencha as 8 dimensões antes de concluir.',
} as const

export const igAuditDimensionLabel: Record<IgAuditDimension, string> = {
  bio: 'Bio',
  grid: 'Grid',
  cta: 'CTA',
  voice_consistency: 'Consistência de voz',
  highlights: 'Destaques',
  profile_photo: 'Foto de perfil',
  content_mix: 'Mix de conteúdo',
  posting_cadence: 'Cadência de posts',
}

export const igAuditStatusLabel: Record<IgAuditStatus, string> = {
  draft: 'Rascunho',
  completed: 'Concluída',
}
