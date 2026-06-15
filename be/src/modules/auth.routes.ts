import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserModel, RoleModel } from '../models/index.js';
import { signToken } from '../lib/jwt.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const credsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { email, password } = credsSchema.parse(req.body);
    const exists = await UserModel.findOne({ email });
    if (exists) throw new HttpError(409, 'Email đã được đăng ký');

    const isFirstUser = (await UserModel.countDocuments()) === 0;
    const roleKey = isFirstUser ? 'admin' : 'member';

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({ email, passwordHash, role: roleKey });

    const role = await RoleModel.findOne({ key: roleKey }).lean();
    const permissions = role?.permissions || [];

    const token = signToken({ sub: user.id, email: user.email });
    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: roleKey,
        permissions,
      },
    });
  })
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = credsSchema.parse(req.body);
    const user = await UserModel.findOne({ email });
    if (!user) throw new HttpError(401, 'Sai email hoặc mật khẩu');

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new HttpError(401, 'Sai email hoặc mật khẩu');

    const roleKey = user.role || 'member';
    const role = await RoleModel.findOne({ key: roleKey }).lean();
    const permissions = role?.permissions || [];

    const token = signToken({ sub: user.id, email: user.email });
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: roleKey,
        permissions,
      },
    });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      user: {
        id: req.user!.sub,
        email: req.user!.email,
        role: req.user!.role,
        permissions: req.user!.permissions,
      },
    });
  })
);
