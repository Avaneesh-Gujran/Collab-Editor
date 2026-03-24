import { query, SQL } from './document.utils';
import { ListQuery, CreateBody, UpdateBody } from './document.validation';

export async function listDocuments({ limit, offset }: ListQuery) {
  const [docsResult, countResult] = await Promise.all([
    query(SQL.LIST_DOCUMENTS, [limit, offset]),
    query(SQL.COUNT_DOCUMENTS),
  ]);

  return {
    documents: docsResult.rows,
    total: parseInt(countResult.rows[0].total),
    limit,
    offset,
  };
}

export async function getDocumentById(id: string) {
  const result = await query(SQL.GET_DOCUMENT_BY_ID, [id]);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
}

export async function createDocument({ title, content, ownerId }: CreateBody) {
  const result = await query(SQL.CREATE_DOCUMENT, [title, content || '', ownerId]);
  return result.rows[0];
}

export async function updateDocument(id: string, { title, content }: UpdateBody) {
  const result = await query(SQL.UPDATE_DOCUMENT, [id, title, content]);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
}

export async function deleteDocument(id: string) {
  const result = await query(SQL.DELETE_DOCUMENT, [id]);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
}
