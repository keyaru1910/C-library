#!/usr/bin/env bash
# Script khôi phục cơ sở dữ liệu MySQL từ bản sao lưu .sql.gz
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Cách dùng: $0 <duong-dan-file-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
DB_NAME="${MYSQL_DATABASE:-elibrary}"
DB_PASSWORD="${MYSQL_ROOT_PASSWORD:-root}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Không tìm thấy file: $BACKUP_FILE"
  exit 1
fi

echo "CẢNH BÁO: Thao tác này sẽ ghi đè dữ liệu hiện tại của database '$DB_NAME'."
read -r -p "Nhập 'YES' để xác nhận khôi phục: " CONFIRM
if [ "$CONFIRM" != "YES" ]; then
  echo "Đã hủy khôi phục."
  exit 0
fi

echo "Đang khôi phục từ $BACKUP_FILE ..."
gunzip -c "$BACKUP_FILE" | docker compose exec -T mysql mysql -u root -p"$DB_PASSWORD" "$DB_NAME"
echo "Khôi phục hoàn tất!"
