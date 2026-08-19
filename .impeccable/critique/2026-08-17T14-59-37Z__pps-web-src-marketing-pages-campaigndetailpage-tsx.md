---
target: CampaignDetailPage overview
total_score: 22
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
timestamp: 2026-08-17T14-59-37Z
slug: pps-web-src-marketing-pages-campaigndetailpage-tsx
---
# Critique — Campaign detail (Visão geral)

Method: dual-agent (A: 421da576-be6a-445d-ad74-1fc96c98446f · B: 0bc4f7bc-2cb5-47d4-a158-3ff446c9dfea)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | “0 de 27 criativos” buried in a meta line; calendar chips look scheduled |
| 2 | Match System / Real World | 2 | Image Studio (EN) as peer CTA; lede “vender o crm”; Acompanhamento as junk drawer |
| 3 | User Control and Freedom | 3 | Back, tabs, filter reset, batch cancel. No undo after generate |
| 4 | Consistency and Standards | 2 | Overview ink-on-cream vs calendar/pubs white fichas |
| 5 | Error Prevention | 3 | Batch confirm + logo assurance |
| 6 | Recognition Rather Than Recall | 2 | Pieces and dates live in other tabs |
| 7 | Flexibility and Efficiency | 2 | Bulk generate exists; Studio duplicated instead of accelerated |
| 8 | Aesthetic and Minimalist Design | 2 | Specific plum/cream; overview is a strategy novel + 14 chrome actions |
| 9 | Error Recovery | 3 | Toasts, connection recovery, empty-filter reset |
| 10 | Help and Documentation | 1 | No next-step coaching; long strategy is not help |
| **Total** | | **22/40** | **Acceptable** |

## Design Specificity Verdict

**LLM assessment:** Authored shell (plum wall, cream desk, Instrument Sans). Overview failed Dois Cômodos: strategy, themes, context, and next posts were transparent on cream. Calendar and publications already used white surface fichas. Confirmed DESIGN.md rejection: cards matching the page.

**Deterministic scan:** CLI detect.mjs on CampaignDetailPage.tsx exit 0, 0 findings. Overlay injection succeeded (port 8400): 42 hits, mostly shell (undersized-ui-text 22, line-length 5, text-occlusion 4 on collapsed brand menu, low-contrast 3). False positives: overused-font Instrument Sans (committed face), dark-glow on sidebar. No hex in TSX chrome; plan copy contains brand hexes as content.

**Visual overlays:** Injected then removed. No persistent overlay left in the tab.

## Overall Impression

The office chrome is Forma. The landing view was a manuscript taped to the desk. Biggest opportunity: white fichas (direção, temas, próximas peças) and one primary (Gerar criativos).

## What's Working

1. Calendário and Publicações already sit as fichas on cream.
2. Bulk generate is a real Operate action (dialog, logo assurance, progress).
3. Post inspector copy is product-true pt-BR.

## Priority Issues

### [P1] Visão geral is ink on the desk, not fichas
**Why:** Paper never reads as mesa; hierarchy collapses into one document.
**Fix:** White surface + card-rest fichas. Cap themes at 4. Close Contexto. No metric-card grid.
**Suggested command:** $impeccable distill then $impeccable layout

### [P1] Two primaries, three doors to make pictures
**Why:** Image Studio (header + sidebar) competes with Gerar criativos (27).
**Fix:** One primary on the desk. Studio after a variant exists.
**Suggested command:** $impeccable distill

### [P1] Overview does not sequence leave with a campaign
**Why:** Essay first; 0/27 is a footnote; pieces live in another tab.
**Fix:** Desk of direção + next 3 posts; generate missing formats.
**Suggested command:** $impeccable layout

### [P2] Mobile chrome buries the work
**Why:** Stacked CTAs + tabs eat ~400px; calendar events hidden under 800px.
**Fix:** One CTA + tabs; 44px back. Agenda-list on phone is a later adapt.
**Suggested command:** $impeccable adapt

### [P2] Folder unlabeled / status lie
**Why:** H1 teste; Plano pronto with 0/27 creatives.
**Fix:** Lede names creative debt. Keep campaign name as data.
**Suggested command:** $impeccable clarify

## Persona Red Flags

**Alex:** No shortcuts, no multi-select generate, manifesto before bulk CTA.
**Glauber (founder-marketer):** English Studio vs Portuguese Gerar; six equal themes; Plano pronto reads as done.
**Casey:** First screen is chrome; calendar is dots; inspector below the fold; 24px back link.

## Minor Observations

- Segmented active chip is the best small ficha on overview.
- Ver agenda duplicated the Calendário tab.
- Batch dialog mono kicker flirts with eyebrow.
- Duplicate navigation named Principal on mobile.

## Questions to Consider

- If Visão geral keeps one ficha above the fold, is it the big idea or the 27 missing criativos?
- Why is Image Studio a peer of planning when changing cômodos is a ritual?
- Would six themes behind Mais temas and three posts on white paper be enough?
