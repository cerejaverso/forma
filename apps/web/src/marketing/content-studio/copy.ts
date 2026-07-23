export const contentStudioCopy = {
  hub: {
    eyebrow: 'Content Studio',
    title: 'Personas, bastidores e peças',
    lede: 'Monte o mapa de público, capture cenas reais e adapte argumentos em formatos.',
    cta: 'Abrir Content Studio',
  },
  personas: {
    eyebrow: 'Content Studio · Personas',
    title: 'Mapa de personas',
    lede: 'Quem fala com a marca — contexto, dores e desejo em claims leves.',
    empty: 'Nenhuma persona ainda. Comece com um nome e um resumo.',
    createCta: 'Salvar persona',
    reloadCta: 'Atualizar lista',
  },
  bastidores: {
    eyebrow: 'Content Studio · Bastidores',
    title: 'Banco de bastidores',
    lede: 'Cenas do dia a dia com potencial de conteúdo — do bruto ao usado.',
    empty: 'Nenhum bastidor ainda. Descreva uma cena real.',
    createCta: 'Salvar bastidor',
    reloadCta: 'Atualizar lista',
    markUsable: 'Marcar usável',
    markUsed: 'Marcar usado',
  },
  pieces: {
    eyebrow: 'Content Studio · Peças',
    title: 'Peças de conteúdo',
    lede: 'Adapte um argumento em feed, reel e stories — ou registre uma peça avulsa.',
    empty: 'Nenhuma peça ainda. Adapte um argumento ou crie uma peça.',
    adaptCta: 'Adaptar em formatos',
    createCta: 'Salvar peça',
    reloadCta: 'Atualizar lista',
  },
} as const

export const bastidorCategoryLabel: Record<string, string> = {
  work: 'Trabalho',
  personal: 'Pessoal',
  learning: 'Aprendizado',
  inspiration: 'Inspiração',
  win: 'Vitória',
}

export const bastidorStatusLabel: Record<string, string> = {
  raw: 'Bruto',
  usable: 'Usável',
  used: 'Usado',
}

export const contentFormatLabel: Record<string, string> = {
  feed_static: 'Feed',
  carousel: 'Carrossel',
  reel: 'Reel',
  tiktok: 'TikTok',
  stories: 'Stories',
}

export const contentFunctionLabel: Record<string, string> = {
  connection: 'Conexão',
  education: 'Educação',
  provocation: 'Provocação',
  authority: 'Autoridade',
  promotion: 'Promoção',
  teaser: 'Teaser',
}
