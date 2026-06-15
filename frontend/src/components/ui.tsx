import type { ReactNode } from 'react';

// Meta hiển thị cho từng nền tảng.
export const PLATFORM_META: Record<string, { label: string; emoji: string; ring: string; text: string }> = {
  youtube: { label: 'YouTube', emoji: '▶️', ring: 'bg-red-50 text-red-600', text: 'text-red-600' },
  tiktok: { label: 'TikTok', emoji: '🎵', ring: 'bg-slate-100 text-slate-800', text: 'text-slate-800' },
  facebook: { label: 'Facebook', emoji: '📘', ring: 'bg-blue-50 text-blue-600', text: 'text-blue-600' },
};

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  expired: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  banned: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  draft: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  scheduled: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  publishing: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  published: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  failed: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};

const STATUS_LABEL: Record<string, string> = {
  active: 'Hoạt động',
  expired: 'Hết hạn',
  banned: 'Bị khóa',
  draft: 'Nháp',
  scheduled: 'Đã lên lịch',
  publishing: 'Đang đăng',
  published: 'Đã đăng',
  failed: 'Thất bại',
};

export function Badge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-600 ring-slate-500/20'
      }`}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function PlatformChip({ platform }: { platform?: string }) {
  const m = PLATFORM_META[platform ?? ''] ?? { label: platform ?? '—', emoji: '🌐', ring: 'bg-slate-100 text-slate-600' };
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs ${m.ring}`}>{m.emoji}</span>
      {m.label}
    </span>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function fmt(n: number) {
  return n.toLocaleString('vi-VN');
}
