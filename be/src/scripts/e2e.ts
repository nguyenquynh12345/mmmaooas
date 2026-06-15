// Test end-to-end toàn bộ luồng nghiệp vụ qua HTTP.
// Yêu cầu server đang chạy. Chạy: npm run e2e
const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';

function log(...a: unknown[]) {
  console.log('•', ...a);
}

async function api(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  return data;
}

async function main() {
  const email = `e2e_${Date.now()}@test.local`;
  const password = 'secret123';

  // 1. Đăng ký
  const reg = await api('POST', '/api/auth/register', undefined, { email, password });
  const token = reg.token as string;
  log('Đăng ký OK:', reg.user.email);

  // 2. Thêm tài khoản nền tảng (cookie)
  const acc = await api('POST', '/api/accounts', token, {
    platform: 'youtube',
    accountName: 'Kênh test',
    cookie: 'SESSION=fake-cookie-value-123',
  });
  log('Thêm account OK:', acc.platform, acc.status);

  // 3. Upload video (multipart qua fetch + FormData)
  const form = new FormData();
  const fakeVideo = new Blob([new Uint8Array(1024)], { type: 'video/mp4' });
  form.append('file', fakeVideo, 'test.mp4');
  form.append('title', 'Video test e2e');
  const upRes = await fetch(BASE + '/api/videos', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!upRes.ok) throw new Error(`upload → ${upRes.status}: ${await upRes.text()}`);
  const video = await upRes.json();
  log('Upload video OK:', video.title, `(${video.size} bytes)`);

  // 4. Tạo bài đăng (đăng ngay)
  const posts = await api('POST', '/api/posts', token, {
    videoId: video._id,
    platformAccountIds: [acc.id],
    caption: 'Xin chào từ e2e test',
    hashtags: ['test', 'demo'],
  });
  const postId = posts[0]._id as string;
  log('Tạo post OK:', postId, posts[0].status);

  // 4b. Kiểm tra thư viện media (url + số bài dùng)
  const media = await api('GET', '/api/videos', token);
  const mv = media.find((x: { _id: string }) => x._id === video._id);
  if (!mv?.url || mv.postCount < 1) throw new Error('Media list thiếu url/postCount: ' + JSON.stringify(mv));
  log('Media list OK:', mv.url, '| postCount =', mv.postCount);

  // 5. Chờ worker đăng
  let published = false;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const p = await api('GET', `/api/posts/${postId}`, token);
    if (p.status === 'published') {
      log('Đã đăng:', p.publishedUrl);
      published = true;
      break;
    }
    if (p.status === 'failed') throw new Error('Đăng thất bại: ' + p.errorMessage);
  }
  if (!published) throw new Error('Hết thời gian chờ đăng bài');

  // 5b. Crawl thủ công (nút "Crawl ngay")
  const crawled = await api('POST', `/api/metrics/posts/${postId}/crawl`, token);
  log('Crawl thủ công OK:', JSON.stringify(crawled.latestMetrics));

  // 5c. Sửa tay link → tự trích platformPostId
  const fixed = await api('PATCH', `/api/posts/${postId}/link`, token, {
    publishedUrl: 'https://www.tiktok.com/@user901488086/video/7650205241895341333',
  });
  if (fixed.platformPostId !== '7650205241895341333') throw new Error('Trích ID từ link sai: ' + fixed.platformPostId);
  log('Sửa link OK → platformPostId =', fixed.platformPostId);

  // 6. Chờ crawl chỉ số
  let hasMetrics = false;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const history = await api('GET', `/api/metrics/posts/${postId}/history`, token);
    if (history.length > 0) {
      log('Chỉ số đã crawl:', JSON.stringify(history[history.length - 1]));
      hasMetrics = true;
      break;
    }
  }
  if (!hasMetrics) throw new Error('Hết thời gian chờ crawl chỉ số');

  // 7. Dashboard summary
  const summary = await api('GET', '/api/metrics/summary', token);
  log('Summary:', JSON.stringify(summary.totals), '| byStatus:', JSON.stringify(summary.byStatus));

  console.log('\n✅ E2E THÀNH CÔNG');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n❌ E2E THẤT BẠI:', err.message ?? err);
  process.exit(1);
});
