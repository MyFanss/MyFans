import { describe, it, expect } from 'vitest';
import { Networks } from '@stellar/stellar-sdk';
import {
  DEFAULT_NETWORK_PASSPHRASE,
  resolveNetworkPassphrase,
} from './stellar';

describe('resolveNetworkPassphrase', () => {
  it('defaults to the testnet passphrase when none is supplied', () => {
    expect(resolveNetworkPassphrase()).toBe(DEFAULT_NETWORK_PASSPHRASE);
    expect(resolveNetworkPassphrase()).toBe(Networks.TESTNET);
  });

  it('returns a supplied known Stellar network passphrase', () => {
    expect(resolveNetworkPassphrase(Networks.PUBLIC)).toBe(Networks.PUBLIC);
    expect(resolveNetworkPassphrase(Networks.TESTNET)).toBe(Networks.TESTNET);
    expect(resolveNetworkPassphrase(Networks.FUTURENET)).toBe(Networks.FUTURENET);
  });

  it('refuses to build when a supplied passphrase is not a known network', () => {
    expect(() => resolveNetworkPassphrase('Not A Real Network')).toThrow(
      /Unknown network passphrase/,
    );
  });
});
