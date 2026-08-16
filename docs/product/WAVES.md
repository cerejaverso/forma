# Forma — Waves de produto

Decisões travadas (2026-07-22):

1. Meta Connect v1 = **somente leitura** (`ads_read`, sem `ads_management`).
2. Mercado primário = **Brasil**; Ads Library comercial via API é limitado — ok.
3. Intel competitiva = **(a) API oficial Meta** + **(c) fluxo assistido** (colar URL / export). Sem scraping.
4. Spike completa com workstreams multi-agente — ver `SPIKE.md`.

## Mapa

| Wave | Nome | Entrega |
| --- | --- | --- |
| 1 | Identidade viva | Perfil de Marca versionado, evidência-first |
| 2 | Matéria-prima + texto | Personas, bastidores, studio de conteúdo |
| 3 | Diagnóstico + ciclo | Auditoria IG, performance manual→auto, prompt coach |
| 4 | Meta Connect + Ads Intel | OAuth read-only, insights reais, Ad Library + assistido |

## Wave 1 — Identidade

**Objetivo:** perfil que governa research, campanha e copy.

- Onboarding em blocos: negócio → posicionamento → voz → repertório → limites → evidências.
- Análise de amostras autorais (legendas, bio, atendimento, transcrições).
- Status `provisional` | `validated`; exemplos “soa / não soa”.
- Hipóteses com `evidence: fact | signal | inference`.
- Research web complementa; não substitui a voz da pessoa.
- Versionamento `vN` com diff.

**Aceite:** copy “final” de campanha exige perfil `validated` ou opt-in explícito de voz provisória.

## Wave 2 — Matéria-prima + conteúdo

- **Personas:** mapa com supported vs hypothesis; liga a segmentos do research.
- **Bastidores:** captura → score → fila `raw | usable | used`; limites de exposição.
- **Studio:** carrossel, estático, Reel/TikTok, Stories por tela; CTA só com próximo passo legítimo.
- **Adaptador 1→N:** mesmo argumento → feed + stories + reel.

**Aceite:** Stories = sequência com progressão; voice linter nas legendas.

## Wave 3 — Diagnóstico + ciclo

- Auditoria IG (manual na 3.0; automática via Graph na Wave 4).
- Performance de campanha Forma: `draft | exported | published | measured`.
- Loop measured → nova versão do Perfil (diff, sem overwrite silencioso).
- Prompt Coach interno (heurísticas no pipeline de criativos: valida voz/CTA e injeta diretrizes no prompt; sem UI nem execução própria).

## Wave 4 — Meta Connect + Ads Intel

Ver `META-CONNECT.md`.

## Marketing skills (pós Wave 4)

Skills LLM tipadas + superfícies de conteúdo (calendário editorial, mix 1/3, grid/aesthetic, hooks, reels, test board). Ver `MARKETING-SKILLS.md`.

Resumo:

| Fonte | Uso |
| --- | --- |
| Marketing API Insights | Métricas reais da **conta do cliente** |
| Instagram Insights | Orgânico da própria conta |
| Business Discovery | Benchmark leve de @ públicos |
| Ad Library API | Transparência (forte UE; limitado BR comercial) |
| Fluxo assistido | Usuário cola URL/export da Ad Library UI |

Nunca rotular reach/spend de biblioteca pública como “ROAS do concorrente”.
