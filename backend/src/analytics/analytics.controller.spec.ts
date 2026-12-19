import { ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService, InMemoryAnalyticsEventSink } from './analytics.service';

/**
 * Pins how GET /v1/analytics/:creatorId/summary derives the requester id
 * (issue #2398): it is creator-only and must return 403 when the requester is
 * not the creator. The requester comes from `req.user.userId`, falling back to
 * `req.user.id`, and an anonymous request never matches a creator.
 */
describe('AnalyticsController.getDashboardSummary requester', () => {
  let service: AnalyticsService;
  let controller: AnalyticsController;

  const req = (user?: { userId?: string; id?: string }) => ({ user }) as unknown as Request;
  const start = '2026-01-01T00:00:00.000Z';
  const end = '2026-02-01T00:00:00.000Z';

  beforeEach(() => {
    service = new AnalyticsService(new InMemoryAnalyticsEventSink());
    controller = new AnalyticsController(service);
  });

  it('allows the creator identified by req.user.userId', () => {
    const summary = controller.getDashboardSummary('creator-1', req({ userId: 'creator-1' }), start, end);
    expect(summary.creatorId).toBe('creator-1');
  });

  it('falls back to req.user.id when userId is absent', () => {
    const summary = controller.getDashboardSummary('creator-1', req({ id: 'creator-1' }), start, end);
    expect(summary.creatorId).toBe('creator-1');
  });

  it('prefers req.user.userId over req.user.id', () => {
    expect(() =>
      controller.getDashboardSummary('creator-1', req({ userId: 'someone-else', id: 'creator-1' }), start, end),
    ).toThrow(ForbiddenException);
  });

  it('returns 403 when the requester is a different user', () => {
    expect(() =>
      controller.getDashboardSummary('creator-1', req({ userId: 'fan-9' }), start, end),
    ).toThrow(ForbiddenException);
  });

  it('returns 403 for an anonymous request (no user)', () => {
    expect(() => controller.getDashboardSummary('creator-1', req(undefined), start, end)).toThrow(
      ForbiddenException,
    );
  });

  it('passes the derived requester and default period to the service', () => {
    const spy = jest.spyOn(service, 'getDashboardSummary');
    controller.getDashboardSummary('creator-1', req({ userId: 'creator-1' }));
    const [creatorId, requesterId, periodStart, periodEnd] = spy.mock.calls[0];
    expect(creatorId).toBe('creator-1');
    expect(requesterId).toBe('creator-1');
    expect(periodStart.getUTCDate()).toBe(1);
    expect(periodStart.getUTCHours()).toBe(0);
    expect(periodEnd.getTime()).toBeGreaterThan(periodStart.getTime());
  });
});
