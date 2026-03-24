import { Router, Request, Response } from 'express';
import {
  validateDocumentId,
  validateCreatePolicyBody,
  validatePolicyId,
  validateUpdatePolicyBody,
} from './policy.validation';
import * as policyService from './policy.service';
import { requireSession } from './auth.service';
import { requireServiceToken } from './auth.utils';

export const policyRouter = Router();

const sessionAuth = requireSession();

// --- User-facing routes (session auth) ---

// GET /api/policies/document/:documentId
policyRouter.get(
  '/document/:documentId',
  sessionAuth,
  validateDocumentId,
  async (req: Request, res: Response) => {
    try {
      const policies = await policyService.listPolicies(req.params.documentId as string);
      res.json({ documentId: req.params.documentId, policies });
    } catch (err) {
      console.error('list policies error:', err);
      res.status(500).json({ error: 'failed to list policies' });
    }
  },
);

// POST /api/policies
policyRouter.post(
  '/',
  sessionAuth,
  validateCreatePolicyBody,
  async (req: Request, res: Response) => {
    try {
      const result = await policyService.createPolicy(
        (req as any).validated,
        (req as any).user.id,
      );
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result.policy);
    } catch (err) {
      console.error('create policy error:', err);
      res.status(500).json({ error: 'failed to create policy' });
    }
  },
);

// PUT /api/policies/:id
policyRouter.put(
  '/:id',
  sessionAuth,
  validatePolicyId,
  validateUpdatePolicyBody,
  async (req: Request, res: Response) => {
    try {
      const result = await policyService.updatePolicy(
        req.params.id as string,
        (req as any).validated.permission,
        (req as any).user.id,
      );
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.policy);
    } catch (err) {
      console.error('update policy error:', err);
      res.status(500).json({ error: 'failed to update policy' });
    }
  },
);

// DELETE /api/policies/:id
policyRouter.delete(
  '/:id',
  sessionAuth,
  validatePolicyId,
  async (req: Request, res: Response) => {
    try {
      const result = await policyService.revokePolicy(
        req.params.id as string,
        (req as any).user.id,
      );
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ message: 'access revoked', id: result.id });
    } catch (err) {
      console.error('revoke policy error:', err);
      res.status(500).json({ error: 'failed to revoke policy' });
    }
  },
);

// --- Internal routes (service-to-service, called by workspace-service) ---

// POST /api/policies/internal/document-created
policyRouter.post(
  '/internal/document-created',
  requireServiceToken(),
  async (req: Request, res: Response) => {
    try {
      const { documentId, userId } = req.body;
      if (!documentId || !userId) {
        res.status(400).json({ error: 'documentId and userId are required' });
        return;
      }
      const policy = await policyService.createOwnerPolicy(documentId, userId);
      res.status(201).json(policy);
    } catch (err) {
      console.error('create owner policy error:', err);
      res.status(500).json({ error: 'failed to create owner policy' });
    }
  },
);

// POST /api/policies/internal/document-deleted
policyRouter.post(
  '/internal/document-deleted',
  requireServiceToken(),
  async (req: Request, res: Response) => {
    try {
      const { documentId } = req.body;
      if (!documentId) {
        res.status(400).json({ error: 'documentId is required' });
        return;
      }
      await policyService.deleteDocumentPolicies(documentId);
      res.json({ message: 'policies deleted' });
    } catch (err) {
      console.error('delete document policies error:', err);
      res.status(500).json({ error: 'failed to delete policies' });
    }
  },
);
