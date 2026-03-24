// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export interface Document {
  id: string;
  title: string;
  content: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface ListDocumentsResponse {
  documents: DocumentSummary[];
  total: number;
  limit: number;
  offset: number;
}

// ---------------------------------------------------------------------------
// Policies
// ---------------------------------------------------------------------------

export type Permission = 'owner' | 'co_owner' | 'viewer';

export interface Policy {
  id: string;
  document_id: string;
  user_id: string;
  permission: Permission;
  granted_by: string;
  created_at: string;
  updated_at: string;
  user_email?: string;
  user_name?: string;
}

// ---------------------------------------------------------------------------
// OT wire types (matches collab-service message.go)
// ---------------------------------------------------------------------------

export type ComponentType = 'retain' | 'insert' | 'delete';

export interface WireComponent {
  type: ComponentType;
  n?: number;   // retain / delete
  text?: string; // insert
}

export interface WireOp {
  baseLen: number;
  targetLen: number;
  components: WireComponent[];
}

// ---------------------------------------------------------------------------
// WebSocket messages
// ---------------------------------------------------------------------------

export type WsMsgType =
  | 'op'
  | 'welcome'
  | 'ack'
  | 'broadcast_op'
  | 'error';

export interface WsWelcome {
  type: 'welcome';
  docId: string;
  content: string;
  revision: number;
  userId: string;
  userName: string;
}

export interface WsAck {
  type: 'ack';
  revision: number;
}

export interface WsBroadcastOp {
  type: 'broadcast_op';
  revision: number;
  op: WireOp;
  userId: string;
}

export interface WsError {
  type: 'error';
  code: string;
  message: string;
}

export interface WsOpMessage {
  type: 'op';
  revision: number;
  op: WireOp;
}

export type WsMessage = WsWelcome | WsAck | WsBroadcastOp | WsError;

// ---------------------------------------------------------------------------
// Collaborator presence
// ---------------------------------------------------------------------------

export interface Collaborator {
  userId: string;
  userName: string;
}
