import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { updateSettings } from './settings-api';

describe('updateSettings', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('sends the settings update request with the CSRF token attached automatically by apiFetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const payload = { theme: 'dark' };
    await updateSettings(payload);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/settings');
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify(payload));

    const headers = new Headers(init?.headers as HeadersInit);
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('X-CSRF-Token')).toBeTruthy();
  });

  it('propagates errors when the settings update request fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Bad Request' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(updateSettings({ theme: 'dark' })).rejects.toThrow();
  });
});
