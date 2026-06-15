import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Film, Send, Loader2, CheckCircle2, FolderOpen } from 'lucide-react';
import { api, apiError } from '../api/client';
import { PageHeader, PLATFORM_META } from '../components/ui';
import MediaPickerModal, { type PickableVideo } from '../components/MediaPickerModal';

interface Account {
  id: string;
  platform: string;
  accountName: string;
}

export default function Upload() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [videoId, setVideoId] = useState('');
  const [pickedTitle, setPickedTitle] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/accounts').then((r) => setAccounts(r.data));
  }, []);

  const toggleAccount = (id: string) =>
    setSelectedAccounts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/posts', {
        videoId,
        platformAccountIds: selectedAccounts,
        caption,
        hashtags: hashtags
          .split(/[,\s]+/)
          .map((h) => h.replace(/^#/, '').trim())
          .filter(Boolean),
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      });
      navigate('/queue');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Lên lịch đăng"
        subtitle="Chọn video có sẵn trong thư viện rồi chọn nền tảng và thời điểm đăng"
      />

      <form onSubmit={createPost} className="card p-6">
        <h2 className="mb-4 font-semibold text-slate-800">Chọn video & nền tảng</h2>

        <label className="label">Video</label>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={`mb-4 flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 ${
            videoId ? 'border-indigo-300 bg-indigo-50/50' : 'border-slate-200'
          }`}
        >
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${videoId ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
            <Film size={18} />
          </span>
          <span className="min-w-0 flex-1">
            {videoId ? (
              <span className="block truncate text-sm font-medium text-slate-800">{pickedTitle}</span>
            ) : (
              <span className="block text-sm text-slate-500">Chọn video từ thư viện…</span>
            )}
          </span>
          <span className="flex items-center gap-1 text-xs font-medium text-indigo-600">
            <FolderOpen size={14} /> {videoId ? 'Đổi' : 'Mở thư viện'}
          </span>
        </button>

        <label className="label">Đăng lên nền tảng (chọn nhiều để đăng đồng loạt)</label>
        <div className="mb-4 space-y-3">
          {Object.entries(PLATFORM_META).map(([key, m]) => {
            const list = accounts.filter((a) => a.platform === key);
            const allOn = list.length > 0 && list.every((a) => selectedAccounts.includes(a.id));
            return (
              <div key={key} className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs ${m.ring}`}>{m.emoji}</span>
                    {m.label}
                  </span>
                  {list.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAccounts((prev) =>
                          allOn
                            ? prev.filter((id) => !list.some((a) => a.id === id))
                            : [...new Set([...prev, ...list.map((a) => a.id)])]
                        )
                      }
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      {allOn ? 'Bỏ chọn' : 'Chọn tất cả'}
                    </button>
                  )}
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Chưa có tài khoản —{' '}
                    <Link to="/accounts" className="font-medium text-indigo-600 hover:underline">
                      thêm tài khoản
                    </Link>
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {list.map((a) => {
                      const active = selectedAccounts.includes(a.id);
                      return (
                        <button
                          type="button"
                          key={a.id}
                          onClick={() => toggleAccount(a.id)}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm transition ${
                            active ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-100' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="font-medium text-slate-700">{a.accountName}</span>
                          {active && <CheckCircle2 size={16} className="text-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <label className="label">Caption</label>
        <textarea className="input mb-4" rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} />

        <label className="label">Hashtags (cách nhau bởi dấu phẩy/khoảng trắng)</label>
        <input className="input mb-4" placeholder="viral, trending" value={hashtags} onChange={(e) => setHashtags(e.target.value)} />

        <label className="label">Hẹn giờ đăng (bỏ trống = đăng ngay)</label>
        <input
          type="datetime-local"
          className="input mb-5"
          value={scheduledAt}
          onChange={(e) => setScheduledAt(e.target.value)}
        />

        {error && <div className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>}
        <button disabled={busy || !videoId || selectedAccounts.length === 0} className="btn-primary">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          {busy ? 'Đang tạo…' : 'Tạo bài đăng'}
        </button>
      </form>

      <MediaPickerModal
        open={pickerOpen}
        selectedId={videoId}
        onClose={() => setPickerOpen(false)}
        onSelect={(v: PickableVideo) => {
          setVideoId(v._id);
          setPickedTitle(v.title);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
