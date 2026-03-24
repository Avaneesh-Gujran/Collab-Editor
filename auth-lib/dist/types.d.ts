import { Request } from 'express';
/** User object returned by auth-service GET /api/auth/me */
export interface AuthUser {
    id: string;
    email: string;
    name: string;
    role: string;
}
/** Configuration for AuthClient */
export interface AuthClientOptions {
    /** Base URL of the auth-service, e.g. "http://localhost:3002" */
    authServiceUrl: string;
    /**
     * Service tokens for service-to-service auth.
     * Map of token → service name.
     * e.g. { 'secret-token': 'collab-service' }
     */
    serviceTokens?: Record<string, string>;
    /** Timeout in ms for auth-service calls. Default: 5000 */
    timeout?: number;
}
/** Express Request with authenticated user attached */
export interface AuthenticatedRequest extends Request {
    user: AuthUser;
}
//# sourceMappingURL=types.d.ts.map