# Agent B — Content Studio (Wave 2)

## Missão

Personas leves, bastidores, voice linter e geração estruturada de peças (incl. Stories por tela).

## Paths permitidos

- `packages/contracts/src/content-studio.ts`
- `apps/api/src/spike/content-studio/**`
- `apps/api/src/spike/brand-profile/voice-linter.ts` (se existir; senão criar em content-studio)
- `apps/api/test/spike/content-*.test.ts`
- `apps/api/test/spike/voice-linter.test.ts`
- `apps/api/test/spike/persona*.test.ts`
- `apps/api/test/spike/bastidor*.test.ts`

## Requisitos

1. Voice linter: `forbiddenTerms`, clichês (`não é X, é Y`, “descubra”, “revolucionário”), CTA sem próximo passo → warning/error.
2. Stories: array de telas com progressão; rejeitar sequência de 1 tela se função ≠ `teaser`.
3. Bastidor: score e transição `raw → usable → used`.
4. Persona: campos supported vs hypothesis.
5. Consumir `BrandProfile` / `buildAgentInstructions` (read-only de Agent A).

## Testes mínimos

- linter pega termo proibido
- stories inválidas (1 tela) falham
- bastidor score prioriza detalhe+vínculo
- adaptador 1→N produz 3 formatos com mesmo `argumentId`

## Fora de escopo

Meta OAuth, insights, UI pages.
