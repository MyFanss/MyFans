import { render, screen } from '@testing-library/react';
import { RouteGuard } from './RouteGuard';

const mockReplace = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/dashboard/earnings',
}));

const mockUseUser = jest.fn();

jest.mock('@/context/UserContext', () => ({
  useUser: () => mockUseUser(),
}));

describe('RouteGuard', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockUseUser.mockReset();
  });

  it('allows creator accounts when requireCreator is true', () => {
    mockUseUser.mockReturnValue({
      user: { id: '1', is_creator: true },
      loading: false,
    });

    render(
      <RouteGuard requireCreator>
        <div>Creator content</div>
      </RouteGuard>,
    );

    expect(screen.getByText('Creator content')).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects fan accounts to /discover when requireCreator is true', () => {
    mockUseUser.mockReturnValue({
      user: { id: '2', is_creator: false },
      loading: false,
    });

    render(
      <RouteGuard requireCreator>
        <div>Creator content</div>
      </RouteGuard>,
    );

    expect(mockReplace).toHaveBeenCalledWith('/discover');
    expect(screen.queryByText('Creator content')).not.toBeInTheDocument();
  });
});
