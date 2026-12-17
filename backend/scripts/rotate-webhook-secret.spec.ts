import { safeEqual } from './rotate-webhook-secret';

describe('safeEqual', () => {
  it('returns true for identical hex signatures', () => {
    const sig = 'a'.repeat(64);
    expect(safeEqual(sig, sig)).toBe(true);
  });

  it('returns false for differing signatures of equal length', () => {
    const a = 'a'.repeat(64);
    const b = 'b'.repeat(64);
    expect(safeEqual(a, b)).toBe(false);
  });

  it('returns false on length mismatch', () => {
    expect(safeEqual('a'.repeat(64), 'a'.repeat(32))).toBe(false);
  });
});
