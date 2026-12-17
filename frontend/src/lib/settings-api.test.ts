import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchSettings } from './settings-api';

describe('fetchSettings', () => {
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
});
