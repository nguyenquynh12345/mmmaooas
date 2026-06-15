import { useEffect, useState } from 'react';
import { api, apiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/ui';
import { UserPlus, Trash2, Loader2, Shield, X, Save, Undo, RefreshCw } from 'lucide-react';

interface UserData {
  _id: string;
  email: string;
  role: string;
  permissions?: string[];
  createdAt: string;
}

interface RoleData {
  _id: string;
  key: string;
  name: string;
  permissions: string[];
}

const ALL_PERMISSIONS = [
  { group: 'Tài khoản liên kết', key: 'accounts:read', name: 'Xem tài khoản' },
  { group: 'Tài khoản liên kết', key: 'accounts:write', name: 'Quản lý tài khoản' },
  { group: 'Thư viện Media', key: 'videos:read', name: 'Xem thư viện' },
  { group: 'Thư viện Media', key: 'videos:write', name: 'Quản lý thư viện' },
  { group: 'Đăng & Lên lịch', key: 'posts:read', name: 'Xem bài đăng' },
  { group: 'Đăng & Lên lịch', key: 'posts:write', name: 'Quản lý đăng bài' },
  { group: 'Thống kê', key: 'metrics:read', name: 'Xem thống kê' },
  { group: 'AI', key: 'ai:use', name: 'Sử dụng AI' },
  { group: 'Thành viên', key: 'users:read', name: 'Xem thành viên' },
  { group: 'Thành viên', key: 'users:write', name: 'Quản lý thành viên' },
  { group: 'Phân quyền', key: 'roles:read', name: 'Xem vai trò' },
  { group: 'Phân quyền', key: 'roles:write', name: 'Chỉnh sửa vai trò' },
];

const GROUPED = ALL_PERMISSIONS.reduce((acc, p) => {
  (acc[p.group] ??= []).push(p);
  return acc;
}, {} as Record<string, typeof ALL_PERMISSIONS>);

// ── Modal tạo tài khoản ──────────────────────────────────────────────────────

function CreateUserModal({
  roles,
  onClose,
  onCreated,
}: {
  roles: RoleData[];
  onClose: () => void;
  onCreated: (u: UserData) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(roles[0]?.key ?? 'member');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api.post('/users', { email, password, role });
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
          <h2 className="font-semibold text-slate-900">Thêm thành viên mới</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
              required
              autoFocus
            />
          </div>
          <div>
            <label className="label">Mật khẩu</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              required
            />
          </div>
          <div>
            <label className="label">Vai trò</label>
            <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost py-2 text-sm">
              Hủy
            </button>
            <button disabled={busy} className="btn-primary py-2 text-sm">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
              {busy ? 'Đang tạo…' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal chỉnh quyền riêng ──────────────────────────────────────────────────

function PermissionsModal({
  user,
  roles,
  onClose,
  onSaved,
}: {
  user: UserData;
  roles: RoleData[];
  onClose: () => void;
  onSaved: (updated: UserData) => void;
}) {
  const hasCustom = user.permissions !== undefined && user.permissions !== null;
  const rolePerms = roles.find((r) => r.key === user.role)?.permissions ?? [];
  const [perms, setPerms] = useState<string[]>(hasCustom ? user.permissions! : rolePerms);
  const [inherited, setInherited] = useState(!hasCustom);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (key: string) => {
    setInherited(false);
    setPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.put(`/users/${user._id}/permissions`, { permissions: perms });
      onSaved({ ...user, permissions: r.data.permissions });
      onClose();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!confirm('Khôi phục về quyền mặc định của vai trò?')) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.put(`/users/${user._id}/permissions`, { permissions: null });
      onSaved({ ...user, permissions: r.data.permissions });
      onClose();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const roleName = roles.find((r) => r.key === user.role)?.name ?? user.role;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl" style={{ maxHeight: '90vh' }}>
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-slate-900">{user.email}</h2>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                {roleName}
              </span>
              {inherited ? (
                <span className="text-xs text-slate-400">Đang thừa kế vai trò</span>
              ) : (
                <span className="text-xs font-medium text-amber-600">Quyền riêng</span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="ml-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {user.role === 'admin' ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Shield className="mb-2 h-9 w-9 text-indigo-400" />
              <p className="text-sm font-medium text-slate-700">Quản trị viên có toàn bộ quyền hệ thống</p>
              <p className="mt-1 text-xs text-slate-400">Không cần cấu hình quyền riêng.</p>
            </div>
          ) : (
            Object.entries(GROUPED).map(([group, items]) => (
              <div key={group}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{group}</p>
                <div className="space-y-1">
                  {items.map((p) => {
                    const checked = perms.includes(p.key);
                    return (
                      <label
                        key={p.key}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                          checked
                            ? 'border-indigo-100 bg-indigo-50/40'
                            : 'border-slate-100 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 accent-indigo-600"
                          checked={checked}
                          onChange={() => toggle(p.key)}
                        />
                        <span className="text-sm font-medium text-slate-800">{p.name}</span>
                        <code className="ml-auto text-xs text-slate-400">{p.key}</code>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {user.role !== 'admin' && (
          <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2">
              {error && <p className="text-sm text-rose-600">{error}</p>}
              {hasCustom && (
                <button
                  disabled={busy || inherited}
                  onClick={reset}
                  className="btn-ghost py-2 text-sm disabled:opacity-40"
                >
                  <Undo size={14} /> Reset
                </button>
              )}
            </div>
            <button disabled={busy || inherited} onClick={save} className="btn-primary py-2 text-sm">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Lưu quyền riêng
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Trang chính ──────────────────────────────────────────────────────────────

export default function Users() {
  const { user: me, hasPermission } = useAuth();
  const canWrite = hasPermission('users:write');

  const [users, setUsers] = useState<UserData[]>([]);
  const [roles, setRoles] = useState<RoleData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [editUser, setEditUser] = useState<UserData | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [uRes, rRes] = await Promise.all([api.get('/users'), api.get('/roles')]);
      setUsers(uRes.data);
      setRoles(rRes.data);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const changeRole = async (userId: string, newRole: string) => {
    setUpdatingId(userId);
    try {
      await api.put(`/users/${userId}/role`, { role: newRole });
      setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, role: newRole, permissions: undefined } : u)));
      showToast('Cập nhật vai trò thành công');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteUser = async (userId: string, email: string) => {
    if (!confirm(`Xóa tài khoản "${email}"? Hành động này không thể hoàn tác.`)) return;
    setDeletingId(userId);
    try {
      await api.delete(`/users/${userId}`);
      setUsers((prev) => prev.filter((u) => u._id !== userId));
      showToast('Đã xóa tài khoản');
    } catch (err) {
      setError(apiError(err));
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-slate-400">
        <RefreshCw size={18} className="animate-spin" /> Đang tải…
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Quản lý thành viên"
        subtitle="Tạo tài khoản, phân vai trò và tùy chỉnh quyền hạn từng thành viên"
        action={
          canWrite ? (
            <button onClick={() => setShowCreate(true)} className="btn-primary">
              <UserPlus size={16} /> Thêm thành viên
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {toast}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3">Thành viên</th>
                <th className="px-5 py-3">Vai trò</th>
                <th className="px-5 py-3">Quyền hạn</th>
                {canWrite && <th className="px-5 py-3" />}
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-slate-400">
                    Chưa có thành viên nào.
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const isSelf = u._id === me?.id;
                const hasCustom = u.permissions !== undefined && u.permissions !== null;
                const isUpdating = updatingId === u._id;
                const isDeleting = deletingId === u._id;

                return (
                  <tr
                    key={u._id}
                    className="border-b border-slate-50 transition last:border-0 hover:bg-slate-50/60"
                  >
                    {/* Email + avatar */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600 ring-1 ring-indigo-100">
                          {u.email[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate font-medium text-slate-800">
                            {u.email}
                            {isSelf && (
                              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                                Bạn
                              </span>
                            )}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role select */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={u.role}
                          disabled={!canWrite || isUpdating}
                          onChange={(e) => changeRole(u._id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
                        >
                          {roles.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                        {isUpdating && <Loader2 size={14} className="animate-spin text-slate-400" />}
                      </div>
                    </td>

                    {/* Permissions badge */}
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => setEditUser(u)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          hasCustom
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Shield size={13} />
                        {hasCustom ? 'Quyền riêng' : 'Mặc định'}
                      </button>
                    </td>

                    {/* Actions */}
                    {canWrite && (
                      <td className="px-5 py-3.5 text-right">
                        {!isSelf && (
                          <button
                            disabled={isDeleting}
                            onClick={() => deleteUser(u._id, u.email)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
                          >
                            {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                            Xóa
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <CreateUserModal
          roles={roles}
          onClose={() => setShowCreate(false)}
          onCreated={(u) => {
            setUsers((prev) => [u, ...prev]);
            showToast('Tạo tài khoản thành công');
          }}
        />
      )}

      {editUser && (
        <PermissionsModal
          user={editUser}
          roles={roles}
          onClose={() => setEditUser(null)}
          onSaved={(updated) => {
            setUsers((prev) => prev.map((u) => (u._id === updated._id ? updated : u)));
            showToast('Lưu quyền thành công');
          }}
        />
      )}
    </div>
  );
}
