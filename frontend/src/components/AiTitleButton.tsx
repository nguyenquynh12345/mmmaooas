import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { api, apiError } from '../api/client';

interface Props {
  title: string;
  onResult: (title: string) => void;
  onError?: (msg: string) => void;
}

// Nút gọi AI (Gemini) viết lại tiêu đề cho hấp dẫn hơn nhưng cùng nghĩa.
export default function AiTitleButton({ title, onResult, onError }: Props) {
  const [busy, setBusy] = useState(false);

  const gen = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const r = await api.post('/ai/title', { title: title.trim() });
      onResult(r.data.title);
    } catch (err) {
      onError?.(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={gen}
      disabled={!title.trim() || busy}
      title="Dùng AI viết lại tiêu đề hấp dẫn hơn"
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-600 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
      AI
    </button>
  );
}
