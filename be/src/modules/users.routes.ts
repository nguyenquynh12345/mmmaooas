import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserModel, RoleModel } from '../models/index.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

const createUserSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  role: z.string().min(1),
});

// POST /api/users - Admin tạo tài khoản mới (không cần tự đăng ký)
usersRouter.post(
  '/',
  requirePermission('users:write'),
  asyncHandler(async (req, res) => {
    const { email, password, role } = createUserSchema.parse(req.body);

    const exists = await UserModel.findOne({ email });
    if (exists) throw new HttpError(409, 'Email đã được đăng ký');

    const roleExists = await RoleModel.findOne({ key: role });
    if (!roleExists) throw new HttpError(400, `Vai trò '${role}' không hợp lệ`);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({ email, passwordHash, role });

    res.status(201).json({
      _id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    });
  })
);

// GET /api/users - Get all users
usersRouter.get(
  '/',
  requirePermission('users:read'),
  asyncHandler(async (req, res) => {
    const users = await UserModel.find({}, 'email role permissions createdAt updatedAt').sort({ createdAt: -1 });
    res.json(users);
  })
);

// PUT /api/users/:id/role - Update user's role
usersRouter.put(
  '/:id/role',
  requirePermission('users:write'),
  asyncHandler(async (req, res) => {
    const { role: newRole } = z.object({ role: z.string().min(1) }).parse(req.body);

    const user = await UserModel.findById(req.params.id);
    if (!user) throw new HttpError(404, 'Không tìm thấy người dùng');

    // Kiểm tra xem role mới có tồn tại trong DB không
    const roleExists = await RoleModel.findOne({ key: newRole });
    if (!roleExists) throw new HttpError(400, `Role '${newRole}' không hợp lệ`);

    // Tránh tình trạng không còn quản trị viên nào
    if (user.role === 'admin' && newRole !== 'admin') {
      const adminCount = await UserModel.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        throw new HttpError(400, 'Hệ thống phải có ít nhất một quản trị viên (admin)');
      }
    }

    user.role = newRole;
    // Khi đổi vai trò, ta xóa quyền tùy biến của user để họ thừa kế từ vai trò mới
    user.set('permissions', undefined);
    await user.save();

    res.json({
      id: user.id,
      email: user.email,
      role: user.role,
      permissions: undefined,
      updatedAt: user.updatedAt,
    });
  })
);

// DELETE /api/users/:id - Xóa tài khoản (không thể tự xóa; không thể xóa admin cuối cùng)
usersRouter.delete(
  '/:id',
  requirePermission('users:write'),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.params.id);
    if (!user) throw new HttpError(404, 'Không tìm thấy người dùng');

    if (String(user._id) === req.user!.sub) {
      throw new HttpError(400, 'Không thể xóa tài khoản của chính mình');
    }

    if (user.role === 'admin') {
      const adminCount = await UserModel.countDocuments({ role: 'admin' });
      if (adminCount <= 1) throw new HttpError(400, 'Hệ thống phải có ít nhất một quản trị viên');
    }

    await user.deleteOne();
    res.status(204).end();
  })
);

const updatePermsSchema = z.object({
  permissions: z.array(z.string()).nullable(),
});

// PUT /api/users/:id/permissions - Update user's custom permissions
usersRouter.put(
  '/:id/permissions',
  requirePermission('users:write'),
  asyncHandler(async (req, res) => {
    const { permissions } = updatePermsSchema.parse(req.body);

    const user = await UserModel.findById(req.params.id);
    if (!user) throw new HttpError(404, 'Không tìm thấy người dùng');

    // Tránh việc tự khóa chính mình
    if (String(user._id) === req.user!.sub && permissions !== null) {
      if (user.role === 'admin' && (!permissions.includes('users:write') || !permissions.includes('roles:write'))) {
        throw new HttpError(400, 'Bạn không thể tự tước quyền quản trị của chính mình');
      }
    }

    if (permissions === null) {
      user.set('permissions', undefined);
    } else {
      user.permissions = permissions;
    }

    await user.save();

    res.json({
      id: user.id,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
      updatedAt: user.updatedAt,
    });
  })
);
