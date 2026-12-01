import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function importProductionEnvironment(clientOrigin = 'http://localhost:5173') {
  return spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "await import('./src/config/env.js')"],
    {
      cwd: serverRoot,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/caresync',
        JWT_ACCESS_SECRET: 'a'.repeat(64),
        JWT_REFRESH_SECRET: 'b'.repeat(64),
        CLIENT_ORIGIN: clientOrigin,
      },
    }
  );
}

describe('production report storage configuration', () => {
  it('starts without a report storage directory configured', () => {
    const result = importProductionEnvironment();

    expect(result.status).toBe(0);
  });

  it('requires the deployed frontend origin in production', () => {
    const result = importProductionEnvironment('');

    expect(result.status).toBe(1);
    expect(result.stderr.toString()).toContain('CLIENT_ORIGIN');
  });
});
