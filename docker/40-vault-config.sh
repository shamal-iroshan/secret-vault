#!/bin/sh
# Renders runtime config from environment variables at container start:
#   /tmp/vault/env.js              -> window.__APP_CONFIG__ for the SPA
#   /etc/nginx/conf.d/default.conf -> nginx server block (CSP depends on env)
set -eu

for var in SUPABASE_URL SUPABASE_ANON_KEY ALLOWED_EMAIL; do
  eval "value=\${$var:-}"
  if [ -z "$value" ]; then
    echo "vault: WARNING: $var is not set" >&2
  fi
done

# Strip any trailing slash so the CSP origin matches exactly.
SUPABASE_URL="${SUPABASE_URL:-}"
SUPABASE_URL="${SUPABASE_URL%/}"
export SUPABASE_URL
export SUPABASE_ANON_KEY="${SUPABASE_ANON_KEY:-}"
export ALLOWED_EMAIL="${ALLOWED_EMAIL:-}"

# Supabase REST/Auth (https) + Realtime (wss) endpoints the browser may talk to.
CSP_CONNECT_SRC="'self'"
if [ -n "$SUPABASE_URL" ]; then
  case "$SUPABASE_URL" in
    https://*) SUPABASE_WS="wss://${SUPABASE_URL#https://}" ;;
    http://*)  SUPABASE_WS="ws://${SUPABASE_URL#http://}" ;;
    *) echo "vault: ERROR: SUPABASE_URL must start with http:// or https://" >&2; exit 1 ;;
  esac
  CSP_CONNECT_SRC="$CSP_CONNECT_SRC $SUPABASE_URL $SUPABASE_WS"
fi
export CSP_CONNECT_SRC

mkdir -p /tmp/vault
envsubst '${SUPABASE_URL} ${SUPABASE_ANON_KEY} ${ALLOWED_EMAIL}' \
  < /etc/vault/env.template.js > /tmp/vault/env.js
envsubst '${CSP_CONNECT_SRC}' \
  < /etc/vault/nginx.conf.template > /etc/nginx/conf.d/default.conf
cp /etc/vault/security-headers.conf /etc/nginx/conf.d/security-headers.inc

echo "vault: config rendered" >&2
