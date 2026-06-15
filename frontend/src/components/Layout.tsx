import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, Film, Upload, CalendarClock, Settings, LogOut, Sparkles, Menu, X, UserCog, Shield } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const NAV = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true, permission: 'metrics:read' },
  { to: '/accounts', label: 'Tài khoản', icon: Users, permission: 'accounts:read' },
  { to: '/media', label: 'Thư viện Media', icon: Film, permission: 'videos:read' },
  { to: '/upload', label: 'Upload & lên lịch', icon: Upload, permission: 'posts:write' },
  { to: '/queue', label: 'Lịch đăng', icon: CalendarClock, permission: 'posts:read' },
  { to: '/users', label: 'Quản lý User', icon: UserCog, permission: 'users:read' },
  { to: '/roles', label: 'Phân quyền', icon: Shield, permission: 'roles:read' },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
];

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Đóng drawer khi chuyển trang (mobile).
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const visibleNav = NAV.filter(item => !item.permission || hasPermission(item.permission));

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Lớp phủ khi mở drawer trên mobile */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 transform flex-col bg-slate-900 text-slate-300 transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 py-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white">
              <Sparkles size={18} />
            </div>
          </div>
          <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white lg:hidden">
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {visibleNav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/30'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="m-3 rounded-xl bg-slate-800/60 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-semibold text-white">
              {user?.email?.[0]?.toUpperCase() ?? '?'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-white">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-700/50 py-2 text-xs font-medium text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <LogOut size={14} /> Đăng xuất
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Thanh trên cùng — chỉ hiện trên mobile/tablet */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur lg:hidden">
          <button
            onClick={() => setOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white">
              <Sparkles size={15} />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
