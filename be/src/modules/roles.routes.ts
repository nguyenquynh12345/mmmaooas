import { Router } from 'express';
import { z } from 'zod';
import { RoleModel, UserModel } from '../models/index.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const rolesRouter = Router();
rolesRouter.use(requireAuth);

const roleSchema = z.object({
  key: z.string().min(1).regex(/^[a-z0-9_]+$/, 'Key chỉ chứa chữ thường, số và gạch dưới'),
  name: z.string().min(1),
  description: z.string().optional().default(''),
  permissions: z.array(z.string()).default([]),
});

const updateRoleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(''),
  permissions: z.array(z.string()).default([]),
});

// GET /api/roles - List all roles
rolesRouter.get(
  '/',
  requirePermission('roles:read'),
  asyncHandler(async (req, res) => {
    const roles = await RoleModel.find({}).sort({ createdAt: -1 });
    res.json(roles);
  })
);

// POST /api/roles - Create custom role
rolesRouter.post(
  '/',
  requirePermission('roles:write'),
  asyncHandler(async (req, res) => {
    const data = roleSchema.parse(req.body);

    const exists = await RoleModel.findOne({ key: data.key });
    if (exists) throw new HttpError(409, 'Mã vai trò (key) này đã tồn tại');

    const role = await RoleModel.create(data);
    res.status(201).json(role);
  })
);

// PUT /api/roles/:key - Update role details/permissions
rolesRouter.put(
  '/:key',
  requirePermission('roles:write'),
  asyncHandler(async (req, res) => {
    const key = req.params.key.toLowerCase();
    const data = updateRoleSchema.parse(req.body);

    // Không cho sửa role admin để tránh khóa hệ thống
    if (key === 'admin') {
      throw new HttpError(400, 'Không thể chỉnh sửa vai trò Quản trị viên (admin) mặc định');
    }

    const role = await RoleModel.findOne({ key });
    if (!role) throw new HttpError(404, 'Không tìm thấy vai trò');

    role.name = data.name;
    role.description = data.description;
    role.permissions = data.permissions;
    await role.save();

    res.json(role);
  })
);

// DELETE /api/roles/:key - Delete a custom role
rolesRouter.delete(
  '/:key',
  requirePermission('roles:write'),
  asyncHandler(async (req, res) => {
    const key = req.params.key.toLowerCase();

    // Không cho xóa vai trò mặc định
    if (['admin', 'member', 'viewer'].includes(key)) {
      throw new HttpError(400, 'Không thể xóa các vai trò mặc định của hệ thống');
    }

    // Kiểm tra xem có user nào đang được gán role này không
    const userWithRole = await UserModel.findOne({ role: key });
    if (userWithRole) {
      throw new HttpError(400, 'Không thể xóa vai trò đang được gán cho người dùng');
    }

    const result = await RoleModel.deleteOne({ key });
    if (result.deletedCount === 0) {
      throw new HttpError(404, 'Không tìm thấy vai trò cần xóa');
    }

    res.status(204).end();
  })
);
