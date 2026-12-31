# Hướng dẫn triển khai lên VPS (Ubuntu 24.04 LTS) — Tên miền `clibrary.io.vn`

- **IP VPS:** `180.93.115.132`
- **Tên miền:** `https://clibrary.io.vn`

---

## Bước 1: Trỏ DNS tên miền về VPS
Tại trang quản lý DNS của `clibrary.io.vn`, tạo 2 bản ghi **A**:
- Host `@` → `180.93.115.132`
- Host `www` → `180.93.115.132`

*(Nếu dùng Cloudflare, tạm để chế độ **DNS only / đám mây xám** để Caddy tự xin chứng chỉ SSL Let's Encrypt thành công).*

---

## Bước 2: Đăng nhập SSH vào VPS
Mở Ubuntu WSL (hoặc PowerShell) trên máy tính và chạy:

```bash
ssh root@180.93.115.132
```

---

## Bước 3: Tạo 2 GB Swap (khuyến nghị cho VPS 2 GB RAM)
Chạy trên VPS:

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

---

## Bước 4: Cài Docker & bật Firewall (UFW)
Chạy trên VPS:

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
ufw status
```

---

## Bước 5: Đưa mã nguồn lên VPS
**Cách A (qua Git — khuyến nghị):**
```bash
mkdir -p /opt/clibrary
cd /opt/clibrary
git clone <URL_REPO_CUA_BAN> .
```

**Cách B (copy trực tiếp từ Ubuntu WSL trên máy bạn):**
Mở một tab Ubuntu WSL mới trên laptop (không phải SSH VPS) và chạy:
```bash
rsync -avz --exclude node_modules --exclude target --exclude .git --exclude dist "/mnt/d/LB/C library/" root@180.93.115.132:/opt/clibrary/
```

---

## Bước 6: Tạo file cấu hình `.env` trên VPS
Trên VPS, chạy:

```bash
cd /opt/clibrary
cp .env.example .env
nano .env
```

Cập nhật các giá trị quan trọng trong `.env`:
```env
FRONTEND_URL=https://clibrary.io.vn
MYSQL_DATABASE=elibrary
MYSQL_ROOT_PASSWORD=<mat_khau_mysql_manh>
JWT_SECRET=<chuoi_ngau_nhien_toi_thieu_32_ky_tu>
```
*(Gợi ý tạo `JWT_SECRET` nhanh trên VPS bằng lệnh `openssl rand -hex 32`).*

---

## Bước 7: Khởi chạy hệ thống Production (kèm HTTPS tự động)
Trên VPS:

```bash
cd /opt/clibrary
docker compose -f docker-compose.prod.yml up -d --build
```

Theo dõi tiến trình và kiểm tra trạng thái:
```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f caddy
```

Sau khi Caddy cấp xong SSL (khoảng 15–30 giây), mở trình duyệt kiểm tra:
- Web: `https://clibrary.io.vn`
- Healthcheck API: `https://clibrary.io.vn/api/v1/system/health`
- Đăng nhập lần đầu: `admin` / `Clib@123` → **Đổi mật khẩu ngay nếu cần!**

---

## Bước 8: Cài sao lưu tự động hàng ngày (DB + Uploads)
Trên VPS:

```bash
chmod +x /opt/clibrary/scripts/backup-mysql.sh
crontab -e
```

Thêm dòng sau để sao lưu lúc `02:00` sáng mỗi ngày:
```cron
0 2 * * * cd /opt/clibrary && set -a && . ./.env && set +a && ./scripts/backup-mysql.sh >> /var/log/library-backup.log 2>&1
```
