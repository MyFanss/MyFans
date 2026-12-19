/**
 * Pins the documented behavior of metadataIdempotencyKey in the plans
 * dashboard (#2380): derived solely from the on-chain plan_id, stable across
 * the first attempt and any retry, never from Date.now()/Math.random().
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { metadataIdempotencyKey } from './page';

describe('metadataIdempotencyKey (dashboard/plans) — #2380', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is derived solely from the plan id', () => {
    expect(metadataIdempotencyKey('42')).toBe('plan-metadata:42');
  });

  it('returns the identical key for the first attempt and a retry', () => {
    const first = metadataIdempotencyKey('plan_7');
    const retry = metadataIdempotencyKey('plan_7');
    expect(retry).toBe(first);
  });

  it('does not depend on Date.now() or Math.random()', () => {
    const before = metadataIdempotencyKey('plan_9');
    vi.spyOn(Date, 'now').mockReturnValue(1);
    vi.spyOn(Math, 'random').mockReturnValue(0.123456);
    const after = metadataIdempotencyKey('plan_9');
    expect(after).toBe(before);
    expect(Date.now).not.toHaveBeenCalled();
    expect(Math.random).not.toHaveBeenCalled();
  });

  it('produces different keys for different plan ids', () => {
    expect(metadataIdempotencyKey('1')).not.toBe(metadataIdempotencyKey('2'));
  });
});
