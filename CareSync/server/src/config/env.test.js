import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function importProductionEnvironment(reportStorageDir) {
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
        CLIENT_ORIGIN: 'http://localhost:5173',
        REPORT_STORAGE_DIR: reportStorageDir,
      },
    }
  );
}

describe('production report storage configuration', () => {
  it('accepts the configured persistent Render disk path', () => {
    const result = importProductionEnvironment('/var/data/reports');

    expect(result.status).toBe(0);
  });

  it('rejects the ephemeral relative report directory in production', () => {
    const result = importProductionEnvironment('private/reports');

    expect(result.status).toBe(1);
    expect(result.stderr.toString()).toContain('REPORT_STORAGE_DIR');
  });
});
