---
name: Forma — Campaign Studio
description: Dois cômodos — papel creme para planejar, câmara escura para gerar.
colors:
  ink: "oklch(23% 0.032 303)"
  ink-soft: "oklch(43% 0.032 303)"
  muted: "oklch(57% 0.025 303)"
  paper: "oklch(97.3% 0.011 84)"
  paper-warm: "oklch(95.2% 0.016 82)"
  surface: "oklch(100% 0 0)"
  line: "oklch(87% 0.018 80)"
  plum: "oklch(24% 0.067 303)"
  plum-raised: "oklch(29% 0.078 303)"
  violet: "oklch(63% 0.19 292)"
  violet-dark: "oklch(49% 0.2 292)"
  coral: "oklch(67% 0.17 30)"
  mint: "oklch(76% 0.12 154)"
  canvas: "oklch(10.6% 0.022 278)"
  studio-text: "oklch(97% 0.01 286)"
  studio-accent: "oklch(81% 0.145 291)"
typography:
  display:
    fontFamily: "Instrument Sans, Avenir Next, sans-serif"
    fontSize: "clamp(2.2rem, 7vw, 4.6rem)"
    fontWeight: 650
    lineHeight: 0.98
    letterSpacing: "-0.065em"
  headline:
    fontFamily: "Instrument Sans, Avenir Next, sans-serif"
    fontSize: "clamp(1.42rem, 3vw, 2rem)"
    fontWeight: 650
    lineHeight: 1.08
    letterSpacing: "-0.045em"
  title:
    fontFamily: "Instrument Sans, Avenir Next, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 680
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Instrument Sans, Avenir Next, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "0.68rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.12em"
rounded:
  sm: "9px"
  md: "11px"
  lg: "16px"
  xl: "20px"
  pill: "999px"
spacing:
  sm: "8px"
  md: "17px"
  lg: "28px"
  page: "50px"
components:
  button-primary:
    backgroundColor: "{colors.plum}"
    textColor: "oklch(98% 0.012 90)"
    rounded: "{rounded.md}"
    padding: "0 17px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.plum-raised}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 17px"
    height: "44px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "10px"
    padding: "11px 13px"
    height: "46px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "22px"
  nav-item-active:
    backgroundColor: "oklch(97% 0.012 90 / 0.1)"
    textColor: "oklch(97% 0.012 90)"
    rounded: "{rounded.sm}"
---

# Design System: Forma — Campaign Studio

## Overview

**Creative North Star: "Dois Cômodos"**

A Forma é um estúdio com duas salas da mesma marca. O escritório de papel — creme visível, cards brancos, tinta ameixa na estrutura — é onde o fundador planeja a campanha. A câmara escura — canvas indigo, recorte alto, acento lavanda — é onde ele gera o criativo. Trocar de cômodo é parte do ritual, não um bug de tema.

A voz visual é tátil e confiante: botão sobe 2px, card descansa com sombra curta, raio ~11px. Instrument Sans carrega os títulos com tracking negativo; DM Mono marca o que é dado, etapa ou status. Não é um dashboard cinza, nem um gerador de imagem genérico em fundo escuro o tempo todo.

Rejeição confirmada: cards da mesma cor do fundo. O papel creme precisa aparecer como mesa; o branco, como ficha em cima dela.

**Key Characteristics:**
- Dois cômodos oficiais: papel para planejar, escuro para gerar
- Página = papel creme; cards/painéis/campos = branco
- Ameixa de tinta estrutura (sidebar, CTA, herói); violeta de oficina sinaliza (foco, label, link)
- Lift tátil no hover, nunca padding animado
- Mono só em label, índice e dado — nunca em parágrafo

## Colors

Tinta densa na estrutura, papel quente na mesa, um violeta de oficina para o sinal. O segundo cômodo inverte: canvas quase preto, texto quase branco, o mesmo violeta mais claro.

### Primary
- **Ameixa de tinta** (`plum`): sidebar, botão primário, herói do dashboard, CTA de biblioteca. É parede e ferramenta, não highlight.
- **Ameixa elevada** (`plum-raised`): hover do primário.

### Secondary
- **Violeta de oficina** (`violet` / `violet-dark`): foco de campo, eyebrow, número de etapa, atalho. Raridade importa — não pintar superfícies inteiras.

### Tertiary
- **Menta** (`mint`): CTA invertida no herói escuro, badge BETA, avatar no rodapé da nav.
- **Coral** (`coral`): asterisco obrigatório, progresso, perigo suave.

### Neutral
- **Papel** (`paper`): fundo do workspace. Tem que se ler como mesa, não como card.
- **Papel quente** (`paper-warm`): hover de lista, trilho de progresso vazio.
- **Branco de ficha** (`surface`): cards, seções de form, inputs, empty states.
- **Linha** (`line`): borda da ficha sobre o papel.
- **Tinta** (`ink` / `ink-soft` / `muted`): texto no cômodo claro.
- **Canvas** (`canvas`) e **texto de estúdio** (`studio-text`): cômodo escuro.
- **Lavanda de recorte** (`studio-accent`): acento do Image Studio.

### Named Rules
**The Paper-and-Card Rule.** Fundo é papel creme. Card, painel e campo são branco. Se os dois se misturam, o sistema quebrou.

**The Plum Structure Rule.** Ameixa constrói o cômodo (nav, herói, primário). Violeta só aponta. Pintar um card de ameixa sem ser herói ou CTA é erro.

## Typography

**Display Font:** Instrument Sans (eixo de largura 92–100), fallback Avenir Next
**Body Font:** a mesma Instrument Sans
**Label/Mono Font:** DM Mono

**Character:** títulos comprimidos, quase editoriais, com tracking negativo; corpo respirado a 1.55; labels de oficina em caixa alta e tracking aberto.

### Hierarchy
- **Display** (650, `clamp(2.2rem, 7vw, 4.6rem)`, 0.98 / −0.065em): páginas de trabalho. O herói do dashboard e o split de auth sobem além disso — exceção do primeiro cômodo, não o padrão de toda tela.
- **Headline** (650, `clamp(1.42rem, 3vw, 2rem)`, 1.08): seções.
- **Title** (680, 1.25rem, −0.035em): nome de marca no card, título de ficha.
- **Body** (400, ~1rem, 1.55): lede até ~65ch; hint 0.73rem em `muted`.
- **Label** (DM Mono 500, 0.52–0.68rem, 0.08–0.12em, uppercase): eyebrow, índice, status, dt de fatos.

### Named Rules
**The Mono Label Rule.** DM Mono é carimbo de oficina (etapa, status, meta). Parágrafo em mono é fantasia de “produto técnico”.

## Layout

Workspace: sidebar ameixa 235–252px à esquerda (≥1020px); topbar 72px; página `min(100%, 1440px)` com padding 48×50px no desktop, 30×20px no mobile. Nav inferior 70px no telefone.

Ritmo: grupos apertados (8–10px), separação de seção 42–48px, mais espaço acima do heading do que abaixo. Forms em uma coluna; `form-grid` ganha 2–3 colunas só quando a viewport merece. Cards de marca em 3 colunas a 1020px; biblioteca em 5.

O Image Studio ocupa a viewport inteira: canvas + chrome flutuante. Não herda a página de papel.

## Elevation & Depth

No papel, profundidade é tonal e sombra curta. Cards descansam (`card-rest`: 1px highlight + 10/28px de ameixa a 6%). Hover de card sobe 4px e troca para a sombra longa. Primário tem sombra de ameixa mesmo em repouso. O cômodo escuro usa camadas de canvas (`canvas` → `surface-3`) e chrome mais opaco, não vidro lavado.

Sem sombra de offset duro. Sem halo colorido de 0px.

### Shadow Vocabulary
- **Card rest** (`0 1px 0 oklch(100% 0 0 / 0.8), 0 10px 28px oklch(28% 0.04 303 / 0.06)`): ficha no papel.
- **Card hover / menu** (`0 18px 44px oklch(25% 0.035 303 / 0.08)`): lift.
- **Primary** (`0 10px 24px oklch(24% 0.067 303 / 0.18)`): CTA.
- **Dialog** (`0 34px 95px oklch(12% 0.04 303 / 0.38)`): modal.

### Named Rules
**The Tactile Lift Rule.** Hover move com `transform` (botão −2px, card −4px, linha +6px em X). Não anima padding, width nem margin.

## Shapes

Cantos moles de oficina, não pílula nem quadrado. Botão 11px, campo 10px, card 16px, herói 20px, chip/status 999px. Ícones 17px, stroke ~1.7–1.8. Upload e empty usam traço tracejado violeta, não linha cheia.

Evento de calendário é ficha violeta com recorte interno (`inset` 1px), nunca barra grossa na lateral.

## Components

### Buttons
Táteis, 44px de altura mínima, peso 680, tracking −0.015em.

- **Shape:** 11px
- **Primary:** ameixa, texto papel-claro, sombra de tinta; hover ameixa elevada e −2px; active +1px e scale 0.98
- **Secondary:** branco, linha `line`; hover linha mais violeta
- **Quiet:** texto `ink-soft`, fundo transparente
- **Danger:** coral sobre lavagem coral
- **Hero invertido:** menta sobre ameixa, texto ameixa
- **Focus:** outline 2px `violet` / `studio-accent`, offset 2px
- **Loading:** conteúdo some, spinner no centro; disabled opacity 0.52

### Chips
Status e badge BETA: pílula, DM Mono minúsculo, menta ou âmbar. Choice chips: 9px, linha, branco; ativo lava violeta clara.

### Cards / Containers
- **Corner Style:** 16px (ficha), 14px (post), 18px (empty)
- **Background:** branco de ficha
- **Shadow Strategy:** rest no papel; hover troca para sombra longa
- **Border:** 1px `line`
- **Internal Padding:** 22px no card de marca; `clamp(22px, 5vw, 42px)` na seção de form

### Inputs / Fields
- **Style:** branco, 10px, inset highlight, min-height 46px
- **Focus:** borda violeta + anel `0 0 0 3px oklch(63% 0.19 292 / 0.12)`
- **Error:** borda e anel coral; hint 0.73rem
- **Placeholder:** `oklch(66% 0.022 303)` — nunca a mesma cor do valor

### Navigation
Sidebar ameixa: item 42px, 9px, texto lavanda-apagado; hover clareia e +2px em X; ativo texto papel e lavagem 10%. Labels de grupo em DM Mono. Image Studio é o portal para o segundo cômodo, não mais um item cinza.

### Image Studio (cômodo 2)
Canvas `canvas`, chrome opaco (`~88%`) com linha visível, texto `studio-text`, acento `studio-accent`. Mais recorte, menos cinza-violeta. Grid só no palco de medição/cena, nunca como papel de parede da página.

## Do's and Don'ts

### Do:
- **Do** deixar o papel creme aparecer entre as fichas brancas.
- **Do** usar ameixa em estrutura e violeta em sinal.
- **Do** levantar com transform; descansar o card com `card-rest`.
- **Do** trocar de cômodo ao entrar no Image Studio — o escuro é oficial.
- **Do** escrever a UI em português do Brasil, no tipo desta hierarquia.

### Don't:
- **Don't** pintar card, empty state ou form com a mesma cor do fundo.
- **Don't** usar barra colorida grossa na lateral de card ou evento.
- **Don't** animar padding/width/margin para fingir hover.
- **Don't** clarear o Studio até ele parecer o escritório, nem sujá-lo de cinza-violeta.
- **Don't** pôr Instrument Sans em caixa alta de label — isso é DM Mono.
- **Don't** inventar depoimento, case ou métrica de concorrente na superfície.
