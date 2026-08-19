import type { FormaCampaignLifecycle } from '@forma/contracts'

export const campaignLifecycleLabel: Record<FormaCampaignLifecycle, string> = {
  draft: 'Rascunho',
  exported: 'Exportada',
  published: 'Publicada',
  measured: 'Resultados',
}

export const campaignLifecycleCopy = {
  title: 'Ciclo da campanha',
  lede: 'Avance um passo por vez: rascunho → exportada → publicada → resultados.',
  currentLabel: 'Status atual',
  advanceCta: 'Avançar para',
  terminal: 'Ciclo completo — campanha em resultados.',
  confirm: (from: string, to: string) => `Avançar de “${from}” para “${to}”?`,
  advanced: (label: string) => `Status atualizado: ${label}.`,
} as const

export const measuredProfileProposalCopy = {
  title: 'Proposta de atualização do perfil',
  lede:
    'A partir desta campanha em resultados, montamos uma proposta de evidência. Só grava se você confirmar.',
  disclaimer:
    'Isto é uma proposta — não valida o perfil, não sobrescreve evidências existentes em silêncio e não afirma ROAS (nem de concorrentes).',
  observationsLabel: 'Observações qualitativas',
  observationsHint:
    'O que funcionou ou não na campanha (voz, formato, oferta). Métricas sozinhas não viram “voz validada”.',
  observationsPlaceholder: 'Ex.: Carrossel com ritual matinal gerou mais salvamentos que o estático…',
  sourceLabel: 'Fonte do sinal',
  sourceManual: 'Manual',
  sourceMeta: 'Meta Insights',
  metricsLabel: 'Métricas opcionais (campanha Forma)',
  impressions: 'Impressões',
  clicks: 'Cliques',
  spend: 'Investimento',
  ctr: 'CTR',
  conversions: 'Conversões',
  generateCta: 'Gerar proposta',
  generating: 'Montando proposta…',
  applyCta: 'Persistir como versão provisional',
  applying: 'Persistindo…',
  proposalTitle: 'Proposta (ainda não persistida)',
  proposalTitlePersisted: 'Proposta persistida',
  notPersistedHint: 'API não persistiu — revise e aplique explicitamente.',
  persistedHint: 'Nova versão provisional gravada no Brand Profile.',
  notesTitle: 'Notas da proposta',
  evidenceTitle: 'Evidências sugeridas',
  repertoireTitle: 'Notas de repertório propostas',
  versionHint: (from: number, to: number) =>
    `Versão atual v${from} → proposta v${to} (status provisional).`,
  applied: (version: number) =>
    `Rascunho provisório persistido (v${version}). Revise o Brand Profile antes de validar.`,
  missingProfile:
    'Crie um Brand Profile antes de propor evidência a partir dos resultados.',
  emptyEvidence: 'Nenhuma evidência nova nesta proposta.',
  diffAdded: 'Novas',
  diffUpdated: 'Atualizadas por id',
  diffPreserved: 'Preservadas',
  notMeasured: 'Disponível apenas quando a campanha está em resultados.',
} as const
