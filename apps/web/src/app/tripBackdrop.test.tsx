import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { resetLocalDb, seedSampleTrip } from '../data/dev';
import { routes } from './router';

beforeEach(async () => {
  await resetLocalDb();
});

it('여행 제목을 누르면 배경만 보이고, 다시 누르면 원래대로 (2026-12-16 사용자 요청)', async () => {
  const tripId = await seedSampleTrip();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${tripId}/plan`] })}
    />,
  );
  const user = userEvent.setup();
  const title = await screen.findByRole('button', { name: '배경만 보기' });
  await user.click(title);
  expect(document.documentElement.hasAttribute('data-backdrop-only')).toBe(true);
  expect(screen.getByText('제목 클릭시 원복')).toBeInTheDocument();
  expect(title).toHaveAttribute('aria-pressed', 'true');
  await user.click(title);
  expect(document.documentElement.hasAttribute('data-backdrop-only')).toBe(false);
  expect(screen.queryByText('제목 클릭시 원복')).not.toBeInTheDocument();
});
