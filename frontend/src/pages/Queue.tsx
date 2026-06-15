import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, Ban, Trash2, RefreshCw } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader, Badge, PlatformChip, fmt } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

interface Post {
  _id: string;
  caption: string;
  status: string;
  scheduledAt: string;
  publishedUrl?: string;
  errorMessage?: string;
  videoId?: { title?: string };
  platformAccountId?: { platform?: string; accountName?: string };
  latestMetrics?: { views: number; likes: number; comments: number };
}

const STATUSES = ['', 'scheduled', 'publishing', 'published', 'failed', 'draft'];
const STATUS_VI: Record<string, string> = {
  '': 'Tất cả trạng thái',
  scheduled: 'Đã lên lịch',
  publishing: 'Đang đăng',
  published: 'Đã đăng',
  failed: 'Thất bại',
  draft: 'Nháp',
};

export default function Queue() {
  const { hasPermission } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [crawlingId, setCrawlingId] = useState<string | null>(null);

  const load = (status: string) => {
    const q = status ? `?status=${status}` : '';
    api.get(`/posts${q}`).then((r) => setPosts(r.data)).catch((e) => setError(apiError(e)));
  };
  useEffect(() => {
    load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const cancel = async (id: string) => {
    await api.post(`/posts/${id}/cancel`);
    load(filter);
  };
  const remove = async (id: string) => {
    if (!confirm('Xóa bài đăng này?')) return;
    await api.delete(`/posts/${id}`);
    load(filter);
  };
  const crawl = async (id: string) => {
    setCrawlingId(id);
    try {
      await api.post(`/metrics/posts/${id}/crawl`);
      load(filter);
    } catch (e) {
      alert(apiError(e));
    } finally {
      setCrawlingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Lịch đăng"
        subtitle="Theo dõi hàng đợi và trạng thái từng bài đăng"
        action={
          <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_VI[s]}
              </option>
            ))}
          </select>
        }
      />

      {error && <div className="mb-4 text-rose-600">{error}</div>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-medium">Video</th>
              <th className="px-5 py-3 font-medium">Nền tảng</th>
              <th className="px-5 py-3 font-medium">Lịch đăng</th>
              <th className="px-5 py-3 font-medium">Trạng thái</th>
              <th className="px-5 py-3 font-medium">Chỉ số</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {posts.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-slate-400">Chưa có bài đăng.</td>
              </tr>
            )}
            {posts.map((p) => (
              <tr key={p._id} className="border-b border-slate-50 align-top transition hover:bg-slate-50/60 last:border-0">
                <td className="px-5 py-3.5">
                  <Link to={`/posts/${p._id}`} className="font-medium text-indigo-600 hover:underline">
                    {p.videoId?.title ?? '(video)'}
                  </Link>
                  {p.caption && <div className="mt-0.5 line-clamp-1 text-xs text-slate-400">{p.caption}</div>}
                </td>
                <td className="px-5 py-3.5">
                  <PlatformChip platform={p.platformAccountId?.platform} />
                  <div className="mt-0.5 text-xs text-slate-400">{p.platformAccountId?.accountName}</div>
                </td>
                <td className="px-5 py-3.5 text-slate-600">{new Date(p.scheduledAt).toLocaleString('vi-VN')}</td>
                <td className="px-5 py-3.5">
                  <Badge status={p.status} />
                  {p.status === 'failed' && p.errorMessage && (
                    <div className="mt-1 max-w-[180px] text-xs text-rose-500">{p.errorMessage}</div>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  {p.latestMetrics ? (
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Eye size={13} /> {fmt(p.latestMetrics.views)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Heart size={13} /> {fmt(p.latestMetrics.likes)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {p.status === 'published' && hasPermission('metrics:read') && (
                    <button
                      onClick={() => crawl(p._id)}
                      disabled={crawlingId === p._id}
                      className="mr-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-50"
                    >
                      <RefreshCw size={14} className={crawlingId === p._id ? 'animate-spin' : ''} />
                      {crawlingId === p._id ? 'Đang crawl…' : 'Crawl'}
                    </button>
                  )}
                  {['scheduled', 'draft', 'failed'].includes(p.status) && hasPermission('posts:write') && (
                    <button
                      onClick={() => cancel(p._id)}
                      className="mr-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-amber-600 transition hover:bg-amber-50"
                    >
                      <Ban size={14} /> Hủy
                    </button>
                  )}
                  {hasPermission('posts:write') && (
                    <button
                      onClick={() => remove(p._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 size={14} /> Xóa
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
