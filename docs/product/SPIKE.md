# Spike (histórico) → domínio

A spike Identity + Meta Connect foi **promovida** para pastas de produto.

**Mapa atual:** ver [`DOMAIN.md`](./DOMAIN.md).

## O que era a spike

Protótipo isolado para agentes A–F trabalharem em paralelo sem tocar HTTP/DB de produção.

## Onde foi parar

| Antes | Agora |
| --- | --- |
| `apps/api/src/spike/brand-profile` | `apps/api/src/brand-profile` |
| `apps/api/src/spike/content-studio` | `apps/api/src/content-studio` |
| `apps/api/src/spike/meta` | `apps/api/src/meta` |
| `apps/api/src/spike/index.ts` | `apps/api/src/domain/index.ts` |
| `apps/api/test/spike/**` | `apps/api/test/{brand-profile,content-studio,meta,domain}` |
| `apps/web/src/marketing/spike` | `apps/web/src/marketing/identity` |

Briefs em `docs/product/agents/` ficam como histórico de processo; preferir `DOMAIN.md` + `WAVES.md` + `META-CONNECT.md` para trabalho novo.
