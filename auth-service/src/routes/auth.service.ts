import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import {
  query,
  SQL,
  redis,
  generateSessionToken,
  sessionKey,
  SESSION_TTL_SECONDS,
} from './auth.utils';
import { RegisterBody, LoginBody } from './auth.validation';

const SALT_ROUNDS = 10;

// --- Auth Functions ---

export async function register({ email, name, password }: RegisterBody) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  let userResult;
  try {
    userResult = await query(SQL.CREATE_USER, [email, name, passwordHash, 'user']);
  } catch (err: any) {
    if (err.code === '23505') {
      return { error: 'email already registered', status: 409 };
    }
    throw err;
  }

  const user = userResult.rows[0];
  const token = generateSessionToken();

  await query(SQL.CREATE_SESSION, [user.id, token]);
  await redis.set(sessionKey(token), JSON.stringify({ userId: user.id }), 'EX', SESSION_TTL_SECONDS);

  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    token,
  };
}

export async function login({ email, password }: LoginBody) {
  const userResult = await query(SQL.FIND_USER_BY_EMAIL, [email]);
  if (userResult.rows.length === 0) {
    return { error: 'invalid credentials', status: 401 };
  }

  const user = userResult.rows[0];
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return { error: 'invalid credentials', status: 401 };
  }

  const token = generateSessionToken();

  await query(SQL.CREATE_SESSION, [user.id, token]);
  await redis.set(sessionKey(token), JSON.stringify({ userId: user.id }), 'EX', SESSION_TTL_SECONDS);

  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    token,
  };
}

export async function logout(token: string) {
  await redis.del(sessionKey(token));
  await query(SQL.DELETE_SESSION_BY_TOKEN, [token]);
}

export async function me(token: string) {
  // 1. Try Redis first (fast path)
  const cached = await redis.get(sessionKey(token));
  let userId: string;

  if (cached) {
    userId = JSON.parse(cached).userId;
  } else {
    // 2. Fallback to PostgreSQL
    const sessionResult = await query(SQL.FIND_SESSION_BY_TOKEN, [token]);
    if (sessionResult.rows.length === 0) {
      return null;
    }
    userId = sessionResult.rows[0].user_id;
    // Re-populate Redis
    await redis.set(sessionKey(token), JSON.stringify({ userId }), 'EX', SESSION_TTL_SECONDS);
  }

  // 3. Look up user
  const userResult = await query(SQL.FIND_USER_BY_ID, [userId]);
  if (userResult.rows.length === 0) {
    return null;
  }

  const user = userResult.rows[0];
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

// --- Token Extraction ---

export function extractToken(req: Request): string | null {
  // 1. Check cookie
  const cookieToken = (req as any).cookies?.session_token;
  if (cookieToken) return cookieToken;

  // 2. Check Authorization header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  return null;
}

// --- Internal Auth Middleware (for policy routes within auth-service) ---

export function requireSession() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    const user = await me(token);
    if (!user) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    (req as any).user = user;
    next();
  };
}
