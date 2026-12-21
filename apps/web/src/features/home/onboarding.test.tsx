import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { tripRepo } from '../../data/repositories/tripRepo';

beforeEach(async () => {
  await resetLocalDb();
});

it('처음 쓰는 사람: 샘플 여행으로 둘러보기 → 실험실과 같은 샘플 4개, 1시간 뒤 삭제 알림', async () => {
  const user = userEvent.setup();
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  render(<RouterProvider router={router} />);
  await user.click(await screen.findByRole('button', { name: '샘플 여행으로 둘러보기' }));
  expect(
    await screen.findByText('샘플 여행 4개를 만들었어요\n1시간 뒤 4개 모두 자동으로 지워져요', {
      normalizer: (s) => s,
    }),
  ).toBeInTheDocument();
  await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/trips\/.+\/plan$/));
  const trips = await tripRepo.listActive();
  expect(trips).toHaveLength(4);
  expect(trips.every((t) => t.sample)).toBe(true);
});

it('⚡ 버튼 말풍선은 처음 한 번만', async () => {
  localStorage.removeItem('tp-quick-hint');
  const user = userEvent.setup();
  const { unmount } = render(
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/me'] })} />,
  );
  const hint = await screen.findByRole('button', { name: /자주 쓰는 기능은 여기/ });
  await user.click(hint);
  expect(screen.queryByRole('button', { name: /자주 쓰는 기능은 여기/ })).not.toBeInTheDocument();
  unmount();
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/me'] })} />);
  await screen.findByRole('button', { name: '빠른 메뉴' });
  expect(screen.queryByRole('button', { name: /자주 쓰는 기능은 여기/ })).not.toBeInTheDocument();
});
