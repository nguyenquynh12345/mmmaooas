import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Accounts from './pages/Accounts';
import Media from './pages/Media';
import Upload from './pages/Upload';
import Queue from './pages/Queue';
import PostDetail from './pages/PostDetail';
import Settings from './pages/Settings';
import Users from './pages/Users';
import Roles from './pages/Roles';

export default function App() {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return <div className="flex h-screen items-center justify-center text-slate-400">Đang tải…</div>;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        {hasPermission('metrics:read') && <Route path="/" element={<Dashboard />} />}
        {hasPermission('accounts:read') && <Route path="/accounts" element={<Accounts />} />}
        {hasPermission('videos:read') && <Route path="/media" element={<Media />} />}
        {hasPermission('posts:write') && <Route path="/upload" element={<Upload />} />}
        {hasPermission('posts:read') && <Route path="/queue" element={<Queue />} />}
        {hasPermission('posts:read') && <Route path="/posts/:id" element={<PostDetail />} />}
        {hasPermission('users:read') && <Route path="/users" element={<Users />} />}
        {hasPermission('roles:read') && <Route path="/roles" element={<Roles />} />}
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
