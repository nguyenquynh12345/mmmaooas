# Social Poster — Web đăng video đa nền tảng tự động

Hệ thống đăng video tự động lên **TikTok / YouTube / Facebook**, đăng nhập bằng **cookie**, **hẹn giờ đăng**, quản lý hàng đợi và theo dõi chỉ số (view / like / comment / share).
Kế hoạch tổng thể: [`plan.md`](./plan.md).

> **Trạng thái:** đã hiện thực hết các Phase 1–3 của plan ở mức chạy được end-to-end.
> Việc đăng/crawl thật lên 3 nền tảng đang ở **chế độ mô phỏng (adapter mock)** — xem mục [Adapter nền tảng](#adapter-nền-tảng).

## Kiến trúc

```
frontend/ (React + Vite + Tailwind + Recharts)   ──proxy /api──▶   backend (Express + TS)
                                                                     │
                                                       ┌─────────────┼─────────────┐
                                                       ▼             ▼             ▼
                                                   MongoDB      Worker đăng    Worker crawl
                                                  (VPS Docker)   (polling)      chỉ số
```

- Không dùng Redis/BullMQ — worker **polling trên MongoDB** (phù hợp khi VPS chỉ có MongoDB).
- Cookie được **mã hóa AES-256-GCM** trước khi lưu, không bao giờ trả ra API.

## Yêu cầu

- Node.js 20+ (đang dùng 22)
- MongoDB chạy bằng Docker trên VPS — xem [`setup-mongodb.sh`](./setup-mongodb.sh)

## Chạy dev

**Backend** (thư mục gốc):
```bash
npm install
cp .env.example .env        # sửa MONGODB_URI, JWT_SECRET, ENCRYPTION_KEY
npm run db:indexes          # tạo index (chạy 1 lần)
npm run dev                 # http://localhost:3000
```

**Frontend** (thư mục `frontend/`):
```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxy /api → :3000)
```

Mở http://localhost:5173 → đăng ký → thêm tài khoản (dán cookie) → upload video → tạo bài đăng → xem hàng đợi & chỉ số.

## Scripts backend

| Lệnh | Mô tả |
|------|-------|
| `npm run dev` | Server dev (tsx watch) + worker |
| `npm run build` | Biên dịch TypeScript → `dist/` |
| `npm start` | Chạy bản build |
| `npm run db:check` | Kiểm tra kết nối MongoDB |
| `npm run db:indexes` | Đồng bộ index |
| `npm run e2e` | Test end-to-end toàn luồng (cần server đang chạy) |

## API

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/api/auth/register` `/login` | Đăng ký / đăng nhập (JWT) |
| GET | `/api/auth/me` | Thông tin user |
| GET/POST | `/api/accounts` | Liệt kê / thêm tài khoản nền tảng (cookie mã hóa) |
| PUT | `/api/accounts/:id/cookie` | Cập nhật cookie |
| DELETE | `/api/accounts/:id` | Xóa tài khoản |
| GET/POST | `/api/videos` | Liệt kê (kèm `url` + `postCount`) / upload video |
| DELETE | `/api/videos/:id` | Xóa video (chặn nếu đang được dùng) |
| GET/POST | `/api/posts` | Liệt kê / tạo bài (đăng đồng loạt nhiều account) |
| GET | `/api/posts/:id` | Chi tiết bài |
| PATCH | `/api/posts/:id/link` | Sửa tay link/ID bài đăng (tự trích ID từ URL) |
| POST | `/api/posts/:id/cancel` | Hủy bài chưa đăng |
| GET | `/api/metrics/summary` | Tổng quan dashboard |
| GET | `/api/metrics/posts/:id/history` | Lịch sử chỉ số 1 bài |
| POST | `/api/metrics/posts/:id/crawl` | Crawl chỉ số ngay cho 1 bài |
| GET | `/api/health` `/health/db` | Health check |

## Worker

- **Publisher** (`PUBLISHER_INTERVAL_SEC`, mặc định 15s): quét `posts` trạng thái `scheduled` đến giờ → đăng qua adapter → cập nhật `published`/`failed` (retry tối đa `MAX_PUBLISH_ATTEMPTS`).
- **Metrics crawler** (`METRICS_INTERVAL_SEC`, mặc định 60s): quét `posts` đã `published` → lấy chỉ số → lưu `postMetrics` + cập nhật `latestMetrics`.

## Adapter nền tảng

`src/adapters/` định nghĩa interface chung `validateCookie / publish / getMetrics`.
Nền tảng nào nằm trong biến `REAL_PLATFORMS` thì dùng adapter **thật**, còn lại dùng `MockAdapter` (mô phỏng).

| Nền tảng | Mặc định | Tích hợp thật |
|----------|----------|---------------|
| **TikTok** | **THẬT** (Playwright + cookie) | `tiktokReal.ts` — mở Chromium, nạp cookie, upload qua tiktok.com/tiktokstudio/upload |
| YouTube | mô phỏng | TODO: YouTube Data API v3 + Analytics API |
| Facebook | mô phỏng | TODO: Graph API (Page/Reels) |

### TikTok thật (Playwright)

- Thêm tài khoản TikTok với **cookie** (dán hoặc upload file `.txt`/`.json`). File Netscape (`# Netscape HTTP Cookie File`) hoặc JSON đều được — xem `src/adapters/cookies.ts`.
- Đặt `REAL_PLATFORMS=tiktok` trong `.env` (mặc định đã bật).
- Khi worker đăng, nó **mở Chromium headless**, upload video thật. **Thất bại sẽ báo lỗi thật** (post → `failed` + `errorMessage`), không báo thành công giả.
- Mỗi lần lỗi lưu ảnh màn hình trong thư mục `debug/` để gỡ.
- Kiểm tra cookie nhanh (không đăng gì): `npm run tiktok:check -- "đường\dẫn\cookies.txt"`.
- Lần đầu nên đặt `PLAYWRIGHT_HEADLESS=false` để xem trực tiếp và xử lý captcha nếu có.

> ⚠️ TikTok có cơ chế chống bot/captcha. Headless dễ bị chặn hơn headful. Tự động hóa bằng cookie có thể vi phạm ToS và bị khóa tài khoản — cân nhắc dùng API chính thức cho production.

**Chỉ số TikTok:** like/comment/share đọc trên trang video; **view (play count) đọc từ lưới video ở trang profile** (`data-e2e="video-views"`) vì trang video đơn lẻ không hiển thị view. Vì vậy `publishedUrl` của bài cần chứa `@handle` (nếu bắt nhầm/thiếu, dùng nút **Sửa link** dán URL đầy đủ rồi Crawl lại).

## Cấu trúc

```
src/
  config/    env.ts, db.ts
  lib/       crypto.ts (AES cookie), jwt.ts, http.ts
  middleware/auth.ts, error.ts, upload.ts
  models/    User, PlatformAccount, Video, Post, PostMetrics
  modules/   auth, accounts, videos, posts, metrics (routes)
  adapters/  types, mockBase, youtube, tiktok, facebook, index
  worker/    publisher, metricsCrawler, index
  routes/    health
  scripts/   db-check, sync-indexes, e2e
  app.ts, server.ts
frontend/
  src/pages/ Login, Register, Dashboard, Accounts, Upload, Queue, PostDetail, Settings
  src/auth/  AuthContext
  src/api/   client (axios)
  src/components/ Layout
```

## Bảo mật (đọc trước khi production)

- Đổi `JWT_SECRET` và `ENCRYPTION_KEY` (server từ chối chạy ở `NODE_ENV=production` nếu còn giá trị dev).
- Đổi mật khẩu MongoDB và **giới hạn firewall** cổng 27017 chỉ cho IP backend (xem `setup-mongodb.sh`).
- Đăng tự động bằng cookie có thể vi phạm ToS nền tảng → ưu tiên API chính thức.
- File video lưu local trong `uploads/` (dev). Production nên dùng S3/MinIO.
