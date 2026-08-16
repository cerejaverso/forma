# Marketing skills (agency-agents → Forma)

Skills tipadas executáveis pela LLM — **infraestrutura**, não uma aba de produto.

O usuário vê ações contextuais nas jornadas (Conteúdo, Campanha, Auditoria IG, Studio). O runtime chama `POST /api/brands/:id/marketing-skills/:skillId/run` e, quando fizer sentido, um apply dedicado.

## Loops de produto (P0–P2)

| Loop | Onde |
| --- | --- |
| Peça → post de campanha | Conteúdo → “Anexar à campanha” → `POST /campaigns/:id/posts/from-piece` |
| Brief social → plano | Wizard salva `strategyBrief`; generate usa a semente |
| Measured → próximo conteúdo | Lifecycle measured → “Gerar próximo conteúdo” |
| IG Audit → plano acionável | Auditoria concluída → mix + grid 9 + cadência |
| Carousel Engine | Formatos · arco fixo 6 slides + learnings versionados |
| Persona walkthrough | Peça → “Revisar com persona” |
| Creative test científico | Board na campanha · status / winner / critério |
| Image Prompt Engineer | Studio → “Melhorar brief” |
| Brand Guardian (copy final) | Peça → “Checar copy final” (`voiceIntent: final`) |

## Skills

| id | Fonte agency | Onde aparece no produto |
| --- | --- | --- |
| `brand_consistency_check` | Brand Guardian | Identidade → contexto da marca |
| `draft_content_piece` | Content Creator | Conteúdo → peças / gaps de mix |
| `ig_content_plan` | Instagram Curator | Conteúdo → calendário; Auditoria IG concluída |
| `craft_image_brief` | Image Prompt Engineer | Prompt Coach / criativos (guia estético) |
| `creative_test_matrix` | Ad Creative Strategist | Detalhe da campanha → board de testes |
| `interpret_owned_insights` | Paid Social (RO) | Conteúdo → próximo conteúdo |
| `persona_walkthrough` | Persona Walkthrough | (API pronta; review de peças) |
| `social_campaign_brief` | Social Media Strategist | Wizard de campanha → sugerir brief |
| `trend_timed_angles` | Trend Researcher | (API; Ângulos/timing) |
| `carousel_narrative` | Carousel Growth Engine | Conteúdo → formatos |
| `reel_script` | IG Curator / short video | Conteúdo → formatos |

Sem OpenAI → engine `preview` (determinístico).

## Superfícies de produto

Embutidas em **Configurações da marca → Conteúdo** (e campanha/auditoria onde couber):

- Calendário editorial da marca (`editorial_slots`)
- Content mix 1/3
- Grid preview + Aesthetic Guide (alimenta criativos)
- Hook library
- Reel scripts + carrossel narrativo
- Creative test board (na campanha)
- Next content ideas (insights owned)

Hash legado `#skills` redireciona para `#conteudo`.

## Regras

- PT-BR nos outputs; ids em inglês
- Sem scraping Meta; sem `ads_management`
- Outputs são propostas até apply
- Copy `final` passa voice gate + voice linter
