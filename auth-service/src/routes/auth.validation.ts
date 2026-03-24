import { Request, Response, NextFunction } from 'express';

// --- Types ---

export interface RegisterBody {
  email: string;
  name: string;
  password: string;
}

export interface LoginBody {
  email: string;
  password: string;
}

// --- Validators ---

export function validateRegisterBody(req: Request, res: Response, next: NextFunction): void {
  const { email, name, password } = req.body;

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'valid email is required' });
    return;
  }

  if (email.length > 255) {
    res.status(400).json({ error: 'email must be 255 characters or fewer' });
    return;
  }

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    res.status(400).json({ error: 'name is required and must be a non-empty string' });
    return;
  }

  if (name.length > 255) {
    res.status(400).json({ error: 'name must be 255 characters or fewer' });
    return;
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'password must be at least 8 characters' });
    return;
  }

  (req as any).validated = {
    email: email.trim().toLowerCase(),
    name: name.trim(),
    password,
  } as RegisterBody;
  next();
}

export function validateLoginBody(req: Request, res: Response, next: NextFunction): void {
  const { email, password } = req.body;

  if (!email || typeof email !== 'string') {
    res.status(400).json({ error: 'email is required' });
    return;
  }

  if (!password || typeof password !== 'string') {
    res.status(400).json({ error: 'password is required' });
    return;
  }

  (req as any).validated = {
    email: email.trim().toLowerCase(),
    password,
  } as LoginBody;
  next();
}
