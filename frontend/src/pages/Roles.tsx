import { useEffect, useState } from 'react';
import { api, apiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/ui';
import { Shield, ShieldCheck, Plus, Trash2, Save, Loader2, X } from 'lucide-react';

interface RoleData {
  _id?: string;
  key: string;
  name: string;
  description: string;
  permissions: string[];
}

const ALL_PERMISSIONS = [
  { group: 'Tài khoản liên kết', key: 'accounts:read', name: 'Xem tài khoản', desc: 'Xem danh sách tài khoản TikTok/YouTube/Facebook' },
  { group: 'Tài khoản liên kết', key: 'accounts:write', name: 'Quản lý tài khoản', desc: 'Thêm mới, sửa cookie, xóa tài khoản liên kết' },
  { group: 'Thư viện Media', key: 'videos:read', name: 'Xem thư viện', desc: 'Xem danh sách video, hình ảnh đã upload' },
  { group: 'Thư viện Media', key: 'videos:write', name: 'Quản lý thư viện', desc: 'Upload file, tải file từ URL, xóa file media' },
  { group: 'Đăng & Lên lịch', key: 'posts:read', name: 'Xem bài đăng', desc: 'Xem danh sách lịch đăng, hàng đợi, chi tiết bài đăng' },
  { group: 'Đăng & Lên lịch', key: 'posts:write', name: 'Quản lý đăng bài', desc: 'Lên lịch mới, sửa link đăng, hủy lịch hoặc xóa bài đăng' },
  { group: 'Thống kê & Chỉ số', key: 'metrics:read', name: 'Xem thống kê', desc: 'Xem Dashboard tổng quan, crawl chỉ số và biểu đồ tăng trưởng' },
  { group: 'Hỗ trợ AI', key: 'ai:use', name: 'Sử dụng AI', desc: 'Sử dụng AI để viết lại tiêu đề hoặc nội dung' },
  { group: 'Quản lý Thành viên', key: 'users:read', name: 'Xem thành viên', desc: 'Xem danh sách tất cả người dùng trong hệ thống' },
  { group: 'Quản lý Thành viên', key: 'users:write', name: 'Quản lý thành viên', desc: 'Thêm, xóa, thay đổi vai trò của người dùng' },
  { group: 'Phân quyền hệ thống', key: 'roles:read', name: 'Xem vai trò', desc: 'Xem các nhóm vai trò và chi tiết quyền hạn' },
  { group: 'Phân quyền hệ thống', key: 'roles:write', name: 'Chỉnh sửa vai trò', desc: 'Thêm mới vai trò, chỉnh sửa quyền hoặc xóa vai trò' },
];

const GROUPED = ALL_PERMISSIONS.reduce((acc, p) => {
  (acc[p.group] ??= []).push(p);
  return acc;
}, {} as Record<string, typeof ALL_PERMISSIONS>);

const DEFAULT_KEYS = ['admin', 'member', 'viewer'];

// ── Modal tạo vai trò mới ────────────────────────────────────────────────────

function CreateRoleModal({ onClose, onCreated }: { onClose: () => void; onCreated: (r: RoleData) => void }) {
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api.post('/roles', { key, name, description, permissions: [] });
      onCreated(r.data);
      onClose();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-semibold text-slate-900">Tạo vai trò mới</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Mã vai trò (key)</label>
              <input
                className="input"
                value={key}
                onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                placeholder="vd: editor"
                required
                autoFocus
              />
              <p className="mt-1 text-xs text-slate-400">Chỉ chữ thường, số, gạch dưới</p>
            </div>
            <div>
              <label className="label">Tên hiển thị</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="vd: Biên tập viên"
                required
              />
            </div>
          </div>
          <div>
            <label className="label">Mô tả</label>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn về vai trò này"
            />
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost py-2 text-sm">
              Hủy
            </button>
            <button disabled={busy} className="btn-primary py-2 text-sm">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Tạo vai trò
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Trang chính ──────────────────────────────────────────────────────────────

export default function Roles() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('roles:write');

  const [roles, setRoles] = useState<RoleData[]>([]);
  const [selected, setSelected] = useState<RoleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get('/roles');
      setRoles(r.data);
      setSelected((prev) => r.data.find((x: RoleData) => x.key === prev?.key) ?? r.data[0] ?? null);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const togglePerm = (key: string) => {
    if (!selected) return;
    setSelected({
      ...selected,
      permissions: selected.permissions.includes(key)
        ? selected.permissions.filter((p) => p !== key)
        : [...selected.permissions, key],
    });
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      const r = await api.put(`/roles/${selected.key}`, {
        name: selected.name,
        description: selected.description,
        permissions: selected.permissions,
      });
      setRoles((prev) => prev.map((x) => (x.key === selected.key ? r.data : x)));
      setSelected(r.data);
      showToast('Lưu cấu hình thành công');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  const deleteRole = async (key: string) => {
    if (!confirm(`Xóa vai trò "${key}"?`)) return;
    setDeleting(true);
    try {
      await api.delete(`/roles/${key}`);
      const updated = roles.filter((r) => r.key !== key);
      setRoles(updated);
      setSelected(updated[0] ?? null);
      showToast('Đã xóa vai trò');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-slate-400">
        <Loader2 size={18} className="animate-spin" /> Đang tải…
      </div>
    );
  }

  const isDefault = (key: string) => DEFAULT_KEYS.includes(key);

  return (
    <div>
      <PageHeader
        title="Phân quyền hệ thống"
        subtitle="Quản lý vai trò và gán quyền hạn chi tiết cho từng vai trò"
        action={
          canWrite ? (
            <button onClick={() => setShowCreate(true)} className="btn-primary">
              <Plus size={16} /> Tạo vai trò mới
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
          <button className="ml-2 text-rose-500 hover:underline" onClick={() => setError('')}>×</button>
        </div>
      )}
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* ── Cột trái: danh sách vai trò ── */}
        <div className="lg:col-span-4">
          <div className="card divide-y divide-slate-100 overflow-hidden">
            {roles.length === 0 && (
              <div className="px-5 py-10 text-center text-sm text-slate-400">Chưa có vai trò nào.</div>
            )}
            {roles.map((r) => {
              const active = selected?.key === r.key;
              return (
                <div
                  key={r.key}
                  onClick={() => setSelected(r)}
                  className={`flex cursor-pointer items-center justify-between px-4 py-3.5 transition ${
                    active ? 'bg-indigo-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-medium ${active ? 'text-indigo-700' : 'text-slate-800'}`}>
                        {r.name}
                      </span>
                      {isDefault(r.key) && (
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">{r.description || r.key}</p>
                  </div>
                  {canWrite && !isDefault(r.key) && (
                    <button
                      disabled={deleting}
                      onClick={(e) => { e.stopPropagation(); deleteRole(r.key); }}
                      className="ml-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Cột phải: quyền hạn ── */}
        {selected && (
          <div className="lg:col-span-8">
            <div className="card overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-5 py-4">
                <div>
                  <h3 className="font-semibold text-slate-900">{selected.name}</h3>
                  {selected.description && (
                    <p className="mt-0.5 text-xs text-slate-500">{selected.description}</p>
                  )}
                </div>
                {canWrite && selected.key !== 'admin' && (
                  <button disabled={saving} onClick={save} className="btn-primary py-2 text-sm">
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Lưu
                  </button>
                )}
              </div>

              {/* Body */}
              <div className="p-5">
                {selected.key === 'admin' ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <ShieldCheck className="mb-3 h-10 w-10 text-indigo-400" />
                    <p className="text-sm font-semibold text-slate-800">Quản trị viên tối cao</p>
                    <p className="mt-1 max-w-xs text-xs text-slate-400">
                      Vai trò Admin luôn có toàn bộ quyền hệ thống và không thể chỉnh sửa để bảo đảm an toàn.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {Object.entries(GROUPED).map(([group, items]) => (
                      <div key={group}>
                        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {group}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {items.map((p) => {
                            const checked = selected.permissions.includes(p.key);
                            return (
                              <label
                                key={p.key}
                                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                                  canWrite ? 'cursor-pointer' : 'cursor-default'
                                } ${
                                  checked
                                    ? 'border-indigo-100 bg-indigo-50/40'
                                    : 'border-slate-100 bg-white hover:bg-slate-50/60'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!canWrite}
                                  onChange={() => canWrite && togglePerm(p.key)}
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600 disabled:opacity-60"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-slate-800">{p.name}</p>
                                  <p className="mt-0.5 text-xs text-slate-400">{p.desc}</p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {showCreate && (
        <CreateRoleModal
          onClose={() => setShowCreate(false)}
          onCreated={(r) => {
            setRoles((prev) => [r, ...prev]);
            setSelected(r);
            showToast('Tạo vai trò thành công');
          }}
        />
      )}
    </div>
  );
}
