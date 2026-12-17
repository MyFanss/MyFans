import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Networks, TransactionBuilder } from '@stellar/stellar-sdk';
import {
  DEFAULT_NETWORK_PASSPHRASE,
  resolveNetworkPassphrase,
  buildSubscriptionTx,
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

describe('buildSubscriptionTx', () => {
  const source = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
  const contractId = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('builds an unsigned transaction invoking subscribe on the subscription contract', () => {
    const xdr = buildSubscriptionTx({
      source,
      contractId,
      subscriber: source,
      creator: source,
      planId: 1,
      networkPassphrase: Networks.TESTNET,
    });

    expect(typeof xdr).toBe('string');
    expect(xdr.length).toBeGreaterThan(0);

    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    expect(tx.signatures).toHaveLength(0);

    const op = tx.operations[0];
    expect(op.type).toBe('invokeHostFunction');
    const invoke = op as unknown as {
      func: { invokeContractFunction: () => { fnName: () => { toString: () => string } } };
    };
    expect(invoke.func.invokeContractFunction().fnName().toString()).toBe('subscribe');
  });
});
