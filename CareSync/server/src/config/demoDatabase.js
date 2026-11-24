import dotenv from 'dotenv';

export function validateMainDemoDatabaseConfig({ mode, uri, confirmedDatabaseName }) {
  if (!['development', 'test'].includes(mode)) {
    throw new Error('Main demo database operations require NODE_ENV=development or test.');
  }
  if (!uri) throw new Error('MONGODB_URI is not configured in server/.env.');
  if (confirmedDatabaseName !== 'test') {
    throw new Error('Main demo database use requires --confirm-main-database=test.');
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('MONGODB_URI is not a valid MongoDB connection URI.');
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) {
    throw new Error('MONGODB_URI must use the MongoDB protocol.');
  }

  const databaseName = decodeURIComponent(parsed.pathname.split('/')[1] || 'test');
  if (databaseName !== confirmedDatabaseName) {
    throw new Error('The configured main database does not match the explicitly confirmed database name.');
  }
  return { mode, databaseName };
}

export function loadMainDemoDatabaseConfig(confirmedDatabaseName) {
  dotenv.config();
  const target = validateMainDemoDatabaseConfig({
    mode: process.env.NODE_ENV || 'development',
    uri: process.env.MONGODB_URI,
    confirmedDatabaseName,
  });
  process.env.NODE_ENV = target.mode;
  return target;
}

export function loadDemoDatabaseConfig() {
  dotenv.config();
  const demoEnv = dotenv.config({ path: '.env.demo' }).parsed;
  if (!demoEnv) {
    throw new Error('Missing server/.env.demo. Copy server/.env.demo.example and configure the local demo database.');
  }

  const runtimeMode = process.env.NODE_ENV || demoEnv.NODE_ENV;
  if (!['development', 'test'].includes(runtimeMode) || runtimeMode !== demoEnv.NODE_ENV) {
    throw new Error('Demo database operations require matching NODE_ENV=development or test.');
  }

  const uri = demoEnv.CARESYNC_DEMO_MONGODB_URI;
  if (!uri) throw new Error('CARESYNC_DEMO_MONGODB_URI is not configured in server/.env.demo.');

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('CARESYNC_DEMO_MONGODB_URI is not a valid MongoDB connection URI.');
  }
  const databaseName = decodeURIComponent(parsed.pathname.split('/')[1] || '');
  const localHosts = ['localhost', '127.0.0.1', '::1'];
  if (databaseName !== 'caresync_demo' || !localHosts.includes(parsed.hostname)) {
    throw new Error('Demo database must be the local MongoDB database named caresync_demo.');
  }

  process.env.NODE_ENV = runtimeMode;
  process.env.MONGODB_URI = uri;
  return { mode: runtimeMode, databaseName };
}
