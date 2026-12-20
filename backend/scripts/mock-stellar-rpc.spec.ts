// eslint-disable-next-line @typescript-eslint/no-require-imports
const { parseList } = require('./mock-stellar-rpc') as {
  parseList: (value?: string | null) => string[];
};

describe('mock-stellar-rpc parseList', () => {
  it('splits a comma-separated method list (MOCK_RPC_FAIL_METHODS / MOCK_RPC_TIMEOUT_METHODS)', () => {
    expect(parseList('getHealth,sendTransaction')).toEqual([
      'getHealth',
      'sendTransaction',
    ]);
  });

  it('trims whitespace around each entry', () => {
    expect(parseList('  getEvents ,  getTransaction  ')).toEqual([
      'getEvents',
      'getTransaction',
    ]);
  });

  it('drops empty entries from stray or trailing commas', () => {
    expect(parseList('getHealth,, ,getLatestLedger,')).toEqual([
      'getHealth',
      'getLatestLedger',
    ]);
  });

  it('returns an empty list when the env var is unset or empty', () => {
    expect(parseList(undefined)).toEqual([]);
    expect(parseList(null)).toEqual([]);
    expect(parseList('')).toEqual([]);
    expect(parseList(' , ,')).toEqual([]);
  });
});
