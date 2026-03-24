import type { User, Document, ListDocumentsResponse, Policy, Permission } from '../types';

// ---------------------------------------------------------------------------
// Base fetch — cookies are included for auth-service & workspace-service.
// Vite proxy handles routing to the correct backend in development.
// ---------------------------------------------------------------------------

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include', // send HttpOnly session cookie
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let errorMsg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      errorMsg = body.error || errorMsg;
    } catch {
      // ignore parse errors
    }
    throw new Error(errorMsg);
  }

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Auth API  (proxied to http://localhost:3002)
// ---------------------------------------------------------------------------

export interface RegisterPayload {
  email: string;
  name: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token: string; // session token — returned in body for WebSocket use
}

export const authApi = {
  register: (payload: RegisterPayload) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: LoginPayload) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ message: string }>('/api/auth/logout', { method: 'POST' }),

  me: () =>
    request<{ user: User | null }>('/api/auth/me'),
};

// ---------------------------------------------------------------------------
// Documents API  (proxied to http://localhost:3001)
// ---------------------------------------------------------------------------

export const documentsApi = {
  list: (limit = 20, offset = 0) =>
    request<ListDocumentsResponse>(`/api/documents?limit=${limit}&offset=${offset}`),

  get: (id: string) =>
    request<Document>(`/api/documents/${id}`),

  create: (payload: { title: string; content?: string; ownerId: string }) =>
    request<Document>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: { title?: string; content?: string }) =>
    request<Document>(`/api/documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  delete: (id: string) =>
    request<{ message: string; id: string }>(`/api/documents/${id}`, {
      method: 'DELETE',
    }),
};

// ---------------------------------------------------------------------------
// Policies API  (proxied to http://localhost:3002)
// ---------------------------------------------------------------------------

export const policiesApi = {
  listForDocument: (documentId: string) =>
    request<{ documentId: string; policies: Policy[] }>(
      `/api/policies/document/${documentId}`
    ),

  grant: (payload: { documentId: string; userEmail: string; permission: Permission }) =>
    request<Policy>('/api/policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (policyId: string, permission: Permission) =>
    request<Policy>(`/api/policies/${policyId}`, {
      method: 'PUT',
      body: JSON.stringify({ permission }),
    }),

  revoke: (policyId: string) =>
    request<{ message: string; id: string }>(`/api/policies/${policyId}`, {
      method: 'DELETE',
    }),
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build the WebSocket URL for a document room, using the session token. */
export function buildWsUrl(docId: string, token: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?doc=${encodeURIComponent(docId)}&token=${encodeURIComponent(token)}`;
}
