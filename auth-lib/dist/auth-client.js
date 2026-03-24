"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthClient = void 0;
class AuthClient {
    constructor(options) {
        this.authServiceUrl = options.authServiceUrl;
        this.serviceTokens = options.serviceTokens || {};
        this.timeout = options.timeout || 5000;
    }
    /**
     * Verify a session by calling GET /api/auth/me on the auth-service.
     * Forwards the credential (cookie or bearer token) to the auth-service.
     */
    async verifySession(headers) {
        const url = `${this.authServiceUrl}/api/auth/me`;
        const forwardHeaders = {};
        if (headers.cookie) {
            forwardHeaders['Cookie'] = headers.cookie;
        }
        if (headers.authorization) {
            forwardHeaders['Authorization'] = headers.authorization;
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);
        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: forwardHeaders,
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (!response.ok) {
                return null;
            }
            const body = (await response.json());
            return body.user;
        }
        catch {
            clearTimeout(timeoutId);
            return null;
        }
    }
    /**
     * Returns Express middleware that verifies auth on every request.
     *
     * Usage:
     *   app.use('/api/documents', authClient.requireAuth(), documentRouter);
     */
    requireAuth() {
        return async (req, res, next) => {
            // 1. Check for service-to-service token
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith('Bearer ')) {
                const token = authHeader.slice(7);
                const serviceName = this.serviceTokens[token];
                if (serviceName) {
                    req.user = {
                        id: `service:${serviceName}`,
                        email: '',
                        name: serviceName,
                        role: 'service',
                    };
                    next();
                    return;
                }
            }
            // 2. Verify session with auth-service
            const user = await this.verifySession({
                cookie: req.headers.cookie,
                authorization: authHeader,
            });
            if (!user) {
                res.status(401).json({ error: 'unauthorized' });
                return;
            }
            // 3. Attach user and proceed
            req.user = user;
            next();
        };
    }
}
exports.AuthClient = AuthClient;
//# sourceMappingURL=auth-client.js.map