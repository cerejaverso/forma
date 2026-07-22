# Domain map — Identity + Meta

A spike experimental foi **promovida** para pastas de domínio. Não use mais `src/spike`.

## API (`apps/api`)

| Pasta | Responsabilidade |
| --- | --- |
| `src/brand-profile/` | Perfil de marca, validação, voice linter |
| `src/content-studio/` | Bastidores, personas, peças, stories |
| `src/meta/` | OAuth, connection, insights, Ad Library, assisted import |
| `src/domain/index.ts` | Barrel que reexporta os três domínios |

Testes:

- `test/brand-profile/`
- `test/content-studio/`
- `test/meta/`
- `test/domain/` (fixtures + integration + contracts)

## Web (`apps/web`)

| Pasta | Responsabilidade |
| --- | --- |
| `src/marketing/identity/` | Stubs de UI (perfil, Meta Connect, competitor intel) |

Sem rota de produção ligada. Workbench: `IdentityWorkbench`.

## Contratos

`packages/contracts/src/{brand-profile,content-studio,meta-connect}.ts`

## Docs históricas

`docs/product/SPIKE.md` e `docs/product/agents/*` descrevem o processo multi-agente; paths antigos `spike/` foram substituídos por este mapa.
