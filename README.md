# C library — Hệ thống Quản lý Thư viện

![Backend](https://img.shields.io/badge/Backend-Java%2021%20%2B%20Spring%20Boot%203.5-007396?style=flat)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-61DAFB?style=flat&logo=react&logoColor=black)
![Mobile](https://img.shields.io/badge/Mobile-React%20Native%20%2B%20Expo-000020?style=flat&logo=expo&logoColor=white)
![Database](https://img.shields.io/badge/C%C6%A1%20s%E1%BB%9F%20d%E1%BB%AF%20li%E1%BB%87u-MySQL%208.4-F29111?style=flat)
![Deploy](https://img.shields.io/badge/Tri%E1%BB%83n%20khai-Docker%20%2B%20Nginx%20%2B%20Caddy-2496ED?style=flat)
![License](https://img.shields.io/badge/Gi%E1%BA%A5y%20ph%C3%A9p-MIT-EAB308?style=flat)

Hệ thống quản lý thư viện trường học Full-stack (Web + Mobile + REST API) hỗ trợ quản lý danh mục đầu sách, bản sao vật lý, hồ sơ bạn đọc, nghiệp vụ mượn/trả/gia hạn/duyệt phiếu mượn, tiền phạt, đặt trước sách, quét mã QR/Barcode, nhận diện bìa sách bằng AI Vision, báo cáo thống kê và nhật ký kiểm toán.

---

## Công nghệ sử dụng

- **Backend:** Java 21, Spring Boot 3.5.7, Spring Security (JWT), Spring Data JPA, Flyway Migration (`V1` → `V6`), Springdoc OpenAPI (Swagger UI)
- **Tích hợp AI & Tra cứu sách:** Google Books API (tra cứu ISBN), AI Vision (Gemini / Groq) nhận diện thông tin từ ảnh bìa sách
- **Frontend Web:** React 19.2, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, `html5-qrcode`, `qrcode`
- **Mobile App:** React Native 0.88, Expo 58, TypeScript (`expo-camera`, `expo-image-picker`)
- **Cơ sở dữ liệu:** MySQL 8.4
- **Triển khai & Vận hành:** Maven 3.9+, Node.js 22+, Docker & Docker Compose, Nginx (LAN/Local), Caddy (VPS HTTPS)

---

## Tính năng chính

- **Xác thực & Phân quyền:** Đăng nhập bảo mật bằng JWT, mã hóa mật khẩu BCrypt, phân tách vai trò quản trị/thủ thư và bạn đọc.
- **Danh mục & Kho sách:** Quản lý đầu sách (`catalog`), tác giả, thể loại (tự động khởi tạo 11 thể loại mặc định), nhà xuất bản và từng bản sao vật lý (`inventory`).
- **Quét mã & AI Vision:**
  - Quầy quét mã QR/Barcode trên Web (`ScannerDeskPage`) phục vụ kiểm kê và thao tác nhanh.
  - Ứng dụng Mobile hỗ trợ chụp hoặc chọn ảnh bìa sách để AI Vision trích xuất thông tin sách, cùng các màn hình Dashboard, Danh mục, Mượn/Trả.
- **Quản lý bạn đọc & Cổng bạn đọc:** Quản lý hồ sơ bạn đọc, lớp học, trạng thái thẻ và cổng tra cứu/mượn sách dành cho bạn đọc (`portal`).
- **Lưu thông (Circulation):** Cho mượn, duyệt yêu cầu mượn, trả sách, theo dõi quá hạn và quản lý tiền phạt.
- **Đặt trước (Reservations):** Đặt giữ sách và theo dõi trạng thái xử lý.
- **Báo cáo & Kiểm toán:** Thống kê hoạt động thư viện (`reports`), kiểm kê kho và lưu vết thao tác hệ thống (`audit-logs`).
- **Khởi tạo dữ liệu tự động:** Flyway tự động migrate schema (`V1` → `V6`) và `DataSeeder` tạo tài khoản quản trị, dữ liệu mẫu ban đầu khi khởi chạy.

---

## Kiến trúc hệ thống

```mermaid
flowchart TB
    subgraph CLIENT["CLIENT LAYER (Web, Mobile & Reverse Proxy)"]
        direction LR
        WEB["Web App (React 19 + TypeScript)\nVite 8, Tailwind CSS 4\nThủ thư, Scanner & Reader Portal"]
        MOBILE["Mobile App (React Native + Expo)\nChụp ảnh bìa AI, Danh mục & Mượn/Trả"]
        PROXY["Nginx / Caddy Reverse Proxy\nPhục vụ SPA, HTTPS & chuyển tiếp /api/v1"]
    end

    subgraph BACKEND["BACKEND API (Spring Boot 3.5.7 - Java 21)"]
        direction TB
        subgraph AUTH_SYS["Bảo mật & Tích hợp ngoài"]
            direction LR
            SEC["Auth & RBAC\nSpring Security + JWT\nBCrypt Password"]
            AI["ISBN & AI Vision\nGoogle Books API\nGemini / Groq Vision"]
            SYS["System & Docs\nHealthcheck & Swagger UI"]
        end
        subgraph DOMAIN["Nghiệp vụ Thư viện"]
            direction LR
            CAT["Catalog & Inventory\nĐầu sách, Tác giả,\nThể loại, Bản sao"]
            CIRC["Circulation & Reservations\nMượn/Trả, Duyệt phiếu,\nTiền phạt, Đặt trước"]
            REP["Readers, Reports & Audit\nHồ sơ bạn đọc, Thống kê,\nNhật ký kiểm toán"]
        end
    end

    subgraph DATA["DATA & STORAGE LAYER"]
        direction LR
        MYSQL[("MySQL 8.4\nFlyway V1 → V6\nDữ liệu nghiệp vụ")]
        STORAGE["File Storage & Backup\nUploads Volume & Scripts\n(backup/restore MySQL)"]
    end

    WEB -->|"HTTP / HTTPS (JWT)"| PROXY
    MOBILE -->|"REST API (JWT)"| PROXY
    PROXY -->|"Proxy /api/v1"| BACKEND
    BACKEND -->|"External API"| AI
    BACKEND -->|"Spring Data JPA / Flyway"| MYSQL
    BACKEND -->|"Đọc / Ghi tệp"| STORAGE
```

---

## Cấu trúc dự án

```text
C library/
├── backend/                                 # Ứng dụng REST API (Spring Boot)
│   ├── src/main/java/com/elibrary/
│   │   ├── ELibraryApplication.java         # Điểm khởi chạy chính của Spring Boot
│   │   ├── audit/                           # Nhật ký kiểm toán hệ thống (AuditLog)
│   │   ├── catalog/                         # Đầu sách, tác giả, thể loại, NXB & AI/ISBN
│   │   ├── circulation/                     # Nghiệp vụ mượn/trả, duyệt phiếu & tiền phạt
│   │   ├── config/                          # Cấu hình Security, CORS & DataSeeder
│   │   ├── controller/                      # Các REST controller cốt lõi
│   │   ├── dto/                             # Đối tượng truyền dữ liệu (Request/Response DTO)
│   │   ├── exception/                       # Xử lý lỗi tập trung (ApiExceptionHandler)
│   │   ├── inventory/                       # Quản lý bản sao sách & kiểm kê (BookCopy)
│   │   ├── model/                           # JPA Entities & Enums cốt lõi
│   │   ├── readers/                         # Quản lý bạn đọc, lớp học & Reader Portal
│   │   ├── reports/                         # Thống kê & báo cáo thư viện
│   │   ├── repository/                      # Spring Data JPA Repositories
│   │   ├── reservations/                    # Quản lý đặt trước sách
│   │   ├── security/                        # Tạo & xác thực JWT Token (JwtService, JwtFilter)
│   │   ├── service/                         # Xử lý nghiệp vụ dùng chung
│   │   └── system/                          # Kiểm tra trạng thái hệ thống (Healthcheck)
│   ├── src/main/resources/
│   │   ├── application.properties           # Cấu hình Spring Boot, DB, Flyway, JWT, AI, CORS
│   │   └── db/migration/                    # File SQL migrate tự động (V1 → V6)
│   ├── Dockerfile                           # Đóng gói image Backend
│   └── pom.xml                              # Cấu hình dependencies Maven cho Backend
│
├── frontend/                                # Ứng dụng Web SPA (React + TypeScript + Vite)
│   ├── public/                              # Tài nguyên tĩnh
│   ├── src/
│   │   ├── components/                      # Giao diện dùng chung (AppLayout, Icons, StatusBadge...)
│   │   ├── context/                         # Quản lý trạng thái đăng nhập (AuthContext)
│   │   ├── pages/                           # Các trang chức năng:
│   │   │   ├── LoginPage.tsx                #   Đăng nhập hệ thống
│   │   │   ├── CatalogPage.tsx              #   Danh mục sách & kho bản sao
│   │   │   ├── ReadersPage.tsx              #   Quản lý bạn đọc
│   │   │   ├── ReaderPortalPage.tsx         #   Cổng tra cứu dành cho bạn đọc
│   │   │   ├── CirculationDeskPage.tsx      #   Quầy mượn / trả sách
│   │   │   ├── ScannerDeskPage.tsx          #   Quầy quét mã QR / Barcode
│   │   │   ├── ReservationsAndFinesPage.tsx #   Đặt trước & quản lý tiền phạt
│   │   │   ├── ReportsPage.tsx              #   Báo cáo & thống kê
│   │   │   └── AuditLogsPage.tsx            #   Nhật ký thao tác
│   │   ├── types/                           # Định nghĩa TypeScript types
│   │   ├── utils/                           # Hàm tiện ích & nhãn hiển thị
│   │   ├── api.ts                           # Client gọi API kèm JWT token
│   │   ├── App.tsx                          # Định tuyến (Routing) toàn ứng dụng
│   │   └── main.tsx                         # Điểm khởi chạy React DOM
│   ├── .env.example                         # Mẫu biến môi trường cho Frontend
│   ├── Dockerfile                           # Build & đóng gói Frontend chạy qua Nginx
│   ├── nginx.conf                           # Cấu hình Nginx reverse proxy /api/v1 -> backend
│   └── package.json                         # Thư viện & scripts npm
│
├── mobile/                                  # Ứng dụng di động (React Native + Expo)
│   ├── src/
│   │   ├── components/                      # BookCameraModal (chụp ảnh bìa sách)
│   │   ├── context/                         # AuthContext
│   │   ├── screens/                         # HomeDashboard, BookCaptureHome, Catalog, Loans, Login, Settings
│   │   ├── services/                        # apiClient, scanHistory
│   │   ├── theme/                           # ThemeContext
│   │   └── types/                           # Kiểu dữ liệu TypeScript
│   ├── app.json                             # Cấu hình Expo (Android/iOS permissions, EAS)
│   ├── eas.json                             # Cấu hình build EAS
│   └── package.json                         # Dependencies & scripts Expo
│
├── scripts/                                 # Script vận hành cơ sở dữ liệu
│   ├── backup-mysql.ps1                     # Sao lưu MySQL trên Windows (PowerShell)
│   ├── backup-mysql.sh                      # Sao lưu MySQL trên Linux/macOS
│   └── restore-mysql.sh                     # Khôi phục dữ liệu MySQL từ file backup
│
├── .env.example                             # Mẫu biến môi trường cho Docker Compose
├── Caddyfile                                # Cấu hình Caddy reverse proxy + HTTPS tự động cho VPS
├── docker-compose.yml                       # Khởi chạy đồng bộ MySQL + Backend + Web (Local/LAN)
├── docker-compose.prod.yml                  # Cấu hình Docker Compose cho môi trường Production/VPS
├── pom.xml                                  # Root Maven POM (quản lý module backend)
├── DEPLOY_LAN.md                            # Hướng dẫn triển khai mạng LAN nội bộ
├── DEPLOY_VPS.md                            # Hướng dẫn triển khai lên VPS với HTTPS
└── README.md                                # Tài liệu hướng dẫn dự án
```

---

## Hướng dẫn chạy dự án

Sau khi clone repository về máy, mở terminal tại thư mục gốc `C library` và chọn **1 trong 2 cách** dưới đây để chạy hệ thống.

### Cách 1: Chạy nhanh bằng Docker Compose (Khuyên dùng)

Cách này tự động khởi chạy **MySQL + Backend + Web Frontend (Nginx)** mà không cần cài đặt Java, Maven hay Node.js trên máy.

**Yêu cầu:** Đã cài đặt [Docker Desktop](https://www.docker.com/products/docker-desktop/) (hoặc Docker Engine + Docker Compose v2).

1. **Tạo file `.env` từ file mẫu:**

   - Trên Windows (PowerShell):
     ```powershell
     Copy-Item .env.example .env
     ```
   - Trên Linux/macOS:
     ```bash
     cp .env.example .env
     ```

   > Mở `.env` để cập nhật `MYSQL_ROOT_PASSWORD`, `JWT_SECRET` (tối thiểu 32 ký tự) và các API key (`GOOGLE_BOOKS_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`) nếu muốn dùng tính năng tra cứu ISBN / AI Vision.

2. **Build và khởi chạy các container:**

   ```powershell
   docker compose up -d --build
   ```

3. **Kiểm tra trạng thái & truy cập ứng dụng:**

   ```powershell
   docker compose ps
   ```

   - **Giao diện Web:** [http://localhost](http://localhost) (hoặc `http://localhost:<APP_PORT>` nếu thay đổi `APP_PORT`)
   - **API Healthcheck:** [http://localhost/api/v1/system/health](http://localhost/api/v1/system/health)
   - **Tài khoản quản trị mặc định:** `admin` / `Clib@123`

4. **Dừng hệ thống:**

   ```powershell
   docker compose down
   ```

---

### Cách 2: Chạy thủ công cho môi trường phát triển (Dev)

Phù hợp khi cần chỉnh sửa code, debug Backend hoặc chạy Frontend/Mobile với hot-reload.

**Yêu cầu:**
- **Java 21** (JDK 21) và **Maven 3.9+**
- **Node.js 22+** (đi kèm `npm`)
- **MySQL 8.4** (cài trực tiếp trên máy hoặc chạy container MySQL qua Docker)

#### Bước 1: Khởi động MySQL

- **Dùng Docker:** chạy riêng container MySQL từ thư mục gốc:
  ```powershell
  docker compose up -d mysql
  ```
- **Dùng MySQL cài sẵn trên máy:** tạo database `elibrary` (hoặc để Spring Boot tự tạo với `createDatabaseIfNotExist=true`), đồng bộ thông tin qua biến môi trường `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.

#### Bước 2: Chạy Backend

**Chạy bằng dòng lệnh (PowerShell):**

```powershell
cd backend
$env:DB_PASSWORD="root"   # Đổi thành mật khẩu MySQL của bạn
mvn spring-boot:run
```

**Hoặc mở bằng IntelliJ IDEA:**
1. Chọn **File → Open** và mở file `pom.xml` ở thư mục gốc → chọn **Open as Project**.
2. Vào **File → Project Structure → Project**, chọn **Java 21 JDK**.
3. Chạy class `ELibraryApplication` (cấu hình thêm biến môi trường `DB_PASSWORD=...` trong Run Configuration nếu cần).

Sau khi khởi động thành công:
- **REST API:** `http://localhost:8080/api/v1`
- **Swagger UI:** [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html)

#### Bước 3: Chạy Web Frontend

Mở terminal mới tại thư mục gốc:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Truy cập giao diện Web tại: [http://localhost:5173](http://localhost:5173)  
Đăng nhập với tài khoản mặc định: **`admin`** / **`Clib@123`**

#### Bước 4: Chạy Mobile App (tùy chọn)

Mở terminal mới tại thư mục gốc:

```powershell
cd mobile
npm install
npm start
```

Quét mã QR bằng **Expo Go** trên điện thoại hoặc chạy `npm run android` / `npm run ios`. Bạn có thể cấu hình địa chỉ API Backend trong màn hình **Settings** của ứng dụng.

---

## Cấu hình biến môi trường

| Biến | Mặc định | Mục đích |
|---|---|---|
| `APP_PORT` | `80` | Cổng truy cập Web khi chạy Docker Compose |
| `DB_URL` | `jdbc:mysql://localhost:3306/elibrary...` | Chuỗi kết nối JDBC tới MySQL |
| `DB_USERNAME` | `root` | Tên đăng nhập MySQL |
| `DB_PASSWORD` | `""` (dev) / `root` (docker) | Mật khẩu MySQL |
| `JWT_SECRET` | Chuỗi dev mặc định | Khóa ký JWT (tối thiểu 32 ký tự, bắt buộc đổi khi deploy) |
| `FRONTEND_URL` | `http://localhost:5173` (dev) / `http://localhost` (docker) | Origin được phép gọi CORS |
| `UPLOAD_DIR` | `uploads` | Thư mục lưu tệp tải lên |
| `VITE_API_URL` | `http://localhost:8080/api/v1` (dev) / `/api/v1` (docker) | Đường dẫn API mà Web Frontend gọi tới |
| `GOOGLE_BOOKS_API_KEY` | `""` | API Key Google Books (tùy chọn, hỗ trợ tra cứu ISBN) |
| `GEMINI_API_KEY` | `""` | API Key Google Gemini cho tính năng AI Vision |
| `GEMINI_VISION_MODEL` | `gemini-3.5-flash-lite` | Model Gemini sử dụng để nhận diện ảnh bìa sách |
| `GROQ_API_KEY` | `""` | API Key Groq cho tính năng AI Vision dự phòng |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` | Model Groq sử dụng để nhận diện ảnh bìa sách |
| `AI_VISION_ORDER` | `GEMINI,GROQ` | Thứ tự ưu tiên nhà cung cấp AI Vision |

---

## Các nhóm API chính

Tất cả API (trừ đăng nhập và healthcheck) đều yêu cầu header `Authorization: Bearer <token>`.

- `POST /api/v1/auth/login` — Đăng nhập lấy JWT token
- `GET /api/v1/system/health` — Kiểm tra trạng thái hệ thống
- `/api/v1/catalog/**` — Quản lý đầu sách, tác giả, thể loại, NXB, tra cứu ISBN & nhận diện AI
- `/api/v1/copies/**` — Quản lý bản sao sách trong kho & kiểm kê
- `/api/v1/readers/**` & `/api/v1/portal/**` — Quản lý bạn đọc & cổng tra cứu bạn đọc
- `/api/v1/circulation/**` — Mượn, duyệt phiếu mượn, trả sách, gia hạn và tiền phạt
- `/api/v1/reservations/**` — Đặt trước sách
- `/api/v1/reports/**` — Báo cáo thống kê
- `/api/v1/audit-logs/**` — Nhật ký kiểm toán hệ thống
- `/api/v1/books/**`, `/api/v1/members/**`, `/api/v1/loans/**`, `/api/v1/dashboard/**` — Nhóm API quản trị cơ bản

---

## Triển khai & Sao lưu dữ liệu

- **Triển khai mạng LAN nội bộ:** Xem hướng dẫn chi tiết tại [DEPLOY_LAN.md](DEPLOY_LAN.md).
- **Triển khai lên VPS (HTTPS tự động với Caddy):** Xem hướng dẫn chi tiết tại [DEPLOY_VPS.md](DEPLOY_VPS.md) (sử dụng `docker-compose.prod.yml` và `Caddyfile`).
- **Sao lưu & Khôi phục MySQL:** Sử dụng các script trong thư mục `scripts/` (`backup-mysql.ps1`, `backup-mysql.sh`, `restore-mysql.sh`).
- **Lưu ý bảo mật trước khi đưa lên Production:**
  - Không commit file `.env` chứa mật khẩu hoặc API key lên GitHub (đã được loại trừ trong `.gitignore`).
  - Đổi ngay mật khẩu tài khoản `admin` mặc định (`Clib@123`).
  - Tạo `JWT_SECRET` ngẫu nhiên tối thiểu 32 ký tự và cấu hình `FRONTEND_URL` đúng domain/IP máy chủ.
