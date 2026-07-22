# Agent workstreams — playbook

## Regras de ouro

1. **Um agente = um workstream.** Não invadir paths de outro agente.
2. Contratos em `packages/contracts/src/{brand-profile,content-studio,meta-connect}.ts` são a fonte da verdade. Mudança de schema = atualizar testes + `RECONCILE.md` seção “Schema diffs”.
3. Código de domínio da spike fica em `apps/api/src/spike/**`. Sem acoplar a `app.ts` HTTP nesta spike (exceto se Agent F documentar endpoints propostos).
4. Sem scraping Meta. Sem `ads_management`.
5. Português do Brasil em docs/UX copy; código/idents em inglês.

## Matriz

| Agent | Escopo | Paths permitidos | Depende de |
| --- | --- | --- | --- |
| **A** Brand Profile | Wave 1 domínio | `contracts/brand-profile.ts`, `spike/brand-profile/**`, `test/spike/brand-profile*` | — |
| **B** Content Studio | Wave 2 domínio | `contracts/content-studio.ts`, `spike/content-studio/**`, `test/spike/content*` `voice*` | A (lê perfil) |
| **C** Meta OAuth | Conexão + tokens | `contracts/meta-connect.ts` (connection/oauth), `spike/meta/oauth*`, `connection*`, `token*`, testes oauth/connection | — |
| **D** Insights Sync | Métricas conta | `spike/meta/insights*`, testes insights | C (tipos connection) |
| **E** Ads Library Intel | Transparência + assistido | `spike/meta/ads-library*`, `coverage*`, testes ads/coverage | C (page ids) |
| **F** Web UI | Contratos de tela + client stubs | `apps/web/src/marketing/spike/**`, docs UI no agent brief | A–E contratos |

## Ordem sugerida de lançamento

**Paralelo wave 1:** A + C + E (contratos independentes o bastante se meta-connect já existir na spike base).

**Depois:** B (usa BrandProfile) + D (usa connection).

**Por último:** F (consome APIs estáveis) + reconciliador.

## Prompt template

```
Você é o Agent {X} da spike Forma.
Leia e siga exatamente: docs/product/agents/AGENT-{X}-....md
Não altere arquivos fora dos paths permitidos.
Ao terminar: liste arquivos tocados, testes adicionados, e riscos para RECONCILE.
Rode os testes do seu escopo.
```

## Estado da spike base

A spike base no repo já entrega contratos + serviços + suite. Agentes evoluem a partir disso — não reinventam do zero.
