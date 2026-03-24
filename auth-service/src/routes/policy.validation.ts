import { Request, Response, NextFunction } from 'express';

// --- Types ---

export interface CreatePolicyBody {
  documentId: string;
  userEmail: string;
  permission: 'co_owner' | 'viewer';
}

export interface UpdatePolicyBody {
  permission: 'co_owner' | 'viewer';
}

// --- Constants ---

const VALID_SHARE_PERMISSIONS = ['co_owner', 'viewer'];

// --- Validators ---

export function validateDocumentId(req: Request, res: Response, next: NextFunction): void {
  const { documentId } = req.params;

  if (!documentId || typeof documentId !== 'string' || documentId.trim().length === 0) {
    res.status(400).json({ error: 'invalid document id' });
    return;
  }

  next();
}

export function validatePolicyId(req: Request, res: Response, next: NextFunction): void {
  const { id } = req.params;

  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    res.status(400).json({ error: 'invalid policy id' });
    return;
  }

  next();
}

export function validateCreatePolicyBody(req: Request, res: Response, next: NextFunction): void {
  const { documentId, userEmail, permission } = req.body;

  if (!documentId || typeof documentId !== 'string') {
    res.status(400).json({ error: 'documentId is required' });
    return;
  }

  if (!userEmail || typeof userEmail !== 'string' || !userEmail.includes('@')) {
    res.status(400).json({ error: 'valid userEmail is required' });
    return;
  }

  if (!permission || !VALID_SHARE_PERMISSIONS.includes(permission)) {
    res.status(400).json({ error: 'permission must be "co_owner" or "viewer"' });
    return;
  }

  (req as any).validated = {
    documentId,
    userEmail: userEmail.trim().toLowerCase(),
    permission,
  } as CreatePolicyBody;
  next();
}

export function validateUpdatePolicyBody(req: Request, res: Response, next: NextFunction): void {
  const { permission } = req.body;

  if (!permission || !VALID_SHARE_PERMISSIONS.includes(permission)) {
    res.status(400).json({ error: 'permission must be "co_owner" or "viewer"' });
    return;
  }

  (req as any).validated = { permission } as UpdatePolicyBody;
  next();
}
