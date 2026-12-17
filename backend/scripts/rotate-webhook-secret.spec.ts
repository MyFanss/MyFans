import { createHmac } from 'crypto';
import { verify } from './rotate-webhook-secret';

function sign(secret: string, timestamp: string, payload: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
}

describe('verify', () => {
  const current = 'current-secret';
  const previous = 'previous-secret';
  const payload = '{"event":"subscription.created"}';
  const timestamp = '1700000000';

  it('accepts a valid signature produced with the current secret', () => {
    const signature = sign(current, timestamp, payload);
    expect(verify(payload, timestamp, signature, [current])).toBe(true);
  });

  it('accepts a valid signature produced with the previous secret during rotation', () => {
    const signature = sign(previous, timestamp, payload);
    expect(verify(payload, timestamp, signature, [current, previous])).toBe(true);
  });

  it('rejects a signature computed over a different timestamp (stale timestamp replay)', () => {
    const staleTimestamp = '1600000000';
    const signature = sign(current, staleTimestamp, payload);
    expect(verify(payload, timestamp, signature, [current, previous])).toBe(false);
  });

  it('rejects a signature computed over a different payload', () => {
    const signature = sign(current, timestamp, '{"event":"other"}');
    expect(verify(payload, timestamp, signature, [current, previous])).toBe(false);
  });
});
