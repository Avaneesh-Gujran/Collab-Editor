import { useState, useEffect, useCallback } from 'react';
import { documentsApi } from '../lib/api';
import type { DocumentSummary } from '../types';

interface UseDocumentsState {
  documents: DocumentSummary[];
  total: number;
  isLoading: boolean;
  error: string | null;
}

export function useDocuments(limit = 20, offset = 0) {
  const [state, setState] = useState<UseDocumentsState>({
    documents: [],
    total: 0,
    isLoading: true,
    error: null,
  });

  const fetchDocuments = useCallback(async () => {
    setState(s => ({ ...s, isLoading: true, error: null }));
    try {
      const data = await documentsApi.list(limit, offset);
      setState({
        documents: data.documents,
        total: data.total,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState(s => ({
        ...s,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load documents',
      }));
    }
  }, [limit, offset]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const createDocument = useCallback(
    async (title: string, ownerId: string): Promise<string> => {
      const doc = await documentsApi.create({ title, ownerId });
      await fetchDocuments();
      return doc.id;
    },
    [fetchDocuments]
  );

  const deleteDocument = useCallback(
    async (id: string) => {
      await documentsApi.delete(id);
      await fetchDocuments();
    },
    [fetchDocuments]
  );

  const renameDocument = useCallback(
    async (id: string, title: string) => {
      await documentsApi.update(id, { title });
      await fetchDocuments();
    },
    [fetchDocuments]
  );

  return {
    ...state,
    refresh: fetchDocuments,
    createDocument,
    deleteDocument,
    renameDocument,
  };
}
