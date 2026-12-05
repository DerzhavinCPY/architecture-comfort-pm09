import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const serverRoot = fileURLToPath(new URL('../../', import.meta.url));
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

function port(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Некорректная настройка ${name}`);
  }
  return parsed;
}

function boolean(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`Некорректная настройка ${name}`);
}

export function readConfig(env = process.env) {
  const smtpMode = env.SMTP_MODE || (env.SMTP_HOST ? 'smtp' : 'local');
  if (!['smtp', 'ethereal', 'local'].includes(smtpMode)) throw new Error('Некорректная настройка SMTP_MODE');
  return {
    host: env.HOST || '127.0.0.1',
    port: port(env.PORT, 3001, 'PORT'),
    production: env.NODE_ENV === 'production',
    clientDist: path.resolve(serverRoot, '../client/dist'),
    mongoUri: env.MONGODB_URI || '',
    mongoDb: env.MONGODB_DB || 'house_construction',
    mongoLocal: boolean(env.MONGODB_LOCAL, true, 'MONGODB_LOCAL'),
    mongoPort: port(env.MONGODB_PORT, 27017, 'MONGODB_PORT'),
    mongoVersion: env.MONGODB_VERSION || undefined,
    mongoDataPath: path.join(serverRoot, 'storage/mongodb'),
    mongoBinaryPath: path.join(serverRoot, 'node_modules/.cache/mongodb-binaries'),
    smtp: {
      mode: smtpMode,
      host: env.SMTP_HOST || '',
      port: port(env.SMTP_PORT, 587, 'SMTP_PORT'),
      secure: boolean(env.SMTP_SECURE, false, 'SMTP_SECURE'),
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
      from: env.SMTP_FROM || 'info@architecturecomfort.ru',
      testMode: boolean(env.SMTP_TEST_MODE, !env.SMTP_HOST, 'SMTP_TEST_MODE'),
      localPort: port(env.SMTP_TEST_PORT, 1025, 'SMTP_TEST_PORT'),
      previewPort: port(env.SMTP_PREVIEW_PORT, 8025, 'SMTP_PREVIEW_PORT'),
      storage: path.join(serverRoot, 'storage/mail'),
    },
  };
}
