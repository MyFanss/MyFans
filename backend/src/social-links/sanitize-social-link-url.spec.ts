import { BadRequestException } from '@nestjs/common';
import { sanitizeSocialLinkUrl } from './social-links.service';

/**
 * Pins sanitizeSocialLinkUrl (issue #2394): rejects non-string/empty,
 * overlong, non-https and malformed URLs; returns the trimmed, normalised URL.
 */
describe('sanitizeSocialLinkUrl (documented contract)', () => {
  it('returns the trimmed URL on success', () => {
    expect(sanitizeSocialLinkUrl('  https://twitter.com/myfans  ')).toBe(
      'https://twitter.com/myfans',
    );
  });

  it('normalises the URL via the URL parser', () => {
    expect(sanitizeSocialLinkUrl('https://Example.COM')).toBe('https://example.com/');
  });

  it.each([undefined, null, 42, {}, ['https://x.com']])(
    'rejects non-string value %p',
    (value) => {
      expect(() => sanitizeSocialLinkUrl(value)).toThrow(BadRequestException);
    },
  );

  it.each(['', '   '])('rejects empty value %p', (value) => {
    expect(() => sanitizeSocialLinkUrl(value)).toThrow('url must not be empty');
  });

  it('rejects overlong values', () => {
    const long = `https://example.com/${'a'.repeat(5000)}`;
    expect(() => sanitizeSocialLinkUrl(long)).toThrow(/at most \d+ characters/);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://example.com',
    'ftp://example.com/file',
  ])('rejects non-https scheme %p', (value) => {
    expect(() => sanitizeSocialLinkUrl(value)).toThrow(/url scheme must be one of/);
  });

  it.each(['not a url', 'example.com/path', 'https://'])('rejects malformed URL %p', (value) => {
    expect(() => sanitizeSocialLinkUrl(value)).toThrow(BadRequestException);
  });

  it('rejects URLs carrying userinfo', () => {
    expect(() => sanitizeSocialLinkUrl('https://twitter.com@evil.example/')).toThrow(
      /username or password/,
    );
  });
});
