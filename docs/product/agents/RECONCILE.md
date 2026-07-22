# Reconcile — multi-agente

Rodar **depois** que A–F declararem done.

## 1. Inventory

```bash
git status
git diff --stat
```

Listar arquivos por agente. Conflitos de path = falha imediata.

## 2. Schema diffs

- Abrir `brand-profile.ts`, `content-studio.ts`, `meta-connect.ts`.
- Garantir um único export path via `packages/contracts/src/index.ts`.
- Se C e D/E editaram `meta-connect.ts`, merge manual: sem campos duplicados, enums estáveis.

## 3. Build + typecheck + test

```bash
npm run build:contracts
npm run typecheck
npm test --workspace @forma/api
```

Tudo verde ou bloqueia merge.

## 4. Invariantes de produto

- [ ] Nenhum scope `ads_management` no default
- [ ] BR coverage ≠ `eu_commercial`
- [ ] Assisted snapshots têm `source: 'assisted_import'`
- [ ] Insights rows não misturam `competitor` e `owned` sem `accountScope`
- [ ] Voice linter usado pelo content studio
- [ ] Copy UI não menciona ROAS de concorrente

## 5. Smoke de integração spike

Rodar `test/spike/spike-integration.test.ts` (orquestra profile → content → meta fake).

## 6. Docs

Atualizar `SPIKE.md` Definition of Done checkboxes.

## 7. Saída do reconciliador

Escrever em `docs/product/agents/RECONCILE-REPORT.md`:

- merges feitos
- testes
- débitos técnicos
- próximo PR de produção (rotas HTTP + DDL)
