import { parseCorsOrigins } from './cors-origins';

/**
 * Pins parseCorsOrigins (issue #2393) to its documented behaviour: a
 * comma-separated list of exact origins from CORS_ORIGINS, trimmed, with
 * empty entries dropped and a lone `*` preserved for the production boot guard.
 */
describe('parseCorsOrigins', () => {
  const saved = process.env.CORS_ORIGINS;

  afterEach(() => {
    if (saved === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = saved;
  });

  it('returns an empty allowlist when CORS_ORIGINS is unset', () => {
    delete process.env.CORS_ORIGINS;
    expect(parseCorsOrigins()).toEqual([]);
  });

  it('returns an empty allowlist when CORS_ORIGINS is blank', () => {
    process.env.CORS_ORIGINS = '  , ,';
    expect(parseCorsOrigins()).toEqual([]);
  });

  it('splits a comma-separated list of exact origins in order', () => {
    process.env.CORS_ORIGINS =
      'https://app.example.com,https://staging.example.com,http://localhost:3000';
    expect(parseCorsOrigins()).toEqual([
      'https://app.example.com',
      'https://staging.example.com',
      'http://localhost:3000',
    ]);
  });

  it('trims whitespace and drops empty entries so preview origins can be appended', () => {
    process.env.CORS_ORIGINS = ' https://app.example.com , ,https://pr-42.preview.example.com,';
    expect(parseCorsOrigins()).toEqual([
      'https://app.example.com',
      'https://pr-42.preview.example.com',
    ]);
  });

  it('keeps origins exact (no normalisation or wildcard expansion)', () => {
    process.env.CORS_ORIGINS = 'https://App.Example.com:8443,https://*.example.com';
    expect(parseCorsOrigins()).toEqual(['https://App.Example.com:8443', 'https://*.example.com']);
  });

  it('preserves a single `*` entry so the boot guard can reject it with credentials', () => {
    process.env.CORS_ORIGINS = '*';
    expect(parseCorsOrigins()).toEqual(['*']);
    process.env.CORS_ORIGINS = 'https://app.example.com, *';
    expect(parseCorsOrigins()).toContain('*');
  });
});
