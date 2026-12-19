/**
 * Behavior tests for updateNotificationPreferences.
 *
 * Closes #2353 — holds updateNotificationPreferences to its documented contract:
 *   "Persist notification preferences. CSRF token attached automatically."
 *
 * Covers:
 *   - PATCHes /api/v1/notification-preferences with the supplied payload
 *   - Returns the server's updated preferences on success
 *   - Throws on a non-ok response
 *   - CSRF token is included in the request (via x-csrf-token header)
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateNotificationPreferences, type NotificationPreferences } from './notifications-api';

// ── Helpers ───────────────────────────────────────────────────────────────

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const CSRF_TOKEN = 'test-csrf-token-abc';

const FULL_PREFS: NotificationPreferences = {
  emailEnabled: true,
  pushEnabled: false,
  marketingEmailsEnabled: true,
  events: {
    new_subscriber_email: true,
    payout_sent_push: false,
  },
};

/**
 * apiFetch caches the CSRF token in a module-level variable for the lifetime of
 * the module. Each test must supply a mock for the CSRF endpoint only on the
 * first call in the suite; subsequent calls reuse the cached token and go
 * straight to the PATCH. We work around this by using mockImplementation to
 * route by URL, so every test is self-contained regardless of call order.
 */
function setupFetchMock(
  fetchMock: ReturnType<typeof vi.fn>,
  patchResponse: Response,
): void {
  fetchMock.mockImplementation((url: string) => {
    if (String(url).includes('/csrf/token')) {
      return Promise.resolve(jsonResponse({ csrfToken: CSRF_TOKEN }));
    }
    return Promise.resolve(patchResponse);
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────

describe('updateNotificationPreferences', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('PATCHes /api/v1/notification-preferences with the payload', async () => {
    setupFetchMock(fetchMock, jsonResponse(FULL_PREFS));

    const payload: Partial<NotificationPreferences> = { emailEnabled: false };
    const result = await updateNotificationPreferences(payload);

    const patchCall = fetchMock.mock.calls.find(
      ([, init]: [string, RequestInit]) => (init?.method ?? 'GET') === 'PATCH',
    );
    expect(patchCall).toBeDefined();
    const [url, init] = patchCall!;
    expect(String(url)).toBe('/api/v1/notification-preferences');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual(payload);
    expect(result).toEqual(FULL_PREFS);
  });

  it('attaches the CSRF token automatically', async () => {
    setupFetchMock(fetchMock, jsonResponse(FULL_PREFS));

    await updateNotificationPreferences({ pushEnabled: true });

    const patchCall = fetchMock.mock.calls.find(
      ([, init]: [string, RequestInit]) => (init?.method ?? 'GET') === 'PATCH',
    );
    expect(patchCall).toBeDefined();
    const [, init] = patchCall!;
    const headers = new Headers(init.headers as HeadersInit);
    expect(headers.get('x-csrf-token')).toBe(CSRF_TOKEN);
  });

  it('returns the full updated preferences object from the server', async () => {
    const serverPrefs: NotificationPreferences = {
      emailEnabled: false,
      pushEnabled: true,
      marketingEmailsEnabled: false,
      events: { subscription_renewed_email: true },
    };
    setupFetchMock(fetchMock, jsonResponse(serverPrefs));

    const result = await updateNotificationPreferences({ pushEnabled: true });
    expect(result).toEqual(serverPrefs);
  });

  it('throws when the server returns a non-ok status', async () => {
    setupFetchMock(fetchMock, jsonResponse({ message: 'Forbidden' }, 403));

    await expect(
      updateNotificationPreferences({ emailEnabled: true }),
    ).rejects.toThrow();
  });

  it('propagates a partial payload without adding extra fields', async () => {
    setupFetchMock(fetchMock, jsonResponse(FULL_PREFS));

    const partial: Partial<NotificationPreferences> = {
      marketingEmailsEnabled: false,
    };
    await updateNotificationPreferences(partial);

    const patchCall = fetchMock.mock.calls.find(
      ([, init]: [string, RequestInit]) => (init?.method ?? 'GET') === 'PATCH',
    );
    const [, init] = patchCall!;
    expect(JSON.parse(String(init.body))).toEqual(partial);
  });
});
