#!/bin/sh
# Pings the Supabase database so a free-plan project doesn't pause.
#
#   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=... scripts/keep-alive.sh
#
# Runs every 2 days via .github/workflows/keep-alive.yml; works from any cron too.
set -eu

: "${SUPABASE_URL:?SUPABASE_URL is not set}"
: "${SUPABASE_ANON_KEY:?SUPABASE_ANON_KEY is not set}"

url="${SUPABASE_URL%/}/rest/v1/rpc/keep_alive"

# Retry a few times: a cold or briefly unavailable project shouldn't fail the run.
attempt=1
while :; do
  if response=$(curl --silent --show-error --fail --max-time 30 \
      -X POST "$url" \
      -H "apikey: $SUPABASE_ANON_KEY" \
      -H "Content-Type: application/json" \
      -d '{}'); then
    echo "keep-alive ok: database time $response"
    exit 0
  fi
  if [ "$attempt" -ge 3 ]; then
    echo "keep-alive failed after $attempt attempts" >&2
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 20
done
