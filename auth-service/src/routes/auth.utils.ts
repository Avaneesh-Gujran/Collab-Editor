import { Pool, QueryResult } from 'pg';
import Redis from 'ioredis';
import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

// --- Database ---

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/collab_auth',
});

export function query(text: string, params?: unknown[]): Promise<QueryResult> {
  return pool.query(text, params);
}

// --- Redis ---

export const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

// --- Session Helpers ---

export const SESSION_COOKIE_NAME = 'session_token';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function sessionKey(token: string): string {
  return `session:${token}`;
}

// --- Service Token Middleware ---

export function requireServiceToken() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const expectedToken = process.env.SERVICE_TOKEN;

    if (!expectedToken) {
      res.status(500).json({ error: 'service token not configured' });
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.slice(7) !== expectedToken) {
      res.status(401).json({ error: 'unauthorized service call' });
      return;
    }

    next();
  };
}

// --- Auth SQL ---

export const SQL = {
  FIND_USER_BY_EMAIL: `
    SELECT id, email, name, password_hash, role, created_at, updated_at
    FROM users
    WHERE email = $1
  `,

  FIND_USER_BY_ID: `
    SELECT id, email, name, role, created_at, updated_at
    FROM users
    WHERE id = $1
  `,

  CREATE_USER: `
    INSERT INTO users (email, name, password_hash, role)
    VALUES ($1, $2, $3, $4)
    RETURNING id, email, name, role, created_at, updated_at
  `,

  CREATE_SESSION: `
    INSERT INTO sessions (user_id, token, expires_at)
    VALUES ($1, $2, NOW() + INTERVAL '7 days')
    RETURNING id, user_id, token, expires_at, created_at
  `,

  DELETE_SESSION_BY_TOKEN: `
    DELETE FROM sessions
    WHERE token = $1
    RETURNING id
  `,

  FIND_SESSION_BY_TOKEN: `
    SELECT id, user_id, token, expires_at, created_at
    FROM sessions
    WHERE token = $1 AND expires_at > NOW()
  `,
} as const;
