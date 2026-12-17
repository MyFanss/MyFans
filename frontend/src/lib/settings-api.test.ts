import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchSettings, updateSpendingCap, deleteAccount, updateSettings } from './settings-api';
import { apiFetch } from './api';

vi.mock('./api', () => ({
  apiFetch: vi.fn(),
}));

describe('updateSpendingCap', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({} as never);
  });

  it('sends amountLimit: null to disable the spending cap', async () => {
    await updateSpendingCap({ amountLimit: null });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    const [path, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(path).toBe('/settings/spending-cap');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({ amountLimit: null });
  });

  it('preserves amountLimit: 0 as "no spend allowed" instead of coercing to null', async () => {
    await updateSpendingCap({ amountLimit: 0 });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    const [, init] = vi.mocked(apiFetch).mock.calls[0];
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual({ amountLimit: 0 });
    expect(body.amountLimit).not.toBeNull();
  });

  it('routes the request through apiFetch so CSRF is attached automatically', async () => {
    await updateSpendingCap({ amountLimit: 100 });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    const [path] = vi.mocked(apiFetch).mock.calls[0];
    expect(path).toBe('/settings/spending-cap');
  });
});

describe('deleteAccount', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({} as never);
  });

  it('sends a DELETE request through apiFetch so CSRF is attached automatically', async () => {
    await deleteAccount();

    expect(apiFetch).toHaveBeenCalledTimes(1);
    const [path, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(path).toBe('/settings/account');
    expect(init?.method).toBe('DELETE');
  });

  it('propagates errors from the request to the caller', async () => {
    const error = new Error('account deletion failed');
    vi.mocked(apiFetch).mockRejectedValueOnce(error);

    await expect(deleteAccount()).rejects.toThrow('account deletion failed');
  });
});

describe('updateSettings', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns the maximum spend per period in the chosen asset', async () => {
    const settings = {
      maxSpendPerPeriod: '250',
      asset: 'USDC',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => settings,
    } as Response);

    const result = await fetchSettings();

    expe
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns the maximum spend per period in the chosen asset', async () => {
    const settings = {
      maxSpendPerPeriod: '250',
      asset: 'USDC',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => settings,
    } as Response);

    const result = await fetchSettings();

    expect(result.maxSpendPerPeriod).toBe('250');
    expect(result.asset).toBe('USDC');
  });

  it('returns null for maxSpendPerPeriod when spending is unlimited', async () => {
    const settings = {
      maxSpendPerPeriod: null,
      asset: 'USDC',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => settings,
    } as Response);

    const result = await fetchSettings();

    expect(result.maxSpendPerPeriod).toBeNull();
  });

  it('rejects when the settings request fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Internal Server Error' }),
    } as Response);

    await expect(fetchSettings()).rejects.toThrow();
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
});
