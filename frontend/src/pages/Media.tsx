import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Film, Image as ImageIcon, Send, Play, X, ChevronLeft, ChevronRight, CheckCircle2, ListChecks } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader } from '../components/ui';
import AddMedia from '../components/AddMedia';
import { useAuth } from '../auth/AuthContext';

type Kind = 'video' | 'image';

interface Media {
  _id: string;
  kind: Kind;
  title: string;
  url: string;
  thumbUrl: string;
  size?: number;
  createdAt: string;
  postCount: number;
}

interface PageData {
  items: Media[];
  total: number;
  page: number;
  pages: number;
}

function fmtBytes(n?: number) {
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const LIMIT = 12;

export default function Media() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<Kind>('video');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageData>({ items: [], total: 0, page: 1, pages: 1 });
  const [error, setError] = useState('');
  const [active, setActive] = useState<Media | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const load = (kind: Kind, p: number) =>
    api
      .get('/videos', { params: { kind, page: p, limit: LIMIT } })
      .then((r) => setData(r.data))
      .catch((e) => setError(apiError(e)));

  useEffect(() => {
    setError('');
    setSelected(new Set()); // đổi tab/trang thì bỏ chọn
    load(tab, page);
  }, [tab, page]);

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allOnPageSelected = data.items.length > 0 && data.items.every((v) => selected.has(v._id));
  const toggleSelectAllOnPage = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) data.items.forEach((v) => next.delete(v._id));
      else data.items.forEach((v) => next.add(v._id));
      return next;
    });

  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  const bulkDelete = async () => {
    if (!selected.size) return;
    if (!confirm(`Xóa ${selected.size} mục đã chọn?`)) return;
    try {
      const r = await api.post('/videos/bulk-delete', { ids: [...selected] });
      setSelected(new Set());
      const newPages = Math.max(1, Math.ceil((data.total - r.data.deleted) / LIMIT));
      if (page > newPages) setPage(newPages);
      else load(tab, page);
      if (r.data.skipped > 0) {
        setError(`Đã xóa ${r.data.deleted} mục. ${r.data.skipped} mục đang được dùng bởi bài đăng nên được giữ lại.`);
      }
    } catch (e) {
      alert(apiError(e));
    }
  };

  // Sau khi thêm media: nếu đang ở trang đầu thì reload, không thì về trang đầu.
  const refresh = () => {
    if (page === 1) load(tab, 1);
    else setPage(1);
  };

  const switchTab = (k: Kind) => {
    if (k === tab) return;
    setTab(k);
    setPage(1);
  };

  const remove = async (v: Media) => {
    if (v.postCount > 0) return;
    if (!confirm(`Xóa "${v.title}"?`)) return;
    try {
      await api.delete(`/videos/${v._id}`);
      // Nếu xóa item cuối của trang hiện tại, lùi về trang trước.
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else load(tab, page);
    } catch (e) {
      alert(apiError(e));
    }
  };

  const isVideo = tab === 'video';

  return (
    <div>
      <PageHeader title="Thư viện Media" subtitle="Quản lý video và ảnh đã tải lên hệ thống" />

      {/* Tabs + nút chọn nhiều */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {([
            { k: 'video' as Kind, label: 'Video', icon: Film },
            { k: 'image' as Kind, label: 'Ảnh', icon: ImageIcon },
          ]).map(({ k, label, icon: Icon }) => (
            <button
              key={k}
              onClick={() => switchTab(k)}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                tab === k ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

      </div>

      {/* Thêm media */}
      {hasPermission('videos:write') && (
        <div className="mb-6">
          <AddMedia key={tab} kind={tab} onDone={refresh} />
        </div>
      )}

      {error && <div className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>}
    {hasPermission('videos:write') && data.items.length > 0 &&
          (selectMode ? (
            <button
              onClick={exitSelect}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <X size={15} /> Xong
            </button>
          ) : (
            <button
              onClick={() => setSelectMode(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <ListChecks size={15} /> Chọn nhiều
            </button>
          ))}

      {selectMode && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3">
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAllOnPage} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
              Chọn cả trang
            </label>
            <span className="text-sm text-slate-500">Đã chọn {selected.size}</span>
          </div>
          <button
            onClick={bulkDelete}
            disabled={selected.size === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={15} /> Xóa đã chọn ({selected.size})
          </button>
        </div>
      )}
      {/* Lưới */}
      {data.items.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 py-14 text-slate-400">
          {isVideo ? <Film size={32} /> : <ImageIcon size={32} />}
          <p>Chưa có {isVideo ? 'video' : 'ảnh'} nào.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((v) => {
              const picked = selected.has(v._id);
              return (
              <div key={v._id} className={`card overflow-hidden transition ${selectMode && picked ? 'ring-2 ring-indigo-500' : ''}`}>
                <button
                  type="button"
                  onClick={() => (selectMode ? toggleSelect(v._id) : setActive(v))}
                  className="group relative block aspect-video w-full bg-slate-900"
                  title={selectMode ? 'Bấm để chọn' : isVideo ? 'Bấm để xem video' : 'Bấm để xem ảnh'}
                >
                  {v.kind === 'image' ? (
                    <img src={v.thumbUrl} alt={v.title} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <video src={`${v.url}#t=0.1`} preload="metadata" muted className="pointer-events-none h-full w-full object-cover" />
                  )}
                  {isVideo && !selectMode && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/40">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition group-hover:scale-110">
                        <Play size={20} className="ml-0.5" fill="currentColor" />
                      </span>
                    </span>
                  )}
                  {selectMode && (
                    <span className={`absolute inset-0 transition ${picked ? 'bg-indigo-600/30' : 'bg-black/0 group-hover:bg-black/20'}`}>
                      <span
                        className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-md border-2 ${
                          picked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-white bg-white/70'
                        }`}
                      >
                        {picked && <CheckCircle2 size={16} />}
                      </span>
                    </span>
                  )}
                </button>
                <div className="p-4">
                  <div className="truncate font-semibold text-slate-800" title={v.title}>
                    {v.title}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                    <span>{fmtBytes(v.size)}</span>
                    <span>·</span>
                    <span>{new Date(v.createdAt).toLocaleDateString('vi-VN')}</span>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    {v.postCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-600">
                        <Send size={12} /> {v.postCount} bài đăng
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Chưa dùng</span>
                    )}

                    <div className="flex items-center gap-2">
                      {isVideo && (
                        <Link to="/upload" className="text-xs font-medium text-indigo-600 hover:underline">
                          Đăng
                        </Link>
                      )}
                      {hasPermission('videos:write') && (
                        <button
                          onClick={() => remove(v)}
                          disabled={v.postCount > 0}
                          title={v.postCount > 0 ? 'Đang được dùng bởi bài đăng' : 'Xóa'}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
                        >
                          <Trash2 size={13} /> Xóa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          {/* Phân trang */}
          {data.pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} /> Trước
              </button>
              <span className="text-sm text-slate-500">
                Trang {data.page}/{data.pages} · {data.total} mục
              </span>
              <button
                onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
                disabled={page >= data.pages}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sau <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Modal xem media */}
      {active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          onClick={() => setActive(null)}
        >
          <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <span className="truncate font-medium">{active.title}</span>
              <button onClick={() => setActive(null)} className="rounded-lg p-1.5 hover:bg-white/10">
                <X size={20} />
              </button>
            </div>
            {active.kind === 'image' ? (
              <img src={active.url} alt={active.title} className="max-h-[75vh] w-full rounded-xl bg-black object-contain" />
            ) : (
              <video src={active.url} controls autoPlay className="max-h-[75vh] w-full rounded-xl bg-black" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
