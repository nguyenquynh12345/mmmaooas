import { useRef, useState } from 'react';
import { UploadCloud, Link2, Loader2, Download, Monitor } from 'lucide-react';
import { api, apiError } from '../api/client';
import AiTitleButton from './AiTitleButton';

type Kind = 'video' | 'image';
type Source = 'file' | 'url';

interface Props {
  kind: Kind;
  onDone: () => void;
}

const LABEL: Record<Kind, { noun: string; accept: string; fileHint: string; urlHint: string }> = {
  video: {
    noun: 'video',
    accept: 'video/*',
    fileHint: 'MP4, MOV, WEBM, MKV…',
    urlHint: 'Dán link TikTok / YouTube / Facebook / Instagram…',
  },
  image: {
    noun: 'ảnh',
    accept: 'image/*',
    fileHint: 'JPG, PNG, WEBP, GIF…',
    urlHint: 'Dán link ảnh trực tiếp hoặc bài đăng Instagram / TikTok / Facebook…',
  },
};

// Thêm media vào thư viện: tải lên từ máy hoặc tải từ link, kèm AI gen tiêu đề.
export default function AddMedia({ kind, onDone }: Props) {
  const meta = LABEL[kind];
  const [source, setSource] = useState<Source>('file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setUrl('');
    setTitle('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOk('');
    setBusy(true);
    try {
      if (source === 'file') {
        if (!file) return;
        const form = new FormData();
        form.append('file', file);
        form.append('title', title || file.name);
        const r = await api.post('/videos', form);
        setOk(`Đã tải lên: ${r.data.title}`);
      } else {
        if (!url.trim()) return;
        const r = await api.post('/videos/from-url', { url: url.trim(), title: title.trim() || undefined, kind });
        setOk(r.data.count > 1 ? `Đã tải ${r.data.count} ảnh` : `Đã tải: ${r.data.title}`);
      }
      reset();
      onDone();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = !busy && (source === 'file' ? !!file : !!url.trim());

  return (
    <form onSubmit={submit} className="card p-5">
      {/* Chọn nguồn */}
      <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1">
        {(['file', 'url'] as Source[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSource(s)}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              source === s ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {s === 'file' ? <Monitor size={15} /> : <Link2 size={15} />}
            {s === 'file' ? 'Tải lên từ máy' : 'Tải từ link'}
          </button>
        ))}
      </div>

      {/* Nguồn: file */}
      {source === 'file' ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-8 text-center transition hover:border-indigo-300 hover:bg-indigo-50/40">
          <UploadCloud size={28} className="text-indigo-400" />
          <span className="text-sm font-medium text-slate-600">{file ? file.name : `Nhấn để chọn ${meta.noun}`}</span>
          <span className="text-xs text-slate-400">{meta.fileHint}</span>
          <input
            ref={fileRef}
            type="file"
            accept={meta.accept}
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
      ) : (
        <div className="relative">
          <Link2 size={18} className="pointer-events-none absolute left-3.5 top-3 text-slate-400" />
          <input
            className="input pl-10"
            placeholder={meta.urlHint}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={busy}
          />
        </div>
      )}

      {/* Tiêu đề + AI */}
      <label className="label mt-4">Tiêu đề{kind === 'video' ? '' : ' (tùy chọn)'}</label>
      <div className="flex gap-2">
        <input
          className="input flex-1"
          placeholder="Tiêu đề (tùy chọn)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
        />
        {kind === 'video' && <AiTitleButton title={title} onResult={setTitle} onError={setError} />}
      </div>

      <button disabled={!canSubmit} className="btn-primary mt-4">
        {busy ? (
          <Loader2 size={16} className="animate-spin" />
        ) : source === 'file' ? (
          <UploadCloud size={16} />
        ) : (
          <Download size={16} />
        )}
        {busy ? 'Đang xử lý…' : source === 'file' ? 'Tải lên' : `Tải ${meta.noun}`}
      </button>

      {source === 'url' && busy && (
        <p className="mt-2 text-xs text-slate-400">Đang tải về máy chủ, có thể mất chút thời gian…</p>
      )}
      {error && <div className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</div>}
      {ok && <div className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">{ok}</div>}
    </form>
  );
}
