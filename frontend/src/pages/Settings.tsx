import { useEffect, useRef, useState } from 'react';
import { Database, Cpu, AlertTriangle, Cookie, FileUp, X, Loader2, Trash2, Check } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

interface CookiesStatus {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  instagram: boolean;
  updatedAt: string | null;
}

function CookiesCard() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('accounts:write');
  const [status, setStatus] = useState<CookiesStatus | null>(null);
  const [cookies, setCookies] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = () => api.get('/settings/cookies').then((r) => setStatus(r.data)).catch((e) => setError(apiError(e)));
  useEffect(() => {
    load();
  }, []);

  // Đọc file cookies.txt ngay trong trình duyệt rồi gửi text lên (giống trang Tài khoản).
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const text = (await file.text()).trim();
      if (!text) throw new Error('File rỗng');
      setCookies(text);
      setFileName(file.name);
    } catch (err) {
      setError('Không đọc được file: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const clearPicked = () => {
    setCookies('');
    setFileName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const save = async () => {
    setError('');
    setBusy(true);
    try {
      await api.put('/settings/cookies', { cookies });
      clearPicked();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm('Xóa cookie đã lưu?')) return;
    setBusy(true);
    try {
      await api.delete('/settings/cookies');
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
        <Cookie size={16} className="text-indigo-500" /> Cookie tải xuống (yt-dlp / Instagram)
      </div>
      <p className="mb-4 text-sm text-slate-600">
        Tải lên file <code className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">cookies.txt</code> (định dạng Netscape,
        xuất khi đang đăng nhập Instagram) để tải video/ảnh từ nội dung yêu cầu đăng nhập. Cookie được mã hóa AES trước khi
        lưu vào CSDL.
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {status?.configured ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <Check size={13} /> Đã cấu hình
            </span>
            <span className="text-xs text-slate-500">
              Nguồn: {status.source === 'db' ? 'CSDL' : 'file (.env)'}
              {status.instagram ? ' · có cookie Instagram' : ' · không thấy cookie Instagram'}
              {status.updatedAt ? ` · cập nhật ${new Date(status.updatedAt).toLocaleString('vi-VN')}` : ''}
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
            Chưa cấu hình
          </span>
        )}
      </div>

      {canWrite && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <FileUp size={14} /> Chọn file cookies.txt
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          {fileName && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600">
              {fileName}
              <button type="button" onClick={clearPicked} className="hover:text-indigo-800">
                <X size={12} />
              </button>
            </span>
          )}
          <button disabled={busy || !cookies} onClick={save} className="btn-primary py-1.5 text-xs">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {busy ? 'Đang lưu…' : 'Lưu cookie'}
          </button>
          {status?.configured && status.source === 'db' && (
            <button
              disabled={busy}
              onClick={remove}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 size={14} /> Xóa
            </button>
          )}
          {error && <span className="text-sm text-rose-600">{error}</span>}
        </div>
      )}
    </div>
  );
}

export default function Settings() {
  const [db, setDb] = useState<{ ok: boolean; text: string }>({ ok: false, text: '—' });

  useEffect(() => {
    api
      .get('/health/db')
      .then((r) => setDb({ ok: r.data.ping === 'ok', text: `${r.data.db} · ${r.data.dbName}` }))
      .catch(() => setDb({ ok: false, text: 'lỗi kết nối' }));
  }, []);

  return (
    <div className="max-w-2xl">
      <PageHeader title="Cài đặt" subtitle="Thông tin hệ thống và cấu hình" />

      <div className="space-y-4">
        <div className="card p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
            <Database size={16} className="text-indigo-500" /> Cơ sở dữ liệu
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span className={`h-2.5 w-2.5 rounded-full ${db.ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            MongoDB: <span className="font-medium text-slate-800">{db.text}</span>
          </div>
        </div>

        <CookiesCard />

        <div className="card p-5 text-sm text-slate-600">
          <div className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
            <Cpu size={16} className="text-indigo-500" /> Worker
          </div>
          <p>
            Tần suất đăng và crawl chỉ số cấu hình ở backend qua biến môi trường{' '}
            <code className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">PUBLISHER_INTERVAL_SEC</code> và{' '}
            <code className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">METRICS_INTERVAL_SEC</code>.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <AlertTriangle size={16} /> Lưu ý
          </div>
          <p>
            Đăng tự động bằng cookie có thể vi phạm điều khoản dịch vụ của nền tảng và dễ bị khóa tài khoản. Ưu tiên API
            chính thức khi có thể. Adapter hiện đang ở chế độ mô phỏng.
          </p>
        </div>
      </div>
    </div>
  );
}
