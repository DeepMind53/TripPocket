import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetLocalDb } from '../../data/dev';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { BulkAddSheet } from './BulkAddSheet';
import { MapLinkField } from './MapLinkField';
import { updateSettings } from '../../data/settingsStore';

beforeEach(async () => {
  await resetLocalDb();
});
afterEach(() => {
  vi.useRealTimers();
});

async function tokyo() {
  return tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-11-03',
    endDate: '2026-11-04',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
}

it('여러 일정 붙여 넣기: 줄마다 일정, 시각도 함께', async () => {
  const trip = await tokyo();
  const user = userEvent.setup();
  render(<BulkAddSheet open onOpenChange={() => {}} tripId={trip.id} date="2026-11-03" />);
  await user.type(
    await screen.findByRole('textbox', { name: '여러 일정 붙여 넣기' }),
    '10:00 센소지{enter}스카이트리',
  );
  expect(screen.getByRole('list', { name: '넣을 일정' }).children).toHaveLength(2);
  await user.click(screen.getByRole('button', { name: '2개 넣기' }));
  await waitFor(async () => {
    const day = await itemRepo.listByDay(trip.id, '2026-11-03');
    expect(day.map((i) => [i.startTime, i.title])).toEqual([
      ['10:00', '센소지'],
      [undefined, '스카이트리'],
    ]);
  });
});

it('지도 링크로 장소: 켜야 칸이 보이고, 좌표를 찾으면 알려 준다', async () => {
  const found: unknown[] = [];
  const { rerender } = render(<MapLinkField onFound={(p) => found.push(p)} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  updateSettings({ mapLink: true });
  rerender(<MapLinkField onFound={(p) => found.push(p)} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('textbox', { name: '지도 링크로 위치 넣기' }));
  await user.paste('https://maps.google.com/?q=34.6687,135.5013');
  expect(found).toEqual([{ lat: 34.6687, lng: 135.5013 }]);
  expect(screen.getByText('위치를 찾았어요 · 34.6687, 135.5013')).toBeInTheDocument();
});
