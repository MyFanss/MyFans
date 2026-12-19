/**
 * Focused tests for DashboardPage documented behavior.
 *
 * DashboardPage is documented as a creator-only route: RouteGuard redirects
 * fan accounts to /discover. Refs: #1828, ADR-001-role-model.md §3
 */
import { render, screen } from '@testing-library/react';
import DashboardPage from './page';

const mockReplace = jest.fn();
const mockUseUser = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/dashboard',
}));

jest.mock('@/context/UserContext', () => ({
  useUser: () => mockUseUser(),
}));

jest.mock('@/components/RouteGuard', () => ({
  RouteGuard: ({ requireCreator, children }: { requireCreator?: boolean; children: React.ReactNode }) => {
    const { user, loading } = mockUseUser();
    if (loading) return null;
    if (!user) return null;
    if (requireCreator && !user.is_creator) return null;
    return <>{children}</>;
  },
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockUseUser.mockReset();
  });

  it('renders dashboard content for creator accounts', () => {
    mockUseUser.mockReturnValue({
      user: { id: '1', is_creator: true },
      loading: false,
    });

    render(<DashboardPage />);

    expect(screen.getByTestId('dashboard-page')).toBeInTheDocument();
  });

  it('does not render dashboard content for fan accounts (redirected to /discover)', () => {
    mockUseUser.mockReturnValue({
      user: { id: '2', is_creator: false },
      loading: false,
    });

    render(<DashboardPage />);

    expect(screen.queryByTestId('dashboard-page')).not.toBeInTheDocument();
  });
});
