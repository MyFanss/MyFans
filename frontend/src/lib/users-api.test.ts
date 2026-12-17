import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateMe } from './users-api';
import { apiFetch } from '@/lib/api/client';

vi.mock('@/lib/api/client', () => ({
  apiFetch: vi.fn(),
}));

const mockedApiFetch = vi.mocked(apiFetch);

describe('updateMe', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('sends profile fields to PATCH /api/v1/users/me and returns the updated user', async () => {
    const updated = {
      id: 'u1',
      publicKey: 'pk',
      username: 'alice',
      displayName: 'Alice',
      avatarUrl: null,
      is_creator: false,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-02T00:00:00Z',
    };
    mockedApiFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => updated,
    } as unknown as Response);

    const result = await updateMe({ username: 'alice', displayName: 'Alice' });

    expect(mockedApiFetch).toHaveBeenCalledWith('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify({ username: 'alice', displayName: 'Alice' }),
    });
    expect(result).toEqual(updated);
  });

  it('does not allow changing is_creator directly', async () => {
    mockedApiFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    } as unknown as Response);

    // is_creator is excluded from the payload type; passing it should not be
    // forwarded to the backend.
    await updateMe({ username: 'alice', is_creator: true } as unknown as Parameters<typeof updateMe>[0]);

    const [, init] = mockedApiFetch.mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).not.toHaveProperty('is_creator');
  });

  it('throws when the request fails', async () => {
    mockedApiFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    } as unknown as Response);

    await expect(updateMe({ username: 'alice' })).rejects.toThrow('updateMe failed: 500');
  });
});
