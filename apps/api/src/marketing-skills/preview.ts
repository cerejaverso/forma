import type { MarketingSkillId } from '@forma/contracts'

/** Deterministic outputs when OpenAI is unavailable (preview engine). */
export function previewSkillOutput(skillId: MarketingSkillId, input: Record<string, unknown>): unknown {
  switch (skillId) {
    case 'brand_consistency_check': {
      const texts = Array.isArray(input.texts) ? input.texts as string[] : []
      return {
        score: texts.length ? 78 : 50,
        summary: 'Checagem preliminar (preview): revise termos proibidos e CTA no perfil validado.',
        violations: texts.slice(0, 2).map((text, index) => ({
          severity: 'warning' as const,
          message: 'Revise se o trecho soa como a marca (modo preview sem LLM).',
          excerpt: String(text).slice(0, 120),
          fix: index === 0 ? 'Alinhar ao voice brief do Perfil de Marca.' : undefined,
        })),
        strengths: ['Estrutura legível', 'Tom direto'],
      }
    }
    case 'draft_content_piece': {
      const argument = String(input.argument ?? 'Argumento da marca')
      const format = (input.format as string) || 'feed_static'
      return {
        title: argument.slice(0, 80),
        body: `${argument}\n\n(Preview) Complete com exemplos reais da marca antes de publicar.`,
        format,
        function: input.function ?? 'education',
        mixPillar: input.mixPillar ?? 'edu',
        cta: 'Salve este post para consultar depois',
        nextStepLegitimate: true,
        visualDirection: 'Foto clean com produto/contexto real, sem overlay genérico.',
        variants: format === 'carousel'
          ? undefined
          : [
              {
                format: 'stories',
                title: `Stories: ${argument.slice(0, 60)}`,
                body: 'Tela 1: gancho. Tela 2: prova. Tela 3: CTA.',
                cta: 'Responda com SIM',
              },
            ],
      }
    }
    case 'ig_content_plan': {
      const days = Number(input.days ?? 14)
      const postsPerWeek = Number(input.postsPerWeek ?? 5)
      const count = Math.min(60, Math.max(1, Math.round((days / 7) * postsPerWeek)))
      const pillars = ['brand', 'edu', 'community'] as const
      const formats = ['feed_static', 'carousel', 'reel', 'stories'] as const
      return {
        summary: `Plano preview de ${days} dias (~${postsPerWeek}/semana) com mix 1/3.`,
        mixTargets: { brand: 34, edu: 33, community: 33 },
        aestheticNotes: 'Mantenha paleta da marca, fotos reais e tipografia consistente no grid.',
        slots: Array.from({ length: count }, (_, i) => ({
          dayOffset: Math.floor((i * days) / count),
          format: formats[i % formats.length],
          mixPillar: pillars[i % 3],
          title: `Slot ${i + 1}: ${pillars[i % 3]}`,
          angle: 'Ângulo preview — refine com bastidores ou research aprovado.',
          ctaHint: i % 3 === 0 ? 'Comentar uma dúvida' : undefined,
        })),
      }
    }
    case 'craft_image_brief': {
      const direction = String(input.direction ?? 'Direção criativa')
      return {
        subject: direction.slice(0, 200),
        environment: 'Ambiente limpo, luz natural, contexto brasileiro contemporâneo',
        lighting: 'Soft key light 45°, fill suave, sem flare artificial',
        camera: '50mm, eye-level, shallow depth of field f/2.8',
        style: 'Editorial comercial, cores fiéis à paleta da marca',
        brandConstraints: ['Respeitar paleta', 'Sem texto inventado na imagem', 'Sem stock genérico'],
        negatives: ['UI mockup', 'watermark', 'collage', 'purple glow', 'texto ilegível'],
        compiledPrompt: [
          direction,
          'Soft natural lighting, 50mm, shallow depth of field,',
          'brand-safe commercial editorial, no watermark, no UI overlays.',
        ].join(' '),
      }
    }
    case 'creative_test_matrix': {
      const hooks = (Array.isArray(input.hooks) && input.hooks.length
        ? input.hooks as string[]
        : ['Pare de improvisar sua comunicação', 'O erro que custa clientes', 'Bastidores que geram confiança']).slice(0, 3)
      const formats = (Array.isArray(input.formats) && input.formats.length
        ? input.formats as string[]
        : ['feed_static', 'reel', 'carousel']).slice(0, 3)
      const ctas = ['Salvar', 'Comentar SIM', 'Link na bio']
      const cells = []
      for (const hook of hooks) {
        for (const format of formats) {
          cells.push({
            hook,
            format,
            cta: ctas[cells.length % ctas.length],
            hypothesis: `Se o gancho “${hook.slice(0, 40)}” em ${format} aumentar saves, validamos ângulo de dor.`,
            priority: cells.length < 3 ? 'now' : cells.length < 6 ? 'next' : 'later',
          })
        }
      }
      return {
        summary: 'Matriz preview de testes criativos (sem LLM).',
        cells: cells.slice(0, 12),
      }
    }
    case 'interpret_owned_insights':
      return {
        summary: 'Interpretação preview: conecte Meta e sincronize insights para análise real.',
        honestyNote: 'Sem dados owned suficientes — não inventamos ROAS nem métricas de concorrente.',
        findings: [
          {
            topic: 'other',
            statement: 'Insights owned não foram fornecidos neste preview.',
            evidence: 'inference',
            implication: 'Sincronize Meta Connect e rode a skill novamente.',
          },
        ],
        nextContentIdeas: [
          {
            title: 'Bastidor educativo curto',
            mixPillar: 'edu',
            format: 'reel',
            angle: 'Mostre um processo real da marca em 20–30s.',
          },
        ],
      }
    case 'persona_walkthrough':
      return {
        summary: 'Walkthrough preview: a persona precisa de prova concreta mais cedo.',
        frictions: [
          {
            screenIndex: 0,
            issue: 'Gancho genérico — persona pode scrollar.',
            rewrite: 'Abra com a dor específica da persona no primeiro frame.',
          },
        ],
        keep: ['Tom direto', 'CTA claro'],
      }
    case 'social_campaign_brief':
      return {
        bigIdea: String(input.theme || input.objective || 'Campanha da marca').slice(0, 200),
        audienceInsight: 'O público busca clareza e prova antes de agir (preview).',
        messagingFramework: [
          'Promessa clara em uma frase',
          'Prova social ou bastidor',
          'CTA com próximo passo legítimo',
        ],
        channelPlan: [
          {
            channel: 'instagram',
            role: 'Canal principal de descoberta e confiança',
            formats: ['carousel', 'reel', 'stories'],
          },
        ],
        kpis: ['Saves', 'Respostas em stories', 'Cliques no link'],
        contentPillars: ['Educação', 'Bastidores', 'Oferta com contexto'],
        watchouts: ['Não prometer ROAS de concorrente', 'Evitar CTA sem próximo passo'],
      }
    case 'trend_timed_angles':
      return {
        summary: 'Ângulos preview sem web_search — refine com LLM + pesquisa quando disponível.',
        angles: [
          {
            title: 'Checklist da semana',
            timing: 'Início da semana',
            evidence: 'inference',
            whyNow: 'Rotina de planejamento do público-alvo.',
            formatHint: 'carousel',
            mixPillar: 'edu',
          },
          {
            title: 'Erro comum que vimos',
            timing: 'Meio da semana',
            evidence: 'signal',
            whyNow: 'Alto engajamento em conteúdos de correção.',
            formatHint: 'reel',
            mixPillar: 'brand',
          },
          {
            title: 'Pergunta para a comunidade',
            timing: 'Fim de semana',
            evidence: 'inference',
            whyNow: 'Janela de conversa mais leve.',
            formatHint: 'stories',
            mixPillar: 'community',
          },
        ],
      }
    case 'carousel_narrative': {
      const promise = String(input.promise ?? 'Promessa do carrossel')
      const roles = ['hook', 'problem', 'agitation', 'solution', 'feature', 'cta'] as const
      const texts = [
        promise,
        'O problema que isso cria no dia a dia',
        'O custo de ignorar isso agora',
        'O caminho claro para resolver',
        'O diferencial concreto da marca',
        'CTA: salve e aplique hoje',
      ]
      return {
        title: promise.slice(0, 80),
        promise,
        caption: `${promise}\n\nSalve para revisar. (Preview)`,
        cta: 'Salve este carrossel',
        mixPillar: 'edu',
        slides: roles.map((role, i) => ({
          index: i + 1,
          role,
          text: texts[i],
          visual: 'Fundo limpo + elemento visual da marca',
          retentionNote: i < 5 ? 'Termine com gancho para o próximo slide' : undefined,
        })),
      }
    }
    case 'reel_script': {
      const angle = String(input.angle ?? 'Ângulo do reel')
      const platform = (input.platform as 'reel' | 'tiktok') || 'reel'
      return {
        title: angle.slice(0, 80),
        hook: `Nos primeiros 3s: ${angle.slice(0, 120)}`,
        beats: [
          { atSeconds: 0, spokenOrOnScreen: angle.slice(0, 120), visual: 'Close no rosto/produto' },
          { atSeconds: 5, spokenOrOnScreen: 'Contexto + prova rápida', visual: 'Corte para bastidor' },
          { atSeconds: 15, spokenOrOnScreen: 'Como aplicar em 1 passo', visual: 'Demo rápida' },
          { atSeconds: 25, spokenOrOnScreen: 'CTA claro', visual: 'Texto na tela' },
        ],
        cta: 'Comenta EU QUERO se fizer sentido',
        audioTrendNotes: 'Áudio original ou tendência leve — priorize clareza da fala.',
        caption: `${angle}\n\n#marketing (preview)`,
        mixPillar: 'edu',
        platform,
      }
    }
    default:
      return { summary: 'Skill preview sem saída tipada.' }
  }
}
