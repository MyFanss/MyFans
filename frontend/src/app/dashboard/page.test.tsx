import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const redirectMock = vi.fn();

vi.mock('next/navigation', () => ({
  redirect: (url: string) => redirectMock(url),
}));

import DashboardIndexPage from './page';

describe('DashboardIndexPage', () => {
  it('redirects /dashboard to /dashboard/plans by default', () => {
    redirectMock.mockClear();

    render(<DashboardIndexPage />);

    expect(redirectMock).toHaveBeenCalledWith('/dashboard/plans');
  });
});
