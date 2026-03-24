import { query } from './auth.utils';

export { query };

export const POLICY_SQL = {
  FIND_POLICY_BY_ID: `
    SELECT id, document_id, user_id, permission, granted_by, created_at, updated_at
    FROM policies
    WHERE id = $1
  `,

  FIND_POLICIES_BY_DOCUMENT: `
    SELECT p.id, p.document_id, p.user_id, p.permission, p.granted_by,
           p.created_at, p.updated_at,
           u.email AS user_email, u.name AS user_name
    FROM policies p
    JOIN users u ON p.user_id = u.id
    WHERE p.document_id = $1
    ORDER BY p.created_at ASC
  `,

  FIND_POLICY_BY_DOCUMENT_AND_USER: `
    SELECT id, document_id, user_id, permission, granted_by, created_at, updated_at
    FROM policies
    WHERE document_id = $1 AND user_id = $2
  `,

  CREATE_POLICY: `
    INSERT INTO policies (document_id, user_id, permission, granted_by)
    VALUES ($1, $2, $3, $4)
    RETURNING id, document_id, user_id, permission, granted_by, created_at, updated_at
  `,

  UPDATE_POLICY_PERMISSION: `
    UPDATE policies
    SET permission = $2, updated_at = NOW()
    WHERE id = $1
    RETURNING id, document_id, user_id, permission, granted_by, created_at, updated_at
  `,

  DELETE_POLICY: `
    DELETE FROM policies
    WHERE id = $1
    RETURNING id, document_id, user_id, permission
  `,

  DELETE_POLICIES_BY_DOCUMENT: `
    DELETE FROM policies
    WHERE document_id = $1
  `,

  CREATE_OWNER_POLICY: `
    INSERT INTO policies (document_id, user_id, permission, granted_by)
    VALUES ($1, $2, 'owner', $2)
    RETURNING id, document_id, user_id, permission, granted_by, created_at, updated_at
  `,

  FIND_USER_BY_EMAIL: `
    SELECT id, email, name FROM users WHERE email = $1
  `,
} as const;
