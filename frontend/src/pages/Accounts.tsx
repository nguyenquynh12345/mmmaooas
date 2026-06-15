import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Loader2, KeyRound, FileUp, X } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader, Badge, PlatformChip } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

interface Account {
  id: string;
  platform: string;
  accountName: string;
  status: string;
  lastCheckedAt: string | null;
}

const PLATFORMS = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'facebook', label: 'Facebook' },
];

export default function Accounts() {
  const { hasPermission } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [platform, setPlatform] = useState('youtube');
  const [accountName, setAccountName] = useState('');
  const [cookie, setCookie] = useState('');
  const [cookieFileName, setCookieFileName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = () => api.get('/accounts').then((r) => setAccounts(r.data)).catch((e) => setError(apiError(e)));
  useEffect(() => {
    load();
  }, []);

  // Đọc file cookie (.txt/.json) ngay trong trình duyệt và điền vào ô cookie.
  const onCookieFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const text = (await file.text()).trim();
      if (!text) throw new Error('File rỗng');
      setCookie(text);
      setCookieFileName(file.name);
    } catch (err) {
      setError('Không đọc được file: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const clearCookie = () => {
    setCookie('');
    setCookieFileName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/accounts', { platform, accountName, cookie });
      setAccountName('');
      clearCookie();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Xóa tài khoản này?')) return;
    await api.delete(`/accounts/${id}`);
    load();
  };

  return (
    <div>
      <PageHeader title="Quản lý tài khoản" subtitle="Kết nối kênh bằng cookie — cookie được mã hóa AES trước khi lưu" />

      {hasPermission('accounts:write') && (
        <form onSubmit={add} className="card mb-6 p-5">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
            <KeyRound size={16} className="text-indigo-500" /> Thêm tài khoản mới
          </div>
          <div className="grid gap-4 md:grid-cols-4 md:items-end">
            <div>
              <label className="label">Nền tảng</label>
              <select className="input" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                {PLATFORMS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Tên kênh/tài khoản</label>
              <input className="input" value={accountName} onChange={(e) => setAccountName(e.target.value)} required />
            </div>
            <div className="md:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label mb-0">Cookie</span>
                <div className="flex items-center gap-2">
                  {cookieFileName && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600">
                      {cookieFileName}
                      <button type="button" onClick={clearCookie} className="hover:text-indigo-800">
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  >
                    <FileUp size={13} /> Tải file .txt
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.json,text/plain,application/json"
                    className="hidden"
                    onChange={(e) => onCookieFile(e.target.files?.[0])}
                  />
                </div>
              </div>
              <textarea
                className="input min-h-[44px] resize-y font-mono text-xs"
                rows={1}
                value={cookie}
                onChange={(e) => {
                  setCookie(e.target.value);
                  if (cookieFileName) setCookieFileName('');
                }}
                placeholder="Dán chuỗi/JSON cookie, hoặc tải file .txt…"
                required
              />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button disabled={busy} className="btn-primary">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              {busy ? 'Đang lưu…' : 'Thêm tài khoản'}
            </button>
            {error && <span className="text-sm text-rose-600">{error}</span>}
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-medium">Nền tảng</th>
              <th className="px-5 py-3 font-medium">Tên</th>
              <th className="px-5 py-3 font-medium">Trạng thái</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-slate-400">Chưa có tài khoản nào.</td>
              </tr>
            )}
            {accounts.map((a) => (
              <tr key={a.id} className="border-b border-slate-50 transition hover:bg-slate-50/60 last:border-0">
                <td className="px-5 py-3.5">
                  <PlatformChip platform={a.platform} />
                </td>
                <td className="px-5 py-3.5 font-medium text-slate-700">{a.accountName}</td>
                <td className="px-5 py-3.5">
                  <Badge status={a.status} />
                </td>
                <td className="px-5 py-3.5 text-right">
                  {hasPermission('accounts:write') && (
                    <button
                      onClick={() => remove(a.id)}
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
