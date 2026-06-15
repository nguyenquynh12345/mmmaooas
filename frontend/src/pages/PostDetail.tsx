import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Eye, Heart, MessageCircle, Send, RefreshCw, Pencil, Check, X, type LucideIcon } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api, apiError } from '../api/client';
import { Badge, PlatformChip, fmt } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

interface Post {
  _id: string;
  caption: string;
  hashtags: string[];
  status: string;
  publishedUrl?: string;
  publishedAt?: string;
  videoId?: { title?: string };
  platformAccountId?: { platform?: string; accountName?: string };
  latestMetrics?: { views: number; likes: number; comments: number; shares: number };
}
interface Metric {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  collectedAt: string;
}

function Metric4({ label, value, icon: Icon, color }: { label: string; value: number; icon: LucideIcon; color: string }) {
  return (
    <div className="card p-4">
      <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>
        <Icon size={16} />
      </div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-bold text-slate-900">{fmt(value)}</div>
    </div>
  );
}

export default function PostDetail() {
  const { hasPermission } = useAuth();
  const { id } = useParams();
  const [post, setPost] = useState<Post | null>(null);
  const [history, setHistory] = useState<Metric[]>([]);
  const [error, setError] = useState('');
  const [crawling, setCrawling] = useState(false);
  const [editingLink, setEditingLink] = useState(false);
  const [linkValue, setLinkValue] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const load = useCallback(() => {
    api.get(`/posts/${id}`).then((r) => setPost(r.data)).catch((e) => setError(apiError(e)));
    api.get(`/metrics/posts/${id}/history`).then((r) => setHistory(r.data)).catch(() => {});
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const crawl = async () => {
    setCrawling(true);
    try {
      await api.post(`/metrics/posts/${id}/crawl`);
      load();
    } catch (e) {
      alert(apiError(e));
    } finally {
      setCrawling(false);
    }
  };

  const saveLink = async () => {
    setSavingLink(true);
    try {
      await api.patch(`/posts/${id}/link`, { publishedUrl: linkValue.trim() });
      setEditingLink(false);
      load();
    } catch (e) {
      alert(apiError(e));
    } finally {
      setSavingLink(false);
    }
  };

  if (error) return <div className="text-rose-600">{error}</div>;
  if (!post) return <div className="text-slate-400">Đang tải…</div>;

  const chartData = history.map((m) => ({
    time: new Date(m.collectedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
    views: m.views,
    likes: m.likes,
    comments: m.comments,
  }));

  return (
    <div className="max-w-4xl">
      <Link to="/queue" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-indigo-600">
        <ArrowLeft size={16} /> Lịch đăng
      </Link>

      <div className="mt-3 mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{post.videoId?.title ?? 'Bài đăng'}</h1>
        <Badge status={post.status} />
        {post.status === 'published' && hasPermission('metrics:read') && (
          <button onClick={crawl} disabled={crawling} className="btn-ghost ml-auto !py-2 !text-xs">
            <RefreshCw size={14} className={crawling ? 'animate-spin' : ''} />
            {crawling ? 'Đang crawl…' : 'Crawl ngay'}
          </button>
        )}
      </div>

      <div className="card mb-6 p-4 text-sm">
        <div className="flex flex-wrap items-center gap-4">
          <PlatformChip platform={post.platformAccountId?.platform} />
          <span className="text-slate-400">·</span>
          <span className="text-slate-600">{post.platformAccountId?.accountName}</span>
          {post.publishedUrl && !editingLink && (
            <>
              <span className="text-slate-400">·</span>
              <a
                href={post.publishedUrl}
                target="_blank"
                className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:underline"
              >
                Xem bài đăng <ExternalLink size={14} />
              </a>
            </>
          )}
          {post.status === 'published' && !editingLink && hasPermission('posts:write') && (
            <button
              onClick={() => {
                setLinkValue(post.publishedUrl ?? '');
                setEditingLink(true);
              }}
              className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600"
            >
              <Pencil size={13} /> Sửa link
            </button>
          )}
        </div>

        {editingLink && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              className="input flex-1 font-mono text-xs"
              placeholder="https://www.tiktok.com/@user/video/123…"
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
            />
            <button onClick={saveLink} disabled={savingLink || !linkValue.trim()} className="btn-primary !py-2 !text-xs">
              <Check size={14} /> Lưu
            </button>
            <button onClick={() => setEditingLink(false)} className="btn-ghost !py-2 !text-xs">
              <X size={14} /> Hủy
            </button>
          </div>
        )}
        {editingLink && (
          <p className="mt-2 text-xs text-slate-400">
            Dán link bài đăng (dạng <code>.../video/&lt;id&gt;</code>). ID nền tảng sẽ tự lấy từ link.
          </p>
        )}
      </div>

      {post.latestMetrics && (
        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Metric4 label="Lượt xem" value={post.latestMetrics.views} icon={Eye} color="bg-indigo-100 text-indigo-600" />
          <Metric4 label="Like" value={post.latestMetrics.likes} icon={Heart} color="bg-rose-100 text-rose-600" />
          <Metric4 label="Bình luận" value={post.latestMetrics.comments} icon={MessageCircle} color="bg-emerald-100 text-emerald-600" />
          <Metric4 label="Chia sẻ" value={post.latestMetrics.shares} icon={Send} color="bg-amber-100 text-amber-600" />
        </div>
      )}

      <div className="card p-5">
        <h2 className="mb-4 font-semibold text-slate-800">Tăng trưởng theo thời gian</h2>
        {chartData.length === 0 ? (
          <div className="flex h-[320px] items-center justify-center text-sm text-slate-400">
            Chưa có dữ liệu chỉ số (chờ worker crawl).
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
              <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }} />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              <Line type="monotone" dataKey="views" stroke="#6366f1" strokeWidth={2} dot={false} name="Lượt xem" />
              <Line type="monotone" dataKey="likes" stroke="#f43f5e" strokeWidth={2} dot={false} name="Like" />
              <Line type="monotone" dataKey="comments" stroke="#10b981" strokeWidth={2} dot={false} name="Bình luận" />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
