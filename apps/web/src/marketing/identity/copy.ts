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
    empty: 'Nenhum perfil salvo ainda. Preencha os blocos e salve para persistir.',
    emptyMock: 'Nenhum perfil salvo neste mock. Preencha os blocos e salve para persistir em memória.',
    saveCta: 'Salvar perfil',
    saveCtaMock: 'Salvar perfil (mock)',
    validateCta: 'Validar perfil',
    loadCta: 'Recarregar',
    blockSynthesis: 'Síntese',
    blockBusiness: 'Negócio',
    blockPositioning: 'Posicionamento',
    blockVoice: 'Voz',
    blockEvidence: 'Evidências e limites',
    historyTitle: 'Histórico de versões',
    historyEmpty: 'Salve uma nova versão para começar o histórico.',
    historyLoad: 'Ver histórico',
    historyDiff: 'Diff vs atual',
    historyCurrent: 'atual',
    historyNoChanges: 'Sem mudanças entre essas versões.',
  },
  metaConnect: {
    title: 'Meta Connect',
    lede: 'Conexão somente leitura da sua conta. Sem criar ou pausar anúncios nesta versão.',
    disconnected: 'Conta Meta ainda não conectada.',
    disconnectedMock: 'Conta Meta ainda não conectada neste mock.',
    connected: 'Conta conectada. Escopos v1: leitura de anúncios e insights.',
    connectedMock: 'Conta conectada (simulado). Escopos v1: leitura de anúncios e insights.',
    pending: 'Autorização iniciada — conclua o login na Meta e volte para atualizar o status.',
    reauth: 'Reautenticação necessária. Tokens ou permissões expiraram.',
    revoked: 'Conexão revogada. Conecte de novo para sincronizar métricas.',
    insightsEyebrow: 'Métricas da sua conta Meta',
    insightsEmpty:
      'Sem insights sincronizados ainda. Spend, CTR, CPM e ROAS vêm só da conta Meta conectada — nunca de concorrente.',
    insightsEmptyMock:
      'Sem insights sincronizados. Spend, CTR, CPM e ROAS vêm só da conta conectada (mock) — nunca de concorrente.',
    insightsHint:
      'Sincroniza métricas da conta conectada (últimos 30 dias). Não inclui ROAS nem gasto de concorrente.',
    insightsHintMock:
      'Mock: grava fixture de métricas owned em memória para o intervalo pedido. Sem chamada à Meta.',
    syncInsightsCta: 'Sincronizar insights',
    syncInsightsCtaMock: 'Sincronizar insights (mock)',
    syncInsightsBusy: 'Sincronizando…',
    syncIgInsightsCta: 'Sincronizar IG orgânico',
    syncIgInsightsCtaMock: 'Sincronizar IG orgânico (mock)',
    syncIgInsightsBusy: 'Sincronizando IG…',
    connectCta: 'Conectar Meta (somente leitura)',
    connectCtaMock: 'Simular conexão (mock)',
    disconnectCta: 'Desconectar',
    oauthHint:
      'Abrimos o diálogo OAuth da Meta. Depois cole o `code` do redirect (ou use sandbox com token) para concluir no servidor.',
    oauthHintMock: 'OAuth real fica fora deste workbench — este botão só altera o estado em memória.',
    sandboxCompleteHint:
      'Sandbox: state + token de teste. Em produção prefira “Completar com code”. Não cole tokens de produção em ambientes compartilhados.',
    completeCta: 'Concluir com token de teste',
    codeCompleteHint:
      'Produção: cole o authorization code retornado pela Meta (query `?code=`) e o mesmo redirectUri do start.',
    codeCompleteCta: 'Completar com code',
    codeLabel: 'Authorization code',
    redirectUriLabel: 'Redirect URI',
  },
  competitorIntel: {
    title: 'Intel de concorrentes',
    lede: 'Transparência pública e importação assistida. Não misture com métricas da sua conta.',
    coverageBr:
      'Cobertura limitada no Brasil via API; use importação assistida para anúncios comerciais locais.',
    publicBadge: 'Transparência pública',
    assistedBadge: 'Importação assistida',
    neverRoas: 'Nunca rotulamos reach ou spend de biblioteca pública como ROAS do concorrente.',
    empty: 'Nenhum anúncio de concorrente listado.',
    emptyMock: 'Nenhum anúncio de concorrente neste mock.',
    localOnly:
      'Workbench: lista só em memória. Em produção a lista vem da API (importação assistida).',
    importCta: 'Importar anúncio assistido',
    importCtaMock: 'Importar anúncio assistido (mock)',
    importHint: 'Cola URL da Ad Library ou um snapshot mínimo. A origem será sempre “importação assistida”.',
    scaleProxyNote:
      'Sinais de escala (contagem, duração, variantes) são proxy — não gasto confirmado.',
    searchTitle: 'Busca Ad Library (API oficial)',
    searchHint:
      'Pesquisa por pageId + país via ads_archive. No Brasil a cobertura comercial é fraca — o badge de cobertura deixa isso explícito.',
    searchCta: 'Buscar e importar via API',
    searchCtaMock: 'Buscar Ad Library (mock)',
    searchBusy: 'Buscando…',
    pageIdsLabel: 'Page IDs (vírgula)',
    countriesLabel: 'Países (ISO, vírgula)',
    importedCount: (n: number) =>
      n === 1 ? '1 anúncio importado da Ad Library.' : `${n} anúncios importados da Ad Library.`,
    discoveryTitle: 'Business Discovery (@ público)',
    discoveryHint:
      'Benchmark leve de seguidores/mídia de um @ público. Nunca é gasto ou ROAS de anúncios.',
    discoveryCta: 'Buscar @ público',
    discoveryUsername: 'Username (sem @)',
  },
  coverage: {
    eu_commercial: {
      label: 'Transparência pública (UE/UK)',
      hint: 'Dados públicos de transparência (UE/UK). Não inclui gasto exato do concorrente.',
    },
    political_issue: {
      label: 'Arquivo político/issue (API)',
      hint: 'Arquivo político/issue via API. Cobertura comercial limitada.',
    },
    assisted_recommended: {
      label: 'Importação assistida recomendada',
      hint: 'Cobertura limitada via API; use importação assistida.',
    },
    unsupported: {
      label: 'Cobertura indisponível',
      hint: 'Região sem cobertura de Ad Library para este fluxo.',
    },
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
  hub: {
    eyebrow: 'Identity',
    title: 'Perfil, Meta e intel',
    lede: 'Perfil validável, conexão Meta somente leitura e intel com badges honestos.',
    cta: 'Abrir em Detalhes da marca',
    metaConnected: 'Meta conectada',
    metaPending: 'Meta: autorização pendente',
    metaDisconnected: 'Meta ainda não conectada',
  },
} as const
