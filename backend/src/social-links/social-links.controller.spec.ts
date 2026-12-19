import {
  SocialLinksController,
  sanitizeSocialUrl,
} from './social-links.controller';

describe('sanitizeSocialUrl (#2395)', () => {
  it('accepts and normalises an https URL', () => {
    expect(sanitizeSocialUrl('  https://twitter.com/myfans  ')).toBe(
      'https://twitter.com/myfans',
    );
    expect(sanitizeSocialUrl('https://Example.COM')).toBe('https://example.com/');
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(document.cookie)',
    'data:text/html,<script>alert(1)</script>',
    'http://example.com',
    'ftp://example.com/file',
    'mailto:a@example.com',
  ])('rejects the non-https URL %p', (url) => {
    expect(() => sanitizeSocialUrl(url)).toThrow('url scheme must be https');
  });

  it('rejects empty, relative, oversized and non-string input', () => {
    expect(() => sanitizeSocialUrl('   ')).toThrow('url must not be empty');
    expect(() => sanitizeSocialUrl('/relative/path')).toThrow(
      'url must be a valid absolute URL',
    );
    expect(() =>
      sanitizeSocialUrl(`https://example.com/${'a'.repeat(2048)}`),
    ).toThrow('url must be at most 2048 characters');
    expect(() => sanitizeSocialUrl(42 as unknown as string)).toThrow(
      'url must be a string',
    );
  });

  it('makes the controller reject an unsafe URL without storing it', () => {
    const controller = new SocialLinksController();
    const user = 'user-sanitize';
    expect(() =>
      controller.create(user, { platform: 'x', url: 'javascript:alert(1)' }),
    ).toThrow();
    expect(controller.list(user)).toEqual([]);
  });
});

describe('getLinks in-memory store (#2396)', () => {
  it('starts empty for an unknown user', () => {
    expect(new SocialLinksController().list('user-empty')).toEqual([]);
  });

  it('is keyed by user id, then platform', () => {
    const controller = new SocialLinksController();
    controller.create('user-a', { platform: 'twitter', url: 'https://twitter.com/a' });
    controller.create('user-a', { platform: 'github', url: 'https://github.com/a' });
    controller.create('user-b', { platform: 'twitter', url: 'https://twitter.com/b' });

    expect(controller.list('user-a')).toEqual([
      { platform: 'twitter', url: 'https://twitter.com/a' },
      { platform: 'github', url: 'https://github.com/a' },
    ]);
    expect(controller.list('user-b')).toEqual([
      { platform: 'twitter', url: 'https://twitter.com/b' },
    ]);
  });

  it('keeps one entry per platform, so a write to the same platform overwrites', () => {
    const controller = new SocialLinksController();
    controller.create('user-c', { platform: 'twitter', url: 'https://twitter.com/old' });
    controller.update('user-c', 'twitter', {
      platform: 'twitter',
      url: 'https://twitter.com/new',
    });
    expect(controller.list('user-c')).toEqual([
      { platform: 'twitter', url: 'https://twitter.com/new' },
    ]);
  });

  it('is shared across controller instances (module-level store)', () => {
    new SocialLinksController().create('user-d', {
      platform: 'site',
      url: 'https://d.example',
    });
    expect(new SocialLinksController().list('user-d')).toEqual([
      { platform: 'site', url: 'https://d.example/' },
    ]);
  });

  it('removes only the targeted platform for the targeted user', () => {
    const controller = new SocialLinksController();
    controller.create('user-e', { platform: 'twitter', url: 'https://twitter.com/e' });
    controller.create('user-e', { platform: 'github', url: 'https://github.com/e' });
    controller.create('user-f', { platform: 'twitter', url: 'https://twitter.com/f' });

    expect(controller.remove('user-e', 'twitter')).toEqual({
      platform: 'twitter',
      deleted: true,
    });
    expect(controller.remove('user-e', 'twitter')).toEqual({
      platform: 'twitter',
      deleted: false,
    });
    expect(controller.list('user-e')).toEqual([
      { platform: 'github', url: 'https://github.com/e' },
    ]);
    expect(controller.list('user-f')).toHaveLength(1);
  });
});
