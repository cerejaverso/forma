# Agent F — Web UI spike stubs

## Missão

Stubs de UI/client no web para Brand Profile, Meta Connect e Competitor Intel — sem depender de backend HTTP real (mock local).

## Paths permitidos

- `apps/web/src/marketing/spike/**`
- `docs/product/agents/AGENT-F-web-ui.md` (atualizar wireframes se necessário)

## Requisitos

1. Types reexportados de `@forma/contracts` (após build).
2. `spikeApi` mock: get/save profile, meta connection status, import assisted ad.
3. Componentes leves (funções React ou plain modules) com copy honesta BR/Meta.
4. Badges: `Métricas da sua conta` vs `Transparência pública` vs `Importação assistida`.
5. Sem CSS novo obrigatório; pode usar classes `mk-*` existentes se fizer sentido.

## Testes

Se o web não tiver runner de unit: documentar checklist manual em `spike/README.md` no web. Preferir testes no API. Opcional: testes vitest só se já houver tooling.

## Fora de escopo

Redesign visual, rotas App.tsx de produção (pode listar rotas propostas).

---

## Wireframes (ASCII)

### `/spike` — SpikeWorkbench

```
┌─────────────────────────────────────────────────────────────┐
│ Spike · demo brand                                          │
├─────────────────────────────────────────────────────────────┤
│ [ Brand Profile ]                                           │
│   Síntese ……………………  [Carregar] [Salvar perfil (mock)]     │
│   status: Validado / Rascunho                               │
├─────────────────────────────────────────────────────────────┤
│ [ Meta Connect ]     badge: Métricas da sua conta Meta      │
│   status conexão · simular OAuth (mock only)                │
│   Insights owned: impressões / cliques / spend / CTR        │
│   ⚠ ROAS só da conta conectada                              │
├─────────────────────────────────────────────────────────────┤
│ [ Competitor Intel ]                                        │
│   “Cobertura limitada no Brasil… use importação assistida.” │
│   Form: nome · URL Ad Library · texto                       │
│   Lista:                                                    │
│     Rival UE  [Transparência pública]  reach UE (não ROAS)  │
│     Rival BR  [Importação assistida]                        │
└─────────────────────────────────────────────────────────────┘
```

### Separação de fontes (não misturar)

```
  Conta própria                Biblioteca / assistido
  ─────────────────            ────────────────────────
  spend, CTR, CPM, ROAS   ≠    bodies, platforms, reach UE
  badge: owned                 badge: public | assisted
```

### Rotas propostas (não ligadas)

| Path | Módulo |
| --- | --- |
| `/spike` | `SpikeWorkbench` |
| `/spike/brand-profile` | `BrandProfileSpike` |
| `/spike/meta-connect` | `MetaConnectSpike` |
| `/spike/competitor-intel` | `CompetitorIntelSpike` |

Ver checklist em `apps/web/src/marketing/spike/README.md`.
