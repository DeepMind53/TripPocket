import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { RouteReplay } from './RouteReplay';

const mapState = { fail: false, moves: [] as string[] };
vi.mock('../../shared/maps/replayMap', () => ({
  mountReplayMap: async () => {
    if (mapState.fail) throw new Error('no webgl');
    return {
      setRoute: () => undefined,
      setStops: () => undefined,
      setDot: () => undefined,
      moveCamera: (_to: unknown, o: { fly: boolean }) =>
        mapState.moves.push(o.fly ? 'fly' : 'ease'),
      fit: () => undefined,
      canvas: () => document.createElement('canvas'),
      destroy: () => undefined,
    };
  },
}));

let trip: Trip;
beforeEach(async () => {
  await resetLocalDb();
  mapState.fail = false;
  mapState.moves = [];
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
  setLab('routeReplay', true, { silent: true });
  trip = await tripRepo.create({
    title: '서울 부산',
    destinations: [
      { name: '서울', kind: 'city', countryCode: 'KR', coords: { lat: 37.56, lng: 126.97 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-25',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  const add = (date: string, title: string, lat: number, lng: number) =>
    itemRepo.create({
      tripId: trip.id,
      date,
      kind: 'place',
      title,
      place: { name: title, coords: { lat, lng } },
    });
  await add('2026-10-24', '경복궁', 37.5796, 126.977);
  await add('2026-10-24', '광화문', 37.5759, 126.9768);
  await add('2026-10-25', '해운대', 35.1587, 129.1604);
});
afterEach(() => vi.unstubAllGlobals());

it('경로 다시 보기: [재생]하면 지도 위에서 첫날 자막·조작, 다음 날로 건너뛰기 (2026-12-23)', async () => {
  const user = userEvent.setup();
  render(<RouteReplay pastTrips={[trip]} />);
  const section = await screen.findByRole('region', { name: '여행 경로 다시 보기' });
  // 재생 전에는 지도 없이 다 그린 그림
  expect(
    await within(section).findByRole('img', { name: /서울 부산 동선 3곳/ }),
  ).toBeInTheDocument();
  await user.click(within(section).getByRole('button', { name: '재생' }));
  expect(await within(section).findByText('1일차')).toBeInTheDocument();
  expect(within(section).getByText(/2곳 · /)).toBeInTheDocument();
  expect(within(section).getByRole('button', { name: '일시정지' })).toBeInTheDocument();
  await user.click(within(section).getByRole('button', { name: '다음 날' }));
  expect(await within(section).findByText('2일차')).toBeInTheDocument();
  expect(within(section).getByRole('button', { name: '2일차부터 보기' })).toBeInTheDocument();
});

it('경로 다시 보기: 지도를 못 불러오면 지도 없는 그림으로', async () => {
  mapState.fail = true;
  const user = userEvent.setup();
  render(
    <>
      <RouteReplay pastTrips={[trip]} />
      <Toaster />
    </>,
  );
  const section = await screen.findByRole('region', { name: '여행 경로 다시 보기' });
  await user.click(await within(section).findByRole('button', { name: '재생' }));
  await waitFor(() => expect(screen.getByText(/지도를 못 불러와/)).toBeInTheDocument());
  expect(await within(section).findByRole('img', { name: /동선 3곳/ })).toBeInTheDocument();
});
