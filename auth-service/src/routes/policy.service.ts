import { query, POLICY_SQL } from './policy.utils';
import { CreatePolicyBody } from './policy.validation';

// --- Permission Hierarchy ---

const PERMISSION_RANK: Record<string, number> = {
  owner: 3,
  co_owner: 2,
  viewer: 1,
};

// --- Policy Functions ---

export async function listPolicies(documentId: string) {
  const result = await query(POLICY_SQL.FIND_POLICIES_BY_DOCUMENT, [documentId]);
  return result.rows;
}

export async function createPolicy(
  { documentId, userEmail, permission }: CreatePolicyBody,
  actorId: string,
) {
  // 1. Get actor's own policy on this document
  const actorPolicyResult = await query(
    POLICY_SQL.FIND_POLICY_BY_DOCUMENT_AND_USER,
    [documentId, actorId],
  );
  if (actorPolicyResult.rows.length === 0) {
    return { error: 'you do not have access to this document', status: 403 };
  }

  const actorPermission = actorPolicyResult.rows[0].permission;
  const actorRank = PERMISSION_RANK[actorPermission] || 0;
  const targetRank = PERMISSION_RANK[permission] || 0;

  // 2. Actor must outrank the permission being granted
  if (actorRank <= targetRank) {
    return { error: 'insufficient permissions to grant this access level', status: 403 };
  }

  // 3. Resolve email to user
  const userResult = await query(POLICY_SQL.FIND_USER_BY_EMAIL, [userEmail]);
  if (userResult.rows.length === 0) {
    return { error: 'user not found', status: 404 };
  }
  const targetUserId = userResult.rows[0].id;

  // 4. Prevent self-sharing
  if (targetUserId === actorId) {
    return { error: 'cannot share with yourself', status: 400 };
  }

  // 5. Check for existing policy
  const existingResult = await query(
    POLICY_SQL.FIND_POLICY_BY_DOCUMENT_AND_USER,
    [documentId, targetUserId],
  );
  if (existingResult.rows.length > 0) {
    return { error: 'user already has access to this document', status: 409 };
  }

  // 6. Create the policy
  const result = await query(POLICY_SQL.CREATE_POLICY, [
    documentId, targetUserId, permission, actorId,
  ]);
  return { policy: result.rows[0] };
}

export async function updatePolicy(
  policyId: string,
  permission: string,
  actorId: string,
) {
  // 1. Get the target policy
  const policyResult = await query(POLICY_SQL.FIND_POLICY_BY_ID, [policyId]);
  if (policyResult.rows.length === 0) {
    return { error: 'policy not found', status: 404 };
  }
  const targetPolicy = policyResult.rows[0];

  // Cannot modify owner policy
  if (targetPolicy.permission === 'owner') {
    return { error: 'cannot modify owner policy', status: 403 };
  }

  // 2. Get actor's policy on this document
  const actorPolicyResult = await query(
    POLICY_SQL.FIND_POLICY_BY_DOCUMENT_AND_USER,
    [targetPolicy.document_id, actorId],
  );
  if (actorPolicyResult.rows.length === 0) {
    return { error: 'you do not have access to this document', status: 403 };
  }

  const actorRank = PERMISSION_RANK[actorPolicyResult.rows[0].permission] || 0;
  const currentRank = PERMISSION_RANK[targetPolicy.permission] || 0;
  const newRank = PERMISSION_RANK[permission] || 0;

  // 3. Actor must outrank both current and new permission
  if (actorRank <= currentRank || actorRank <= newRank) {
    return { error: 'insufficient permissions', status: 403 };
  }

  // 4. Update
  const result = await query(POLICY_SQL.UPDATE_POLICY_PERMISSION, [policyId, permission]);
  return { policy: result.rows[0] };
}

export async function revokePolicy(policyId: string, actorId: string) {
  // 1. Get target policy
  const policyResult = await query(POLICY_SQL.FIND_POLICY_BY_ID, [policyId]);
  if (policyResult.rows.length === 0) {
    return { error: 'policy not found', status: 404 };
  }
  const targetPolicy = policyResult.rows[0];

  // 2. Cannot revoke owner
  if (targetPolicy.permission === 'owner') {
    return { error: 'cannot revoke owner access', status: 403 };
  }

  // 3. Get actor's policy
  const actorPolicyResult = await query(
    POLICY_SQL.FIND_POLICY_BY_DOCUMENT_AND_USER,
    [targetPolicy.document_id, actorId],
  );
  if (actorPolicyResult.rows.length === 0) {
    return { error: 'you do not have access to this document', status: 403 };
  }

  const actorRank = PERMISSION_RANK[actorPolicyResult.rows[0].permission] || 0;
  const targetRank = PERMISSION_RANK[targetPolicy.permission] || 0;

  // 4. Actor must strictly outrank target
  if (actorRank <= targetRank) {
    return { error: 'insufficient permissions to revoke this user', status: 403 };
  }

  // 5. Delete
  await query(POLICY_SQL.DELETE_POLICY, [policyId]);
  return { revoked: true, id: policyId };
}

// --- Internal Functions (called by workspace-service) ---

export async function createOwnerPolicy(documentId: string, userId: string) {
  const result = await query(POLICY_SQL.CREATE_OWNER_POLICY, [documentId, userId]);
  return result.rows[0];
}

export async function deleteDocumentPolicies(documentId: string) {
  await query(POLICY_SQL.DELETE_POLICIES_BY_DOCUMENT, [documentId]);
}
