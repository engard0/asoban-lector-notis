import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { query } from '../db/pool';
import { AuthenticationError, AuthorizationError } from '../utils/errors';

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
  departmentIds: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AuthenticationError('No token provided'));
  }

  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JwtPayload;
    req.user = decoded;
    next();
  } catch {
    next(new AuthenticationError('Invalid or expired token'));
  }
}

export function authorize(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return next(new AuthorizationError());
    }
    next();
  };
}

export function requireDepartment(req: Request, _res: Response, next: NextFunction) {
  const departmentId = req.params.departmentId || req.query.departmentId || req.body?.departmentId;
  if (!req.user) {
    return next(new AuthenticationError());
  }
  if (departmentId && !req.user.departmentIds.includes(departmentId) && req.user.role !== 'admin') {
    return next(new AuthorizationError('No access to this department'));
  }
  next();
}
