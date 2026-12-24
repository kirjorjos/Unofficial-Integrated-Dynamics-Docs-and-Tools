#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

if [ -z "${MT_ENGINE:-}" ]; then
  echo "i18n:mt: set MT_ENGINE=<engine>, see scripts/i18n/engines" >&2
  exit 1
fi

LOG="${MT_LOG:-.notes/issue-189/mt-run.log}"
mkdir -p "$(dirname "$LOG")"

ARGS=(--engine="$MT_ENGINE" --batch="${BATCH:-40}" --write)
if [ -n "${LOCALE:-}" ]; then
  ARGS+=(--locale="$LOCALE")
else
  ARGS+=(--all)
fi
if [ -n "${LIMIT:-}" ] && [ "${LIMIT}" != "0" ]; then
  ARGS+=(--limit="$LIMIT")
fi

{
  echo "=== $(date -Is) engine=${MT_ENGINE} batch=${BATCH:-40} limit=${LIMIT:-0} locale=${LOCALE:-all}"
  node scripts/i18n-translate.mjs "${ARGS[@]}"
} 2>&1 | tee -a "$LOG"
