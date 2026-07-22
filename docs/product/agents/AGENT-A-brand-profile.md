# Agent A — Brand Profile (Wave 1)

## Missão

Evoluir o domínio de **Perfil de Marca**: validação, versionamento, merge de evidências, geração do bloco `instructionsForAgents`.

## Paths permitidos

- `packages/contracts/src/brand-profile.ts`
- `apps/api/src/spike/brand-profile/**`
- `apps/api/test/spike/brand-profile*.test.ts`
- `apps/api/test/spike/brand-profile-validation.test.ts`

## Requisitos

1. Status `provisional` | `validated` com regra: validar exige síntese + oferta + voz + ≥2 evidências + ≥1 soa + ≥1 não-soa.
2. `nextBrandProfileVersion(current)` incrementa `vN`.
3. `buildAgentInstructions(profile)` compacta limites + voz + exemplos para injeção em campaign/copy.
4. Não inventar conteúdo de marca; só transformar o que veio no input.
5. Manter schemas Zod `.strict()`.

## Testes mínimos

- rejeita validate incompleto
- aceita validate completo
- version bump
- agent instructions incluem forbidden terms e exemplos

## Fora de escopo

HTTP routes, UI, Meta, personas/bastidores (Agent B).
