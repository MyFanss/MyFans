/**
 * startSpan contract: dependency-free, opt-in via TRACING_ENABLED, and only
 * the attributes explicitly set (correlation id, route, outcome) are emitted.
 *
 * TRACING_ENABLED is read at module load, so each case loads a fresh copy of
 * the controller module under the desired env.
 */
type StartSpan = (name: string) => {
  end(): void;
  setAttribute(key: string, value: string): void;
};

function loadStartSpan(tracing: string | undefined): StartSpan {
  const saved = process.env.TRACING_ENABLED;
  if (tracing === undefined) delete process.env.TRACING_ENABLED;
  else process.env.TRACING_ENABLED = tracing;
  let fn!: StartSpan;
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      fn = require('./checkout.controller').startSpan;
    });
  } finally {
    if (saved === undefined) delete process.env.TRACING_ENABLED;
    else process.env.TRACING_ENABLED = saved;
  }
  return fn;
}

describe('startSpan', () => {
  let debugSpy: jest.SpyInstance;

  beforeEach(() => {
    debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is a no-op when tracing is disabled (default)', () => {
    for (const value of [undefined, 'false', '1', 'TRUE']) {
      const span = loadStartSpan(value)('checkout.confirm');
      span.setAttribute('correlation.id', 'abc');
      span.end();
    }
    expect(debugSpy).not.toHaveBeenCalled();
  });

  it('emits exactly one JSON record with name, duration and the set attributes when enabled', () => {
    const span = loadStartSpan('true')('checkout.confirm');
    span.setAttribute('correlation.id', 'corr-1');
    span.setAttribute('checkout.outcome', 'confirmed');
    span.end();

    expect(debugSpy).toHaveBeenCalledTimes(1);
    const record = JSON.parse(debugSpy.mock.calls[0][0] as string);
    expect(record.span).toBe('checkout.confirm');
    expect(typeof record.durationMs).toBe('number');
    expect(record.durationMs).toBeGreaterThanOrEqual(0);
    expect(record.attributes).toEqual({
      'correlation.id': 'corr-1',
      'checkout.outcome': 'confirmed',
    });
  });

  it('never emits anything beyond the explicitly set attributes (no PII leakage)', () => {
    const span = loadStartSpan('true')('checkout.confirm');
    span.setAttribute('checkout.outcome', 'conflict');
    span.end();

    const record = JSON.parse(debugSpy.mock.calls[0][0] as string);
    expect(Object.keys(record).sort()).toEqual(['attributes', 'durationMs', 'span']);
    expect(record.attributes).toEqual({ 'checkout.outcome': 'conflict' });
  });

  it('keeps the last value when an attribute is set twice', () => {
    const span = loadStartSpan('true')('checkout.confirm');
    span.setAttribute('checkout.outcome', 'missing_key');
    span.setAttribute('checkout.outcome', 'confirmed');
    span.end();
    const record = JSON.parse(debugSpy.mock.calls[0][0] as string);
    expect(record.attributes['checkout.outcome']).toBe('confirmed');
  });
});
