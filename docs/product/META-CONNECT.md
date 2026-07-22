# Meta Connect — validação Tech Provider + produto

## Decisões

- v1 = **read-only** (`ads_read`). Sem criar/pausar ads.
- BR first: métricas reais = conta conectada; Ad Library comercial via API = limitado.
- Intel = API oficial + fluxo assistido. Sem scraping da UI Meta.

## Três produtos de dados (não misturar)

| Produto Meta | Entrega | Não entrega |
| --- | --- | --- |
| Marketing API Insights | Spend, CTR, CPM, ROAS, breakdown por criativo da conta | Dados de concorrentes |
| Instagram Graph Insights | Orgânico da própria conta | Insights profundos de terceiros |
| Business Discovery | Seguidores/mídia/likes públicos de outros @ | Ads, spend, demografia |
| Ad Library `/ads_archive` | Transparência; comercial forte na UE (DSA) | Spend exato comercial; cobertura fraca BR via API |

## Checklist Tech Provider (ops)

### A — Fundação

1. PJ + docs (CNPJ, endereço, site, domínio).
2. Meta Business Portfolio + 2FA.
3. Business Verification (Security Center).
4. App tipo Business; produtos Marketing API + Instagram.
5. Privacy policy + termos (tokens, retenção, exclusão, LGPD).

### B — Sandbox interno

1. Contas próprias com role no app (Standard Access).
2. OAuth + sync Insights.
3. ≥500 Marketing API calls / 15 dias, erro &lt;15% → **Marketing API Access Tier Full**.
4. Screencast App Review: login → assets → métricas no Forma.

### C — Produção multi-tenant

1. App Review Advanced Access: `ads_read`, `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`.
2. Access Verification = **Tech Provider** (~5 dias após Business Verification).
3. Docs: [Access Verification](https://developers.facebook.com/docs/development/release/access-verification/), [Tech Providers](https://developers.facebook.com/docs/development/release/tech-providers/), [Authorization](https://developers.facebook.com/docs/marketing-api/get-started/authorization/).

### D — Ad Library (paralelo)

1. ID verify em facebook.com/ID.
2. Add product Ad Library API.
3. Job por `search_page_ids`; rate limit ~200/h/token.
4. UI deve exibir badge de cobertura (`eu_commercial | political_issue | assisted_recommended | unsupported`).

### Escopos v1 (mínimo)

```
ads_read
instagram_basic
instagram_manage_insights
pages_show_list
pages_read_engagement
```

Não pedir no v1: `ads_management`, publish permissions.

## Fluxo assistido (c)

Quando Ad Library API não cobrir o mercado BR:

1. Usuário abre Ad Library UI do concorrente.
2. Cola URL do anúncio ou export/JSON assistido no Forma.
3. Parser normaliza para o mesmo schema de `CompetitorAdSnapshot`.
4. Origem marcada `assisted_import` (nunca `ads_archive_api`).

## Copy honesta (obrigatória na UI)

- “Métricas da sua conta Meta” vs “Dados públicos de transparência”.
- “Cobertura limitada no Brasil via API; use importação assistida.”
- Nunca: “ROAS do concorrente”, “gasto exato”, “escala confirmada”.
