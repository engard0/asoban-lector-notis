import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Joi from 'joi';
import { config } from '../config';
import { getSupabase, assertNoError } from '../db/supabase';
import { authenticate, JwtPayload } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { AuthenticationError } from '../utils/errors';

const router = Router();

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
});

function generateTokens(user: { id: string; email: string; role: string; department_ids: string[] }) {
  const payload: JwtPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    departmentIds: user.department_ids || [],
  };

  const accessToken = jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  } as jwt.SignOptions);

  const refreshToken = jwt.sign({ userId: user.id }, config.jwt.secret, {
    expiresIn: config.jwt.refreshExpiresIn,
  } as jwt.SignOptions);

  return { accessToken, refreshToken };
}

// POST /api/auth/login
router.post('/login', validate(loginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    const supabase = getSupabase();
    const { data: users, error: fetchError } = await supabase
      .from('users')
      .select('id, email, name, password_hash, role, department_ids, is_active')
      .eq('email', email)
      .limit(1);

    assertNoError(fetchError, 'auth login fetch');
    if (!users || users.length === 0) {
      throw new AuthenticationError('Invalid email or password');
    }

    const user = users[0];
    if (!user.is_active) {
      throw new AuthenticationError('Account is deactivated');
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      throw new AuthenticationError('Invalid email or password');
    }

    await supabase.from('users').update({ last_login: new Date().toISOString() }).eq('id', user.id);

    const tokens = generateTokens(user);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          departmentIds: user.department_ids,
        },
        ...tokens,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      throw new AuthenticationError('Refresh token required');
    }

    const decoded = jwt.verify(refreshToken, config.jwt.secret) as { userId: string };
    const supabase = getSupabase();
    const { data: users, error: fetchError } = await supabase
      .from('users')
      .select('id, email, name, role, department_ids')
      .eq('id', decoded.userId)
      .eq('is_active', true)
      .limit(1);

    assertNoError(fetchError, 'auth refresh fetch');
    if (!users || users.length === 0) {
      throw new AuthenticationError('User not found');
    }

    const tokens = generateTokens(users[0]);
    res.json({ success: true, data: tokens });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const supabase = getSupabase();
    const { data: users, error: fetchError } = await supabase
      .from('users')
      .select('id, email, name, role, department_ids')
      .eq('id', req.user!.userId)
      .limit(1);

    assertNoError(fetchError, 'auth me fetch');
    if (!users || users.length === 0) {
      throw new AuthenticationError('User not found');
    }

    const user = users[0];
    let departments: { id: string; name: string; code: string }[] = [];
    if (user.department_ids && user.department_ids.length > 0) {
      const { data: depts, error: deptError } = await supabase
        .from('departments')
        .select('id, name, code')
        .in('id', user.department_ids)
        .eq('is_active', true);
      assertNoError(deptError, 'auth me departments');
      departments = depts || [];
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        departments,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
