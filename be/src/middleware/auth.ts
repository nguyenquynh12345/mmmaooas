import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../lib/jwt.js';
import { UserModel, RoleModel } from '../models/index.js';

export interface AuthenticatedUser {
  sub: string; // userId
  email: string;
  role: string;
  permissions: string[];
}

// Gắn thông tin user đã xác thực vào request.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Thiếu token' });
  }
  const token = header.slice('Bearer '.length);
  try {
    const payload = verifyToken(token);
    
    // Tìm user và quyền của họ trong DB
    const user = await UserModel.findById(payload.sub).lean();
    if (!user) {
      return res.status(401).json({ error: 'Người dùng không tồn tại' });
    }
    
    const roleKey = user.role || 'member';
    const role = await RoleModel.findOne({ key: roleKey }).lean();
    const rolePermissions = role?.permissions || [];

    const permissions = user.permissions !== undefined && user.permissions !== null
      ? user.permissions
      : rolePermissions;

    req.user = {
      sub: payload.sub,
      email: payload.email,
      role: roleKey,
      permissions,
    };
    next();
  } catch (err) {
    console.error('[auth] Lỗi xác thực:', err);
    return res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn' });
  }
}

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Chưa xác thực' });
    }
    // Admin có toàn quyền hệ thống
    if (req.user.role === 'admin') {
      return next();
    }
    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({ error: 'Không có quyền thực hiện thao tác này' });
    }
    next();
  };
}
