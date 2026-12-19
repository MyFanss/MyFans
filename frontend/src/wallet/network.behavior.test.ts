/**
 * Exhaustive behavior tests for getConfiguredNetwork, networkFromPassphrase,
 * and networkLabel in network.ts.
 *
 * Closes #2354 — getConfiguredNetwork: "Resolve the app's configured network
 *   from an explicit value or env var. Defaults to testnet so demos never
 *   silently target Mainnet."
 * Closes #2355 — networkFromPassphrase: "Map a network passphrase reported by
 *   the wallet back to a known network."
 * Closes #2356 — networkLabel: "Human-readable label for a network, safe to
 *   show in the UI."
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NETWORK_PASSPHRASES,
  getConfiguredNetwork,
  networkFromPassphrase,
  networkLabel,
  type WalletNetwork,
} from './network';

// ── getConfiguredNetwork (#2354) ──────────────────────────────────────────

describe('getConfiguredNetwork', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('defaults to testnet when called with no arguments and no env var', () => {
    // When the env var is not set, process.env.NEXT_PUBLIC_STELLAR_NETWORK is
    // undefined, so the fallback literal "testnet" kicks in.
    expect(getConfiguredNetwork()).toBe('testnet');
  });

  it('defaults to testnet when called with null', () => {
    expect(getConfiguredNetwork(null)).toBe('testnet');
  });

  it('recognises "testnet" and its alias "test"', () => {
    expect(getConfiguredNetwork('testnet')).toBe('testnet');
    expect(getConfiguredNetwork('test')).toBe('testnet');
  });

  it('recognises "mainnet" and its alias "public"', () => {
    expect(getConfiguredNetwork('mainnet')).toBe('mainnet');
    expect(getConfiguredNetwork('public')).toBe('mainnet');
  });

  it('recognises "futurenet"', () => {
    expect(getConfiguredNetwork('futurenet')).toBe('futurenet');
  });

  it('recognises "standalone" and its alias "local"', () => {
    expect(getConfiguredNetwork('standalone')).toBe('standalone');
    expect(getConfiguredNetwork('local')).toBe('standalone');
  });

  it('is case-insensitive', () => {
    expect(getConfiguredNetwork('MAINNET')).toBe('mainnet');
    expect(getConfiguredNetwork('TestNet')).toBe('testnet');
    expect(getConfiguredNetwork('PUBLIC')).toBe('mainnet');
  });

  it('trims surrounding whitespace', () => {
    expect(getConfiguredNetwork('  testnet  ')).toBe('testnet');
    expect(getConfiguredNetwork(' mainnet\t')).toBe('mainnet');
  });

  it('returns "unknown" for unrecognised input', () => {
    expect(getConfiguredNetwork('devnet')).toBe('unknown');
    expect(getConfiguredNetwork('staging')).toBe('unknown');
  });

  it('reads NEXT_PUBLIC_STELLAR_NETWORK when no explicit value is provided', () => {
    vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK', 'mainnet');
    expect(getConfiguredNetwork()).toBe('mainnet');
  });

  it('explicit argument takes priority over the env var', () => {
    vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK', 'mainnet');
    expect(getConfiguredNetwork('testnet')).toBe('testnet');
  });

  it('never silently returns mainnet when nothing is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_STELLAR_NETWORK', '');
    expect(getConfiguredNetwork()).not.toBe('mainnet');
  });
});

// ── networkFromPassphrase (#2355) ─────────────────────────────────────────

describe('networkFromPassphrase', () => {
  it('maps every canonical passphrase to its network', () => {
    for (const [network, passphrase] of Object.entries(NETWORK_PASSPHRASES)) {
      expect(networkFromPassphrase(passphrase)).toBe(network);
    }
  });

  it('returns "unknown" for null', () => {
    expect(networkFromPassphrase(null)).toBe('unknown');
  });

  it('returns "unknown" for undefined', () => {
    expect(networkFromPassphrase(undefined)).toBe('unknown');
  });

  it('returns "unknown" for an empty string', () => {
    expect(networkFromPassphrase('')).toBe('unknown');
  });

  it('returns "unknown" for a passphrase that is not in the list', () => {
    expect(networkFromPassphrase('Some Unknown Network ; October 2099')).toBe('unknown');
  });

  it('requires an exact match — trims whitespace but does not partial-match', () => {
    const testnetPass = NETWORK_PASSPHRASES.testnet;
    // Extra leading space should not match
    expect(networkFromPassphrase(`  ${testnetPass}`)).toBe('testnet'); // trimmed → match
    expect(networkFromPassphrase(`${testnetPass}X`)).toBe('unknown'); // suffix → no match
  });

  it('maps the testnet passphrase to "testnet"', () => {
    expect(networkFromPassphrase(NETWORK_PASSPHRASES.testnet)).toBe('testnet');
  });

  it('maps the mainnet passphrase to "mainnet"', () => {
    expect(networkFromPassphrase(NETWORK_PASSPHRASES.mainnet)).toBe('mainnet');
  });

  it('maps the futurenet passphrase to "futurenet"', () => {
    expect(networkFromPassphrase(NETWORK_PASSPHRASES.futurenet)).toBe('futurenet');
  });

  it('maps the standalone passphrase to "standalone"', () => {
    expect(networkFromPassphrase(NETWORK_PASSPHRASES.standalone)).toBe('standalone');
  });
});

// ── networkLabel (#2356) ──────────────────────────────────────────────────

describe('networkLabel', () => {
  const cases: [WalletNetwork, string][] = [
    ['mainnet', 'Mainnet'],
    ['testnet', 'Testnet'],
    ['futurenet', 'Futurenet'],
    ['standalone', 'Standalone'],
    ['unknown', 'Unknown network'],
  ];

  it.each(cases)('returns "%s" for %s', (network, expected) => {
    expect(networkLabel(network)).toBe(expected);
  });

  it('returns a non-empty string for every WalletNetwork value', () => {
    for (const [network] of cases) {
      expect(networkLabel(network).length).toBeGreaterThan(0);
    }
  });

  it('never returns a passphrase or technical identifier', () => {
    for (const [network] of cases) {
      const label = networkLabel(network);
      expect(label).not.toContain(';');
      expect(label).not.toMatch(/^\s|\s$/); // no leading/trailing whitespace
    }
  });
});
