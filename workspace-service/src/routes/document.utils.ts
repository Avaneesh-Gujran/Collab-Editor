import { Pool, QueryResult } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/collab_workspace',
});

export function query(text: string, params?: unknown[]): Promise<QueryResult> {
  return pool.query(text, params);
}

// --- SQL Queries ---

export const SQL = {
  LIST_DOCUMENTS: `
    SELECT id, title, owner_id, created_at, updated_at
    FROM documents
    ORDER BY updated_at DESC
    LIMIT $1 OFFSET $2
  `,

  GET_DOCUMENT_BY_ID: `
    SELECT id, title, content, owner_id, created_at, updated_at
    FROM documents
    WHERE id = $1
  `,

  CREATE_DOCUMENT: `
    INSERT INTO documents (title, content, owner_id)
    VALUES ($1, $2, $3)
    RETURNING id, title, content, owner_id, created_at, updated_at
  `,

  UPDATE_DOCUMENT: `
    UPDATE documents
    SET title = COALESCE($2, title),
        content = COALESCE($3, content),
        updated_at = NOW()
    WHERE id = $1
    RETURNING id, title, content, owner_id, created_at, updated_at
  `,

  DELETE_DOCUMENT: `
    DELETE FROM documents
    WHERE id = $1
    RETURNING id
  `,

  COUNT_DOCUMENTS: `
    SELECT COUNT(*) as total FROM documents
  `,
} as const;
