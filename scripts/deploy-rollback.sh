#!/usr/bin/env bash
set -euo pipefail

# Health-gated deploy helper with automatic rollback to the previous image tag.
# Usage:
#   ./scripts/deploy-rollback.sh <new-image-tag> [previous-image-tag]
#   ./scripts/deploy-rollback.sh --dry-run <new-image-tag>

DRY_RUN="false"
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN="true"
  shift
fi

NEW_TAG="${1:-}"
PREV_TAG="${2:-${PREVIOUS_IMAGE_TAG:-}}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/health}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-12}"
HEALTH_INTERVAL_SECONDS="${HEALTH_INTERVAL_SECONDS:-5}"
SERVICE_NAME="${SERVICE_NAME:-web}"

if [[ -z "${NEW_TAG}" ]]; then
  echo "[deploy] ERROR: usage: deploy-rollback.sh [--dry-run] <new-image-tag> [previous-image-tag]" >&2
  exit 1
fi

check_health() {
  local i
  for ((i = 1; i <= HEALTH_ATTEMPTS; i++)); do
    if curl -fsS --max-time 5 "${HEALTH_URL}" >/dev/null 2>&1; then
      echo "[deploy] health check passed on attempt ${i}/${HEALTH_ATTEMPTS}"
      return 0
    fi
    sleep "${HEALTH_INTERVAL_SECONDS}"
  done
  return 1
}

if [[ "${DRY_RUN}" == "true" ]]; then
  echo "[deploy] dry-run: would deploy ${SERVICE_NAME} with tag=${NEW_TAG}, probe=${HEALTH_URL}, rollback=${PREV_TAG:-<none>}"
  exit 0
fi

echo "[deploy] deploying ${SERVICE_NAME} tag=${NEW_TAG}"
IMAGE_TAG="${NEW_TAG}" docker compose up -d --no-deps "${SERVICE_NAME}"

if check_health; then
  echo "[deploy] SUCCESS: ${SERVICE_NAME} is healthy on tag=${NEW_TAG}"
  exit 0
fi

echo "[deploy] FAILURE: health check failed for tag=${NEW_TAG}" >&2
if [[ -n "${PREV_TAG}" ]]; then
  echo "[deploy] rolling back ${SERVICE_NAME} to previous tag=${PREV_TAG}" >&2
  IMAGE_TAG="${PREV_TAG}" docker compose up -d --no-deps "${SERVICE_NAME}"
  if check_health; then
    echo "[deploy] ROLLBACK OK: restored ${SERVICE_NAME} tag=${PREV_TAG}" >&2
    exit 2
  fi
  echo "[deploy] CRITICAL: rollback health check also failed for tag=${PREV_TAG}" >&2
  exit 3
fi

echo "[deploy] no previous tag provided; manual intervention required" >&2
exit 1
