import { SubscriptionStatus, isSubmissionExpired } from './subscription.entity';

/**
 * Documented contract of `isSubmissionExpired`: true only when a SUBMITTED
 * subscription has passed its submitExpiresAt deadline; pure, with an
 * injectable `now` clock.
 */
describe('isSubmissionExpired (documented contract)', () => {
  const deadline = new Date('2026-03-01T12:00:00.000Z');
  const before = new Date(deadline.getTime() - 1);
  const after = new Date(deadline.getTime() + 1);

  it('is true for a SUBMITTED subscription past its deadline', () => {
    expect(
      isSubmissionExpired({ status: SubscriptionStatus.SUBMITTED, submitExpiresAt: deadline }, after),
    ).toBe(true);
  });

  it('treats the deadline instant itself as expired', () => {
    expect(
      isSubmissionExpired({ status: SubscriptionStatus.SUBMITTED, submitExpiresAt: deadline }, deadline),
    ).toBe(true);
  });

  it('is false for a SUBMITTED subscription before its deadline', () => {
    expect(
      isSubmissionExpired({ status: SubscriptionStatus.SUBMITTED, submitExpiresAt: deadline }, before),
    ).toBe(false);
  });

  it('is false for a SUBMITTED subscription without a deadline', () => {
    expect(
      isSubmissionExpired({ status: SubscriptionStatus.SUBMITTED, submitExpiresAt: null }, after),
    ).toBe(false);
  });

  it.each(
    Object.values(SubscriptionStatus).filter((s) => s !== SubscriptionStatus.SUBMITTED),
  )('is false for non-SUBMITTED status %s even past the deadline', (status) => {
    expect(isSubmissionExpired({ status, submitExpiresAt: deadline }, after)).toBe(false);
  });

  it('uses the injected clock rather than the wall clock', () => {
    const sub = { status: SubscriptionStatus.SUBMITTED, submitExpiresAt: deadline };
    const realNow = jest.spyOn(Date, 'now').mockReturnValue(after.getTime());
    try {
      expect(isSubmissionExpired(sub, before)).toBe(false);
    } finally {
      realNow.mockRestore();
    }
  });

  it('is pure: does not mutate the subscription', () => {
    const sub = { status: SubscriptionStatus.SUBMITTED, submitExpiresAt: new Date(deadline) };
    isSubmissionExpired(sub, after);
    expect(sub).toEqual({ status: SubscriptionStatus.SUBMITTED, submitExpiresAt: deadline });
  });
});
