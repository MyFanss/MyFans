import { describe, expect, it, afterEach } from 'vitest';
import { demoRoutesEnabled } from './demo-routes';

describe('demoRoutesEnabled', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFlag = process.env.NEXT_PUBLIC_FLAG_DEMOS;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalFlag === undefined) {
      delete process.env.NEXT_PUBLIC_FLAG_DEMOS;
    } else {
      process.env.NEXT_PUBLIC_FLAG_DEMOS = originalFlag;
    }
  });

  it('returns true outside production', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.NEXT_PUBLIC_FLAG_DEMOS;
    expect(demoRoutesEnabled()).toBe(true);
  });

  it('returns false in production when the demo flag is not enabled', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.NEXT_PUBLIC_FLAG_DEMOS;
    expect(demoRoutesEnabled()).toBe(false);
  });

  it('returns true in production when NEXT_PUBLIC_FLAG_DEMOS is true', () => {
    process.env.NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_FLAG_DEMOS = 'true';
    expect(demoRoutesEnabled()).toBe(true);
  });
});
