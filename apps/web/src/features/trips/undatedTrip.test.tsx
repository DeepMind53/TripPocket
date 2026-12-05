import { render, screen, within } from '@testing-library/react';
import { UNDATED_DATE } from '@trippocket/shared';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { tripRepo } from '../../data/repositories/tripRepo';

beforeEach(resetLocalDb);

it('날짜 미정 여행 (docs/35 B19②): 여행 목록에서 "언젠가" 묶음, 날짜 대신 "날짜 미정"', async () => {
  await tripRepo.create({
    title: '언젠가 교토',
    destinations: [{ name: '교토', kind: 'city', countryCode: 'JP' }],
    startDate: UNDATED_DATE,
    endDate: UNDATED_DATE,
    undated: true,
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/trips'] })} />);
  const group = await screen.findByRole('heading', { name: '언젠가' });
  const section = group.closest('section')!;
  expect(within(section).getByText('언젠가 교토')).toBeInTheDocument();
  expect(within(section).getAllByText('날짜 미정').length).toBeGreaterThan(0);
  expect(screen.queryByRole('heading', { name: '다가오는 여행' })).not.toBeInTheDocument();
});
