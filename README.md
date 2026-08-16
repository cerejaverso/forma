# Forma — Campaign Studio

Workspace de marketing com contexto de marca, biblioteca visual, planejamento de campanhas e um canvas de geração de imagens com IA. A interface em `apps/web` usa Vite, React, TypeScript e React Flow. A API em `apps/api` usa Hono, Turso/libSQL, JWT em cookie, bcrypt e a SDK oficial da OpenAI.

## Executar

```bash
npm install
cp apps/api/.env.example apps/api/.env
# Configure TURSO_URL, TURSO_TOKEN, AUTH_SECRET e OPENAI_API_KEY
npm run dev
```

O comando inicia a API em `http://127.0.0.1:8787` e o Vite em `http://localhost:5173`. O proxy do Vite encaminha `/api/*` para o Hono.
Em desenvolvimento, a API usa `:memory:` quando `TURSO_URL` não estiver configurada e gera um plano preview completo quando `OPENAI_API_KEY` estiver ausente. Em produção, Turso, um `AUTH_SECRET` de pelo menos 32 bytes e `WEB_ORIGINS` explícitas são obrigatórios.

Validações disponíveis:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Docker

Deploy portátil (EC2 + Cloudflare em `https://forma.cerejaverso.com`, ou outro cloud) com imagens `api` + `web`:

```bash
cp .env.docker.example .env
# TURSO_URL, TURSO_TOKEN, AUTH_SECRET, OPENAI_API_KEY
# WEB_ORIGINS=https://forma.cerejaverso.com (já no example)
docker compose up -d --build
```

CI publica em GHCR (`forma-api` / `forma-web`, amd64+arm64). Detalhes em [`docs/deploy/docker.md`](docs/deploy/docker.md).

## Identity + Meta Connect

Docs de produto em `docs/product/`:

- `docs/product/WAVES.md` — Waves 1–4
- `docs/product/META-CONNECT.md` — Tech Provider + Ads Library (BR-first)
- `docs/product/DOMAIN.md` — mapa de pastas de domínio
- `docs/product/agents/` — briefs históricos A–F + reconcile

Código: `apps/api/src/{brand-profile,content-studio,meta,domain}` · UI stubs: `apps/web/src/marketing/identity` · contratos: `packages/contracts/src/{brand-profile,content-studio,meta-connect}.ts`

Para executar os processos separadamente, use `npm run dev:api` e `npm run dev:web`.

## Fluxos implementados

- Cadastro, login, sessão revogável e logout.
- Contexto de marca em wizard com site, perfis públicos, posicionamento, público, oferta, voz, guardrails, paleta e múltiplas logos.
- Pesquisa pública de marca em background, com relatório revisável, distinção entre fatos e inferências e links para as fontes realmente consultadas.
- Biblioteca por marca para produtos, referências, logos, resultados do Studio e criativos de campanha.
- Briefing de campanha em wizard com objetivo, tema, oferta, canais, período, frequência e áreas dedicadas para produtos e referências.
- Plano persistido com estratégia, pilares, KPIs, agenda, copy, hooks, CTAs, hashtags, alt text, UTM e briefing visual por publicação.
- Desdobramento automático por placement social, incluindo feed, story, reels, shorts e formatos horizontal, quadrado e pin.
- Geração de todos os criativos em uma ação, executada em lotes seguros e retomando somente formatos pendentes.
- Logo oficial aplicada no servidor com Sharp depois da geração, sem depender de o modelo redesenhar a marca.
- Campanha enviada ao Image Studio como nodes de prompt, com produtos/referências conectados e instruções próprias.
- Biblioteca, lightbox, download e edição no Studio a partir de qualquer criativo; o editor também salva resultados de volta na marca/campanha.
- Agenda experimental quando não há analytics conectado; não existe publicação automática neste corte.

## Image Studio

- Scroll/trackpad: pan 2D.
- `Cmd + scroll` no macOS ou `Ctrl + scroll` nos demais sistemas: zoom ancorado no cursor.
- Duplo clique no canvas: cria um prompt e posiciona o foco no texto.
- Drag-and-drop, seletor de arquivos ou colar: cria nós de imagem.
- Arrastar o handle de uma imagem para um prompt: conecta a referência.
- Soltar o handle no canvas vazio: abre o registry de próximas ações.
- `Cmd/Ctrl/Shift + clique` ou marquee: multiseleção.
- Ação contextual: cria um único prompt com todas as imagens selecionadas.
- Cada entrada do prompt possui `key`, função e instrução própria.
- Funções iniciais: aparecer, referência, transferir estilo e usar como fundo.
- Geração real com `gpt-image-2`, estado de loading, erros úteis e branch de resultado.
- Exportação do grafo em JSON.

Atalhos: `V` seleciona, `H` ativa a mão, `I` abre imagens, `P` cria prompt e `Esc` limpa a seleção.

## Endpoint de geração

O frontend usa `/api/image-generation` por padrão. A chave `OPENAI_API_KEY` existe somente em `apps/api/.env` e nunca é exposta pelo Vite.

Para trabalhar sem consumir a API, ative o adapter local:

```bash
cp apps/web/.env.example apps/web/.env.local
# Em apps/web/.env.local:
VITE_IMAGE_API_ENDPOINT=preview
```

O contrato HTTP e sua validação Zod vivem em `packages/contracts`. O servidor ignora `compiledPrompt` enviado pelo browser e recompõe o prompt a partir de `prompt`, `key`, `role` e `instruction`.

O cliente envia:

```ts
{
  version: 1,
  model: 'gpt-image-2',
  prompt: string,
  compiledPrompt: string,
  size: '1536x1152',
  quality: 'medium',
  output: { format: 'png' },
  inputs: Array<{
    key: string,
    role: 'include' | 'reference' | 'style' | 'background',
    instruction: string,
    image: string // data URL PNG, JPEG ou WebP
  }>
}
```

Resposta esperada:

```ts
{
  requestId: string,
  providerRequestId?: string,
  model: 'gpt-image-2',
  operation: 'generate' | 'edit',
  imageBase64: string,
  width: number,
  height: number,
  format: 'PNG' | 'JPEG' | 'WEBP'
}
```

Sem imagens, o endpoint usa `images.generate`. Com uma ou mais referências, usa `images.edit` com os arquivos na mesma ordem do prompt compilado. São aceitas até 16 imagens. URLs e SVG nunca chegam ao servidor: o browser rasteriza referências locais para um formato suportado antes do envio, evitando que a API faça downloads arbitrários.

Além do schema, a API valida magic bytes, tamanho por imagem, tamanho total, dimensões de saída, chaves duplicadas e erros do provedor. As respostas incluem `X-Request-ID` e `Cache-Control: no-store`. A rota exige a mesma sessão do workspace e toda mutação autenticada envia `X-Forma-CSRF: 1`. As rotas de geração têm rate limit em memória por usuário; ao operar múltiplas réplicas, mova esse estado para um limiter distribuído.

Health check:

```bash
curl http://127.0.0.1:8787/health
```

Documentação oficial: [GPT Image 2](https://developers.openai.com/api/docs/models/gpt-image-2) e [guia de geração de imagens](https://developers.openai.com/api/docs/guides/image-generation).

## Estrutura principal

- `apps/web/src/App.tsx`: canvas, gestos, seleção, upload e composição do fluxo.
- `apps/web/src/MarketingRoot.tsx`: autenticação e roteamento do workspace.
- `apps/web/src/marketing/`: marcas, biblioteca, campanhas, calendário e componentes de produto.
- `apps/web/src/marketing.css`: sistema visual editorial, responsividade e motion.
- `apps/web/src/components/`: nós de imagem e prompt.
- `apps/web/src/studio/types.ts`: contrato extensível de nós, edges e funções de referência.
- `apps/web/src/studio/generation.ts`: payload estruturado e adapters preview/HTTP.
- `apps/web/src/studio/demo.ts`: fluxo inicial demonstrativo.
- `apps/web/src/styles.css`: tema dark, glass panels e responsividade.
- `apps/web/public/samples/`: assets originais usados no fluxo de demonstração.
- `apps/api/src/app.ts`: rotas Hono, CORS, limites, validação e envelope de erros.
- `apps/api/src/auth.ts`: JWT HS256, bcrypt e sessões revogáveis.
- `apps/api/src/database.ts`: cliente libSQL e migrations Turso.
- `apps/api/src/campaign-service.ts`: plano estruturado via OpenAI ou fallback preview.
- `apps/api/src/brand-research-service.ts`: pesquisa pública em background via Responses API, saída estruturada e reconciliação de fontes.
- `apps/api/src/asset-store.ts`: biblioteca BLOB do MVP isolada por interface.
- `apps/api/src/image-service.ts`: integração `images.generate` / `images.edit` com a SDK OpenAI.
- `apps/api/test/`: testes HTTP e testes do adapter OpenAI com client mockado.
- `packages/contracts/src/index.ts`: schemas, tipos compartilhados e compilador puro de prompt.
