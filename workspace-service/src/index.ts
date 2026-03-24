import 'dotenv/config';
import express from 'express';
import { AuthClient } from 'auth-lib';
import { documentRouter } from './routes/document.endpoint';

const app = express();
const PORT = process.env.PORT || 3001;

const authClient = new AuthClient({
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:3002',
  serviceTokens: {
    [process.env.COLLAB_SERVICE_TOKEN || '']: 'collab-service',
  },
});

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'workspace-service' });
});

app.use('/api/documents', authClient.requireAuth(), documentRouter);

app.listen(PORT, () => {
  console.log(`workspace-service running on port ${PORT}`);
});
