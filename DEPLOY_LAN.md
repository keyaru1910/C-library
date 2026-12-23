# Hướng dẫn triển khai Hệ thống Thư viện Trường học (Mạng LAN nội bộ)

## 1. Yêu cầu máy chủ
- **Hệ điều hành:** Ubuntu Server 22.04/24.04 LTS (hoặc Windows Server có Docker Desktop).
- **Phần mềm:** Docker Engine + Docker Compose v2 (`docker compose`).
- **Mạng:** Đặt IP tĩnh nội bộ cho máy chủ (ví dụ `192.168.1.50`), mở cổng `80` (hoặc `443` nếu cấu hình HTTPS nội bộ) trên firewall (`ufw allow 80/tcp`). Không mở cổng `3306` ra ngoài LAN.
- **Nguồn điện:** Khuyến nghị gắn bộ lưu điện (UPS) cho máy chủ và switch mạng chính.

## 2. Cấu hình môi trường
Sao chép file mẫu và cập nhật mật khẩu, khóa bí mật:

```bash
cp .env.example .env
nano .env
```

Các biến quan trọng trong `.env`:
- `FRONTEND_URL`: Địa chỉ truy cập của các máy trạm trong LAN (ví dụ `http://192.168.1.50`).
- `MYSQL_ROOT_PASSWORD`: Mật khẩu mạnh cho MySQL.
- `JWT_SECRET`: Chuỗi ngẫu nhiên tối thiểu 32 ký tự.

## 3. Khởi chạy hệ thống

```bash
docker compose up -d --build
```

Kiểm tra trạng thái các container:

```bash
docker compose ps
```

- Giao diện web (Nginx + React): `http://<IP-may-chu>`
- Kiểm tra API health: `http://<IP-may-chu>/api/v1/system/health`
- Tài khoản quản trị mặc định lần đầu: `admin` / `admin123` (hãy đổi mật khẩu ngay sau khi đăng nhập).

## 4. Sao lưu tự động hàng ngày (Backup)
Cấp quyền thực thi cho script:

```bash
chmod +x scripts/backup-mysql.sh scripts/restore-mysql.sh
```

Thêm cron job chạy lúc `02:00` sáng mỗi ngày (`crontab -e`):

```cron
0 2 * * * cd /opt/school-library && set -a && . ./.env && set +a && ./scripts/backup-mysql.sh >> /var/log/library-backup.log 2>&1
```

> Khuyến nghị đồng bộ thư mục `backups/` sang ổ cứng rời hoặc NAS ngoài máy chủ để đảm bảo an toàn khi hỏng ổ đĩa.

## 5. Khôi phục dữ liệu (Restore)

```bash
set -a && . ./.env && set +a
./scripts/restore-mysql.sh ./backups/elibrary_YYYYMMDD_HHMMSS.sql.gz
```
