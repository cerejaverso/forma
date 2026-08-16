---
timestamp: 2026-07-23T10-56-17Z
slug: apps-web-src-marketing-identity
---
# Critique: apps/web/src/marketing/identity/

## Anti-Patterns Verdict
FAIL — ghost class `.mk-stack` (no CSS) collapses form vertical rhythm across Conexões.

## Root cause
Identity forms use `mk-stack` which is undefined. Brand Settings tabs use `mk-wizard-fields` (gap: 22px).

## Priority
1. Replace/define mk-stack → /normalize
2. Action rows glued to fields → /polish
3. Inconsistent disclosure wrappers → /normalize
4. Missing mk-brand-field-grid → /normalize
5. CompetitorIntel multi-form zero-gap → /distill or /layout

## Evidence
Assessment A: design review. Assessment B: .mk-stack absent; detector 0 on identity.
