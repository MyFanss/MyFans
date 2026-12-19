import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { normalizeNetwork, useNetworkGuard, type NetworkId } from './useNetworkGuard';

describe('normalizeNetwork', () => {
  it('resolves the actual network from the wallet/RPC', async () => {
    const resolveActual = vi.fn<() => Promise<NetworkId>>().mockResolvedValue('mainnet');

    await expect(normalizeNetwork(resolveActual)).resolves.toBe('mainnet');
    expect(resolveActual).toHaveBeenCalledTimes(1);
  });

  it('resolves to unknown when the network cannot be determined', async () => {
    const resolveActual = vi
      .fn<() => Promise<NetworkId>>()
      .mockRejectedValue(new Error('RPC unreachable'));

    await expect(normalizeNetwork(resolveActual)).resolves.toBe('unknown');
  });
});

describe('useNetworkGuard', () => {
  it('allows mutating calls when the actual network matches the expected one', async () => {
    const resolveActual = vi.fn<() => Promise<NetworkId>>().mockResolvedValue('testnet');
    const { result } = renderHook(() =>
      useNetworkGuard({ expected: 'testnet', resolveActual, pollIntervalMs: 0 }),
    );

    await waitFor(() => expect(result.current.actual).toBe('testnet'));

    expect(result.current.expected).toBe('testnet');
    expect(result.current.mismatch).toBe(false);
    expect(result.current.unreachable).toBe(false);
    expect(result.current.blocked).toBe(false);
    expect(result.current.reason).toBeNull();
    expect(() => result.current.assertCanMutate()).not.toThrow();
  });

  it('fails closed on network mismatch and blocks mutating calls', async () => {
    const resolveActual = vi.fn<() => Promise<NetworkId>>().mockResolvedValue('mainnet');
    const { result } = renderHook(() =>
      useNetworkGuard({ expected: 'testnet', resolveActual, pollIntervalMs: 0 }),
    );

    await waitFor(() => expect(result.current.actual).toBe('mainnet'));

    expect(result.current.mismatch).toBe(true);
    expect(result.current.blocked).toBe(true);
    expect(result.current.reason).toContain('Network mismatch');
    expect(() => result.current.assertCanMutate()).toThrow(/Network mismatch/);
  });

  it('fails closed when the actual network is unknown', async () => {
    const resolveActual = vi.fn<() => Promise<NetworkId>>().mockResolvedValue('unknown');
    const { result } = renderHook(() =>
      useNetworkGuard({ expected: 'testnet', resolveActual, pollIntervalMs: 0 }),
    );

    await waitFor(() => expect(result.current.unreachable).toBe(false));

    expect(result.current.actual).toBe('unknown');
    expect(result.current.mismatch).toBe(true);
    expect(result.current.blocked).toBe(true);
    expect(result.current.reason).toContain('Unknown network');
    expect(() => result.current.assertCanMutate()).toThrow(/Unknown network/);
  });

  it('fails closed when the network is unreachable', async () => {
    const resolveActual = vi
      .fn<() => Promise<NetworkId>>()
      .mockRejectedValue(new Error('RPC unreachable'));
    const { result } = renderHook(() =>
      useNetworkGuard({ expected: 'testnet', resolveActual, pollIntervalMs: 0 }),
    );

    await waitFor(() => expect(resolveActual).toHaveBeenCalled());

    expect(result.current.actual).toBe('unknown');
    expect(result.current.unreachable).toBe(true);
    expect(result.current.blocked).toBe(true);
    expect(result.current.reason).toContain('unreachable');
    expect(() => result.current.assertCanMutate()).toThrow(/unreachable/);
  });

  it('fails closed when no resolver is configured', async () => {
    const { result } = renderHook(() =>
      useNetworkGuard({ expected: 'testnet', pollIntervalMs: 0 }),
    );

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.actual).toBe('unknown');
    expect(result.current.unreachable).toBe(true);
    expect(result.current.blocked).toBe(true);
    expect(() => result.current.assertCanMutate()).toThrow();
  });
});
