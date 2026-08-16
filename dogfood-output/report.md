# Dogfood Report: Forma

| Field | Value |
|-------|-------|
| **Date** | 2026-08-16 |
| **App URL** | http://localhost:5173 |
| **Session** | localhost-5173 |
| **Scope** | Full app — account creation through brand research, content studio, campaigns, library, Image Studio |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Medium | 5 |
| Low | 1 |
| **Total** | **8** |

## Issues

### ISSUE-001: Placeholder de senha parece senha já preenchida

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux / visual |
| **URL** | http://localhost:5173/login e http://localhost:5173/register |
| **Repro Video** | N/A |

**Description**

O campo de senha usa `••••••••` como placeholder. Em repouso, o campo parece já ter uma senha digitada, o que convida a clicar em “Mostrar senha” ou a tentar entrar com um valor vazio. Esperado: placeholder textual (ex. “Mínimo 8 caracteres”) ou campo visualmente vazio.

![Campo de senha no login](screenshots/initial.png)

---

### ISSUE-002: Validação nativa do formulário aparece em inglês

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | content / ux |
| **URL** | http://localhost:5173/register |
| **Repro Video** | N/A |

**Description**

A UI está em português, mas o tooltip nativo do browser ao enviar campos vazios é “Please fill out this field.” Esperado: mensagens de validação em português, no mesmo vocabulário da página.

![Tooltip em inglês](screenshots/register-empty-submit.png)

---

### ISSUE-003: Senha curta passa no cliente e o erro do servidor é genérico

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux / functional |
| **URL** | http://localhost:5173/register |
| **Repro Video** | N/A |

**Description**

O texto de ajuda diz “Use pelo menos 8 caracteres”, mas o formulário envia uma senha de 3 caracteres. O servidor rejeita com o alerta “Revise os dados enviados.”, sem apontar o campo nem repetir a regra de 8 caracteres. Esperado: `minlength` no cliente e mensagem específica no campo de senha.

**Repro Steps**

1. Abrir `/register` e preencher nome e e-mail válidos, senha `abc`.
2. Clicar em “Criar meu espaço”.
3. **Observe:** o botão entra em loading e volta com alerta genérico.

![Erro genérico após senha curta](screenshots/issue-003-short-password.png)

---

### ISSUE-004: Seletor de marca fica em “processando contexto” depois da pesquisa pronta

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional / ux |
| **URL** | http://localhost:5173/app/campaigns/new |
| **Repro Video** | N/A |

**Description**

Enquanto a pesquisa de Aurora Café rodava, o seletor da campanha mostrava “Aurora Café · processando contexto”. Quando a pesquisa terminou, o header passou a “PRONTO PARA REVISAR” e o toast pediu revisão — mas o dropdown da campanha continuou em “processando contexto”. Esperado: o status do contexto atualiza no seletor no mesmo instante do toast.

![Header pronto vs dropdown ainda processando](screenshots/issue-004-research-toast.png)

---

### ISSUE-005: Relatório de pesquisa inclui fontes irrelevantes

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional |
| **URL** | http://localhost:5173/app/brands/92b16031-7046-4bb9-af8d-4950b47ee2eb/research |
| **Repro Video** | N/A |

**Description**

A pesquisa sem site oficial (só nome + descrição) devolveu 40 fontes. Várias não têm relação com a marca: `dockets.alexandriava.gov`, `iesphx.org`, `derecho.com`, `mail.anpof.org`, `api-grecianhotels.codeehut.com`, `usemlcloset.com.br`. O relatório até avisa conflito Mogi das Cruzes vs São Paulo, mas a aba Fontes mistura lixo com evidência. Esperado: filtrar fontes sem overlap com a semente.

![Aba Fontes](screenshots/issue-005-noisy-sources.png)

---

### ISSUE-006: Personas não nascem após aprovar a pesquisa, e o empty state mente

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | ux / content |
| **URL** | http://localhost:5173/app/brands/92b16031-7046-4bb9-af8d-4950b47ee2eb/edit#conteudo |
| **Repro Video** | N/A |

**Description**

Aprovar a pesquisa leva ao Estúdio de conteúdo com “Contexto aprovado”, mas nenhuma persona é criada. O empty state ainda diz “Rode e aprove a pesquisa”, o que já aconteceu. Esperado: copy que aponte “Sugerir da pesquisa”, ou gerar personas no approve.

![Personas vazias após approve](screenshots/issue-006-personas-empty.png)

---

### ISSUE-007: “Sugerir da pesquisa” explode um erro de schema na UI

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional / content |
| **URL** | http://localhost:5173/app/brands/92b16031-7046-4bb9-af8d-4950b47ee2eb/edit#conteudo |
| **Repro Video** | N/A |

**Description**

Clicar em “Sugerir da pesquisa” com o contexto já aprovado falha e mostra o texto interno **“Claim supported exige evidenceNote.”** em vermelho. Nenhuma persona é criada. Esperado: personas geradas, ou uma mensagem humana (“Não deu para montar personas agora. Tente de novo.”) sem jargão de schema.

**Repro Steps**

1. Criar marca, concluir e aprovar a pesquisa.
2. No Estúdio de conteúdo, clicar “Sugerir da pesquisa”.
3. **Observe:** alerta técnico; lista continua vazia.

![Erro de schema na UI](screenshots/issue-007-persona-schema-error.png)

---

### ISSUE-008: Toast “Revisar agora” abandona o wizard de campanha sem salvar

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional / ux |
| **URL** | http://localhost:5173/app/campaigns/new → research |
| **Repro Video** | N/A |

**Description**

O wizard de campanha promete “Suas escolhas ficam salvas enquanto você avança e revisa.” Preenchi nome, objetivo, tema e oferta na etapa Norte, sem clicar Continuar. O toast da pesquisa pronta com “Revisar agora” navega para o relatório e descarta o rascunho: `/app/campaigns` volta ao empty state. Esperado: persistir rascunho no Continuar *e* ao sair, ou confirmar antes de abandonar o formulário.

**Repro Steps**

1. Com pesquisa ainda rodando, abrir Nova campanha e preencher a etapa Norte.
2. Quando o toast aparecer, clicar “Revisar agora”.
3. Voltar a Campanhas.
4. **Observe:** lista vazia; “Inverno sem pressa” não existe.

![Campanhas vazias após abandonar o wizard](screenshots/issue-008-campaign-draft-lost.png)

---
