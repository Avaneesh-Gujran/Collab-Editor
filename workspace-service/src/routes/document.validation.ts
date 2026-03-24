import { Request, Response, NextFunction } from 'express';

// --- Types ---

export interface ListQuery {
  limit: number;
  offset: number;
}

export interface CreateBody {
  title: string;
  content?: string;
  ownerId: string;
}

export interface UpdateBody {
  title?: string;
  content?: string;
}

// --- Validators ---

export function validateListQuery(req: Request, res: Response, next: NextFunction): void {
  const limit = parseInt(req.query.limit as string) || 20;
  const offset = parseInt(req.query.offset as string) || 0;

  if (limit < 1 || limit > 100) {
    res.status(400).json({ error: 'limit must be between 1 and 100' });
    return;
  }

  if (offset < 0) {
    res.status(400).json({ error: 'offset must be non-negative' });
    return;
  }

  (req as any).validated = { limit, offset } as ListQuery;
  next();
}

export function validateId(req: Request, res: Response, next: NextFunction): void {
  const { id } = req.params;

  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    res.status(400).json({ error: 'invalid document id' });
    return;
  }

  next();
}

export function validateCreateBody(req: Request, res: Response, next: NextFunction): void {
  const { title, ownerId, content } = req.body;

  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    res.status(400).json({ error: 'title is required and must be a non-empty string' });
    return;
  }

  if (title.length > 255) {
    res.status(400).json({ error: 'title must be 255 characters or fewer' });
    return;
  }

  if (!ownerId || typeof ownerId !== 'string') {
    res.status(400).json({ error: 'ownerId is required' });
    return;
  }

  if (content !== undefined && typeof content !== 'string') {
    res.status(400).json({ error: 'content must be a string' });
    return;
  }

  (req as any).validated = { title: title.trim(), ownerId, content: content || '' } as CreateBody;
  next();
}

export function validateUpdateBody(req: Request, res: Response, next: NextFunction): void {
  const { title, content } = req.body;

  if (title !== undefined && (typeof title !== 'string' || title.trim().length === 0)) {
    res.status(400).json({ error: 'title must be a non-empty string' });
    return;
  }

  if (title !== undefined && title.length > 255) {
    res.status(400).json({ error: 'title must be 255 characters or fewer' });
    return;
  }

  if (content !== undefined && typeof content !== 'string') {
    res.status(400).json({ error: 'content must be a string' });
    return;
  }

  if (title === undefined && content === undefined) {
    res.status(400).json({ error: 'at least one of title or content is required' });
    return;
  }

  (req as any).validated = {
    title: title?.trim(),
    content,
  } as UpdateBody;
  next();
}
