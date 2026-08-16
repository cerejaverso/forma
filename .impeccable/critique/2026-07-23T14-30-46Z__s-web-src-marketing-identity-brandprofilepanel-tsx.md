---
timestamp: 2026-07-23T14-30-46Z
slug: s-web-src-marketing-identity-brandprofilepanel-tsx
---
# Critique: Brand Profile vs Brand Settings vs Portal da Mari

## Anti-Patterns Verdict
FAIL — dual source of truth + schema dump as editable wall + inferred fields as blank inputs.

## Priority
1. Dual-write: offer/audience/differentiators/preferredTerms/forbiddenTerms (+ voice/guardrails semantic overlap)
2. Profile under Conexões (wrong mental model)
3. Research-inferred fields as empty editors
4. Homogeneous Field wall; only [0] of examples/evidence
5. instructionsForAgents should be computed preview only

## Distill taxonomy
KEEP editable: synthesis, stage, soundsLike, doesNotSoundLike, evidenceSamples (multi)
REVIEW-only: offer/audience/voice structured/beliefs/tensions/terms/exposureLimits (from research + settings)
MERGE into Settings: remove duplicate editors from Profile
HIDE: instructionsForAgents editable

Awaiting user cut aggressiveness before code changes.
