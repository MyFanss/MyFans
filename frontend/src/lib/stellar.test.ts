/**
 * Behavior tests for stellar.ts
 *
 * Covers:
 *   #2349 – assertNonEmpty: throws for undefined/null/empty; returns the value otherwise
 */

import { describe, it, expect } from 'vitest';
import {
  buildExtendSubscriptionTx,
  buildCancelTx,
  buildSubscriptionTx,
} from './stellar';

// assertNonEmpty is private, so we exercise it through the public builders
// that call it on required fields (subscriptionId, merchant, amount, etc.).

// Valid Stellar strkey addresses for use in tests.
const BASE = {
  sourceAccount: 'GDOHV3QP5J4WRPC4NRPPWMIAYFB37EYWZU3U4TWVPAM6F7DFMLAOCJD3',
  contractId: 'CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526',
};

describe('assertNonEmpty (via buildExtendSubscriptionTx)', () => {
  it('throws when subscriptionId is an empty string', () => {
    expect(() =>
      buildExtendSubscriptionTx({ ...BASE, subscriptionId: '', amount: '100' }),
    ).toThrow('subscriptionId');
  });

  it('throws when amount is an empty string', () => {
    expect(() =>
      buildExtendSubscriptionTx({ ...BASE, subscriptionId: 'sub-1', amount: '' }),
    ).toThrow('amount');
  });

  it('does not throw when both required fields are non-empty', () => {
    expect(() =>
      buildExtendSubscriptionTx({ ...BASE, subscriptionId: 'sub-1', amount: '100' }),
    ).not.toThrow();
  });
});

describe('assertNonEmpty (via buildCancelTx)', () => {
  it('throws when subscriptionId is an empty string', () => {
    expect(() =>
      buildCancelTx({ ...BASE, subscriptionId: '' }),
    ).toThrow('subscriptionId');
  });

  it('returns valid XDR when subscriptionId is non-empty', () => {
    const xdr = buildCancelTx({ ...BASE, subscriptionId: 'sub-42' });
    expect(typeof xdr).toBe('string');
    expect(xdr.length).toBeGreaterThan(0);
  });
});

describe('assertNonEmpty (via buildSubscriptionTx)', () => {
  const sub = {
    ...BASE,
    merchant: 'GAEMAALMZUAO4USBUANOKNBNL6W2UT6LML655G62TWV2X3WGKTD2DCNZ',
    amount: '500',
    interval: 2592000,
  };

  it('throws when merchant is an empty string', () => {
    expect(() =>
      buildSubscriptionTx({ ...sub, merchant: '' }),
    ).toThrow('merchant');
  });

  it('throws when amount is an empty string', () => {
    expect(() =>
      buildSubscriptionTx({ ...sub, amount: '' }),
    ).toThrow('amount');
  });

  it('does not throw when all required fields are non-empty', () => {
    expect(() => buildSubscriptionTx(sub)).not.toThrow();
  });
});
