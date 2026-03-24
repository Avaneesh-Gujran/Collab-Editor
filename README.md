# CoEdit — Real-Time Collaborative Editor

A Google Docs-style collaborative text editor built with a microservices architecture. Multiple users can edit the same document simultaneously with conflict resolution handled by Operational Transformation (OT).

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Services](#services)
   - [auth-service](#auth-service)
   - [workspace-service](#workspace-service)
   - [collab-service](#collab-service)
   - [auth-lib](#auth-lib)
   - [collab-lib](#collab-lib)
   - [frontend](#frontend)
3. [Data Flow](#data-flow)
4. [Key Design Decisions & Tradeoffs](#key-design-decisions--tradeoffs)
5. [Environment Variables](#environment-variables)
6. [Running Locally](#running-locally)
7. [Known Gaps & Future Work](#known-gaps--future-work)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                        Browser                          │
│  React SPA (Vite, port 5173)                            │
│  ┌──────────┐  REST /api/*   ┌──────────────────────┐  │
│  │  Pages   │ ─────────────► │   Vite Dev Proxy     │  │
│  │ (lazy)   │                └──────┬───────┬────────┘  │
│  └──────────┘  WS  /ws              │       │           │
│  ┌──────────┐ ─────────────────────►│       │           │
│  │collab-lib│                       │       │           │
│  └──────────┘                       │       │           │
└─────────────────────────────────────┼───────┼───────────┘
                                      │       │
             ┌────────────────────────┼───────┼──────────────────────────────┐
             │  Backend               │       │                              │
             │                        ▼       ▼                              │
             │  ┌─────────────────┐  ┌─────────────────┐                    │
             │  │  auth-service   │  │workspace-service│                    │
             │  │  (Node / TS)    │  │  (Node / TS)    │                    │
             │  │  port 3002      │  │  port 3001      │                    │
             │  └────────┬────────┘  └────────┬────────┘                    │
             │           │                    │                              │
             │  ┌────────▼────────────────────▼────────┐                    │
             │  │         collab-service (Go)           │                    │
             │  │         port 3003  (WebSocket)        │                    │
             │  │  Calls auth-service  (/api/auth/me)   │                    │
             │  │  Calls workspace-svc (/api/documents) │                    │
             │  └───────────────────────────────────────┘                    │
             │                                                               │
             │  ┌───────────────────┐  ┌───────────────┐                    │
             │  │   PostgreSQL      │  │     Redis      │                    │
             │  │  (shared DB)      │  │  (sessions)    │                    │
             │  └───────────────────┘  └───────────────┘                    │
             └───────────────────────────────────────────────────────────────┘
```

### Port Map

| Service           | Port  | Protocol      |
|-------------------|-------|---------------|
| frontend (dev)    | 5173  | HTTP          |
| workspace-service | 3001  | HTTP (REST)   |
| auth-service      | 3002  | HTTP (REST)   |
| collab-service    | 3003  | WebSocket     |

---

## Services

### auth-service

**Language:** Node.js + TypeScript + Express 5
**Database:** PostgreSQL (persistent sessions) + Redis (fast-path session cache)
**Port:** 3002

Handles user registration, login, logout, and resource-level permission policies.

#### Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/register` | Create account; returns `{ user, token }` + sets HttpOnly session cookie |
| `POST` | `/api/auth/login` | Authenticate; returns `{ user, token }` + sets HttpOnly session cookie |
| `POST` | `/api/auth/logout` | Invalidate session (cookie + Redis + DB) |
| `GET`  | `/api/auth/me` | Validate current session; returns `{ id, email, name }` |
| `GET`  | `/api/policies?resourceId=&resourceType=` | List policies on a resource |
| `POST` | `/api/policies` | Grant permission on a resource |
| `PATCH`| `/api/policies/:id` | Update permission level |
| `DELETE`| `/api/policies/:id` | Revoke permission |

#### Session Dual-Write Strategy

Sessions are written to **both** Redis and PostgreSQL on every login. Reads check Redis first (sub-millisecond), falling back to PostgreSQL if Redis misses. This gives fast auth checks without losing session history if Redis is flushed.

#### Permission Hierarchy

```
owner (3) > co_owner (2) > viewer (1)
```

Actors may only grant/modify permissions at ranks strictly below their own. Only an `owner` can grant `co_owner`.

---

### workspace-service

**Language:** Node.js + TypeScript + Express 5
**Database:** PostgreSQL
**Port:** 3001

Manages document CRUD. All routes require a valid session (checked via `auth-lib`). Service-to-service calls from `collab-service` use a shared bearer token (`COLLAB_SERVICE_TOKEN`).

#### Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET`  | `/api/documents` | List documents accessible to the caller |
| `POST` | `/api/documents` | Create a new document |
| `GET`  | `/api/documents/:id` | Fetch document (content + metadata) |
| `PATCH`| `/api/documents/:id` | Update title or content |
| `DELETE`| `/api/documents/:id` | Delete document |

#### Database Schema (key tables)

```sql
users       (id uuid PK, email, name, passwordHash, createdAt)
documents   (id uuid PK, title, content text, ownerId uuid, createdAt, updatedAt)
policies    (id uuid PK, userId uuid, resourceId uuid, resourceType, permission, createdAt)
sessions    (id uuid PK, userId uuid, token text, expiresAt, createdAt)
```

---

### collab-service

**Language:** Go 1.21
**Dependencies:** `gorilla/websocket`, `go-redis/v9`, `uber/atomic`
**Port:** 3003 (WebSocket only)

The real-time collaboration engine. Accepts WebSocket connections, manages per-document rooms, and applies the OT server algorithm.

#### WebSocket URL

```
ws://localhost:3003/ws?doc={documentId}&token={sessionToken}
```

#### Wire Protocol

**Client → Server**
```json
{ "type": "op", "revision": 5, "op": { "baseLen": 100, "targetLen": 103,
  "components": [{"type":"retain","n":4}, {"type":"insert","text":"hello"}, {"type":"retain","n":96}] } }
```

**Server → Client**

| Message | When |
|---------|------|
| `{ "type": "welcome", "docId", "content", "revision", "userId", "userName" }` | On successful connect |
| `{ "type": "ack", "revision": 6 }` | Sent back to op sender after application |
| `{ "type": "broadcast_op", "revision": 6, "op": {...}, "userId" }` | Sent to all *other* clients |
| `{ "type": "error", "code", "message" }` | On validation failure or internal error |

#### Internal Architecture

```
main.go
  └─ Hub (single goroutine owns rooms map)
       ├─ register channel  ─►  fetches doc from workspace-service
       │                        creates Room if needed
       │                        sends Client → room.join
       └─ unregister channel ─► room.leave

Room (one goroutine per document)
  ├─ join channel    ─►  add Client, send welcome
  ├─ leave channel   ─►  remove Client, close send channel
  └─ incoming channel ─► handleOp (OT algorithm)

Client (two goroutines: readPump + writePump)
  ├─ readPump: WebSocket frame → room.incoming
  └─ writePump: client.send channel → WebSocket frame + ping keepalive
```

#### OT Server Algorithm (`room.go: handleOp`)

```
1.  Validate:    msg.revision ∈ [0, room.revision]
2.  Transform:   for each entry in history[msg.revision:]:
                     incoming, _ = ot.Transform(incoming, entry.op)
                     // client op is 'a' (wins positional ties)
3.  Apply:       room.doc = ot.Apply(room.doc, incoming)
4.  Commit:      room.revision++; append to room.history
5.  ACK sender:  send { type:"ack", revision }
6.  Broadcast:   send broadcast_op to all other clients (non-blocking)
```

#### Auth Before Upgrade

Token verification against auth-service happens **before** `upgrader.Upgrade()`. This allows the server to respond with a plain HTTP `401` — more reliable than WebSocket close codes for client error handling.

---

### auth-lib

**Language:** TypeScript
**Used by:** workspace-service (and optionally other Node services)

A shared library that provides Express middleware for session authentication. Validates `Authorization: Bearer` tokens or HttpOnly session cookies against auth-service's `/api/auth/me` endpoint. Attaches `req.user` on success.

```typescript
import { requireAuth } from 'auth-lib';
router.get('/api/documents', requireAuth, handler);
```

---

### collab-lib

**Language:** TypeScript
**Status:** Stubs only — not yet integrated

Intended to be a shared client-side OT library that both the frontend and any future clients could import. Currently contains empty function stubs. The frontend has its own inline OT implementation in `src/lib/ot.ts` as a stopgap.

---

### frontend

**Framework:** React 19 + TypeScript + Vite
**Styling:** CSS Modules + design tokens in `:root`
**Port (dev):** 5173

#### Pages

| Route | Page | Description |
|-------|------|-------------|
| `/` | WelcomePage | Marketing hero with animated editor mockup |
| `/login` | LoginPage | Split-layout auth form |
| `/signup` | SignUpPage | Split-layout sign-up with password strength indicator |
| `/library` | LibraryPage | Document grid with search, create, rename, delete |
| `/document/:id` | DocumentPage | White-paper editor with real-time collaboration |

#### Components

| Component | Purpose |
|-----------|---------|
| `Toolbar` | Fixed top bar: back, title (editable), save status, connection badge, collaborator avatars, Share button |
| `ShareModal` | Invite by email, change/revoke permissions inline |
| `SearchBar` | Debounced search input (300ms) with clear button |
| `DocumentCard` | Google Docs-style card with three-dot context menu |
| `ProtectedRoute` | Redirects unauthenticated users to `/login` |
| `LoadingSpinner` | Suspense fallback + inline loading states |

#### Code Splitting

All five pages are dynamically imported with `React.lazy()` behind a single `<Suspense>` boundary. Each page compiles to its own JS + CSS chunk and is only downloaded when the user navigates to that route.

```
dist/
  index-[hash].js        ← framework + shared components
  WelcomePage-[hash].js  ← loaded only on /
  LoginPage-[hash].js    ← loaded only on /login
  SignUpPage-[hash].js   ← loaded only on /signup
  LibraryPage-[hash].js  ← loaded only on /library
  DocumentPage-[hash].js ← loaded only on /document/:id
```

#### OT Client State Machine (`useCollabEditor.ts`)

The frontend mirrors the server's OT revision model:

```
State: sync
  ↓ user types
  sendOp() → WebSocket → state: awaiting (pendingOp stored)
  buffer further edits locally

State: awaiting
  ↓ broadcast_op received
  transformOp(pending, serverOp) → apply serverOpPrime locally
  pendingOp ← transformed version
  ↓ ack received
  flush buffer → state: sync (or awaiting again)
```

#### Session Token Strategy

Auth-service sets an **HttpOnly cookie** for REST calls (`credentials: 'include'`). The same token is also returned in the response body and stored in `sessionStorage` — this is the only way to pass credentials in a WebSocket URL (`?token=`), since JavaScript cannot read HttpOnly cookies.

```
Login response
  → Set-Cookie: session=...; HttpOnly  (used by REST calls)
  → body: { user, token }              (stored in sessionStorage for WS)
```

---

## Data Flow

### First Load (Library Page)

```
Browser                auth-service          workspace-service
  │  GET /api/auth/me       │                        │
  │ ─────────────────────► │                        │
  │ ◄─────────────────────  │  { id, email, name }   │
  │                                                  │
  │  GET /api/documents     │                        │
  │ ──────────────────────────────────────────────► │
  │ ◄──────────────────────────────────────────────  │  [{ id, title, ... }]
```

### Opening a Document (Real-Time)

```
Browser           collab-service        auth-service    workspace-service
  │  WS connect ?doc=X&token=T   │            │               │
  │ ───────────────────────────► │            │               │
  │                               │ GET /api/auth/me          │
  │                               │ ─────────────────────────►│
  │                               │ ◄─────────────────────────│  { userId }
  │                               │                            │
  │                               │ GET /api/documents/X       │
  │                               │ ──────────────────────────►│
  │                               │ ◄──────────────────────────│  { content }
  │                               │                            │
  │  { type:"welcome", content }  │                            │
  │ ◄─────────────────────────── │                            │
  │                               │                            │
  │  { type:"op", revision:0 }   │                            │
  │ ───────────────────────────► │  Transform + Apply         │
  │  { type:"ack", revision:1 }  │                            │
  │ ◄─────────────────────────── │                            │
  │                               │ broadcast_op → other clients
```

---

## Key Design Decisions & Tradeoffs

### 1. Operational Transformation vs. CRDT

**Chose OT.** CRDTs (e.g. Yjs, Automerge) eliminate the central server requirement and handle network partitions gracefully, but bring significant implementation complexity and metadata overhead (tombstones, vector clocks). OT with a central server is simpler to reason about, keeps the server as the single source of truth, and is well-proven (Google Docs used OT for years). Tradeoff: requires the server to be available; no offline-first support.

### 2. Go for collab-service vs. Node.js

**Chose Go.** The collab-service is the most performance-critical piece — it handles every keystroke from every connected user. Go's goroutines are cheap (2KB stack vs Node's event loop) and the lack of a GIL means true parallelism for CPU-bound OT transforms. Tradeoff: a different language in the stack means more context-switching for developers.

### 3. Single-Goroutine Rooms (No Mutex)

Each `Room` runs as a single goroutine that owns all mutable state (`doc`, `revision`, `history`, `clients`). Other goroutines communicate via channels. This is Go's "share memory by communicating" idiom — no mutexes, no data races, straightforward to reason about. Tradeoff: a slow or blocked room goroutine delays all clients in that room.

### 4. Auth Before WebSocket Upgrade

Token verification happens before `upgrader.Upgrade()` so the server can return a plain HTTP `401`. Once a WebSocket is established, the only way to signal auth failure is via a close frame with a status code, which is harder for clients to distinguish reliably across browsers. Tradeoff: one extra HTTP round-trip to auth-service per connection.

### 5. HttpOnly Cookie + sessionStorage Token Duality

REST calls use an HttpOnly cookie (`credentials: 'include'`) for XSS safety. WebSocket connections need the token in a URL query parameter because the browser WebSocket API does not allow custom headers. The login endpoint therefore returns the token in the response body as well, which the frontend stores in `sessionStorage`. `sessionStorage` is cleared on tab close (unlike `localStorage`) limiting the exposure window. Tradeoff: the token exists in JavaScript-accessible storage, creating a small XSS attack surface for the WS token.

### 6. Vite Dev Proxy (No CORS Middleware)

In development, Vite proxies `/api/auth`, `/api/policies`, `/api/documents`, and `/ws` to the respective backend services. This means no CORS headers need to be added to any service — the browser sees all requests as same-origin (`localhost:5173`). Tradeoff: production deployments need an nginx/ALB reverse proxy configured with the same routing rules; a developer who bypasses Vite will hit CORS errors.

### 7. In-Memory Room State

Document content and OT history live in RAM inside the collab-service Room structs. This is fast and simple. Tradeoffs:
- If collab-service restarts, all in-flight edits are lost (clients must reconnect and reload from workspace-service's last persisted snapshot).
- Collab-service cannot be horizontally scaled — two instances would have different room states. A Redis pub/sub layer would be needed for multi-instance deployments (infrastructure for this is already included via the go-redis dependency).

### 8. No Persistence Back to DB from collab-service

Collab-service applies edits in memory but does **not** write them back to workspace-service's PostgreSQL. The frontend debounces a direct `PATCH /api/documents/:id` call on user input. This means collab-service and workspace-service can briefly disagree on document content. In production, collab-service should emit periodic snapshots to workspace-service (e.g., every N ops or every 30 seconds).

### 9. React.lazy + Suspense Code Splitting

All five pages are behind `React.lazy()`. Users download only the code for the page they visit. The Suspense boundary wraps the entire `<Routes>` tree with a `LoadingSpinner` so navigation shows a spinner during chunk download. Tradeoff: first navigation to each page has a small extra network round-trip; mitigated by `<link rel="prefetch">` hints (not yet implemented).

---

## Environment Variables

### auth-service

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3002` | HTTP port |
| `DATABASE_URL` | — | PostgreSQL connection string |
| `REDIS_URL` | — | Redis connection string |
| `SESSION_SECRET` | — | Secret for session signing |
| `BCRYPT_ROUNDS` | `12` | Password hash cost |

### workspace-service

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | HTTP port |
| `DATABASE_URL` | — | PostgreSQL connection string |
| `AUTH_SERVICE_URL` | `http://localhost:3002` | Auth-service base URL |
| `COLLAB_SERVICE_TOKEN` | — | Bearer token that collab-service uses for S2S calls |

### collab-service

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3003` | WebSocket port |
| `AUTH_SERVICE_URL` | `http://localhost:3002` | Used to verify tokens |
| `WORKSPACE_SERVICE_URL` | `http://localhost:3001` | Used to fetch initial document content |
| `COLLAB_SERVICE_TOKEN` | `""` | Must match value in workspace-service |

---

## Running Locally

### Prerequisites

- Node.js ≥ 20
- Go ≥ 1.21
- PostgreSQL ≥ 14
- Redis ≥ 7

### 1. Database Setup

```bash
createdb coedit
# auth-service migrations
cd auth-service && npm run migrate:up
# workspace-service migrations
cd workspace-service && npm run migrate:up
```

### 2. auth-lib

```bash
cd auth-lib
npm install
npm run build
```

### 3. auth-service

```bash
cd auth-service
npm install
# create .env from .env.example, fill in DATABASE_URL, REDIS_URL, SESSION_SECRET
npm run dev
```

### 4. workspace-service

```bash
cd workspace-service
npm install
# create .env — set COLLAB_SERVICE_TOKEN to any shared secret string
npm run dev
```

### 5. collab-service

```bash
cd collab-service
go mod download
# set env vars (or export inline):
# COLLAB_SERVICE_TOKEN must match workspace-service's value
go run .
```

### 6. frontend

```bash
cd frontend
npm install
npm run dev
# open http://localhost:5173
```

---

## Known Gaps & Future Work

The following issues were identified during the initial audit. Priority is approximate.

### Bugs

| Priority | Location | Issue |
|----------|----------|-------|
| High | `frontend/src/hooks/useCollabEditor.ts:170` | Collaborator display shows `userId` instead of `userName` — fix: `userName: msg.userName` |
| Medium | `collab-service/hub.go` | Rooms are never garbage-collected after all clients disconnect — memory leaks over time |
| Medium | `collab-service` | No write-back to workspace-service; edits are lost if collab-service restarts |

### Missing Features

| Priority | Feature | Notes |
|----------|---------|-------|
| High | collab-lib integration | `collab-lib` stubs exist but are unused; frontend has its own inline OT copy |
| High | Collab-service → DB persistence | Periodic snapshot writes to workspace-service needed for durability |
| Medium | Room GC / idle timeout | Rooms with no connected clients should be evicted after N minutes |
| Medium | Reconnection / resume | Client reconnect re-fetches full document; delta resume would be more efficient |
| Medium | Horizontal scaling | collab-service is single-instance; Redis pub/sub infrastructure is available but not wired |
| Low | `<link rel="prefetch">` hints | Would eliminate the per-page chunk download latency on first navigation |
| Low | Referential integrity | No FK constraints between `policies`, `documents`, and `users` tables |
| Low | Rate limiting | No request rate limits on any service |
| Low | collab-lib npm publish | Should be published internally so frontend imports it rather than duplicating OT code |
