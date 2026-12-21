import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb, seedSampleTrip } from '../../data/dev';
import { itemRepo } from '../../data/repositories/itemRepo';

beforeEach(async () => {
  await resetLocalDb();
});

it('예약 완료: 일정 상세에서 체크하면 바로 저장되고 목록 장소명 옆에 [예약완료]', async () => {
  const user = userEvent.setup();
  const tripId = await seedSampleTrip();
  const item = (await itemRepo.listByTrip(tripId)).find((i) => i.title === '센소지')!;
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${tripId}/plan`] })}
    />,
  );
  const row = await screen.findByRole('button', { name: /센소지/ });
  expect(screen.queryByText('예약완료')).toBeNull();
  await user.click(row);
  const check = await screen.findByRole('checkbox', { name: '예약 완료' });
  expect(check).toHaveAttribute('aria-checked', 'false');
  await user.click(check);
  await waitFor(async () => expect((await itemRepo.get(item.id))?.reserved).toBe(true));
  await waitFor(() => expect(check).toHaveAttribute('aria-checked', 'true'));
  expect(within(row).getByText('예약완료')).toBeInTheDocument();
  // 다시 누르면 풀린다
  await user.click(check);
  await waitFor(() => expect(within(row).queryByText('예약완료')).toBeNull());
});
