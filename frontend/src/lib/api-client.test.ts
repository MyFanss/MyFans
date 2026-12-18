/**
 * Behavior tests for api-client.ts
 *
 * Covers:
 *   #2346 – getCsrfToken: reads the CSRF cookie; returns null when absent or empty
 *   #2347 – refreshCsrfToken: GETs /api/csrf and returns the resulting cookie value
 *   #2348 – apiRequest: skipCsrf bypasses all CSRF handling
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getCsrfToken, apiRequest, CsrfError } from './api-client';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}`;
}

function clearCookie(name: string) {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

// ---------------------------------------------------------------------------
// #2346 – getCsrfToken
// ---------------------------------------------------------------------------

describe('getCsrfToken', () => {
  afterEach(() => clearCookie('csrf_token'));

  it('returns the token when the csrf_token cookie is present', () => {
    setCookie('csrf_token', 'abc123');
    expect(getCsrfToken()).toBe('abc123');
  });

  it('returns null when the csrf_token cookie is absent', () => {
    clearCookie('csrf_token');
    expect(getCsrfToken()).toBeNull();
  });

  it('returns null when the csrf_token cookie is set to an empty string', () => {
    setCookie('csrf_token', '');
    expect(getCsrfToken()).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// #2347 – refreshCsrfToken (tested via apiRequest reaching the refresh path)
// ---------------------------------------------------------------------------

describe('refreshCsrfToken (via apiRequest retry)', () => {
  beforeEach(() => {
    clearCookie('csrf_token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearCookie('csrf_token');
    vi.restoreAllMocks();
  });

  it('GETs /api/csrf to refresh a token and retries the original request', async () => {
    // First call to /api/csrf sets the cookie, then the protected route succeeds.
    let csrfFetchCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/csrf') {
          csrfFetchCount++;
          setCookie('csrf_token', 'fresh-token');
          return new Response(null, { status: 200 });
        }
        // Protected route succeeds once token header is present.
        const headers = new Headers(init?.headers);
        if (headers.get('X-CSRF-Token') === 'fresh-token') {
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        return new Response(JSON.stringify({ code: 'CSRF_FAILED' }), { status: 403 });
      }),
    );

    const res = await apiRequest('/api/checkout', { method: 'POST' });
    expect(csrfFetchCount).toBeGreaterThanOrEqual(1);
    expect(res.status).toBe(200);
  });

  it('throws CsrfError when /api/csrf does not set a usable token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/csrf') {
          // Cookie is never set → refreshCsrfToken returns null.
          return new Response(null, { status: 200 });
        }
        return new Response(null, { status: 200 });
      }),
    );

    await expect(
      apiRequest('/api/checkout', { method: 'POST' }),
    ).rejects.toBeInstanceOf(CsrfError);
  });
});

// ---------------------------------------------------------------------------
// #2348 – apiRequest with skipCsrf
// ---------------------------------------------------------------------------

describe('apiRequest – skipCsrf', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('sends a mutating request to a protected path without touching CSRF when skipCsrf is true', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/api/checkout', { method: 'POST', skipCsrf: true });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/checkout');
    const headers = new Headers(init.headers);
    expect(headers.has('X-CSRF-Token')).toBe(false);
  });

  it('does not call /api/csrf when skipCsrf is true', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/csrf') throw new Error('Should not fetch CSRF refresh endpoint');
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiRequest('/api/checkout', { method: 'POST', skipCsrf: true }),
    ).resolves.toBeDefined();
  });
});
