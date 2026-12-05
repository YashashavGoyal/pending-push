import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const rawJwtSecret = process.env.JWT_SECRET_KEY?.trim();

if (!rawJwtSecret && nodeEnv === 'production') {
  throw new Error('CRITICAL: JWT_SECRET_KEY environment variable must be set in production.');
}

const fallbackEphemeralSecret = crypto.randomBytes(32).toString('hex');

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  host: process.env.HOST || (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1'),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  jwtSecret: rawJwtSecret || fallbackEphemeralSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  nodeEnv,
  internalHealthKey: process.env.INTERNAL_HEALTH_KEY?.trim() || '',
  databaseUrl: process.env.DATABASE_URL || '',
  omnisocket: {
    url: process.env.OMNISOCKET_URL || 'https://omni-socket.onrender.com',
    appId: process.env.OMNISOCKET_APP_ID || '',
    apiKey: process.env.OMNISOCKET_API_KEY || '',
  },
};
