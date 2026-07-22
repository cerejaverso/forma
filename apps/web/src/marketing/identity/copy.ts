/**
 * Copy honesta BR — alinhada a docs/product/META-CONNECT.md.
 * Nunca sugere ROAS/gasto/escala confirmada de concorrente.
 */
export const identityCopy = {
  brandProfile: {
    title: 'Perfil de marca',
    lede: 'Síntese validável da voz e do negócio. Agentes de conteúdo leem este perfil — não um brief genérico.',
    statusProvisional: 'Rascunho — ainda não validado',
    statusValidated: 'Validado — pronto para orientar geração',
    empty: 'Nenhum perfil salvo neste mock. Preencha a síntese e salve para persistir em memória.',
    saveCta: 'Salvar perfil (mock)',
  },
  metaConnect: {
    title: 'Meta Connect',
    lede: 'Conexão somente leitura da sua conta. Sem criar ou pausar anúncios nesta versão.',
    disconnected: 'Conta Meta ainda não conectada neste mock.',
    connected: 'Conta conectada (simulado). Escopos v1: leitura de anúncios e insights.',
    reauth: 'Reautenticação necessária. Tokens ou permissões expiraram.',
    revoked: 'Conexão revogada. Conecte de novo para sincronizar métricas.',
    insightsEyebrow: 'Métricas da sua conta Meta',
    insightsEmpty: 'Sem insights sincronizados. Só a conta conectada entrega spend, CTR, CPM e ROAS.',
    connectCta: 'Simular conexão (mock)',
    noOAuth: 'OAuth real fica fora desta spike — este botão só altera o estado em memória.',
  },
  competitorIntel: {
    title: 'Intel de concorrentes',
    lede: 'Transparência pública e importação assistida. Não misture com métricas da sua conta.',
    coverageBr:
      'Cobertura limitada no Brasil via API; use importação assistida para anúncios comerciais locais.',
    publicBadge: 'Transparência pública',
    assistedBadge: 'Importação assistida',
    neverRoas: 'Nunca rotulamos reach ou spend de biblioteca pública como ROAS do concorrente.',
    empty: 'Nenhum anúncio de concorrente neste mock.',
    importCta: 'Importar anúncio assistido (mock)',
    importHint: 'Cola URL da Ad Library ou um snapshot mínimo. A origem será sempre “importação assistida”.',
    scaleProxyNote:
      'Sinais de escala (contagem, duração, variantes) são proxy — não gasto confirmado.',
  },
  badges: {
    owned_insights: {
      label: 'Métricas da sua conta Meta',
      hint: 'Spend, CTR, CPM e ROAS só da conta conectada.',
    },
    ads_archive_api: {
      label: 'Transparência pública',
      hint: 'Dados públicos da Ad Library / API oficial — não são performance da conta.',
    },
    assisted_import: {
      label: 'Importação assistida',
      hint: 'Usuário colou URL/export. Cobertura BR via API costuma ser insuficiente.',
    },
  },
} as const
