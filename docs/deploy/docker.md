# Deploy com Docker

Imagens multi-stage no `Dockerfile`:

- **`api`** — Node 22 + Hono (`apps/api/dist`)
- **`web`** — nginx servindo o Vite build + proxy `/api` (SSE de research incluso)

O `docker-compose.yml` sobe os dois. O build pesado fica no CI; na EC2 (ou outro cloud) só puxa e sobe.

Produção alvo: **Cloudflare → EC2**, domínio `https://forma.cerejaverso.com`.

## Local

```bash
cp .env.docker.example .env
# Preencha TURSO_URL, TURSO_TOKEN, AUTH_SECRET (>= 32 chars), OPENAI_API_KEY
# WEB_ORIGINS já vem como https://forma.cerejaverso.com — em local use http://localhost
# O compose exige o arquivo `.env` na raiz do repo.

docker compose build
docker compose up -d
```

App em `http://localhost` (porta `FORMA_HTTP_PORT`, default `80`). Health: `http://localhost/health`.

## CI → registry (GHCR)

Push em `main` (ou tag `v*`) dispara [`.github/workflows/docker.yml`](../../.github/workflows/docker.yml):

- `ghcr.io/<owner>/forma-api`
- `ghcr.io/<owner>/forma-web`

Plataformas: `linux/amd64` e `linux/arm64` (x86 e Graviton).

## EC2 + Cloudflare (`forma.cerejaverso.com`)

### Na EC2

1. Docker Engine + Compose.
2. `docker-compose.yml` + `.env` (não commitar secrets).
3. Imagens do registry:

```bash
export FORMA_API_IMAGE=ghcr.io/OWNER/forma-api:latest
export FORMA_WEB_IMAGE=ghcr.io/OWNER/forma-web:latest

docker login ghcr.io   # se o package for privado
docker compose pull
docker compose up -d
```

4. Security group: **80** (e 443 se um dia terminar TLS na origem). SSH só no seu IP.

`.env` de produção:

```bash
WEB_ORIGINS=https://forma.cerejaverso.com
META_REDIRECT_URI=https://forma.cerejaverso.com/app/meta/oauth/callback
# + TURSO_*, AUTH_SECRET, OPENAI_API_KEY, …
```

### No Cloudflare

1. DNS: `forma` → A (IP da EC2), **Proxy ligado** (nuvem laranja).
2. SSL/TLS: **Full** (ou Full strict se a origem tiver cert). Com só HTTP na EC2 porta 80, use **Flexible** *ou* coloque um cert origin e use Full — Flexible funciona, Full é mais limpo se a origem falar HTTPS.
3. Network: nada especial de WebSocket — research usa **SSE** (`/api/brands/:id/research/stream`).
4. Cookies de sessão usam `Secure` em `NODE_ENV=production`; o browser vê HTTPS via Cloudflare, então ok.

### Atenção: timeout do proxy

Cloudflare corta conexões HTTP proxied em ~**100s** (erro 524). Research/geração de imagem podem passar disso.

- Research ao vivo usa **SSE**. Se o proxy cortar, o server **continua** a pesquisa e a UI recupera via poll (`brandResearchMonitor`).
- POSTs longos sem stream ainda podem 524. Se isso aparecer: Cloudflare Tunnel / DNS-only (cinza) no subdomínio, ou jobs assíncronos no app.

## Trocar de cloud

Leve as imagens (ou Dockerfile + compose) e o `.env`. Só muda o IP no DNS da Cloudflare.

## Notas free tier (EC2)

- Prefira **pull** da imagem; evite `docker compose build` no micro.
- RAM: swap ~1–2 GB se apertar.
- nginx: `client_max_body_size 72m` (Cloudflare Free limita upload ~100 MB no proxy).
