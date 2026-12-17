import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateSpendingCap, deleteAccount } from './settings-api';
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
