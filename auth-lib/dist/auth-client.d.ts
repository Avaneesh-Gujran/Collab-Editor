import { Request, Response, NextFunction } from 'express';
import { AuthUser, AuthClientOptions } from './types';
export declare class AuthClient {
    private authServiceUrl;
    private serviceTokens;
    private timeout;
    constructor(options: AuthClientOptions);
    /**
     * Verify a session by calling GET /api/auth/me on the auth-service.
     * Forwards the credential (cookie or bearer token) to the auth-service.
     */
    verifySession(headers: {
        cookie?: string;
        authorization?: string;
    }): Promise<AuthUser | null>;
    /**
     * Returns Express middleware that verifies auth on every request.
     *
     * Usage:
     *   app.use('/api/documents', authClient.requireAuth(), documentRouter);
     */
    requireAuth(): (req: Request, res: Response, next: NextFunction) => Promise<void>;
}
//# sourceMappingURL=auth-client.d.ts.map