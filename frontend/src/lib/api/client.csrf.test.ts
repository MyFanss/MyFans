/**
 * Locks the documented behavior of fetchCsrfToken, invalidateCsrfToken and
 * apiFetch (#2381, #2382, #2384) beyond what client.test.ts already covers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ClientModule = typeof import('./client');

let mockFetch: ReturnType<typeof vi.fn>;

function okJson(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

async function load(): Promise<ClientModule> {
  return import('./client');
}

beforeEach(() => {
  mockFetch = vi.fn();
  vi.stubGlobal('fetch', mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('fetchCsrfToken (#2381)', () => {
  it('GETs the same-origin /api/v1/csrf/token endpoint and returns the token', async () => {
    mockFetch.mockResolvedValue(okJson({ csrfToken: 'tok-1' }));
    const { fetchCsrfToken } = await load();

    await expect(fetchCsrfToken()).resolves.toBe('tok-1');
    expect(mockFetch).toHaveBeenCalledWith('/api/v1/csrf/token', {
      method: 'GET',
      credentials: 'same-origin',
    });
  });

  it('throws CsrfUnavailableError on a network error', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const { fetchCsrfToken, CsrfUnavailableError } = await load();
    await expect(fetchCsrfToken()).rejects.toBeInstanceOf(CsrfUnavailableError);
  });

  it('throws CsrfUnavailableError on a non-OK response', async () => {
    mockFetch.mockResolvedValue(okJson({ csrfToken: 'ignored' }, 500));
    const { fetchCsrfToken, CsrfUnavailableError } = await load();
    await expect(fetchCsrfToken()).rejects.toBeInstanceOf(CsrfUnavailableError);
  });

  it.each([{}, { csrfToken: '' }])(
    'never returns an empty token (body %j)',
    async (body) => {
      mockFetch.mockResolvedValue(okJson(body));
      const { fetchCsrfToken, CsrfUnavailableError } = await load();
      await expect(fetchCsrfToken()).rejects.toBeInstanceOf(CsrfUnavailableError);
    },
  );
});

describe('invalidateCsrfToken (#2382)', () => {
  it('drops the cached token so the next mutation fetches a fresh one', async () => {
    mockFetch
      .mockResolvedValueOnce(okJson({ csrfToken: 'tok-1' }))
      .mockResolvedValueOnce(okJson({}))
      .mockResolvedValueOnce(okJson({})) // cached: no token fetch
      .mockResolvedValueOnce(okJson({ csrfToken: 'tok-2' }))
      .mockResolvedValueOnce(okJson({}));
    const { apiFetch, invalidateCsrfToken } = await load();

    await apiFetch('/a', { method: 'POST', body: '{}' });
    await apiFetch('/b', { method: 'POST', body: '{}' });
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(new Headers(mockFetch.mock.calls[2][1].headers).get('x-csrf-token')).toBe('tok-1');

    invalidateCsrfToken();
    await apiFetch('/c', { method: 'POST', body: '{}' });

    expect(mockFetch.mock.calls[3][0]).toBe('/api/v1/csrf/token');
    expect(new Headers(mockFetch.mock.calls[4][1].headers).get('x-csrf-token')).toBe('tok-2');
  });

  it('is a no-op when nothing is cached', async () => {
    const { invalidateCsrfToken } = await load();
    expect(() => invalidateCsrfToken()).not.toThrow();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('apiFetch (#2384)', () => {
  it('PATCH is treated as mutating and carries the CSRF token', async () => {
    mockFetch
      .mockResolvedValueOnce(okJson({ csrfToken: 'tok' }))
      .mockResolvedValueOnce(okJson({}));
    const { apiFetch } = await load();

    await apiFetch('/x', { method: 'patch', body: '{}' });
    const [, init] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(init.credentials).toBe('same-origin');
    expect(new Headers(init.headers).get('x-csrf-token')).toBe('tok');
  });

  it('does not retry a non-mutating request on 403', async () => {
    mockFetch.mockResolvedValue(okJson({}, 403));
    const { apiFetch } = await load();

    const res = await apiFetch('/secret');
    expect(res.status).toBe(403);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('returns a synthetic 503 without re-sending when the token cannot be refetched for the retry', async () => {
    mockFetch
      .mockResolvedValueOnce(okJson({ csrfToken: 'stale' }))
      .mockResolvedValueOnce(okJson({}, 403))
      .mockResolvedValueOnce(okJson({}, 500)); // token endpoint down on retry
    const { apiFetch } = await load();

    const res = await apiFetch('/x', { method: 'DELETE' });
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ error: 'csrf_unavailable' });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
});
