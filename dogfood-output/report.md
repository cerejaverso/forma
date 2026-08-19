# Dogfood Report: Forma — Campaign Detail

| Field | Value |
|-------|-------|
| **Date** | 2026-08-17 |
| **App URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Session** | forma-campaign-detail |
| **Scope** | Campaign detail page (`/app/campaigns/:id`) after login as glauber@glauber.com |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 0 |
| Medium | 4 |
| Low | 3 |
| **Total found** | **7** |
| **Addressed in polish** | **7** |

A página abria no calendário, com um segundo herói ameixa, grade de métricas e temas numerados. Depois do polish, a landing é **Visão geral**: o norte é a ideia da campanha no papel creme, os fatos viraram uma linha editorial, e o calendário/publicações continuam no mesmo lugar.

Evidência depois: [overview-after](screenshots/overview-after.png) · [mobile](screenshots/overview-mobile.png) · [calendário](screenshots/calendar-after.png)

## Issues

### ISSUE-001: Visão geral abre como segundo herói ameixa + grade de métricas

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | visual |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

A aba Visão geral competia com o título da campanha: um bloco ameixa de tela cheia (ideia + estratégia) e uma ficha de 5 células iguais (período, frequência, canais, publicações, criativos). Lia como dashboard de métricas, não como norte editorial no papel creme.

**Repro Steps**

1. Entrar na campanha e abrir **Visão geral**.
   ![Overview before](screenshots/overview.png)

**Status:** corrigido. A ideia é um título editorial no papel; os fatos viraram uma linha (`29 de jul. — 18 de ago. · 3 publicações por semana · …`).
![Overview after](screenshots/overview-after.png)

---

### ISSUE-002: Temas da campanha numerados 1–6

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | visual |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

Os seis temas apareciam em grade com índices 1–6 em mono violeta. A sequência não é um ritual que o fundador precise seguir nessa ordem; o número era decoração (banido no craft floor).

**Repro Steps**

1. Rolar a visão geral até **Temas da campanha**.
   ![Themes before](screenshots/overview-mid.png)

**Status:** corrigido. Os temas são uma lista em duas colunas, sem índice.

---

### ISSUE-003: Landing no calendário esconde o norte

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

A página abria em **Calendário**. O fundador via “teste” + grade de agosto sem a ideia da campanha. O trabalho começa pelo norte, depois a agenda.

**Repro Steps**

1. Abrir o URL da campanha autenticado.
   ![Calendar landing](screenshots/initial.png)

**Status:** corrigido. A aba inicial é **Visão geral**.

---

### ISSUE-004: Estratégia repetida no herói e em Contexto → Conversão

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | content |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

O parágrafo de conversão aparecia no bloco ameixa e de novo no primeiro (ou segundo) item de Contexto, com o mesmo texto.

**Status:** corrigido. Contexto omite Conversão quando o texto é o mesmo da estratégia.

---

### ISSUE-005: Hover das próximas publicações desloca a linha

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | visual |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

`translateX(6px)` no hover das linhas de publicação. O mesmo padrão já tinha sido rejeitado na lista de campanhas (clipping / “linha quebrada”).

**Status:** corrigido. Hover só aquece o fundo; a seta anda 3px.

---

### ISSUE-006: Inspetor do calendário com cabeçalho papel-quente em cima da ficha branca

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | visual |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

O painel da publicação usava fundo `paper-warm` no header sobre um card branco, sem sombra de ficha. A data do dia ficava com cinza/violeta frouxo em superfície colorida.

**Status:** corrigido. Header branco, data em mono, ficha com sombra.
![Calendar after](screenshots/calendar-after.png)

---

### ISSUE-007: Acompanhamento colado no fim, sem respiro

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | ux |
| **URL** | http://localhost:5173/app/campaigns/9dbcdd40-fd67-47c6-8456-8413a28fe512 |
| **Repro Video** | N/A |

**Description**

O disclosure **Acompanhamento** (ciclo, testes) aparecia imediatamente após as próximas publicações, como mais um bloco do plano. É ferramenta avançada e precisa de separação.

**Status:** corrigido. Há margem e uma linha acima do disclosure.

