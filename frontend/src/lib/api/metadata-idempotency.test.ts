/**
 * Pins the documented behavior of metadataIdempotencyKey in the API client
 * (#2383): deterministic, derived solely from the on-chain plan id, and never
 * dependent on Date.now() or Math.random().
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { metadataIdempotencyKey } from './client';

describe('metadataIdempotencyKey (lib/api/client) — #2383', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is derived solely from the plan id', () => {
    expect(metadataIdempotencyKey('abc')).toBe('plan-metadata:abc');
  });

  it('sends the exact same key on a retry after an ambiguous failure', () => {
    const keys = Array.from({ length: 5 }, () => metadataIdempotencyKey('plan_1'));
    expect(new Set(keys).size).toBe(1);
  });

  it('never calls Date.now() or Math.random()', () => {
    const nowSpy = vi.spyOn(Date, 'now');
    const randomSpy = vi.spyOn(Math, 'random');
    metadataIdempotencyKey('plan_2');
    expect(nowSpy).not.toHaveBeenCalled();
    expect(randomSpy).not.toHaveBeenCalled();
  });

  it('distinguishes different plan ids', () => {
    expect(metadataIdempotencyKey('plan_a')).not.toBe(metadataIdempotencyKey('plan_b'));
  });
});
