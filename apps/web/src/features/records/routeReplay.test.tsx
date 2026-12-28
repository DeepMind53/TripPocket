import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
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

const makeVideo = vi.fn<(...a: unknown[]) => Promise<Blob | null>>();
vi.mock('./replayVideo', () => ({ makeReplayVideo: (...a: unknown[]) => makeVideo(...a) }));

let trip: Trip;
beforeEach(async () => {
  await resetLocalDb();
  mapState.fail = false;
  mapState.moves = [];
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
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
  render(<RouteReplay trip={trip} />);
  const section = await screen.findByRole('region', { name: '여행 경로 다시 보기' });
  // 재생 전에는 지도 없이 다 그린 그림
  expect(
    await within(section).findByRole('img', { name: /서울 부산 동선 3곳/ }),
  ).toBeInTheDocument();
  // 색마다 며칠째인지 범례 (2026-12-28)
  expect(
    within(section)
      .getAllByRole('listitem')
      .map((l) => l.textContent),
  ).toEqual(['1일차', '2일차']);
  await user.click(within(section).getByRole('button', { name: '재생' }));
  expect(await within(section).findByText('1일차')).toBeInTheDocument();
  expect(within(section).getByText(/2곳 · /)).toBeInTheDocument();
  expect(within(section).getByRole('button', { name: '일시정지' })).toBeInTheDocument();
  await user.click(within(section).getByRole('button', { name: '다음 날' }));
  expect(await within(section).findByText('2일차')).toBeInTheDocument();
  expect(within(section).getByRole('button', { name: '2일차부터 보기' })).toBeInTheDocument();
});

it('동영상 저장: 재생하지 않아도 뒤에서 만들어 바로 내려받는다 (2026-12-28)', async () => {
  vi.stubGlobal('VideoEncoder', class {});
  URL.createObjectURL ??= () => '';
  URL.revokeObjectURL ??= () => undefined;
  const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
  const names: string[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  let finish: (b: Blob) => void = () => undefined;
  makeVideo.mockImplementation((_title, _stops, onProgress) => {
    (onProgress as (f: number) => void)(0.42);
    return new Promise((r) => (finish = r));
  });
  const user = userEvent.setup();
  render(
    <>
      <RouteReplay trip={trip} />
      <Toaster />
    </>,
  );
  await user.click(await screen.findByRole('button', { name: '동영상 저장' }));
  // 만드는 동안 정도를 보여 주고, 화면은 재생으로 바뀌지 않는다
  expect(await screen.findByRole('button', { name: '녹화 중 42%' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '재생' })).toBeInTheDocument();
  finish(new Blob(['x'], { type: 'video/mp4' }));
  expect(await screen.findByText('동영상을 저장했어요')).toBeInTheDocument();
  expect(names).toEqual(['trippocket-route.mp4']);
  expect(await screen.findByRole('button', { name: '동영상 저장' })).toBeEnabled();
  click.mockRestore();
  url.mockRestore();
});

it('경로 다시 보기: 지도를 못 불러오면 지도 없는 그림으로', async () => {
  mapState.fail = true;
  const user = userEvent.setup();
  render(
    <>
      <RouteReplay trip={trip} />
      <Toaster />
    </>,
  );
  const section = await screen.findByRole('region', { name: '여행 경로 다시 보기' });
  await user.click(await within(section).findByRole('button', { name: '재생' }));
  await waitFor(() => expect(screen.getByText(/지도를 못 불러와/)).toBeInTheDocument());
  expect(await within(section).findByRole('img', { name: /동선 3곳/ })).toBeInTheDocument();
});
