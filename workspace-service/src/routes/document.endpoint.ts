import { Router, Request, Response } from 'express';
import {
  validateListQuery,
  validateId,
  validateCreateBody,
  validateUpdateBody,
} from './document.validation';
import * as documentService from './document.service';

export const documentRouter = Router();

// GET /api/documents?limit=20&offset=0
documentRouter.get('/', validateListQuery, async (req: Request, res: Response) => {
  try {
    const result = await documentService.listDocuments((req as any).validated);
    res.json(result);
  } catch (err) {
    console.error('list documents error:', err);
    res.status(500).json({ error: 'failed to list documents' });
  }
});

// GET /api/documents/:id
documentRouter.get('/:id', validateId, async (req: Request, res: Response) => {
  try {
    const doc = await documentService.getDocumentById(req.params.id as string);
    if (!doc) {
      res.status(404).json({ error: 'document not found' });
      return;
    }
    res.json(doc);
  } catch (err) {
    console.error('get document error:', err);
    res.status(500).json({ error: 'failed to get document' });
  }
});

// POST /api/documents
documentRouter.post('/', validateCreateBody, async (req: Request, res: Response) => {
  try {
    const doc = await documentService.createDocument((req as any).validated);
    res.status(201).json(doc);
  } catch (err) {
    console.error('create document error:', err);
    res.status(500).json({ error: 'failed to create document' });
  }
});

// PUT /api/documents/:id
documentRouter.put('/:id', validateId, validateUpdateBody, async (req: Request, res: Response) => {
  try {
    const doc = await documentService.updateDocument(req.params.id as string, (req as any).validated);
    if (!doc) {
      res.status(404).json({ error: 'document not found' });
      return;
    }
    res.json(doc);
  } catch (err) {
    console.error('update document error:', err);
    res.status(500).json({ error: 'failed to update document' });
  }
});

// DELETE /api/documents/:id
documentRouter.delete('/:id', validateId, async (req: Request, res: Response) => {
  try {
    const doc = await documentService.deleteDocument(req.params.id as string);
    if (!doc) {
      res.status(404).json({ error: 'document not found' });
      return;
    }
    res.json({ message: 'deleted', id: doc.id });
  } catch (err) {
    console.error('delete document error:', err);
    res.status(500).json({ error: 'failed to delete document' });
  }
});
