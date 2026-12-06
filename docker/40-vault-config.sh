#!/bin/sh
# Renders runtime config from environment variables at container start:
#   /tmp/vault/env.js              -> window.__APP_CONFIG__ for the SPA
#   /etc/nginx/conf.d/default.conf -> nginx server block (CSP depends on env)
set -eu

for var in FIREBASE_API_KEY FIREBASE_AUTH_DOMAIN FIREBASE_PROJECT_ID ALLOWED_EMAIL; do
  eval "value=\${$var:-}"
  if [ -z "$value" ] && [ "${USE_EMULATORS:-false}" != "true" ]; then
    echo "vault: WARNING: $var is not set" >&2
  fi
done

export FIREBASE_API_KEY="${FIREBASE_API_KEY:-}"
export FIREBASE_AUTH_DOMAIN="${FIREBASE_AUTH_DOMAIN:-}"
export FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-}"
export FIREBASE_APP_ID="${FIREBASE_APP_ID:-}"
export ALLOWED_EMAIL="${ALLOWED_EMAIL:-}"
export USE_EMULATORS="${USE_EMULATORS:-false}"
export EMULATOR_HOST="${EMULATOR_HOST:-localhost}"

# Firebase Auth + Firestore endpoints the browser may talk to.
CSP_CONNECT_SRC="'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com"
if [ "$USE_EMULATORS" = "true" ]; then
  CSP_CONNECT_SRC="$CSP_CONNECT_SRC http://$EMULATOR_HOST:9099 http://$EMULATOR_HOST:8180"
  echo "vault: emulator mode ($EMULATOR_HOST)" >&2
fi
export CSP_CONNECT_SRC

mkdir -p /tmp/vault
envsubst '${FIREBASE_API_KEY} ${FIREBASE_AUTH_DOMAIN} ${FIREBASE_PROJECT_ID} ${FIREBASE_APP_ID} ${ALLOWED_EMAIL} ${USE_EMULATORS} ${EMULATOR_HOST}' \
  < /etc/vault/env.template.js > /tmp/vault/env.js
envsubst '${CSP_CONNECT_SRC}' \
  < /etc/vault/nginx.conf.template > /etc/nginx/conf.d/default.conf
cp /etc/vault/security-headers.conf /etc/nginx/conf.d/security-headers.inc

echo "vault: config rendered" >&2
