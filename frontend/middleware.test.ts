import { isStructurallyValidJwt } from './middleware';

describe('isStructurallyValidJwt', () => {
  it('accepts a JWT with exactly three non-empty dot-separated segments', () => {
    expect(isStructurallyValidJwt('header.payload.signature')).toBe(true);
    expect(isStructurallyValidJwt('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abc123')).toBe(true);
  });

  it('rejects tokens with fewer than three segments', () => {
    expect(isStructurallyValidJwt('header.payload')).toBe(false);
    expect(isStructurallyValidJwt('header')).toBe(false);
  });

  it('rejects tokens with more than three segments', () => {
    expect(isStructurallyValidJwt('a.b.c.d')).toBe(false);
  });

  it('rejects tokens with empty segments', () => {
    expect(isStructurallyValidJwt('a..c')).toBe(false);
    expect(isStructurallyValidJwt('.b.c')).toBe(false);
    expect(isStructurallyValidJwt('a.b.')).toBe(false);
  });

  it('rejects empty or whitespace-only input', () => {
    expect(isStructurallyValidJwt('')).toBe(false);
    expect(isStructurallyValidJwt('   ')).toBe(false);
  });
});
