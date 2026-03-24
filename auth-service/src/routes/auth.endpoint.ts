import { Router, Request, Response } from 'express';
import { validateRegisterBody, validateLoginBody } from './auth.validation';
import * as authService from './auth.service';
import { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS } from './auth.utils';

export const authRouter = Router();

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: SESSION_TTL_SECONDS * 1000,
  path: '/',
};

// POST /api/auth/register
authRouter.post('/register', validateRegisterBody, async (req: Request, res: Response) => {
  try {
    const result = await authService.register((req as any).validated);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.cookie(SESSION_COOKIE_NAME, result.token, COOKIE_OPTIONS);
    res.status(201).json({ user: result.user, token: result.token });
  } catch (err) {
    console.error('register error:', err);
    res.status(500).json({ error: 'failed to register' });
  }
});

// POST /api/auth/login
authRouter.post('/login', validateLoginBody, async (req: Request, res: Response) => {
  try {
    const result = await authService.login((req as any).validated);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.cookie(SESSION_COOKIE_NAME, result.token, COOKIE_OPTIONS);
    res.json({ user: result.user, token: result.token });
  } catch (err) {
    console.error('login error:', err);
    res.status(500).json({ error: 'failed to login' });
  }
});

// POST /api/auth/logout
authRouter.post('/logout', async (req: Request, res: Response) => {
  try {
    const token = authService.extractToken(req);
    if (token) {
      await authService.logout(token);
    }

    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ message: 'logged out' });
  } catch (err) {
    console.error('logout error:', err);
    res.status(500).json({ error: 'failed to logout' });
  }
});

// GET /api/auth/me
authRouter.get('/me', async (req: Request, res: Response) => {
  try {
    const token = authService.extractToken(req);
    if (!token) {
      res.json({ user: null });
      return;
    }

    const user = await authService.me(token);
    res.json({ user });
  } catch (err) {
    console.error('me error:', err);
    res.json({ user: null });
  }
});
