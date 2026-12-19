/**
 * Pins the documented behavior of FanOnboardingPage (#2379):
 *   /onboarding/fan → sets is_creator = false (role 'fan') → redirects to /discover
 * and stays separate from the creator setup at /onboarding (→ /dashboard).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FanOnboardingPage from './page';

const persistRole = vi.fn();
vi.mock('@/lib/users-api', () => ({
  persistRole: (...args: unknown[]) => persistRole(...args),
}));

const refreshUser = vi.fn();
vi.mock('@/context/UserContext', () => ({
  useUser: () => ({ user: null, loading: false, refreshUser }),
}));

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
}));

describe('FanOnboardingPage — fan quickstart (#2379)', () => {
  beforeEach(() => {
    persistRole.mockReset();
    refreshUser.mockReset();
    replace.mockReset();
    push.mockReset();
  });

  it('persists the fan role (is_creator = false) and redirects to /discover, never /dashboard', async () => {
    persistRole.mockResolvedValue({});
    refreshUser.mockResolvedValue(undefined);

    render(<FanOnboardingPage />);
    fireEvent.click(screen.getByRole('button', { name: /get started as a fan/i }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/discover'));
    expect(persistRole).toHaveBeenCalledWith('fan');
    expect(persistRole).not.toHaveBeenCalledWith('creator');
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalledWith('/dashboard');
    expect(push).not.toHaveBeenCalled();
  });

  it('refreshes the user before redirecting', async () => {
    const order: string[] = [];
    persistRole.mockImplementation(async () => {
      order.push('persist');
    });
    refreshUser.mockImplementation(async () => {
      order.push('refresh');
    });
    replace.mockImplementation(() => order.push('redirect'));

    render(<FanOnboardingPage />);
    fireEvent.click(screen.getByRole('button', { name: /get started as a fan/i }));

    await waitFor(() => expect(order).toEqual(['persist', 'refresh', 'redirect']));
  });

  it('does not redirect and shows an error when saving the role fails', async () => {
    persistRole.mockRejectedValue(new Error('Network down'));

    render(<FanOnboardingPage />);
    fireEvent.click(screen.getByRole('button', { name: /get started as a fan/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
    expect(replace).not.toHaveBeenCalled();
  });

  it('links creators to the separate full setup at /onboarding', () => {
    render(<FanOnboardingPage />);
    expect(screen.getByRole('link', { name: /set up as a creator instead/i })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });
});
