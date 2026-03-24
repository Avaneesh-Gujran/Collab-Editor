import { Request, Response, NextFunction } from 'express';
import { AuthUser, AuthClientOptions, AuthenticatedRequest } from './types';

export class AuthClient {
  private authServiceUrl: string;
  private serviceTokens: Record<string, string>;
  private timeout: number;

  constructor(options: AuthClientOptions) {
    this.authServiceUrl = options.authServiceUrl;
    this.serviceTokens = options.serviceTokens || {};
    this.timeout = options.timeout || 5000;
  }

  /**
   * Verify a session by calling GET /api/auth/me on the auth-service.
   * Forwards the credential (cookie or bearer token) to the auth-service.
   */
  async verifySession(headers: {
    cookie?: string;
    authorization?: string;
  }): Promise<AuthUser | null> {
    const url = `${this.authServiceUrl}/api/auth/me`;

    const forwardHeaders: Record<string, string> = {};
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

      const body = (await response.json()) as { user: AuthUser | null };
      return body.user;
    } catch {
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
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      // 1. Check for service-to-service token
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7);
        const serviceName = this.serviceTokens[token];
        if (serviceName) {
          (req as AuthenticatedRequest).user = {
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
      (req as AuthenticatedRequest).user = user;
      next();
    };
  }
}
