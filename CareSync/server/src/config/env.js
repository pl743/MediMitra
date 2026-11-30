import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const rawEnv = process.env;
const errors = {};

const port = rawEnv.PORT || '5000';
const nodeEnv = rawEnv.NODE_ENV || 'development';
const mongoUri = rawEnv.MONGODB_URI || '';
const accessSecret = rawEnv.JWT_ACCESS_SECRET || '';
const refreshSecret = rawEnv.JWT_REFRESH_SECRET || '';
const accessExpiresIn = rawEnv.JWT_ACCESS_EXPIRES_IN || '15m';
const refreshExpiresIn = rawEnv.JWT_REFRESH_EXPIRES_IN || '7d';
const clientOrigin = rawEnv.CLIENT_ORIGIN || 'http://localhost:5173';
const rateLimitAuthMax = rawEnv.RATE_LIMIT_AUTH_MAX || '10';
const rateLimitWindow = rawEnv.RATE_LIMIT_AUTH_WINDOW_MINUTES || '15';
const uploadMaxBytes = rawEnv.UPLOAD_MAX_SIZE_BYTES || '5242880';
const reportStorageDir = rawEnv.REPORT_STORAGE_DIR || 'private/reports';

if (!['development', 'production', 'test'].includes(nodeEnv)) {
  errors.NODE_ENV = ['Must be development, production, or test'];
}
if (mongoUri.length < 10) {
  errors.MONGODB_URI = ['MONGODB_URI is required'];
}
if (accessSecret.length < 32) {
  errors.JWT_ACCESS_SECRET = ['JWT_ACCESS_SECRET must be at least 32 characters'];
}
if (refreshSecret.length < 32) {
  errors.JWT_REFRESH_SECRET = ['JWT_REFRESH_SECRET must be at least 32 characters'];
}
try {
  new URL(clientOrigin);
} catch {
  errors.CLIENT_ORIGIN = ['CLIENT_ORIGIN must be a valid URL'];
}
if (!/^[1-9]\d*$/.test(uploadMaxBytes)) {
  errors.UPLOAD_MAX_SIZE_BYTES = ['UPLOAD_MAX_SIZE_BYTES must be a positive integer'];
}
if (nodeEnv === 'production'
  && path.posix.normalize(reportStorageDir.replace(/\\/g, '/')) !== '/var/data/reports') {
  errors.REPORT_STORAGE_DIR = [
    'Must be /var/data/reports on a persistent Render disk mounted at /var/data',
  ];
}

if (Object.keys(errors).length > 0) {
  console.error('❌  Invalid environment variables:\n', errors);
  process.exit(1);
}

export const env = {
  PORT: port,
  NODE_ENV: nodeEnv,
  MONGODB_URI: mongoUri,
  JWT_ACCESS_SECRET: accessSecret,
  JWT_REFRESH_SECRET: refreshSecret,
  JWT_ACCESS_EXPIRES_IN: accessExpiresIn,
  JWT_REFRESH_EXPIRES_IN: refreshExpiresIn,
  CLIENT_ORIGIN: clientOrigin,
  RATE_LIMIT_AUTH_MAX: rateLimitAuthMax,
  RATE_LIMIT_AUTH_WINDOW_MINUTES: rateLimitWindow,
  UPLOAD_MAX_SIZE_BYTES: uploadMaxBytes,
  REPORT_STORAGE_DIR: reportStorageDir,
  RESEND_API_KEY: rawEnv.RESEND_API_KEY,
  EMAIL_FROM: rawEnv.EMAIL_FROM,
  RESEND_TEST_EMAIL: rawEnv.RESEND_TEST_EMAIL,
  CLOUDINARY_CLOUD_NAME: rawEnv.CLOUDINARY_CLOUD_NAME?.trim() || '',
  CLOUDINARY_API_KEY: rawEnv.CLOUDINARY_API_KEY?.trim() || '',
  CLOUDINARY_API_SECRET: rawEnv.CLOUDINARY_API_SECRET?.trim() || '',
};
