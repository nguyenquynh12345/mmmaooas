import { useEffect, useMemo, useState } from 'react';
import { X, Search, Film, CheckCircle2, Loader2 } from 'lucide-react';
import { api, apiError } from '../api/client';

export interface PickableVideo {
  _id: string;
  title: string;
  url: string;
  size?: number;
  createdAt?: string;
}

function fmtBytes(n?: number) {
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

interface Props {
  open: boolean;
  selectedId?: string;
  onClose: () => void;
  onSelect: (video: PickableVideo) => void;
}

// Modal chọn video từ thư viện media (thay cho dropdown select).
export default function MediaPickerModal({ open, selectedId, onClose, onSelect }: Props) {
  const [videos, setVideos] = useState<PickableVideo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | undefined>(selectedId);

  useEffect(() => {
    if (!open) return;
    setPicked(selectedId);
    setLoading(true);
    setError('');
    api
      .get('/videos', { params: { kind: 'video', limit: 60 } })
      .then((r) => setVideos(r.data.items))
      .catch((e) => setError(apiError(e)))
      .finally(() => setLoading(false));
  }, [open, selectedId]);

  // Đóng bằng phím Esc.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(
    () => videos.filter((v) => v.title.toLowerCase().includes(q.trim().toLowerCase())),
    [videos, q]
  );

  if (!open) return null;

  const confirm = () => {
    const v = videos.find((x) => x._id === picked);
    if (v) onSelect(v);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="flex items-center gap-2 font-semibold text-slate-800">
            <Film size={18} className="text-indigo-500" /> Chọn video từ thư viện
          </h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-slate-100 px-5 py-3">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-3 text-slate-400" />
            <input
              className="input pl-10"
              placeholder="Tìm theo tiêu đề…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-400">
              <Loader2 size={18} className="animate-spin" /> Đang tải…
            </div>
          ) : error ? (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-400">
              <Film size={28} />
              <p>{videos.length === 0 ? 'Chưa có video nào trong thư viện.' : 'Không tìm thấy video phù hợp.'}</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((v) => {
                const on = picked === v._id;
                return (
                  <button
                    type="button"
                    key={v._id}
                    onClick={() => setPicked(v._id)}
                    onDoubleClick={() => onSelect(v)}
                    className={`group overflow-hidden rounded-xl border text-left transition ${
                      on ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <div className="relative aspect-video w-full bg-slate-900">
                      <video
                        src={`${v.url}#t=0.1`}
                        preload="metadata"
                        muted
                        className="pointer-events-none h-full w-full object-cover"
                      />
                      {on && (
                        <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow">
                          <CheckCircle2 size={16} />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="truncate text-sm font-medium text-slate-800" title={v.title}>
                        {v.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">{fmtBytes(v.size)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button onClick={onClose} className="btn-ghost">
            Hủy
          </button>
          <button onClick={confirm} disabled={!picked} className="btn-primary">
            Chọn video
          </button>
        </div>
      </div>
    </div>
  );
}
