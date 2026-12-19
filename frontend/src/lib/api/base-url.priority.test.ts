import { afterEach, describe, expect, it } from 'vitest';
import { getApiBaseUrl } from './base-url';

const ENV_KEY = 'NEXT_PUBLIC_API_URL';
const original = process.env[ENV_KEY];

describe('getApiBaseUrl priority (#2385)', () => {
  afterEach(() => {
    if (original === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = original;
  });

  it('prefers NEXT_PUBLIC_API_URL over the localhost fallback', () => {
    process.env[ENV_KEY] = 'https://api.myfans.example';
    expect(getApiBaseUrl()).toBe('https://api.myfans.example');
  });

  it('reads the env var at call time, not at module load', () => {
    delete process.env[ENV_KEY];
    expect(getApiBaseUrl()).toBe('http://localhost:3001');
    process.env[ENV_KEY] = 'https://staging.example/';
    expect(getApiBaseUrl()).toBe('https://staging.example');
    delete process.env[ENV_KEY];
    expect(getApiBaseUrl()).toBe('http://localhost:3001');
  });
});
