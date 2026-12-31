#!/usr/bin/env bash
# Script sao lưu cơ sở dữ liệu MySQL và thư mục uploads hàng ngày (Ubuntu Server)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
DB_NAME="${MYSQL_DATABASE:-elibrary}"
DB_PASSWORD="${MYSQL_ROOT_PASSWORD:-root}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_DB_FILE="$BACKUP_DIR/elibrary_${TIMESTAMP}.sql.gz"
OUT_UPLOADS_FILE="$BACKUP_DIR/uploads_${TIMESTAMP}.tar.gz"

echo "Đang sao lưu database '$DB_NAME' -> $OUT_DB_FILE ..."
docker compose -f "$COMPOSE_FILE" exec -T mysql mysqldump \
  -u root \
  -p"$DB_PASSWORD" \
  --single-transaction \
  --routines \
  --triggers \
  "$DB_NAME" | gzip > "$OUT_DB_FILE"

echo "Đang sao lưu thư mục uploads -> $OUT_UPLOADS_FILE ..."
docker run --rm \
  --volumes-from elibrary-backend \
  -v "$(cd "$BACKUP_DIR" && pwd):/backup" \
  alpine \
  tar -czf "/backup/uploads_${TIMESTAMP}.tar.gz" -C /app uploads

echo "Đang dọn bản sao lưu cũ hơn $RETENTION_DAYS ngày..."
find "$BACKUP_DIR" -type f \( -name "elibrary_*.sql.gz" -o -name "uploads_*.tar.gz" \) -mtime +"$RETENTION_DAYS" -delete

echo "Sao lưu hoàn tất:"
echo " - DB: $OUT_DB_FILE"
echo " - Uploads: $OUT_UPLOADS_FILE"
