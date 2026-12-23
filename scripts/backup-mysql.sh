#!/usr/bin/env bash
# Script sao lưu cơ sở dữ liệu MySQL hàng ngày (dành cho Ubuntu Server LTS)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
DB_NAME="${MYSQL_DATABASE:-elibrary}"
DB_PASSWORD="${MYSQL_ROOT_PASSWORD:-root}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="$BACKUP_DIR/elibrary_${TIMESTAMP}.sql.gz"

echo "Đang sao lưu database '$DB_NAME' -> $OUT_FILE ..."
docker compose exec -T mysql mysqldump \
  -u root \
  -p"$DB_PASSWORD" \
  --single-transaction \
  --routines \
  --triggers \
  "$DB_NAME" | gzip > "$OUT_FILE"

echo "Đang dọn bản sao lưu cũ hơn $RETENTION_DAYS ngày..."
find "$BACKUP_DIR" -type f -name "elibrary_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete

echo "Sao lưu hoàn tất: $OUT_FILE"
