#!/usr/bin/env bash
set -euo pipefail

# Automated compressed MongoDB backup with checksum and retention pruning.
# Usage:
#   MONGODB_URI="mongodb://..." ./scripts/backup-mongodb.sh
#   ./scripts/backup-mongodb.sh --dry-run

BACKUP_DIR="${BACKUP_DIR:-./backups/mongodb}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARCHIVE_PATH="${BACKUP_DIR}/creatoros-${TIMESTAMP}.archive.gz"
CHECKSUM_PATH="${ARCHIVE_PATH}.sha256"
DRY_RUN="false"

if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN="true"
fi

if [[ "$DRY_RUN" == "true" ]]; then
  echo "[backup] dry-run mode"
  echo "[backup] would write: ${ARCHIVE_PATH}"
  echo "[backup] retention: ${RETENTION_DAYS} days"
  exit 0
fi

if [[ -z "${MONGODB_URI:-}" ]]; then
  echo "[backup] ERROR: MONGODB_URI must be set" >&2
  exit 1
fi

if ! command -v mongodump >/dev/null 2>&1; then
  echo "[backup] ERROR: mongodump is not installed" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
echo "[backup] starting dump to ${ARCHIVE_PATH}"
mongodump --uri="${MONGODB_URI}" --gzip --archive="${ARCHIVE_PATH}"

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${ARCHIVE_PATH}" > "${CHECKSUM_PATH}"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "${ARCHIVE_PATH}" > "${CHECKSUM_PATH}"
fi

echo "[backup] pruning backups older than ${RETENTION_DAYS} days in ${BACKUP_DIR}"
find "${BACKUP_DIR}" -type f \( -name "creatoros-*.archive.gz" -o -name "creatoros-*.archive.gz.sha256" \) -mtime +"${RETENTION_DAYS}" -delete

echo "[backup] completed: ${ARCHIVE_PATH}"
