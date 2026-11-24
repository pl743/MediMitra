import { describe, expect, it } from 'vitest';
import { validateMainDemoDatabaseConfig } from './demoDatabase.js';

describe('validateMainDemoDatabaseConfig', () => {
  const validConfig = {
    mode: 'development',
    uri: 'mongodb://localhost:27017/?retryWrites=true',
    confirmedDatabaseName: 'test',
  };

  it('accepts only the explicitly confirmed development database', () => {
    expect(validateMainDemoDatabaseConfig(validConfig)).toEqual({
      mode: 'development',
      databaseName: 'test',
    });
  });

  it('rejects production mode before connecting', () => {
    expect(() => validateMainDemoDatabaseConfig({
      ...validConfig,
      mode: 'production',
    })).toThrow('NODE_ENV=development or test');
  });

  it('rejects a database name that differs from the explicit confirmation', () => {
    expect(() => validateMainDemoDatabaseConfig({
      ...validConfig,
      uri: 'mongodb://localhost:27017/caresync_demo',
    })).toThrow('does not match');
  });

  it('requires an explicit main-database confirmation', () => {
    expect(() => validateMainDemoDatabaseConfig({
      ...validConfig,
      confirmedDatabaseName: undefined,
    })).toThrow('--confirm-main-database=test');
  });
});
