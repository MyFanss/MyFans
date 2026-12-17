import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAccount, fetchMe, fetchProfile, persistRole, updateMe, updateProfile } from './users-api';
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
      json: async () => ({ message: 'server error' }),
    } as unknown as Response);

    await expect(updateMe({ username: 'alice' })).rejects.toThrow();
  });

  describe('fetchMe', () => {
    it('GETs the current user with the auth header', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ id: 'u1', email: 'a@b.co', role: 'fan' }),
      );

      const me = await fetchMe('token-123');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toBe(`${API_BASE}/users/me`);
      expect(init?.method ?? 'GET').toBe('GET');
      expect(init?.headers).toMatchObject({ Authorization: 'Bearer token-123' });
      expect(me).toMatchObject({ id: 'u1', email: 'a@b.co', role: 'fan' });
    });

    it('does not self-elevate a fan to admin', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ id: 'u1', email: 'a@b.co', role: 'fan' }),
      );

      const me = await fetchMe('token-123');

      expect(me.role).not.toBe('admin');
      expect(me.role).toBe('fan');
    });

    it('allows fan to creator role changes', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ id: 'u1', email: 'a@b.co', role: 'creator' }),
      );

      const me = await fetchMe('token-123');

      expect(me.role).toBe('creator');
    });

    it('allows creator to fan role changes', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ id: 'u1', email: 'a@b.co', role: 'fan' }),
      );

      const me = await fetchMe('token-123');

      expect(me.role).toBe('fan');
    });

    it('surfaces a non-ok response as an error', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ message: 'unauthorized' }, { status: 401 }),
      );

      await expect(fetchMe('bad-token')).rejects.toThrow();
    });
  });

  describe('fetchProfile', () => {
    it('GETs the profile path with the auth header', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'u1', email: 'a@b.co' }));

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

  describe('persistRole', () => {
    it('maps creator to is_creator: true', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'u1', role: 'creator' }));

      await persistRole('token-123', 'creator');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ is_creator: true });
    });

    it('maps fan to is_creator: false', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'u1', role: 'fan' }));

      await persistRole('token-123', 'fan');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ is_creator: false });
    });

    it('maps both to is_creator: true', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'u1', role: 'creator' }));

      await persistRole('token-123', 'both');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [, init] = fetchMock.mock.calls[0];
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ is_creator: true });
    });

    it('never sends an admin flag', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'u1', role: 'creator' }));

      await persistRole('token-123', 'creator');

      const [, init] = fetchMock.mock.calls[0];
      const body = JSON.parse(String(init?.body));
      expect(body).not.toHaveProperty('is_admin');
      expect(body).not.toHaveProperty('role');
    });

    it('surfaces a non-ok response as an error', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ message: 'forbidden' }, { status: 403 }),
      );

      await expect(persistRole('token-123', 'creator')).rejects.toThrow();
    });
  });
});
