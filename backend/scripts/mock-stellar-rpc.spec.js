const { parseList } = require('./mock-stellar-rpc');

describe('parseList', () => {
  it('returns an empty array when given undefined, null, or an empty string', () => {
    expect(parseList(undefined)).toEqual([]);
    expect(parseList(null)).toEqual([]);
    expect(parseList('')).toEqual([]);
  });

  it('splits comma-separated values, trims whitespace, and drops empty entries', () => {
    expect(parseList(' getHealth , , sendTransaction , ')).toEqual([
      'getHealth',
      'sendTransaction',
    ]);
  });

  it('parses a single method name without commas', () => {
    expect(parseList('simulateTransaction')).toEqual(['simulateTransaction']);
  });
});
