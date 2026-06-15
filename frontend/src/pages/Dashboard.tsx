import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Eye, Heart, MessageCircle, Send, type LucideIcon } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader, Badge, fmt } from '../components/ui';

interface Summary {
  totals: { views: number; likes: number; comments: number; shares: number; publishedCount: number };
  byStatus: Record<string, number>;
  byPlatform: { _id: string; views: number; likes: number; posts: number }[];
}

const PLATFORM_LABEL: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook' };

function StatCard({ label, value, icon: Icon, gradient }: { label: string; value: number; icon: LucideIcon; gradient: string }) {
  return (
    <div className="card relative overflow-hidden p-5">
      <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-10 ${gradient}`} />
      <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-white ${gradient}`}>
        <Icon size={18} />
      </div>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">{fmt(value)}</div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/metrics/summary').then((r) => setData(r.data)).catch((e) => setError(apiError(e)));
  }, []);

  if (error) return <div className="text-rose-600">{error}</div>;
  if (!data) return <div className="text-slate-400">Đang tải…</div>;

  const chartData = data.byPlatform.map((p) => ({
    platform: PLATFORM_LABEL[p._id] ?? p._id,
    views: p.views,
    likes: p.likes,
  }));

  return (
    <div>
      <PageHeader title="Tổng quan" subtitle="Hiệu suất các kênh của bạn trên mọi nền tảng" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Tổng lượt xem" value={data.totals.views} icon={Eye} gradient="bg-gradient-to-br from-indigo-500 to-violet-500" />
        <StatCard label="Tổng tym/like" value={data.totals.likes} icon={Heart} gradient="bg-gradient-to-br from-rose-500 to-pink-500" />
        <StatCard label="Tổng bình luận" value={data.totals.comments} icon={MessageCircle} gradient="bg-gradient-to-br from-emerald-500 to-teal-500" />
        <StatCard label="Tổng chia sẻ" value={data.totals.shares} icon={Send} gradient="bg-gradient-to-br from-amber-500 to-orange-500" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-3">
          <h2 className="mb-4 font-semibold text-slate-800">Chỉ số theo nền tảng</h2>
          {chartData.length === 0 ? (
            <div className="flex h-[280px] items-center justify-center text-sm text-slate-400">Chưa có dữ liệu.</div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="platform" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }}
                  cursor={{ fill: '#f1f5f9' }}
                />
                <Bar dataKey="views" fill="#6366f1" name="Lượt xem" radius={[6, 6, 0, 0]} />
                <Bar dataKey="likes" fill="#f43f5e" name="Like" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold text-slate-800">Bài đăng theo trạng thái</h2>
          <ul className="space-y-3">
            {Object.entries(data.byStatus).length === 0 && <li className="text-sm text-slate-400">Chưa có bài đăng.</li>}
            {Object.entries(data.byStatus).map(([status, count]) => (
              <li key={status} className="flex items-center justify-between">
                <Badge status={status} />
                <span className="text-lg font-bold text-slate-900">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
