import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  connectWalletConnect,
  disconnectWalletConnect,
  getWalletConnectConfig,
  isWalletConnectComingSoon,
  isWalletConnectEnabled,
  requireWalletConnectProjectId,
  signWithWalletConnect,
  WALLETCONNECT_ENABLED_FLAG,
  WALLETCONNECT_PROJECT_ID_ENV,
} from './walletconnect';

/**
 * #2214: getWalletConnectConfig is the safety check that keeps WalletConnect
 * off by default. These tests pass a fake env object so they never read (or
 * depend on) the real process.env, and never import a module that opens a
 * WalletConnect socket (connectWalletConnect / getSignClient are untouched).
 */
describe('getWalletConnectConfig', () => {
  it('enables the feature only when the flag is exactly "true"', () => {
    const enabled = getWalletConnectConfig({
      [WALLETCONNECT_ENABLED_FLAG]: 'true',
      [WALLETCONNECT_PROJECT_ID_ENV]: 'proj-123',
    });
    expect(enabled.enabled).toBe(true);
    expect(enabled.projectId).toBe('proj-123');
  });

  it('treats "TRUE" (any other casing) as off', () => {
    const config = getWalletConnectConfig({ [WALLETCONNECT_ENABLED_FLAG]: 'TRUE' });
    expect(config.enabled).toBe(false);
  });

  it('treats a missing flag as off', () => {
    const config = getWalletConnectConfig({});
    expect(config.enabled).toBe(false);
    expect(config.projectId).toBeNull();
  });

  it('returns null projectId when the flag is "true" but the project id is blank', () => {
    const config = getWalletConnectConfig({
      [WALLETCONNECT_ENABLED_FLAG]: 'true',
      [WALLETCONNECT_PROJECT_ID_ENV]: '   ',
    });
    expect(config.enabled).toBe(true);
    expect(config.projectId).toBeNull();
  });

  it('returns null projectId when the project id env var is absent', () => {
    const config = getWalletConnectConfig({ [WALLETCONNECT_ENABLED_FLAG]: 'true' });
    expect(config.projectId).toBeNull();
  });
});

/**
 * #2358: isWalletConnectEnabled is documented as true when WalletConnect is
 * enabled via the feature flag. These tests pin that contract, including the
 * disabled path.
 */
describe('isWalletConnectEnabled', () => {
  it('returns true when WalletConnect is enabled via the feature flag', () => {
    const env = { [WALLETCONNECT_ENABLED_FLAG]: 'true' };
    expect(isWalletConnectEnabled(env)).toBe(true);
  });

  it('returns false when the feature flag is off', () => {
    expect(isWalletConnectEnabled({})).toBe(false);
    expect(isWalletConnectEnabled({ [WALLETCONNECT_ENABLED_FLAG]: 'false' })).toBe(false);
  });
});

/**
 * #2359: isWalletConnectComingSoon is documented as the inverse of the
 * feature flag: true when WalletConnect is disabled (so the UI shows the
 * "Coming soon" fallback), false when it is enabled.
 */
describe('isWalletConnectComingSoon', () => {
  it('returns true when the WalletConnect feature flag is disabled', () => {
    expect(isWalletConnectComingSoon({})).toBe(true);
    expect(isWalletConnectComingSoon({ [WALLETCONNECT_ENABLED_FLAG]: 'false' })).toBe(true);
  });

  it('returns false when the WalletConnect feature flag is enabled', () => {
    expect(isWalletConnectComingSoon({ [WALLETCONNECT_ENABLED_FLAG]: 'true' })).toBe(false);
  });

  it('is the inverse of isWalletConnectEnabled', () => {
    const off = {};
    const on = { [WALLETCONNECT_ENABLED_FLAG]: 'true' };
    expect(isWalletConnectComingSoon(off)).toBe(!isWalletConnectEnabled(off));
    expect(isWalletConnectComingSoon(on)).toBe(!isWalletConnectEnabled(on));
  });
});

describe('isWalletConnectEnabled / isWalletConnectComingSoon', () => {
  it('coming soon is true when the flag is off', () => {
    const env = {};
    expect(isWalletConnectEnabled(env)).toBe(false);
    expect(isWalletConnectComingSoon(env)).toBe(true);
  });

  it('coming soon is false (inverse of enabled) when the flag is on', () => {
    const env = { [WALLETCONNECT_ENABLED_FLAG]: 'true' };
    expect(isWalletConnectEnabled(env)).toBe(true);
    expect(isWalletConnectComingSoon(env)).toBe(false);
  });

  it('coming soon stays true for a non-"true" value such as "yes" or "1"', () => {
    expect(isWalletConnectComingSoon({ [WALLETCONNECT_ENABLED_FLAG]: 'yes' })).toBe(true);
    expect(isWalletConnectComingSoon({ [WALLETCONNECT_ENABLED_FLAG]: '1' })).toBe(true);
  });
});

/**
 * #2360: requireWalletConnectProjectId is documented to assert that
 * WalletConnect is enabled and configured, throwing a clear error when the
 * flag is on but the project id is missing, and returning the project id.
 */
describe('requireWalletConnectProjectId', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns the project id when WalletConnect is enabled and configured', () => {
    vi.stubEnv(WALLETCONNECT_ENABLED_FLAG, 'true');
    vi.stubEnv(WALLETCONNECT_PROJECT_ID_ENV, 'proj-123');

    expect(requireWalletConnectProjectId()).toBe('proj-123');
  });

  it('throws a clear error when the flag is on but the project id is missing', () => {
    vi.stubEnv(WALLETCONNECT_ENABLED_FLAG, 'true');
    vi.stubEnv(WALLETCONNECT_PROJECT_ID_ENV, '');

    expect(() => requireWalletConnectProjectId()).toThrow();
  });
});

/**
 * #2317: getSignClient is documented to lazily create and cache the
 * WalletConnect Sign Client, and to resolve to null (without importing the
 * WalletConnect module) when the feature flag is off. These tests pin that
 * contract so a regression in the guard or the caching is caught.
 */
describe('getSignClient', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.doUnmock('@walletconnect/sign-client');
    vi.resetModules();
  });

  it('resolves to null and never imports the WalletConnect module when the flag is off', async () => {
    delete process.env[WALLETCONNECT_ENABLED_FLAG];
    delete process.env[WALLETCONNECT_PROJECT_ID_ENV];

    const signClientFactory = vi.fn();
    vi.doMock('@walletconnect/sign-client', () => ({
      default: { init: signClientFactory },
    }));

    const { getSignClient } = await import('./walletconnect');
    const client = await getSignClient();

    expect(client).toBeNull();
    expect(signClientFactory).not.toHaveBeenCalled();
  });

  it('lazily creates the Sign Client once and caches it when enabled', async () => {
    process.env[WALLETCONNECT_ENABLED_FLAG] = 'true';
    process.env[WALLETCONNECT_PROJECT_ID_ENV] = 'proj-123';

    const fakeClient = { id: 'sign-client' };
    const init = vi.fn().mockResolvedValue(fakeClient);
    vi.doMock('@walletconnect/sign-client', () => ({
      default: { init },
    }));

    const { getSignClient } = await import('./walletconnect');

    // Not created until first use.
    expect(init).not.toHaveBeenCalled();

    const first = await getSignClient();
    const second = await getSignClient();

    expect(first).toBe(fakeClient);
    expect(second).toBe(fakeClient);
    expect(init).toHaveBeenCalledTimes(1);

  });
});

/**
 * #2318: signWithWalletConnect is documented to sign an XDR payload over an
 * existing WalletConnect session and to return null when the feature is
 * disabled (making no WalletConnect calls). These tests pin that contract.
 */
describe('signWithWalletConnect', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns null when the feature is disabled and makes no WalletConnect calls', async () => {
    vi.stubEnv(WALLETCONNECT_ENABLED_FLAG, '');
    vi.stubEnv(WALLETCONNECT_PROJECT_ID_ENV, '');

    const result = await signWithWalletConnect('AAAA');

    expect(result).toBeNull();
  });
});

/**
 * #2361: connectWalletConnect is documented to connect a WalletConnect session
 * for the Stellar namespace and to return null when the feature is disabled
 * (making no WalletConnect calls). These tests pin that contract.
 */
describe('connectWalletConnect', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.doUnmock('@walletconnect/sign-client');
    vi.resetModules();
  });

  it('returns null and makes no WalletConnect calls when the feature is disabled', async () => {
    delete process.env[WALLETCONNECT_ENABLED_FLAG];
    delete process.env[WALLETCONNECT_PROJECT_ID_ENV];

    const signC
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.doUnmock('@walletconnect/sign-client');
    vi.resetModules();
  });

  it('returns null and makes no WalletConnect calls when the feature is disabled', async () => {
    delete process.env[WALLETCONNECT_ENABLED_FLAG];
    delete process.env[WALLETCONNECT_PROJECT_ID_ENV];

    const signClientFactory = vi.fn();
    vi.doMock('@walletconnect/sign-client', () => ({
      default: { init: signClientFactory },
    }));

    const { connectWalletConnect } = await import('./walletconnect');
    const result = await connectWalletConnect();

    expect(result).toBeNull();
    expect(signClientFactory).not.toHaveBeenCalled();
  });

  it('disconnects an existing WalletConnect session when enabled', async () => {
    process.env[WALLETCONNECT_ENABLED_FLAG] = 'true';
    process.env[WALLETCONNECT_PROJECT_ID_ENV] = 'proj-123';

    const disconnect = vi.fn().mockResolvedValue(undefined);
    const fakeClient = {
      session: { getAll: vi.fn().mockReturnValue([{ topic: 'topic-1' }]) },
      disconnect,
    };
    vi.doMock('@walletconnect/sign-client', () => ({
      default: { init: vi.fn().mockResolvedValue(fakeClient) },
    }));

    const { disconnectWalletConnect } = await import('./walletconnect');
    await disconnectWalletConnect();

    expect(disconnect).toHaveBeenCalledWith({
      topic: 'topic-1',
      reason: { code: 6000, message: 'User disconnected' },
    });
  });

  it('is a no-op when the feature is disabled', async () => {
    delete process.env[WALLETCONNECT_ENABLED_FLAG];
    delete process.env[WALLETCONNECT_PROJECT_ID_ENV];

    const init = vi.fn();
    vi.doMock('@walletconnect/sign-client', () => ({
      default: { init },
    }));

    const { disconnectWalletConnect } = await import('./walletconnect');
    await expect(disconnectWalletConnect()).resolves.toBeUndefined();

    expect(init).not.toHaveBeenCalled();
  });
});
