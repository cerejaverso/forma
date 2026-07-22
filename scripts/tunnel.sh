#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

TUNNEL_NAME="${TUNNEL_NAME:-forma}"
TUNNEL_HOSTNAME="${TUNNEL_HOSTNAME:-forma.cerejaverso.com}"
WEB_PORT="${WEB_PORT:-4173}"
API_PORT="${API_PORT:-8787}"

API_PID=""
WEB_PID=""
CONFIG_FILE=""

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Erro: '$1' não encontrado no PATH." >&2
    exit 1
  }
}

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM
  if [[ -n "$CONFIG_FILE" && -f "$CONFIG_FILE" ]]; then
    rm -f "$CONFIG_FILE"
  fi
  if [[ -n "$WEB_PID" ]] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill "$WEB_PID" 2>/dev/null || true
    wait "$WEB_PID" 2>/dev/null || true
  fi
  if [[ -n "$API_PID" ]] && kill -0 "$API_PID" 2>/dev/null; then
    kill "$API_PID" 2>/dev/null || true
    wait "$API_PID" 2>/dev/null || true
  fi
  exit "$exit_code"
}

wait_for_http() {
  local url="$1"
  local label="$2"
  local attempts="${3:-60}"

  for ((i = 1; i <= attempts; i++)); do
    if curl -fsS --max-time 1 "$url" >/dev/null 2>&1; then
      echo "✓ $label pronto em $url"
      return 0
    fi
    sleep 0.5
  done

  echo "Erro: timeout esperando $label em $url" >&2
  return 1
}

tunnel_exists() {
  cloudflared tunnel list 2>/dev/null | awk 'NR > 1 { print $2 }' | grep -Fxq "$TUNNEL_NAME"
}

tunnel_id() {
  cloudflared tunnel list 2>/dev/null | awk -v name="$TUNNEL_NAME" 'NR > 1 && $2 == name { print $1; exit }'
}

ensure_tunnel() {
  if tunnel_exists; then
    echo "✓ Tunnel '$TUNNEL_NAME' já existe"
    return 0
  fi

  echo "→ Criando tunnel '$TUNNEL_NAME'..."
  cloudflared tunnel create "$TUNNEL_NAME"
}

ensure_dns() {
  local id="$1"
  echo "→ Garantindo CNAME $TUNNEL_HOSTNAME → $TUNNEL_NAME ($id)..."
  # Sem --config, o cloudflared usa ~/.cloudflared/config.yml (tunnel "store")
  # e grava o CNAME no tunnel errado.
  cloudflared tunnel --config "$CONFIG_FILE" route dns --overwrite-dns "$id" "$TUNNEL_HOSTNAME"
}

write_config() {
  local id="$1"
  local cred_file="${HOME}/.cloudflared/${id}.json"

  if [[ ! -f "$cred_file" ]]; then
    echo "Erro: credenciais do tunnel não encontradas em $cred_file" >&2
    exit 1
  fi

  CONFIG_FILE="$(mktemp "${TMPDIR:-/tmp}/forma-cloudflared.XXXXXX.yml")"
  cat > "$CONFIG_FILE" <<EOF
tunnel: ${id}
credentials-file: ${cred_file}

ingress:
  - hostname: ${TUNNEL_HOSTNAME}
    service: http://127.0.0.1:${WEB_PORT}
  - service: http_status:404
EOF
}

need cloudflared
need npm
need curl

trap cleanup EXIT INT TERM

ensure_tunnel

TUNNEL_ID="$(tunnel_id)"
if [[ -z "$TUNNEL_ID" ]]; then
  echo "Erro: não foi possível resolver o ID do tunnel '$TUNNEL_NAME'." >&2
  exit 1
fi
write_config "$TUNNEL_ID"
ensure_dns "$TUNNEL_ID"

echo "→ Build (contracts + api + web)..."
npm run build

echo "→ Subindo API em http://127.0.0.1:${API_PORT}..."
PORT="$API_PORT" HOST=127.0.0.1 npm run start --workspace @forma/api &
API_PID=$!

echo "→ Subindo preview do web em http://127.0.0.1:${WEB_PORT}..."
npm run preview --workspace @forma/web -- --host 127.0.0.1 --port "$WEB_PORT" --strictPort &
WEB_PID=$!

wait_for_http "http://127.0.0.1:${API_PORT}/health" "API"
wait_for_http "http://127.0.0.1:${WEB_PORT}/" "Web preview"

echo
echo "Tunnel ativo: https://${TUNNEL_HOSTNAME}"
echo "Local:        http://127.0.0.1:${WEB_PORT}  (API via /api → :${API_PORT})"
echo "Ctrl+C para encerrar."
echo

cloudflared tunnel --config "$CONFIG_FILE" run
