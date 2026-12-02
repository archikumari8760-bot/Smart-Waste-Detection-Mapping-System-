import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import db from './db.ts';

export type UserRole =
  | 'National Administrator'
  | 'State Administrator'
  | 'Municipal Authority'
  | 'Environmental Researcher'
  | 'Administrator';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  city_scope: string;
  state_scope: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function isNationalAdminRole(role: string): boolean {
  return role === 'National Administrator' || role === 'Administrator';
}

export function signToken(user: AuthUser): string {
  const payload = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    city_scope: user.city_scope,
    state_scope: user.state_scope,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      id: parsed.id,
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
      city_scope: parsed.city_scope || 'All Cities',
      state_scope: parsed.state_scope || 'All India',
    };
  } catch {
    return null;
  }
}

export function extractAuthUser(req: Request): AuthUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  return verifyToken(token);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = extractAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to perform this action.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const user = extractAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const normalizedAllowed = new Set<string>(roles);
    if (normalizedAllowed.has('National Administrator')) normalizedAllowed.add('Administrator');
    if (normalizedAllowed.has('Administrator')) normalizedAllowed.add('National Administrator');

    if (!normalizedAllowed.has(user.role)) {
      res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}.` });
      return;
    }
    req.user = user;
    next();
  };
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function getAdminSetupStatus() {
  const adminRow = db
    .prepare(`SELECT id, email, name FROM Users WHERE role IN ('Administrator', 'National Administrator') LIMIT 1`)
    .get() as { id: number; email: string; name: string } | undefined;
  const envAdminConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  return {
    hasAdmin: Boolean(adminRow),
    envAdminConfigured,
    requiresClaim: !adminRow && !envAdminConfigured,
  };
}
