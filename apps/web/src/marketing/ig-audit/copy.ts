import type { IgAuditDimension, IgAuditStatus } from '@forma/contracts'

export const igAuditCopy = {
  eyebrow: 'Auditoria IG',
  title: 'Auditoria do Instagram',
  lede:
    'Só depois de conectar a Meta. Você pede a avaliação da conta conectada — nada roda sozinho ao abrir a tela.',
  empty: 'Nenhuma auditoria ainda. Gere a partir da conta conectada.',
  needsMeta: 'Conecte a Meta com Instagram Business para auditar o perfil com dados reais.',
  connectMetaCta: 'Conectar Meta',
  generateCta: 'Avaliar conta conectada',
  generateHint:
    'Lê bio, foto, site e mídia da conta Meta e também atualiza o conhecimento da marca. Destaques ainda pedem olho humano.',
  generated: 'Avaliação criada e marca enriquecida com a Meta — revise os scores.',
  generatedWithLlm: 'Avaliação + enriquecimento com IA a partir da Meta — revise os scores.',
  reloadCta: 'Atualizar lista',
  saveCta: 'Salvar scores',
  completeCta: 'Marcar como concluída',
  handleLabel: 'Handle',
  handlePlaceholder: '@sua_marca',
  notesLabel: 'Notas gerais',
  notesPlaceholder: 'Observações livres sobre o perfil…',
  listTitle: 'Auditorias',
  editorTitle: 'Revisar scores',
  selectHint: 'Selecione um rascunho na lista para editar os scores.',
  completedLocked: 'Esta auditoria já está concluída. Os scores ficam somente leitura.',
  overallLabel: 'Média',
  missingScores: 'Preencha as 8 dimensões antes de concluir.',
  planCta: 'Propor grade editorial',
  planBusy: 'Montando grade…',
  planDone: 'Grade de 14 dias aplicada ao calendário editorial da marca.',
  planHint: 'Usa o diagnóstico da auditoria para propor mix e cadência no calendário editorial.',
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
