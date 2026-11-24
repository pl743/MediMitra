import { loadDemoDatabaseConfig } from './config/demoDatabase.js';

const target = loadDemoDatabaseConfig();
console.info(`Starting CareSync in ${target.mode} mode with database ${target.databaseName}.`);
await import('./server.js');
