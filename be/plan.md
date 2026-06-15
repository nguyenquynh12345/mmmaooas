# Kế hoạch dự án: Web đăng video đa nền tảng tự động

Hệ thống web cho phép đăng video tự động lên **TikTok, YouTube, Facebook**, đăng nhập bằng **cookie**, **hẹn giờ đăng**, quản lý lịch đăng và theo dõi chỉ số (view, tym/like, bình luận) của từng nền tảng.

---

## 1. Mục tiêu & Phạm vi

### Tính năng chính
- [ ] Upload video lên nhiều nền tảng cùng lúc (TikTok / YouTube / Facebook).
- [ ] Đăng nhập từng tài khoản nền tảng bằng **cookie** (không cần nhập mật khẩu mỗi lần).
- [ ] **Hẹn giờ đăng** (lên lịch theo ngày/giờ, theo từng nền tảng hoặc đồng loạt).
- [ ] Quản lý hàng đợi bài đăng: chờ duyệt → đã lên lịch → đang đăng → thành công/thất bại.
- [ ] Theo dõi chỉ số mỗi bài đăng: **lượt xem (view), tym/like, bình luận** theo từng nền tảng.
- [ ] Quản lý nhiều tài khoản / nhiều "kênh" trên mỗi nền tảng.

### Ngoài phạm vi (giai đoạn đầu)
- Chỉnh sửa video trong web (cắt ghép) — chỉ upload file có sẵn.
- Trả lời bình luận tự động (có thể làm ở phase sau).

> ⚠️ **Lưu ý pháp lý / rủi ro:** Đăng nhập bằng cookie và tự động đăng có thể vi phạm Điều khoản dịch vụ (ToS) của TikTok/YouTube/Facebook và dễ bị khóa tài khoản. Nên ưu tiên **API chính thức** khi có thể (YouTube Data API, Facebook Graph API, TikTok Content Posting API). Cookie/automation chỉ dùng cho tài khoản của chính bạn và chấp nhận rủi ro.

---

## 2. Kiến trúc tổng thể

```
┌─────────────┐      ┌──────────────┐      ┌─────────────────┐
│  Frontend   │─────▶│   Backend    │─────▶│  Worker/Queue   │
│  (React)    │◀─────│   (API)      │◀─────│  (đăng video,   │
└─────────────┘      └──────────────┘      │   crawl chỉ số) │
                            │              └────────┬────────┘
                            ▼                       ▼
                     ┌──────────────┐      ┌─────────────────┐
                     │  Database    │      │  Adapters mỗi   │
                     │  (MongoDB)   │      │  nền tảng       │
                     └──────────────┘      │ (API/Headless)  │
                            │              └─────────────────┘
                            ▼
                     ┌──────────────┐
                     │ File Storage │
                     │ (S3/local)   │
                     └──────────────┘
```

### Thành phần
1. **Frontend** — Dashboard quản lý, upload, lịch đăng, xem thống kê.
2. **Backend API** — REST/GraphQL, xác thực user, CRUD bài đăng, quản lý tài khoản/cookie.
3. **Queue + Worker** — Xử lý đăng video theo lịch (chạy nền), crawl chỉ số định kỳ.
4. **Platform Adapters** — Mỗi nền tảng 1 module: TikTok, YouTube, Facebook.
5. **Database (MongoDB)** — Lưu user, tài khoản, cookie, bài đăng, chỉ số. Chạy bằng Docker trên VPS (IP `139.162.39.20`).
6. **File Storage** — Lưu video gốc trước khi upload.

---

## 3. Công nghệ đề xuất

| Lớp | Lựa chọn đề xuất | Ghi chú |
|-----|------------------|---------|
| Frontend | React + Vite + TailwindCSS | UI dashboard nhanh |
| Backend | Node.js (NestJS/Express) **hoặc** Python (FastAPI) | Python hợp với automation/crawl |
| Queue | BullMQ (Redis) / Celery | Hẹn giờ + retry |
| Scheduler | node-cron / APScheduler / Queue delayed jobs | Job hẹn giờ |
| Database | MongoDB (Docker trên VPS `139.162.39.20`) | Linh hoạt schema, dễ lưu cookie/metrics dạng document |
| Storage | S3 / MinIO / ổ đĩa local | Video lớn |
| Automation | Playwright (headless browser) | Khi không có API |
| Cookie | Lưu mã hóa (AES) trong DB | Bảo mật |

> Khuyến nghị: **Backend Python (FastAPI) + Celery + Playwright** vì hệ sinh thái automation/crawl mạnh; hoặc **Node + NestJS + BullMQ + Playwright** nếu team quen JS.

---

## 4. Mô hình dữ liệu (MongoDB Collections)

> MongoDB lưu dạng **document (BSON)**, `_id` là `ObjectId`. Các quan hệ tham chiếu qua `ObjectId` (ví dụ `userId`, `videoId`). Có thể nhúng (embed) `metrics` mới nhất vào `post` để đọc nhanh, đồng thời giữ lịch sử ở collection `postMetrics`.

```
users
  _id, email, passwordHash, createdAt

platformAccounts        # mỗi tài khoản nền tảng của user
  _id, userId (ref users),
  platform (tiktok|youtube|facebook),
  accountName, cookieEncrypted,
  status (active|expired|banned), lastCheckedAt

videos                  # file gốc đã upload lên hệ thống
  _id, userId (ref users), title, description,
  filePath, thumbnail, duration, size, createdAt

posts                   # 1 lần đăng = 1 video lên 1 account
  _id, userId (ref users), videoId (ref videos),
  platformAccountId (ref platformAccounts),
  caption, hashtags: [String], scheduledAt,
  status (draft|scheduled|publishing|published|failed),
  platformPostId, publishedUrl, errorMessage, publishedAt,
  latestMetrics: { views, likes, comments, shares, collectedAt }  # snapshot

postMetrics             # lịch sử chỉ số crawl theo thời gian
  _id, postId (ref posts),
  views, likes, comments, shares, collectedAt
```

**Index gợi ý:**
- `users`: unique trên `email`.
- `platformAccounts`: `{ userId: 1, platform: 1 }`.
- `posts`: `{ status: 1, scheduledAt: 1 }` (worker quét job đến giờ), `{ userId: 1 }`.
- `postMetrics`: `{ postId: 1, collectedAt: -1 }` (vẽ biểu đồ tăng trưởng).

---

## 5. Luồng nghiệp vụ chính

### 5.1 Đăng nhập nền tảng bằng cookie
1. User vào trang "Tài khoản" → "Thêm tài khoản".
2. Chọn nền tảng → dán cookie (hoặc import file cookie JSON từ extension như EditThisCookie).
3. Backend validate cookie (mở phiên thử, gọi API/load trang profile).
4. Mã hóa cookie → lưu DB. Đánh dấu `active`.
5. Job định kỳ kiểm tra cookie còn hạn không → cảnh báo khi hết hạn.

### 5.2 Upload & lên lịch đăng
1. User upload video → lưu storage, tạo bản ghi `Video`.
2. Nhập caption, hashtag, chọn nền tảng + tài khoản, chọn giờ đăng.
3. Tạo `Post` với `status=scheduled`, `scheduled_at=...`.
4. Tạo delayed job trong queue.

### 5.3 Worker đăng video (đến giờ)
1. Job kích hoạt → load cookie → khởi tạo adapter nền tảng.
2. Upload video qua API chính thức (ưu tiên) hoặc headless browser.
3. Cập nhật `status=published`, lưu `platform_post_id`, `published_url`.
4. Nếu lỗi → `status=failed`, lưu `error_message`, retry theo policy.

### 5.4 Crawl chỉ số (view / tym / like / comment)
1. Job định kỳ (vd mỗi 1-6 giờ) duyệt các `Post` đã `published`.
2. Gọi API/scrape để lấy view, like, comment, share.
3. Lưu vào `PostMetrics` (giữ lịch sử để vẽ biểu đồ tăng trưởng).

---

## 6. Tích hợp từng nền tảng

| Nền tảng | API chính thức | Phương án cookie/automation | Chỉ số lấy được |
|----------|----------------|------------------------------|-----------------|
| **YouTube** | YouTube Data API v3 (upload + analytics) | Playwright login cookie | views, likes, comments |
| **TikTok** | Content Posting API (cần đăng ký dev) | Playwright upload | views, likes (tym), comments, shares |
| **Facebook** | Graph API (Page/Reels) | Playwright | views, reactions (like), comments, shares |

> Mỗi adapter có interface chung: `login(cookie)`, `upload(video, meta)`, `getMetrics(postId)`.

---

## 7. Giao diện (UI)

1. **Dashboard tổng quan** — tổng view/like/comment toàn bộ, biểu đồ, bài đăng gần đây.
2. **Quản lý tài khoản** — danh sách account theo nền tảng, trạng thái cookie.
3. **Upload & lên lịch** — form upload, chọn nền tảng, lịch, preview.
4. **Lịch đăng (Calendar/Queue)** — xem bài sắp đăng, sửa/hủy.
5. **Thống kê chi tiết** — bảng + biểu đồ chỉ số từng bài, lọc theo nền tảng/thời gian.
6. **Cài đặt** — tần suất crawl, thông báo, proxy.

---

## 8. Lộ trình triển khai (Roadmap)

> Trạng thái hiện tại: Phase 1–3 đã hiện thực chạy end-to-end (xem `README.md`).
> Adapter 3 nền tảng đang ở **chế độ mô phỏng** — cần thay bằng API/Playwright thật.

### Phase 1 — Nền tảng cơ bản (MVP)
- [x] Khởi tạo dự án FE + BE + DB.
- [x] Auth user, schema DB.
- [x] Thêm/lưu cookie tài khoản (mã hóa AES-256-GCM).
- [x] Upload video lên hệ thống.
- [x] Adapter YouTube (khung + mock; đăng được 1 video qua worker).

### Phase 2 — Tự động & hẹn giờ
- [x] Queue + worker, hẹn giờ đăng (worker polling MongoDB thay cho BullMQ/Redis).
- [x] Adapter TikTok + Facebook (khung + mock).
- [x] Đăng đồng loạt nhiều nền tảng.
- [x] Xử lý lỗi + retry (backoff, MAX_PUBLISH_ATTEMPTS).
- [x] TikTok: đăng THẬT bằng cookie qua Playwright (`tiktokReal.ts`).
- [ ] YouTube + Facebook: thay mock bằng tích hợp API thật.

### Phase 3 — Thống kê
- [x] Crawl chỉ số định kỳ (view/like/comment/share).
- [x] Trang dashboard + biểu đồ (Recharts).
- [x] Hiển thị trạng thái cookie (active/expired/banned).
- [ ] Job tự động cảnh báo khi cookie hết hạn.

### Phase 4 — Nâng cao
- [ ] Quản lý nhiều user/nhóm (hiện đã đa người dùng theo userId).
- [ ] Proxy theo từng tài khoản (tránh ban).
- [ ] Tự trả lời/quản lý bình luận.
- [ ] Xuất báo cáo (CSV/PDF).

---

## 9. Vấn đề kỹ thuật cần lưu ý

- **Bảo mật cookie:** mã hóa AES, không log ra, phân quyền chặt.
- **Chống ban:** dùng proxy riêng mỗi account, giả lập hành vi người dùng, giới hạn tần suất.
- **Cookie hết hạn:** cơ chế phát hiện + yêu cầu user cập nhật lại.
- **File video lớn:** upload chunk, giới hạn dung lượng, xóa sau khi đăng.
- **Rate limit API:** hàng đợi + backoff.
- **Đồng bộ múi giờ** khi hẹn giờ đăng.

---

## 10. Câu hỏi cần làm rõ trước khi code

1. Dùng **API chính thức** hay **automation/cookie** là chính? (ảnh hưởng lớn đến kiến trúc)
2. Hệ thống cho **1 người dùng** hay **nhiều người dùng (SaaS)**?
3. Số lượng tài khoản/video dự kiến (ảnh hưởng hạ tầng)?
4. Team quen **Node.js** hay **Python**?
5. Deploy ở đâu (VPS, cloud)? Có sẵn proxy chưa?
   - **Đã chốt:** MongoDB chạy bằng Docker trên VPS Ubuntu, IP `139.162.39.20` (xem `setup-mongodb.sh`).

---

## 11. Hạ tầng Database (MongoDB trên VPS)

- MongoDB chạy trong Docker container trên VPS Ubuntu `139.162.39.20`.
- Script cài đặt: **`setup-mongodb.sh`** (chạy trên VPS, cần Docker — script tự cài nếu thiếu).
- Backend kết nối qua connection string:

  ```
  mongodb://<user>:<password>@139.162.39.20:27017/social_poster?authSource=admin
  ```

- **Lưu ý bảo mật:**
  - Bật authentication (user/password), không để MongoDB mở cổng 27017 ra Internet mà không có firewall.
  - Khuyến nghị: chỉ mở 27017 cho IP của backend (firewall `ufw`), hoặc dùng VPN/SSH tunnel.
  - Đổi mật khẩu mặc định trong script trước khi chạy production.
  - Bật TLS nếu kết nối qua Internet công cộng.
