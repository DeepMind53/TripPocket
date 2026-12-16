import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import {
  CHANGED_TTL_MS,
  clearChanged,
  markChanged,
  useChangedItems,
} from '../../data/changedItems';
import { resetLocalDb } from '../../data/dev';
import { updateSettings } from '../../data/settingsStore';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { placesApi } from '../../data/api/places';
import { BookingScanButton } from '../bookings/BookingScanButton';
import { DayMenuSheet } from '../itinerary/DayMenuSheet';
import { FirstTripGuide } from '../itinerary/FirstTripGuide';
import { LegLine } from '../itinerary/LegLine';
import { OsmHours } from '../itinerary/OsmHours';

/** 2026-12-11 실험실 아이디어 12개 + 영업시간 OSM — 켜야 보이고, 켜면 동작한다 (2026-12-12 일곱 개는 설정 "일정"으로) */
beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-changed-items');
  localStorage.removeItem('tp-first-guide-hidden');
});
afterEach(() => {
  // 2026-12-12 정식이 된 것은 설정으로
  updateSettings({
    pasteBooking: false,
    groupChanges: false,
    legSuggest: false,
    noPlaceFix: false,
    helpSearch: false,
    firstTripGuide: false,
    osmHours: false,
    dayLegMode: false,
  });
});

const at = { lat: 35.7148, lng: 139.7967 };
async function tokyo(title = '도쿄', startDate = '2026-11-03') {
  return tripRepo.create({
    title,
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate,
    endDate: startDate,
    timezone: 'Asia/Tokyo',
    cover: {},
  });
}

it('예약 글 붙여 넣기 (2026-12-12 늘 켜짐): 붙여 넣은 글을 같은 해석기로', async () => {
  const user = userEvent.setup();
  const got: unknown[] = [];
  const props = {
    kind: 'flight',
    refDate: '2026-11-03' as const,
    currency: undefined,
    onScan: (scan: unknown, kind: string) => got.push([kind, scan]),
  };
  render(<BookingScanButton {...props} />);
  await user.click(screen.getByRole('button', { name: '글' }));
  await user.click(await screen.findByRole('textbox', { name: '예약 확인 글 붙여 넣기' }));
  await user.paste('KE703 ICN 2026-11-03 09:00 NRT 11:20\n예약번호 ABC123');
  await user.click(screen.getByRole('button', { name: '칸 채우기' }));
  expect(got).toHaveLength(1);
  expect(got[0]).toMatchObject(['flight', { flightNo: 'KE703', airports: ['ICN', 'NRT'] }]);
});

it('새로 바뀐 일정: 켰을 때만 남고, 열면 지운다', () => {
  markChanged(['a']);
  updateSettings({ groupChanges: true });
  markChanged(['b']);
  let seen: ReadonlySet<string> = new Set();
  function Probe() {
    seen = useChangedItems(true);
    return null;
  }
  render(<Probe />);
  expect([...seen]).toEqual(['b']);
  act(() => clearChanged('b'));
  expect(seen.size).toBe(0);
});

it('새로 바뀐 일정: 24시간이 지나면 저절로 사라진다 (2026-12-16)', () => {
  vi.useFakeTimers();
  try {
    updateSettings({ groupChanges: true });
    markChanged(['c']);
    let seen: ReadonlySet<string> = new Set();
    function Probe() {
      seen = useChangedItems(true);
      return null;
    }
    render(<Probe />);
    expect([...seen]).toEqual(['c']);
    act(() => vi.advanceTimersByTime(CHANGED_TTL_MS - 60_000));
    expect([...seen]).toEqual(['c']);
    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(seen.size).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('이동 수단 추천·위치 없을 때 바로 고치기: 누르면 넘겨준 일을 한다', async () => {
  const user = userEvent.setup();
  const calls: string[] = [];
  const { rerender } = render(
    <ol>
      <LegLine
        leg={{ from: at, to: { lat: 35.7101, lng: 139.8107 } }}
        itemId="b"
        suggest={{ mode: 'walk', onApply: () => calls.push('walk') }}
      />
    </ol>,
  );
  await user.click(screen.getByRole('button', { name: '도보로 정하기' }));
  rerender(
    <ol>
      <LegLine modes={['taxi']} itemId="b" onFixPlace={() => calls.push('fix')} />
    </ol>,
  );
  await user.click(screen.getByRole('button', { name: '위치 고치기' }));
  expect(calls).toEqual(['walk', 'fix']);
});

it('이동 수단 한 번에: 첫 일정 다음부터 메모 빼고 같은 수단으로', async () => {
  const trip = await tokyo();
  const mk = (title: string, kind: 'place' | 'note' = 'place') =>
    itemRepo.create({ tripId: trip.id, date: '2026-11-03', kind, title });
  const items = [await mk('A'), await mk('메모', 'note'), await mk('B'), await mk('C')];
  updateSettings({ dayLegMode: true });
  const user = userEvent.setup();
  render(
    <DayMenuSheet
      open
      onOpenChange={() => {}}
      items={items}
      date="2026-11-03"
      dayLabel="1일차"
      canEdit
      hasLodging={false}
      route={null}
      onSwitch={() => {}}
      onSort={() => {}}
      onShorten={() => {}}
    />,
  );
  await user.click(await screen.findByRole('button', { name: /이동 수단 한 번에/ }));
  await user.click(screen.getByRole('button', { name: '지하철' }));
  await waitFor(async () => {
    const day = await itemRepo.listByTrip(trip.id);
    expect(Object.fromEntries(day.map((i) => [i.title, i.legModes]))).toEqual({
      A: undefined,
      메모: undefined,
      B: ['subway'],
      C: ['subway'],
    });
  });
});

it('도움말 검색: 낱말로 팁·질문을 거른다', async () => {
  updateSettings({ helpSearch: true });
  const user = userEvent.setup();
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/help'] })} />);
  await user.type(await screen.findByRole('searchbox', { name: '도움말 검색' }), '실수로');
  expect(screen.getByText('실수로 지웠어요')).toBeInTheDocument();
  expect(screen.queryByText('인터넷이 없어도 되나요?')).toBeNull();
  await user.clear(screen.getByRole('searchbox', { name: '도움말 검색' }));
  await user.type(screen.getByRole('searchbox', { name: '도움말 검색' }), '없는낱말쿄');
  expect(screen.getByText(/찾는 내용이 없어요/)).toBeInTheDocument();
});

it('첫 여행 시작 안내: 한 것은 체크, 닫으면 이 여행은 숨김', async () => {
  const trip = await tokyo();
  updateSettings({ firstTripGuide: true });
  const user = userEvent.setup();
  const view = (
    <FirstTripGuide
      trip={trip}
      bookings={[{ kind: 'flight' } as never]}
      items={[]}
      canEdit
      onBookings={() => {}}
      onAddPlan={() => {}}
    />
  );
  const { rerender } = render(view);
  expect(screen.getByRole('button', { name: /항공 예약 넣기/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /숙소 예약 넣기/ })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: '닫기' }));
  rerender(view);
  expect(screen.queryByRole('region', { name: '여행 준비 3단계' })).toBeNull();
});

it('영업시간 OSM으로도: 누르면 그 요일 시간, 영업시간 밖이면 경고', async () => {
  const spy = vi.spyOn(placesApi, 'osmHours').mockResolvedValue({
    ok: true,
    data: { found: true, name: '센소지', hours: 'Mo-Su 06:00-17:00' },
  });
  const user = userEvent.setup();
  render(<OsmHours coords={at} name="센소지" date="2026-11-07" time="18:30" />);
  await user.click(screen.getByRole('button', { name: '영업시간 보기' }));
  expect(await screen.findByText('토요일 06:00–17:00')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('18:30');
  expect(spy).toHaveBeenCalledWith(at, '센소지');
  spy.mockRestore();
});
