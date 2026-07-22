# Forma API

API Hono/Node para autenticação, marcas, biblioteca de ativos, campanhas e geração de criativos multiformato.

## Configuração

Variáveis principais: `TURSO_URL`, `TURSO_TOKEN`, `AUTH_SECRET`, `OPENAI_API_KEY`,
`OPENAI_CAMPAIGN_MODEL`, `OPENAI_BRAND_RESEARCH_MODEL`,
`OPENAI_BRAND_RESEARCH_MAX_TOOL_CALLS`, `WEB_ORIGINS`, `GENERATION_RATE_LIMIT_MAX` e
`GENERATION_RATE_LIMIT_WINDOW_MS`. Em produção, `TURSO_URL`, um
`AUTH_SECRET` com pelo menos 32 bytes e origens explícitas são obrigatórios.

O servidor aplica migrations idempotentes antes de começar a aceitar requisições.
Sem `OPENAI_API_KEY`, o planejamento de campanhas usa um plano preview completo;
a geração de imagens/criativos retorna `503`.

## Pesquisa de marca

A marca pode registrar o site e até 12 perfis públicos. `POST
/api/brands/:id/research` inicia uma Responses API em background com
`web_search`; `GET /api/brands/:id/research` consulta o estado e consolida o
resultado quando o provedor terminar. O estado e o relatório ficam no Turso,
sem manter a requisição HTTP aberta durante toda a pesquisa.

O serviço exige saída estruturada, separa fatos de inferências e reconcilia as
URLs retornadas pelo modelo com a lista real de páginas consultadas. URLs não
presentes no resultado da busca são descartadas e fatos sem fonte viram
inferências. O relatório pronto passa a complementar — sem substituir — as
orientações explícitas usadas pelos agentes de campanha, criativos e Studio.

## Sessão e CSRF

A sessão usa JWT HS256 em cookie `HttpOnly`, `SameSite=Lax` e `Secure` em produção.
O `sid` também é verificado na tabela `sessions`, permitindo revogação imediata no
logout. Toda mutação autenticada deve enviar `X-Forma-CSRF: 1`.

## Armazenamento de ativos

PNG, JPEG, WebP e SVG sanitizado são aceitos até 8 MiB. Neste corte os binários
ficam em BLOB no Turso, isolados por `AssetStore`. Antes de escalar volume ou
concorrência, substitua `TursoBlobAssetStore` por object storage (R2/S3) e mantenha
no Turso apenas metadados e chaves. Os contratos HTTP e a camada de domínio não
dependem do local físico do binário.

## Criativos, placements e logo

Cada publicação sugere placements de acordo com o canal. Instagram gera feed
`4:5`, story e reels `9:16`; LinkedIn gera feed `1:1` e `16:9`; TikTok usa
`9:16`; Facebook usa feed `1:1` e story `9:16`; Pinterest usa `2:3`; YouTube
usa vídeo `16:9` e shorts `9:16`. Canais desconhecidos usam um feed `1:1`.

Quando a marca possui um ativo `logo` ou `logo-variation`, o prompt pede uma
área segura e proíbe o modelo de redesenhar a marca. A logo oficial é então
renderizada pelo Sharp e aplicada pelo servidor sobre uma plate de contraste
calculado automaticamente. Envie `includeLogo: false` para desativar essa etapa.
O raster final é recortado no aspect ratio exato antes de ser salvo.

As variantes ficam em `campaign_post_creatives` e são expostas em
`post.creativeVariants`. `creativeAssetId` e `creativeUrl` continuam apontando
para a variante primária para manter compatibilidade com clientes anteriores.

O endpoint unitário gera todos os placements padrão do canal quando o corpo não
restringe `placement` ou `aspectRatio`. O endpoint em lote processa todas as
publicações sequencialmente, pula variantes existentes por padrão e limita cada
requisição a 24 chamadas ao gerador. Falhas são devolvidas por placement, sem
descartar resultados já concluídos.

O Studio pode optar pela mesma composição exata chamando
`POST /api/image-generation?brandId=<id>&includeLogo=1`. A marca é validada
contra a sessão, `compiledPrompt` é descartado, o prompt reserva a área segura e
a resposta raster recebe a logo oficial. Sem esses parâmetros — ou quando a
marca não possui logo — o endpoint mantém o comportamento anterior.

Recursos de campanha persistem `role` e `notes` próprios em `campaign_assets`.
Essas instruções por campanha têm precedência sobre as notas globais do ativo ao
montar os inputs do gerador. `assetIds` continua aceito e infere o papel pelo
tipo do ativo.

Gerações concorrentes para o mesmo post recebem `409` enquanto a primeira está
em andamento. Além disso, as rotas de plano, imagem e criativos compartilham um
rate limit em memória por usuário, configurável pelas variáveis acima (padrão:
30 requisições por minuto). Para múltiplas instâncias, substitua esse controle
por um limiter distribuído.

## Endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET|POST /api/brands`, `GET|PATCH /api/brands/:id`
- `GET|POST /api/brands/:id/research`
- `POST /api/brands/:id/meta/oauth/start`, `POST /api/brands/:id/meta/oauth/complete`
- `GET|DELETE /api/brands/:id/meta/connection`
- `GET|POST /api/brands/:id/assets`, `GET /api/assets/:id/content`, `DELETE /api/assets/:id`
- `GET|POST /api/campaigns`, `GET /api/campaigns/:id`
- `POST /api/campaigns/:id/assets`, `POST /api/campaigns/:id/generate`
- `POST /api/campaigns/:id/posts/:postId/creative`
- `POST /api/campaigns/:id/creatives` (lote; máximo de 24 gerações)
- `POST /api/image-generation` (compatibilidade com o editor atual; aceita
  `?brandId=<id>&includeLogo=1` para pós-composição da logo)

Todos os recursos são filtrados pelo usuário autenticado; IDs de outro usuário
respondem como não encontrados.
