# C library — Hệ thống Quản lý Thư viện

![Backend](https://img.shields.io/badge/Backend-Java%2021%20%2B%20Spring%20Boot%203.5-007396?style=flat)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-61DAFB?style=flat&logo=react&logoColor=black)
![Database](https://img.shields.io/badge/C%C6%A1%20s%E1%BB%9F%20d%E1%BB%AF%20li%E1%BB%87u-MySQL%208.4-F29111?style=flat)
![Deploy](https://img.shields.io/badge/Tri%E1%BB%83n%20khai-Docker%20%2B%20Nginx-2496ED?style=flat)
![License](https://img.shields.io/badge/Gi%E1%BA%A5y%20ph%C3%A9p-MIT-EAB308?style=flat)

Hệ thống quản lý thư viện trường học Full-stack hỗ trợ quản lý danh mục sách, bản sao vật lý, hồ sơ bạn đọc, nghiệp vụ mượn/trả/gia hạn, tiền phạt, đặt trước sách, báo cáo thống kê và nhật ký kiểm toán.

---

## Công nghệ sử dụng

- **Backend:** Java 21, Spring Boot 3.5.7, Spring Security (JWT), Spring Data JPA, Flyway Migration, Springdoc OpenAPI (Swagger UI)
- **Frontend:** React 19.2, TypeScript, Vite 8, Tailwind CSS 4, React Router 7
- **Cơ sở dữ liệu:** MySQL 8.4
- **Triển khai & Công cụ:** Maven 3.9+, Node.js 22.12+, Docker & Docker Compose, Nginx

---

## Tính năng chính

- **Xác thực & Phân quyền:** Đăng nhập bảo mật bằng JWT, mã hóa mật khẩu BCrypt.
- **Danh mục & Kho sách:** Quản lý đầu sách (`catalog`), tác giả, thể loại, nhà xuất bản và từng bản sao vật lý (`copies`).
- **Quản lý bạn đọc & Cổng bạn đọc:** Quản lý hồ sơ bạn đọc, lớp học, trạng thái thẻ và cổng tra cứu dành cho bạn đọc (`portal`).
- **Lưu thông (Circulation):** Cho mượn, trả sách, theo dõi quá hạn và quản lý tiền phạt.
- **Đặt trước (Reservations):** Đặt giữ sách và theo dõi trạng thái xử lý.
- **Báo cáo & Kiểm toán:** Thống kê hoạt động thư viện (`reports`) và lưu vết thao tác hệ thống (`audit-logs`).
- **Khởi tạo dữ liệu tự động:** Flyway tự động tạo schema (`V1` → `V4`) và `DataSeeder` tạo dữ liệu mẫu ban đầu khi khởi chạy.

---

## Kiến trúc hệ thống

```mermaid
flowchart TB
    subgraph CLIENT["🖥️ CLIENT LAYER (Trình duyệt / Nginx)"]
        direction LR
        WEB["Web App (React 19 + TypeScript)\nVite 8, Tailwind CSS 4\nGiao diện Thủ thư & Reader Portal"]
        NGINX["Nginx Reverse Proxy\nPhục vụ SPA & chuyển tiếp /api/v1"]
    end

    subgraph BACKEND["🛡️ BACKEND API (Spring Boot 3.5.7 - Java 21)"]
        direction TB
        subgraph AUTH_SYS["Bảo mật & Hệ thống"]
            direction TB
            SEC["Auth & RBAC\nSpring Security + JWT\nBCrypt Password"]
            SYS["System & Docs\nHealthcheck & Swagger UI"]
        end
        subgraph DOMAIN["Nghiệp vụ Thư viện"]
            direction LR
            CAT["Catalog & Inventory\nĐầu sách, Tác giả,\nThể loại, Bản sao"]
            CIRC["Circulation & Reservations\nMượn/Trả, Tiền phạt,\nĐặt trước sách"]
            REP["Readers, Reports & Audit\nHồ sơ bạn đọc, Thống kê,\nNhật ký kiểm toán"]
        end
    end

    subgraph DATA["🗄️ DATA & STORAGE LAYER"]
        direction LR
        MYSQL[("MySQL 8.4\nSchema Flyway V1 → V4\nDữ liệu nghiệp vụ")]
        STORAGE["File Storage & Backup\nUploads Volume & Scripts\n(backup/restore MySQL)"]
    end

    WEB -->|"HTTPS / REST API (JWT)"| NGINX
    NGINX -->|"Proxy /api/v1"| BACKEND
    BACKEND -->|"Spring Data JPA / Flyway"| MYSQL
    BACKEND -->|"Đọc / Ghi tệp"| STORAGE
```

---

## Sơ đồ cấu trúc dự án

```text
C library/
├── backend/                                 # Ứng dụng REST API (Spring Boot)
│   ├── src/main/java/com/elibrary/
│   │   ├── ELibraryApplication.java         # Điểm khởi chạy chính của Spring Boot
│   │   ├── audit/                           # Nhật ký kiểm toán hệ thống (AuditLog)
│   │   ├── catalog/                         # Quản lý đầu sách, tác giả, thể loại, NXB
│   │   ├── circulation/                     # Nghiệp vụ mượn/trả sách & tiền phạt
│   │   ├── config/                          # Cấu hình Security, CORS & DataSeeder
│   │   ├── controller/                      # Các REST controller (Auth, Books, Members, Loans, Dashboard)
│   │   ├── dto/                             # Đối tượng truyền dữ liệu (Request/Response DTO)
│   │   ├── exception/                       # Xử lý lỗi tập trung (ApiExceptionHandler)
│   │   ├── inventory/                       # Quản lý bản sao sách (BookCopy)
│   │   ├── model/                           # JPA Entities & Enums cốt lõi
│   │   ├── readers/                         # Quản lý bạn đọc, lớp học & Reader Portal
│   │   ├── reports/                         # Thống kê & báo cáo thư viện
│   │   ├── repository/                      # Spring Data JPA Repositories
│   │   ├── reservations/                    # Quản lý đặt trước sách
│   │   ├── security/                        # Tạo & xác thực JWT Token (JwtService, JwtFilter)
│   │   ├── service/                         # Xử lý nghiệp vụ (LoanService, UserDetails...)
│   │   └── system/                          # Kiểm tra trạng thái hệ thống (Healthcheck) & cấu hình
│   ├── src/main/resources/
│   │   ├── application.properties           # Cấu hình Spring Boot, DB, Flyway, JWT, CORS
│   │   └── db/migration/                    # File SQL migrate tự động (V1 → V4)
│   ├── Dockerfile                           # Đóng gói image Backend
│   └── pom.xml                              # Cấu hình dependencies Maven cho Backend
│
├── frontend/                                # Ứng dụng Web SPA (React + TypeScript + Vite)
│   ├── public/                              # Tài nguyên tĩnh (favicon.svg)
│   ├── src/
│   │   ├── components/                      # Giao diện dùng chung (AppLayout, Icons, StatusBadge)
│   │   ├── context/                         # Quản lý trạng thái đăng nhập (AuthContext)
│   │   ├── pages/                           # Các trang chức năng:
│   │   │   ├── LoginPage.tsx                #   Đăng nhập hệ thống
│   │   │   ├── CatalogPage.tsx              #   Danh mục sách & kho bản sao
│   │   │   ├── ReadersPage.tsx              #   Quản lý bạn đọc
│   │   │   ├── ReaderPortalPage.tsx         #   Cổng tra cứu dành cho bạn đọc
│   │   │   ├── CirculationDeskPage.tsx      #   Quầy mượn / trả sách
│   │   │   ├── ReservationsAndFinesPage.tsx #   Đặt trước & quản lý tiền phạt
│   │   │   ├── ReportsPage.tsx              #   Báo cáo & thống kê
│   │   │   └── AuditLogsPage.tsx            #   Nhật ký thao tác
│   │   ├── types/                           # Định nghĩa TypeScript types (library.ts)
│   │   ├── utils/                           # Hàm tiện ích & nhãn hiển thị (labels.ts)
│   │   ├── api.ts                           # Client gọi API kèm JWT token
│   │   ├── App.tsx                          # Định tuyến (Routing) toàn ứng dụng
│   │   ├── main.tsx                         # Điểm khởi chạy React DOM
│   │   └── styles.css                       # Cấu hình Tailwind CSS & style chung
│   ├── .env.example                         # Mẫu biến môi trường cho Frontend
│   ├── Dockerfile                           # Build & đóng gói Frontend chạy qua Nginx
│   ├── nginx.conf                           # Cấu hình Nginx reverse proxy /api/v1 -> backend
│   ├── package.json                         # Thư viện & scripts npm
│   ├── tsconfig.json                        # Cấu hình TypeScript
│   └── vite.config.js                       # Cấu hình Vite & Tailwind plugin
│
├── scripts/                                 # Script vận hành cơ sở dữ liệu
│   ├── backup-mysql.ps1                     # Sao lưu MySQL trên Windows (PowerShell)
│   ├── backup-mysql.sh                      # Sao lưu MySQL trên Linux/macOS
│   └── restore-mysql.sh                     # Khôi phục dữ liệu MySQL từ file backup
│
├── .env.example                             # Mẫu biến môi trường cho Docker Compose
├── docker-compose.yml                       # Khởi chạy đồng bộ MySQL + Backend + Web (Nginx)
├── pom.xml                                  # Root Maven POM (quản lý module backend)
├── DEPLOY_LAN.md                            # Hướng dẫn triển khai mạng LAN nội bộ
└── README.md                                # Tài liệu hướng dẫn dự án
```

---

## Hướng dẫn chạy dự án khi tải về

Sau khi tải mã nguồn về máy (bằng `git clone` hoặc giải nén file `.zip`), mở terminal tại thư mục gốc `C library` và chọn **1 trong 2 cách** dưới đây để chạy dự án.

### Cách 1: Chạy nhanh bằng Docker Compose (Khuyên dùng)

Cách này tự động cài đặt và khởi chạy toàn bộ **MySQL + Backend + Frontend (Nginx)** mà không cần cài đặt Java, Maven hay Node.js trên máy.

**Yêu cầu:** Đã cài đặt [Docker Desktop](https://www.docker.com/products/docker-desktop/) (hoặc Docker Engine + Docker Compose v2).

1. **Tạo file cấu hình `.env` từ file mẫu:**

   - Trên Windows (PowerShell):
     ```powershell
     Copy-Item .env.example .env
     ```
   - Trên Linux/macOS:
     ```bash
     cp .env.example .env
     ```

   > **Ghi chú:** Bạn có thể mở file `.env` để đổi `MYSQL_ROOT_PASSWORD` và `JWT_SECRET` (tối thiểu 32 ký tự). Nếu chỉ chạy thử ở máy cá nhân, giữ nguyên cấu hình mặc định cũng hoạt động.

2. **Build và khởi chạy các container:**

   ```powershell
   docker compose up -d --build
   ```

3. **Kiểm tra trạng thái & Truy cập ứng dụng:**

   ```powershell
   docker compose ps
   ```

   - **Giao diện Web:** [http://localhost](http://localhost) (nếu đổi `APP_PORT` trong `.env` thì truy cập `http://localhost:<APP_PORT>`)
   - **Kiểm tra API Health:** [http://localhost/api/v1/system/health](http://localhost/api/v1/system/health)
   - **Tài khoản đăng nhập mặc định:** `admin` / `admin123`

4. **Dừng hệ thống khi không sử dụng:**

   ```powershell
   docker compose down
   ```

---

### Cách 2: Chạy thủ công cho môi trường phát triển (Dev)

Phù hợp khi bạn muốn sửa code, debug Backend bằng IntelliJ IDEA hoặc chạy Frontend với hot-reload của Vite.

**Yêu cầu:**
- **Java 21** (JDK 21) và **Maven 3.9+**
- **Node.js 22.12+** (đi kèm `npm`)
- **MySQL 8.4** (cài trực tiếp trên máy hoặc chạy container MySQL qua Docker)

#### Bước 1: Khởi động MySQL

- **Nếu có Docker Desktop:** chạy riêng database MySQL từ thư mục gốc:
  ```powershell
  docker compose up -d mysql
  ```
- **Nếu dùng MySQL cài sẵn trên máy:** tạo database tên `elibrary` (hoặc giữ nguyên để Spring Boot tự tạo với `createDatabaseIfNotExist=true`), sau đó đảm bảo tài khoản MySQL khớp với file `backend/src/main/resources/application.properties` hoặc truyền qua biến môi trường `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.

> **Ghi chú quan trọng:** Trong `application.properties`, mật khẩu mặc định khi không đặt biến môi trường `DB_PASSWORD` đang là `Lolmemay12345@`. Nếu bạn chạy MySQL bằng `docker compose up -d mysql` (mật khẩu mặc định `root`), hãy đặt biến môi trường `DB_PASSWORD=root` trước khi chạy Backend.

#### Bước 2: Chạy Backend

**Cách A — Chạy bằng dòng lệnh (PowerShell):**

```powershell
cd backend
$env:DB_PASSWORD="root"   # Đổi thành mật khẩu MySQL của bạn nếu khác
mvn spring-boot:run
```

**Cách B — Mở và chạy bằng IntelliJ IDEA:**

> **Lưu ý:** Không mở thư mục giải nén như một IntelliJ project có sẵn nếu trước đó đã sinh lỗi `.idea`. Hãy mở từ file `pom.xml` gốc:
> 1. Trong IntelliJ, chọn **File → Open**.
> 2. Chọn file `pom.xml` ở thư mục gốc (cùng cấp với `README.md`), **không** chọn file `.zip`.
> 3. Khi được hỏi, chọn **Open as Project**.
> 4. Vào **File → Project Structure → Project**, chọn **Java 21 JDK**.
> 5. Đợi Maven tải và index xong thư viện.
> 6. Chạy class `ELibraryApplication` trong module `backend` (nhớ cấu hình Environment Variables `DB_PASSWORD=...` trong Run Configuration nếu mật khẩu MySQL khác mặc định).

Sau khi khởi động thành công:
- REST API chạy tại: `http://localhost:8080/api/v1`
- Tài liệu Swagger UI: [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)

#### Bước 3: Chạy Frontend

Mở một cửa sổ terminal mới tại thư mục gốc:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Truy cập giao diện tại: [http://localhost:5173](http://localhost:5173)  
Đăng nhập với tài khoản mặc định: **`admin`** / **`admin123`**

---

## Cấu hình biến môi trường

| Biến | Mặc định | Mục đích |
|---|---|---|
| `APP_PORT` | `80` | Cổng truy cập web khi chạy Docker Compose |
| `DB_URL` | `jdbc:mysql://localhost:3306/elibrary...` | Chuỗi kết nối JDBC tới MySQL |
| `DB_USERNAME` | `root` | Tên đăng nhập MySQL |
| `DB_PASSWORD` | `Lolmemay12345@` (dev) / `root` (docker) | Mật khẩu MySQL |
| `JWT_SECRET` | Chuỗi dev mặc định | Khóa ký JWT (tối thiểu 32 ký tự, bắt buộc đổi khi deploy) |
| `FRONTEND_URL` | `http://localhost:5173` (dev) / `http://localhost` (docker) | Origin được phép gọi CORS |
| `UPLOAD_DIR` | `uploads` | Thư mục lưu tệp tải lên |
| `VITE_API_URL` | `http://localhost:8080/api/v1` (dev) / `/api/v1` (docker) | Đường dẫn API mà Frontend gọi tới |

---

## Các nhóm API chính

Tất cả API (trừ đăng nhập và healthcheck) đều yêu cầu header `Authorization: Bearer <token>`.

- `POST /api/v1/auth/login` — Đăng nhập lấy JWT token
- `GET /api/v1/system/health` — Kiểm tra trạng thái hệ thống
- `/api/v1/catalog/**` — Quản lý đầu sách, tác giả, thể loại, NXB
- `/api/v1/copies/**` — Quản lý bản sao sách trong kho
- `/api/v1/readers/**` & `/api/v1/portal/**` — Quản lý bạn đọc & cổng tra cứu bạn đọc
- `/api/v1/circulation/**` — Mượn, trả sách, gia hạn và tiền phạt
- `/api/v1/reservations/**` — Đặt trước sách
- `/api/v1/reports/**` — Báo cáo thống kê
- `/api/v1/audit-logs/**` — Nhật ký kiểm toán hệ thống
- `/api/v1/books/**`, `/api/v1/members/**`, `/api/v1/loans/**`, `/api/v1/dashboard/**` — Nhóm API quản trị cơ bản

---

## Triển khai LAN & Sao lưu dữ liệu

- Để triển khai hệ thống cho mạng LAN nội bộ trường học, xem chi tiết tại [DEPLOY_LAN.md](DEPLOY_LAN.md).
- Các script sao lưu và khôi phục dữ liệu MySQL nằm trong thư mục `scripts/` (`backup-mysql.ps1`, `backup-mysql.sh`, `restore-mysql.sh`).
- **Lưu ý bảo mật khi đưa vào sử dụng thật:** Hãy đổi mật khẩu tài khoản `admin`, cập nhật `JWT_SECRET` ngẫu nhiên tối thiểu 32 ký tự, cấu hình `FRONTEND_URL` đúng domain/IP máy chủ và bật HTTPS nếu cần.
# C-library
