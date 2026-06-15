#!/usr/bin/env bash
#
# setup-mongodb.sh
# Dựng MongoDB bằng Docker trên VPS Ubuntu (IP: 139.162.39.20).
# Chạy trên chính VPS với quyền sudo:  sudo bash setup-mongodb.sh
#
set -euo pipefail

# ===================== CẤU HÌNH (sửa trước khi chạy) =====================
MONGO_VERSION="7.0"                 # phiên bản MongoDB
CONTAINER_NAME="mongodb"
MONGO_PORT="27017"                  # cổng map ra host
MONGO_DB="social_poster"            # database mặc định cho app

# !!! ĐỔI mật khẩu này trước khi chạy production !!!
MONGO_ROOT_USER="admin"
MONGO_ROOT_PASS="change_me_strong_password"

DATA_DIR="/opt/mongodb/data"        # thư mục lưu dữ liệu (persistent volume)
VPS_IP="139.162.39.20"              # IP công khai của VPS (dùng cho connection string)

# Chỉ cho phép IP này kết nối tới cổng MongoDB qua firewall.
# Để trống ("") nếu muốn mở cho mọi IP (KHÔNG khuyến nghị).
ALLOWED_BACKEND_IP=""
# =========================================================================

echo "==> Kiểm tra quyền root..."
if [[ "${EUID}" -ne 0 ]]; then
  echo "Vui lòng chạy bằng sudo: sudo bash setup-mongodb.sh" >&2
  exit 1
fi

# ----------------------- Cài Docker nếu chưa có -------------------------
if ! command -v docker >/dev/null 2>&1; then
  echo "==> Docker chưa có, đang cài đặt..."
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
    | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
  systemctl enable --now docker
else
  echo "==> Docker đã được cài: $(docker --version)"
fi

# ----------------------- Chuẩn bị thư mục dữ liệu -----------------------
echo "==> Tạo thư mục dữ liệu: ${DATA_DIR}"
mkdir -p "${DATA_DIR}"

# ----------------------- Xóa container cũ nếu có ------------------------
if docker ps -a --format '{{.Names}}' | grep -qw "${CONTAINER_NAME}"; then
  echo "==> Phát hiện container '${CONTAINER_NAME}' cũ, đang gỡ bỏ..."
  docker rm -f "${CONTAINER_NAME}"
fi

# ----------------------- Chạy MongoDB container -------------------------
echo "==> Khởi chạy MongoDB ${MONGO_VERSION}..."
docker run -d \
  --name "${CONTAINER_NAME}" \
  --restart unless-stopped \
  -p "${MONGO_PORT}:27017" \
  -e MONGO_INITDB_ROOT_USERNAME="${MONGO_ROOT_USER}" \
  -e MONGO_INITDB_ROOT_PASSWORD="${MONGO_ROOT_PASS}" \
  -e MONGO_INITDB_DATABASE="${MONGO_DB}" \
  -v "${DATA_DIR}:/data/db" \
  "mongo:${MONGO_VERSION}"

echo "==> Chờ MongoDB khởi động..."
for i in $(seq 1 30); do
  if docker exec "${CONTAINER_NAME}" mongosh --quiet \
      -u "${MONGO_ROOT_USER}" -p "${MONGO_ROOT_PASS}" \
      --authenticationDatabase admin \
      --eval "db.adminCommand('ping')" >/dev/null 2>&1; then
    echo "==> MongoDB đã sẵn sàng."
    break
  fi
  sleep 2
  if [[ "${i}" -eq 30 ]]; then
    echo "MongoDB không phản hồi sau 60s. Kiểm tra log: docker logs ${CONTAINER_NAME}" >&2
    exit 1
  fi
done

# ----------------------- Tạo index cho app ------------------------------
echo "==> Tạo index cho database '${MONGO_DB}'..."
docker exec -i "${CONTAINER_NAME}" mongosh --quiet \
  -u "${MONGO_ROOT_USER}" -p "${MONGO_ROOT_PASS}" \
  --authenticationDatabase admin <<EOF
const db = db.getSiblingDB("${MONGO_DB}");
db.users.createIndex({ email: 1 }, { unique: true });
db.platformAccounts.createIndex({ userId: 1, platform: 1 });
db.posts.createIndex({ status: 1, scheduledAt: 1 });
db.posts.createIndex({ userId: 1 });
db.postMetrics.createIndex({ postId: 1, collectedAt: -1 });
print("Index đã tạo xong.");
EOF

# ----------------------- Cấu hình firewall (tùy chọn) -------------------
if command -v ufw >/dev/null 2>&1; then
  if [[ -n "${ALLOWED_BACKEND_IP}" ]]; then
    echo "==> Mở cổng ${MONGO_PORT} chỉ cho IP ${ALLOWED_BACKEND_IP}..."
    ufw allow from "${ALLOWED_BACKEND_IP}" to any port "${MONGO_PORT}" proto tcp || true
  else
    echo "==> CẢNH BÁO: ALLOWED_BACKEND_IP trống — cổng ${MONGO_PORT} có thể mở ra Internet."
    echo "    Khuyến nghị đặt ALLOWED_BACKEND_IP hoặc chặn cổng qua firewall."
  fi
fi

# ----------------------- Hoàn tất ---------------------------------------
cat <<INFO

============================================================
 MongoDB đã chạy thành công bằng Docker.
============================================================
 Container : ${CONTAINER_NAME}
 Version   : mongo:${MONGO_VERSION}
 Cổng      : ${MONGO_PORT}
 Database  : ${MONGO_DB}
 Data dir  : ${DATA_DIR}

 Connection string (dùng cho backend):

   mongodb://${MONGO_ROOT_USER}:${MONGO_ROOT_PASS}@${VPS_IP}:${MONGO_PORT}/${MONGO_DB}?authSource=admin

 Lệnh hữu ích:
   docker logs -f ${CONTAINER_NAME}        # xem log
   docker restart ${CONTAINER_NAME}        # khởi động lại
   docker exec -it ${CONTAINER_NAME} mongosh -u ${MONGO_ROOT_USER} -p

 LƯU Ý BẢO MẬT:
   - ĐỔI mật khẩu mặc định (MONGO_ROOT_PASS) trước khi dùng thật.
   - Chỉ mở cổng 27017 cho IP backend (đặt ALLOWED_BACKEND_IP).
   - Cân nhắc bật TLS nếu kết nối qua Internet công cộng.
============================================================
INFO
