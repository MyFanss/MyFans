import { describe, expect, it } from 'vitest';
import { Networks, TransactionBuilder } from '@stellar/stellar-sdk';
import {
  DEFAULT_NETWORK_PASSPHRASE,
  buildCancelTx,
  buildExtendSubscriptionTx,
  resolveNetworkPassphrase,
} from './stellar';

/**
 * Closes #2212: direct unit tests for the network guard in
 * `resolveNetworkPassphrase`. No wallet or transaction building is exercised
 * here — this only checks the passphrase allow-list behaviour.
 */
describe('resolveNetworkPassphrase', () => {
  it('throws for an unknown network passphrase', () => {
    expect(() => resolveNetworkPassphrase('not-a-network')).toThrow(
      /Unknown network passphrase/,
    );
  });

  it('returns the testnet passphrase when the argument is omitted', () => {
    expect(resolveNetworkPassphrase()).toBe(Networks.TESTNET);
    expect(resolveNetworkPassphrase()).toBe(DEFAULT_NETWORK_PASSPHRASE);
  });

  it('accepts the public passphrase', () => {
    expect(resolveNetworkPassphrase(Networks.PUBLIC)).toBe(Networks.PUBLIC);
  });

  it('accepts the futurenet passphrase', () => {
    expect(resolveNetworkPassphrase(Networks.FUTURENET)).toBe(Networks.FUTURENET);
  });
});

/**
 * Closes #2314: holds `buildExtendSubscriptionTx` to its documented behaviour
 * — it builds an unsigned subscription-renewal transaction invoking `extend`
 * on the subscription contract and returns the unsigned transaction XDR.
 */
describe('buildExtendSubscriptionTx', () => {
  const source = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
  const contractId = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';

  it('returns an unsigned transaction XDR invoking extend on the subscription contract', () => {
    const xdr = buildExtendSubscriptionTx({
      source,
      contractId,
      networkPassphrase: Networks.TESTNET,
    });

    expect(typeof xdr).toBe('string');
    expect(xdr.length).toBeGreaterThan(0);

    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    expect(tx.signatures).toHaveLength(0);

    const operation = tx.operations[0];
    expect(operation).toBeDefined();
    expect(operation.type).toBe('invokeHostFunction');

    const invokeOp = operation as unknown as {
      func: { invokeContractFunction(): { functionName(): { toString(): string } } };
    };
    expect(invokeOp.func.invokeContractFunction().functionName().toString()).toBe('extend');
  });
});

/**
 * Closes #2315: holds `buildCancelTx` to its documented behaviour — it builds
 * an unsigned subscription-cancellation transaction invoking `cancel` on the
 * subscription contract and returns the unsigned transaction XDR.
 */
describe('buildCancelTx', () => {
  const source = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
  const contractId = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';

  it('returns an unsigned transaction XDR invoking cancel on the subscription contract', () => {
    const xdr = buildCancelTx({
      source,
      contractId,
      networkPassphrase: Networks.TESTNET,
    });

    expect(typeof xdr).toBe('string');
    expect(xdr.length).toBeGreaterThan(0);

    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    expect(tx.signatures).toHaveLength(0);

    const operation = tx.operations[0];
    expect(operation).toBeDefined();
    expect(operation.type).toBe('invokeHostFunction');

    const invokeOp = operation as unknown as {
      func: { invokeContractFunction(): { functionName(): { toString(): string } } };
    };
    expect(invokeOp.func.invokeContractFunction().functionName().toString()).toBe('cancel');
  });
});
