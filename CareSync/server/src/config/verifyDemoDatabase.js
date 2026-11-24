import mongoose from 'mongoose';
import { loadDemoDatabaseConfig, loadMainDemoDatabaseConfig } from './demoDatabase.js';

async function verifyDemoDatabase() {
  const mainDatabaseConfirmation = process.argv
    .find((argument) => argument.startsWith('--confirm-main-database='))
    ?.split('=')[1];
  const target = mainDatabaseConfirmation
    ? loadMainDemoDatabaseConfig(mainDatabaseConfirmation)
    : loadDemoDatabaseConfig();
  console.log(`Environment: ${target.mode}`);
  console.log(`Database: ${target.databaseName}`);

  try {
    const { env } = await import('./env.js');
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    if (mongoose.connection.name !== target.databaseName) {
      throw new Error('Connected database name does not match the configured demo database.');
    }
    console.log('Connection: verified');
  } catch {
    console.error('Connection: not verified. Start local MongoDB and run npm run db:verify-demo again.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

await verifyDemoDatabase();
