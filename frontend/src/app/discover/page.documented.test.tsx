/**
 * Pins the documented behavior of DiscoverPage (#2378): public creator
 * discovery at /discover, available to fans, creators, and logged-out
 * visitors — it must render without any user/session context.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import DiscoverPage from './page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; [key: string]: unknown }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

describe('DiscoverPage — public discovery (#2378)', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('renders for a logged-out visitor (no UserContext provider) and lists creators', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        creators: [
          { id: '1', handle: 'alice', displayName: 'Alice', avatarUrl: null, subscriberCount: 3 },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<DiscoverPage />);

    expect(screen.getByRole('heading', { name: 'Discover Creators' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: 'Alice' });
    expect(link).toHaveAttribute('href', '/creator/alice');
  });

  it('loads from the public creators endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ creators: [] }) });
    vi.stubGlobal('fetch', fetchMock);

    render(<DiscoverPage />);
    await screen.findByText(/No creators found yet/);

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/api/v1/creators');
    expect(url).toContain('limit=24');
  });

  it('surfaces an error instead of crashing when discovery fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));

    render(<DiscoverPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Server error: 401');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
