import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.endpoint';
import { policyRouter } from './routes/policy.endpoint';

const app = express();
const PORT = process.env.PORT || 3002;

app.use(express.json());
app.use(cookieParser());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'auth-service' });
});

app.use('/api/auth', authRouter);
app.use('/api/policies', policyRouter);

app.listen(PORT, () => {
  console.log(`auth-service running on port ${PORT}`);
});
