/**
 * Pins the documented behaviour of `envInt` (#2390) and `backoffDelay`
 * (#2391) in `scripts/check-contracts.ts`.
 *
 * Lives under src/ so it runs with the backend's default jest rootDir.
 * The script reads RPC_* env vars at import time, so each case loads a fresh
 * copy of the module via `jest.isolateModules`. Its contract-health imports
 * are stubbed (virtual) because only the pure helpers are under test.
 */

jest.mock(
  '../contract-health/contract-health.service',
  () => ({ ContractHealthService: class {} }),
  { virtual: true },
);
jest.mock(
  '../contract-health/contract-ids.loader',
  () => ({ loadContractIds: () => ({}) }),
  { virtual: true },
);

type CheckContracts = typeof import('../../scripts/check-contracts');

const ENV_KEYS = ['RPC_BASE_DELAY_MS', 'RPC_MAX_DELAY_MS', 'MYFANS_TEST_INT'];
const saved: Record<string, string | undefined> = {};

function load(env: Record<string, string> = {}): CheckContracts {
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  let mod!: CheckContracts;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('../../scripts/check-contracts');
  });
  return mod;
}

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  jest.restoreAllMocks();
});

describe('envInt (#2390)', () => {
  it('returns the fallback when the variable is unset or empty', () => {
    const { envInt } = load();
    expect(envInt('MYFANS_TEST_INT', 42)).toBe(42);
    process.env.MYFANS_TEST_INT = '';
    expect(envInt('MYFANS_TEST_INT', 42)).toBe(42);
  });

  it('parses a positive base-10 integer', () => {
    const { envInt } = load();
    process.env.MYFANS_TEST_INT = '1500';
    expect(envInt('MYFANS_TEST_INT', 42)).toBe(1500);
    process.env.MYFANS_TEST_INT = '08';
    expect(envInt('MYFANS_TEST_INT', 42)).toBe(8);
  });

  it.each(['0', '-5', 'abc', 'NaN'])(
    'fails closed to the fallback for %p',
    (raw) => {
      const { envInt } = load();
      process.env.MYFANS_TEST_INT = raw;
      expect(envInt('MYFANS_TEST_INT', 42)).toBe(42);
    },
  );

  it('feeds the RPC tuning knobs, so a bad value keeps the safe default', () => {
    const { backoffDelay } = load({ RPC_BASE_DELAY_MS: '-1', RPC_MAX_DELAY_MS: 'x' });
    jest.spyOn(Math, 'random').mockReturnValue(0.999999);
    // Defaults: base 200ms, cap 4000ms.
    expect(backoffDelay(1)).toBe(199);
    expect(backoffDelay(10)).toBe(3999);
  });

  it('requires the NEXT_PUBLIC_* staging-parity keys to be present', () => {
    const { checkStagingParity } = load();
    const problems = checkStagingParity({});
    for (const key of [
      'NEXT_PUBLIC_STELLAR_NETWORK',
      'NEXT_PUBLIC_SOROBAN_RPC_URL',
      'NEXT_PUBLIC_MYFANS_CONTRACT_ID',
      'NEXT_PUBLIC_MYFANS_TOKEN_CONTRACT_ID',
    ]) {
      expect(problems).toContain(`Missing or empty required env var: ${key}`);
    }
    const ok = checkStagingParity({
      NEXT_PUBLIC_STELLAR_NETWORK: 'testnet',
      NEXT_PUBLIC_SOROBAN_RPC_URL: 'https://soroban-testnet.stellar.org',
      NEXT_PUBLIC_MYFANS_CONTRACT_ID: 'CA1',
      NEXT_PUBLIC_MYFANS_TOKEN_CONTRACT_ID: 'CA2',
    });
    expect(ok.filter((p) => p.startsWith('Missing or empty'))).toEqual([]);
  });
});

describe('backoffDelay (#2391)', () => {
  const env = { RPC_BASE_DELAY_MS: '100', RPC_MAX_DELAY_MS: '1000' };

  it('grows exponentially from the base delay', () => {
    const { backoffDelay } = load(env);
    jest.spyOn(Math, 'random').mockReturnValue(0.999999);
    expect(backoffDelay(1)).toBe(99);
    expect(backoffDelay(2)).toBe(199);
    expect(backoffDelay(3)).toBe(399);
    expect(backoffDelay(4)).toBe(799);
  });

  it('is bounded by RPC_MAX_DELAY_MS', () => {
    const { backoffDelay } = load(env);
    jest.spyOn(Math, 'random').mockReturnValue(0.999999);
    for (const attempt of [5, 6, 10, 30]) {
      expect(backoffDelay(attempt)).toBe(999);
    }
  });

  it('applies full jitter across [0, cap)', () => {
    const { backoffDelay } = load(env);
    const random = jest.spyOn(Math, 'random');
    random.mockReturnValue(0);
    expect(backoffDelay(3)).toBe(0);
    random.mockReturnValue(0.5);
    expect(backoffDelay(3)).toBe(200);
  });

  it('never returns a negative or non-integer delay', () => {
    const { backoffDelay } = load(env);
    for (let i = 0; i < 200; i++) {
      const d = backoffDelay((i % 8) + 1);
      expect(Number.isInteger(d)).toBe(true);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThan(1000);
    }
  });
});
