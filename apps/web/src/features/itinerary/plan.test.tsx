import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { itemRepo } from '../../data/repositories/itemRepo';
import { savedPlaceRepo } from '../../data/repositories/savedPlaceRepo';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { ReadOnlyTripError, setMemberCounts, setTripRoles } from '../../data/tripRoles';
import { acceptDelete } from '../../test/confirm';
import { updateSettings } from '../../data/settingsStore';
import { useLegEtas } from '../../data/api/legEta';
import { resetPlaceCoordsFill } from '../../data/placeCoordsFill';
import { markChanged } from '../../data/changedItems';
import { timeOf, typeTime } from '../../test/time';

let tripId = '';

beforeEach(async () => {
  await resetLocalDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z')); // 여행 2일 전
  const trip = await tripRepo.create({
    title: '도쿄 가을여행',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: { emoji: '🗼' },
  });
  tripId = trip.id;
});

afterEach(() => {
  vi.useRealTimers();
  setTripRoles({});
});

async function renderPlan(search = '') {
  const router = createMemoryRouter(routes, { initialEntries: [`/trips/${tripId}/plan${search}`] });
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  await screen.findByRole('toolbar', { name: '날짜 선택' });
  return router;
}

const day = (name: string) => screen.getByRole('region', { name });

describe('일정 화면', () => {
  it('전체 보기: 가고 싶은 곳이 비어도 맨 아래에 [일정 추가]가 있다', async () => {
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await renderPlan('?day=all');
    const wish = await screen.findByRole('region', { name: '가고 싶은 곳' });
    expect(within(wish).getByRole('button', { name: '일정 추가' })).toBeInTheDocument();
    expect(within(wish).queryByText(/날짜를 안 정한/)).not.toBeInTheDocument();
  });

  it('"새로 바뀜"을 누르면 표시만 사라지고 일정은 열리지 않는다 (2026-12-16)', async () => {
    const user = userEvent.setup();
    localStorage.removeItem('tp-changed-items');
    updateSettings({ groupChanges: true });
    const it1 = await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'place',
      title: '센소지',
    });
    markChanged([it1.id]);
    await renderPlan('?day=all');
    await user.click(await screen.findByText('새로 바뀜'));
    await waitFor(() => expect(screen.queryByText('새로 바뀜')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    updateSettings({ groupChanges: false });
  });

  it('가고 싶은 곳은 장소만 모아 두는 곳 — 장소 사이 이동 수단 줄이 없다 (2026-12-16)', async () => {
    for (const title of ['광어다', '명진전복'])
      await itemRepo.create({ tripId, date: null, kind: 'food', title });
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '아사쿠사' });
    await renderPlan('?day=all');
    const wish = await screen.findByRole('region', { name: '가고 싶은 곳' });
    await within(wish).findByText('명진전복');
    expect(within(wish).queryByRole('button', { name: /이동 수단/ })).not.toBeInTheDocument();
    // 날짜가 있는 일정 사이에는 그대로
    expect(
      within(day('1일차 · 10.24 (토)')).getAllByRole('button', { name: /이동 수단/ }).length,
    ).toBeGreaterThan(0);
  });

  it('항공편 출발 전날: 일정 위 [확인]과 빨간 깜빡임, 누르면 사라진다', async () => {
    const user = userEvent.setup();
    localStorage.removeItem('tp-flight-ok');
    vi.setSystemTime(new Date('2026-10-23T03:00:00Z')); // 도쿄 10.23 = 출발 전날
    await bookingRepo.create({
      tripId,
      kind: 'flight',
      title: 'KE703',
      start: { date: '2026-10-24', time: '09:10', place: 'ICN' },
      end: { date: '2026-10-24', time: '11:30', place: 'NRT' },
    });
    await renderPlan('?day=1');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('일정을 다시 확인해 주세요');
    const row = screen.getByRole('button', { name: /KE703/ });
    expect(row.className).toContain('flight-alert');
    await user.click(within(alert).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /KE703/ }).className).not.toContain('flight-alert');
  });

  it('지난 일정 오른쪽 [미방문][방문]: 고른 것만 칠해지고 버튼은 남는다, 미방문은 빗금·저장 탭으로, 상세에서 고친다', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date('2026-10-25T03:00:00Z')); // 도쿄 10.25 12:00 = 2일차
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'note', title: '메모' });
    await itemRepo.create({
      tripId,
      date: '2026-10-25',
      kind: 'food',
      title: '라멘',
      startTime: '09:00',
      endTime: '10:00',
    });
    await itemRepo.create({
      tripId,
      date: '2026-10-25',
      kind: 'cafe',
      title: '카페',
      startTime: '13:00',
    });
    await renderPlan('?day=all');

    const day1 = day('1일차 · 10.24 (토)');
    // 메모에는 버튼이 없다
    expect(within(day1).getAllByRole('button', { name: '방문' })).toHaveLength(1);
    await user.click(within(day1).getByRole('button', { name: '방문' }));
    expect(
      await within(day1).findByRole('button', { name: /센소지, 방문 기록/ }),
    ).toBeInTheDocument();
    // 버튼은 남고 고른 것만 눌린 상태 (사용자 요청 2026-11-06)
    expect(within(day1).getByRole('button', { name: '방문' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(day1).getByRole('button', { name: '미방문' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const [senso] = await itemRepo.listByTrip(tripId);
    expect(senso).toMatchObject({ visit: 'visited', done: true });

    const day2 = day('2일차 · 10.25 (일)');
    // 여행 중 오늘은 지난 일정이 접혀 있다 (사용자 요청 2026-11-10) — 펼치면 끝난 라멘에만 버튼, 아직인 카페에는 없음
    expect(within(day2).queryByText('라멘')).toBeNull();
    await user.click(within(day2).getByRole('button', { name: '지난 일정 1개' }));
    expect(within(day2).getAllByRole('button', { name: '미방문' })).toHaveLength(1);
    await user.click(within(day2).getByRole('button', { name: '미방문' }));
    const ramen = await within(day2).findByRole('button', { name: /라멘, 미방문 기록/ });
    expect(ramen.className).toContain('visit-mark');
    expect(within(day2).getByRole('button', { name: '미방문' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // 미방문은 저장 탭으로 (나라 정보와 함께)
    await waitFor(async () =>
      expect(await savedPlaceRepo.listActive()).toMatchObject([
        { name: '라멘', countryCode: 'JP' },
      ]),
    );

    // 상세에서 기록 없음으로 고치면 버튼이 다시
    await user.click(ramen);
    const sheet = await screen.findByRole('dialog', { name: '라멘' });
    await user.click(within(sheet).getByRole('radio', { name: '기록 없음' }));
    await user.keyboard('{Escape}');
    expect(
      await within(day('2일차 · 10.25 (일)')).findByRole('button', { name: '미방문' }),
    ).toBeInTheDocument();
  });

  it('예전에 방문한 장소는 이름 옆 "방문기록 N회", 누르면 날짜', async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date('2026-10-25T03:00:00Z'));
    const old = await tripRepo.create({
      title: '지난 도쿄',
      destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
      startDate: '2025-05-01',
      endDate: '2025-05-03',
      timezone: 'Asia/Tokyo',
      cover: {},
    });
    const v = await itemRepo.create({
      tripId: old.id,
      date: '2025-05-02',
      kind: 'place',
      title: '센소지',
    });
    await itemRepo.setVisit(v.id, 'visited');
    await itemRepo.create({ tripId, date: '2026-10-26', kind: 'place', title: '센소지' });
    await renderPlan('?day=all');
    const chip = await within(day('3일차 · 10.26 (월)')).findByRole('button', {
      name: '방문기록 1회',
    });
    await user.click(chip);
    expect(await screen.findByRole('list', { name: '예전에 방문한 날' })).toHaveTextContent(
      '25.05.02 · 지난 도쿄',
    );
    // 날짜만 펼치고 상세는 열지 않는다
    expect(screen.queryByRole('dialog', { name: '센소지' })).not.toBeInTheDocument();
  });

  it('여행 중에는 오늘 일차 칩이 기본으로 골라져 그날만 보인다', async () => {
    vi.setSystemTime(new Date('2026-10-25T03:00:00Z')); // 도쿄 10.25 = 2일차
    await renderPlan();
    expect(screen.getByRole('button', { name: /2일차 10\.25/, pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '2일차 · 10.25 (일)' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '1일차 · 10.24 (토)' })).not.toBeInTheDocument();
  });

  it('일차별로 나뉘고, 직접 입력으로 일정을 추가한다', async () => {
    const user = userEvent.setup();
    await renderPlan();
    const day1 = day('1일차 · 10.24 (토)');
    expect(within(day1).getByText(/일정 없음/)).toBeInTheDocument();

    await user.click(within(day1).getByRole('button', { name: /일정 추가/ }));
    const sheet = screen.getByRole('dialog', { name: '일정 추가' });
    await user.click(within(sheet).getByRole('button', { name: '맛집' }));
    await user.type(within(sheet).getByLabelText('이름'), '이치란 라멘');
    // 맛집을 고르면 시작이 12:00으로 채워진다 (2026-11-04)
    expect(timeOf(within(sheet).getByLabelText('시작'))).toBe('12:00');
    await user.clear(within(sheet).getByLabelText('시작'));
    await typeTime(user, within(sheet).getByLabelText('시작'), '11:30');
    await user.type(within(sheet).getByLabelText('주소'), '신주쿠 3-34-11');
    await user.click(within(sheet).getByRole('button', { name: '일정에 추가' }));

    expect(await screen.findByText('일정을 추가했어요')).toBeInTheDocument();
    // 저장 → 목록 갱신은 비동기라 줄이 그려질 때까지 기다린다 (CI에서 가끔 늦음)
    const rowOf = () =>
      within(screen.getByRole('region', { name: '1일차 · 10.24 (토)' })).getByRole('button', {
        name: '1번째 일정, 이치란 라멘',
      });
    await waitFor(() => expect(rowOf()).toBeInTheDocument());
    const row = rowOf();
    expect(row).toHaveTextContent('11:30');
    expect(row).toHaveTextContent('신주쿠 3-34-11');
    const [saved] = await itemRepo.listByTrip(tripId);
    expect(saved).toMatchObject({
      kind: 'food',
      startTime: '11:30',
      place: { address: '신주쿠 3-34-11' },
    });
  });

  it('이름이 비어 있으면 저장하지 않는다', async () => {
    const user = userEvent.setup();
    await renderPlan();
    await user.click(within(day('1일차 · 10.24 (토)')).getByRole('button', { name: /일정 추가/ }));
    await user.click(screen.getByRole('button', { name: '일정에 추가' }));
    expect(await screen.findByText('이름을 입력해 주세요')).toBeInTheDocument();
    expect(await itemRepo.listByTrip(tripId)).toHaveLength(0);
    // 빠진 이름 칸으로 옮겨 바로 입력하게 (2026-12-03)
    expect(screen.getByLabelText('이름')).toHaveFocus();
  });

  it('Day 칩으로 하루만 볼 수 있다', async () => {
    const user = userEvent.setup();
    const router = await renderPlan();
    await user.click(screen.getByRole('button', { name: /2일차 10\.25/ }));
    expect(router.state.location.search).toBe('?day=2');
    expect(screen.getByRole('region', { name: '2일차 · 10.25 (일)' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '1일차 · 10.24 (토)' })).not.toBeInTheDocument();
  });

  it('상세에서 삭제하고 실행 취소한다', async () => {
    const user = userEvent.setup();
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '1번째 일정, 센소지' }));
    const sheet = screen.getByRole('dialog', { name: '센소지' });
    await user.click(within(sheet).getByRole('button', { name: '삭제' }));
    await acceptDelete(user);

    expect(await screen.findByText('일정을 삭제했어요')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '1번째 일정, 센소지' })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: '실행 취소' }));
    expect(await screen.findByRole('button', { name: '1번째 일정, 센소지' })).toBeInTheDocument();
  });

  it('다른 날로 옮긴다', async () => {
    const user = userEvent.setup();
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await itemRepo.create({ tripId, date: '2026-10-26', kind: 'food', title: '스시' });
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '1번째 일정, 센소지' }));
    await user.click(screen.getByRole('button', { name: '다른 날로 이동' }));
    await user.click(screen.getByRole('button', { name: /3일차 · 10\.26 \(월\)/ }));

    expect(await screen.findByText('일정을 옮겼어요')).toBeInTheDocument();
    // 1일차가 비면 날짜 칸이 새로 그려질 수 있다 → 기다리는 동안 매번 화면에서 다시 찾는다 (예전 칸을 잡고 있으면 영영 안 바뀜)
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: '3일차 · 10.26 (월)' })).getByRole('button', {
          name: '2번째 일정, 센소지',
        }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('같은 날 안에서 위로·아래로 순서를 바꾼다', async () => {
    const user = userEvent.setup();
    for (const title of ['센소지', '스시', '긴자']) {
      await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title });
    }
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '3번째 일정, 긴자' }));
    const sheet = screen.getByRole('dialog', { name: '긴자' });
    expect(within(sheet).getByRole('button', { name: '아래로' })).toBeDisabled();

    await user.click(within(sheet).getByRole('button', { name: '위로' }));
    await waitFor(() => expect(within(sheet).getByText('2번째 / 3개')).toBeInTheDocument());
    await user.click(within(sheet).getByRole('button', { name: '위로' }));
    await waitFor(() => expect(within(sheet).getByText('1번째 / 3개')).toBeInTheDocument());
    expect(within(sheet).getByRole('button', { name: '위로' })).toBeDisabled();

    const titles = (await itemRepo.listByDay(tripId, '2026-10-24')).map((i) => i.title);
    expect(titles).toEqual(['긴자', '센소지', '스시']);

    await user.click(within(sheet).getByRole('button', { name: '아래로' }));
    await waitFor(async () =>
      expect((await itemRepo.listByDay(tripId, '2026-10-24')).map((i) => i.title)).toEqual([
        '센소지',
        '긴자',
        '스시',
      ]),
    );
  });

  it('편집에서 시간을 지우면 저장소에서도 지워진다', async () => {
    const user = userEvent.setup();
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'place',
      title: '센소지',
      startTime: '09:00',
    });
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '1번째 일정, 센소지' }));
    await user.click(screen.getByRole('button', { name: '편집' }));
    const sheet = screen.getByRole('dialog', { name: '일정 편집' });
    await user.clear(within(sheet).getByLabelText('시작'));
    await user.click(within(sheet).getByRole('button', { name: '저장' }));

    expect(await screen.findByText('저장했어요')).toBeInTheDocument();
    const [item] = await itemRepo.listByTrip(tripId);
    expect(item).not.toHaveProperty('startTime');
  });

  it('길찾기: 해외 여행은 좌표가 없어도 묻지 않고 Google 지도로 바로 연다', async () => {
    const user = userEvent.setup();
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '1번째 일정, 센소지' }));
    await user.click(screen.getByRole('button', { name: '길찾기' }));

    expect(screen.queryByRole('dialog', { name: '센소지까지' })).toBeNull();
    expect(open.mock.calls[0]?.[0]).toMatch(/google\.com\/maps\/dir.*travelmode=transit/);
    open.mockRestore();
  });

  it('일차 메뉴: 시간순 정렬 (시간 없는 일정은 제자리)', async () => {
    const user = userEvent.setup();
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'place',
      title: '오후',
      startTime: '15:00',
    });
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'note', title: '메모' });
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'food',
      title: '아침',
      startTime: '08:00',
    });
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: '1일차 · 10.24 (토) 메뉴' }));
    await user.click(screen.getByRole('button', { name: /시간순 정렬/ }));
    expect(await screen.findByText('시간순으로 정렬했어요')).toBeInTheDocument();
    expect((await itemRepo.listByDay(tripId, '2026-10-24')).map((i) => i.title)).toEqual([
      '아침',
      '메모',
      '오후',
    ]);
  });

  it('편집 모드: 손잡이가 보이고 뒤로가기로 끝난다', async () => {
    const user = userEvent.setup();
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    const router = await renderPlan();
    await user.click(await screen.findByRole('button', { name: '편집' }));
    expect(await screen.findByRole('button', { name: '센소지 옮기기' })).toBeInTheDocument();
    expect(screen.getAllByText('여기로 끌어 놓을 수 있어요').length).toBeGreaterThan(0);
    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.queryByRole('button', { name: '센소지 옮기기' })).not.toBeInTheDocument();
  });
});

describe('보기 전용으로 공유받은 여행', () => {
  it('추가·편집 버튼이 없고 안내가 보이며, 상세에서도 편집·삭제가 없다', async () => {
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    setTripRoles({ [tripId]: 'viewer' });
    const user = userEvent.setup();
    await renderPlan();
    expect(screen.getByText(/보기만 가능한 여행이에요/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /일정 추가/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '편집' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /센소지/ }));
    const sheet = await screen.findByRole('dialog', { name: '센소지' });
    expect(within(sheet).queryByRole('button', { name: '편집' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('놓친 버튼이 있어도 저장소가 막는다 (동기화로 받는 것은 그대로)', async () => {
    setTripRoles({ [tripId]: 'viewer' });
    await expect(
      itemRepo.create({ tripId, date: null, kind: 'place', title: '몰래 추가' }),
    ).rejects.toBeInstanceOf(ReadOnlyTripError);
    await expect(tripRepo.update(tripId, { title: '바꿈' })).rejects.toBeInstanceOf(
      ReadOnlyTripError,
    );
    setTripRoles({ [tripId]: 'editor' });
    await expect(
      itemRepo.create({ tripId, date: null, kind: 'place', title: '수정 권한' }),
    ).resolves.toMatchObject({ title: '수정 권한' });
  });
});

describe('함께 쓰는 여행', () => {
  it('제목 옆에 멤버 수, 혼자면 없음', async () => {
    await renderPlan();
    expect(screen.queryByRole('button', { name: /함께 쓰는 사람/ })).not.toBeInTheDocument();
    act(() => setMemberCounts({ [tripId]: 3 }));
    expect(
      await screen.findByRole('button', { name: '함께 쓰는 사람 3명 — 멤버 보기' }),
    ).toHaveTextContent('3');
    act(() => setMemberCounts({}));
  });
});

describe('빈 날 접기 (docs/16 C1)', () => {
  it('빈 날은 한 줄, 3일 이상 이어지면 한 묶음 → 누르면 펼침', async () => {
    await tripRepo.update(tripId, { endDate: '2026-10-28' }); // 5일
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    const user = userEvent.setup();
    await renderPlan('?day=all');
    expect(within(day('1일차 · 10.24 (토)')).getByText('센소지')).toBeInTheDocument();
    const run = screen.getByRole('button', { name: /2~5일차 .* 일정 없음/ });
    expect(screen.queryByRole('region', { name: '3일차 · 10.26 (월)' })).not.toBeInTheDocument();
    await user.click(run);
    const d3 = await screen.findByRole('region', { name: '3일차 · 10.26 (월)' });
    expect(within(d3).getByText(/일정 없음/)).toBeInTheDocument();
    expect(within(d3).getByRole('button', { name: /일정 추가/ })).toBeInTheDocument();
  });
});

describe('일정 상세 — 종류별 맞춤·예약 연결 (docs/16 D1·D2)', () => {
  it('항공 이동 일정: 주소·지도 대신 연결된 예약(구간·시간·터미널·예약번호)', async () => {
    const { bookingRepo } = await import('../../data/repositories/bookingRepo');
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'transport',
      title: '인천 → 나리타 KE703',
      startTime: '09:10',
    });
    await bookingRepo.create({
      tripId,
      kind: 'flight',
      title: 'KE703 ICN→NRT',
      confirmationNo: 'AB12CD',
      start: { date: '2026-10-24', time: '09:10', place: 'ICN' },
      end: { date: '2026-10-24', time: '11:30', place: 'NRT' },
      details: { terminal: 'T2', arrivalTerminal: 'T1' },
    });
    const user = userEvent.setup();
    await renderPlan();
    await user.click(await screen.findByRole('button', { name: /인천 → 나리타 KE703/ }));
    const sheet = await screen.findByRole('dialog', { name: '인천 → 나리타 KE703' });
    const linked = within(sheet).getByRole('region', { name: '연결된 예약' });
    // 예약 탭과 같은 탑승권: 공항·시각·터미널
    expect(linked).toHaveTextContent(/ICNs*09:10s*T2.*NRTs*11:30s*T1/);
    expect(
      within(linked).getByRole('button', { name: '예약번호 AB12CD 복사' }),
    ).toBeInTheDocument();
    expect(within(sheet).queryByText(/주소가 없어요/)).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: '주소 복사' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: '길찾기' })).not.toBeInTheDocument();
  });
});

it('주소 없는 일정: [주소 넣기] → 편집 시트의 주소 칸에 커서 (docs/31 D2)', async () => {
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '공원 산책' });
  const user = userEvent.setup();
  await renderPlan();
  await user.click(await screen.findByRole('button', { name: /공원 산책/ }));
  const sheet = await screen.findByRole('dialog', { name: '공원 산책' });
  await user.click(within(sheet).getByRole('button', { name: '주소 넣기' }));
  const address = await screen.findByLabelText('주소');
  await waitFor(() => expect(address).toHaveFocus());
});

it('[숙소 일정 추가]: 숙소를 옮기는 날은 출발·도착 숙소를 골라 맨 앞·맨 끝 일정으로 (2026-11-25)', async () => {
  const { bookingRepo } = await import('../../data/repositories/bookingRepo');
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  const stay = (title: string, from: string, to: string) =>
    bookingRepo.create({
      tripId,
      kind: 'lodging',
      title,
      start: { date: from, coords: { lat: 35.69, lng: 139.7 } },
      end: { date: to },
    });
  await stay('신주쿠 호텔', '2026-10-24', '2026-10-25');
  await stay('아사쿠사 료칸', '2026-10-25', '2026-10-26');
  await itemRepo.create({
    tripId,
    date: '2026-10-25',
    kind: 'place',
    title: '센소지',
    startTime: '10:00',
    endTime: '11:00',
  });
  const user = userEvent.setup();
  await renderPlan();
  await user.click(await screen.findByRole('button', { name: /2일차.*메뉴/ }));
  await user.click(await screen.findByRole('button', { name: /숙소 일정 추가/ }));
  const sheet = await screen.findByRole('dialog', { name: '숙소 일정 추가' });
  // 옮기는 날: 출발은 아침 숙소(신주쿠), 도착은 오늘 밤 숙소(아사쿠사)가 기본
  expect(within(sheet).getAllByRole('button', { name: '신주쿠 호텔' })[0]).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(within(sheet).getAllByRole('button', { name: '아사쿠사 료칸' })[1]).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await user.click(within(sheet).getByRole('button', { name: '넣기' }));
  await waitFor(async () => {
    const day = await itemRepo.listByDay(tripId, '2026-10-25');
    // 맨 앞 = 출발, 맨 끝 = 도착 (가운데에는 기존 일정·숙소 체크인 일정)
    expect([day[0]?.title, day[0]?.startTime]).toEqual(['신주쿠 호텔 출발', '09:00']);
    expect([day.at(-1)?.title, day.at(-1)?.startTime]).toEqual(['아사쿠사 료칸 도착', '12:00']);
    expect(day.at(-1)?.place?.coords).toEqual({ lat: 35.69, lng: 139.7 });
  });
});

it('공항 도착 일정 점선 = 탑승권 그 공항 코드 색, 다른 공항은 다른 색 (2026-11-25)', async () => {
  const { bookingRepo } = await import('../../data/repositories/bookingRepo');
  const flight = (date: string, from: string, to: string, no: string) =>
    bookingRepo.create({
      tripId,
      kind: 'flight',
      title: no,
      start: { date, time: '09:00', place: from },
      end: { date, time: '11:00', place: to },
      details: { flightNo: no },
    });
  await flight('2026-10-24', 'ICN', 'NRT', 'KE703');
  await flight('2026-10-26', 'HND', 'CJJ', 'KE720');
  await renderPlan();
  const arrival = async (re: RegExp) =>
    (await screen.findByText(re)).closest('[data-item-row]') as HTMLElement;
  const nrt = await arrival(/나리타.*도착|NRT.*도착/);
  const cjj = await arrival(/청주.*도착|CJJ.*도착/);
  await waitFor(() => expect(nrt.getAttribute('data-airport-color')).toBeTruthy());
  expect(cjj.getAttribute('data-airport-color')).toBeTruthy();
  expect(nrt.getAttribute('data-airport-color')).not.toBe(cjj.getAttribute('data-airport-color'));
  // 탑승권의 CJJ 코드와 같은 색 (바쁠 때 탑승권이 늦게 그려질 수 있어 기다린다)
  await waitFor(() => {
    const cjjCode = screen
      .getAllByText('CJJ')
      .map((el) => el.closest('[data-airport-color]')?.getAttribute('data-airport-color'))
      .find(Boolean);
    expect(cjj.getAttribute('data-airport-color')).toBe(cjjCode);
  });
});

it('장소 이름·주소를 꾹 누르면 복사, 이때는 상세가 열리지 않는다 · 짧게 누르면 상세 (2026-11-25)', async () => {
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  await itemRepo.create({
    tripId,
    date: '2026-10-24',
    kind: 'place',
    title: '센소지',
    place: { name: '센소지', address: '아사쿠사 2-3-1' },
  });
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await renderPlan();
  const hold = async (el: Element) => {
    fireEvent.pointerDown(el, { clientX: 10, clientY: 10 });
    await new Promise((r) => setTimeout(r, 650));
    fireEvent.pointerUp(el);
    fireEvent.click(el);
  };
  await hold(await screen.findByText('센소지'));
  expect(writeText).toHaveBeenLastCalledWith('센소지');
  await hold(screen.getByText(/아사쿠사 2-3-1/));
  expect(writeText).toHaveBeenLastCalledWith('아사쿠사 2-3-1');
  expect(screen.queryByRole('dialog', { name: '센소지' })).not.toBeInTheDocument();
  // 이름·주소에서 꾹 누르면 편집 모드로 바뀌지 않는다 (줄의 다른 곳은 지금처럼 편집 모드)
  expect(screen.queryByText(/손잡이/)).not.toBeInTheDocument();
  // 짧게 누르면 지금처럼 상세
  fireEvent.click(screen.getByText('센소지'));
  expect(await screen.findByRole('dialog', { name: '센소지' })).toBeInTheDocument();
});

it('실험실 "모이는 곳·시각" (docs/27 E2): 편집에서 표시를 켜면 저장된다', async () => {
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  updateSettings({ meetup: true });
  const it0 = await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '역 앞' });
  const user = userEvent.setup();
  await renderPlan();
  await user.click(await screen.findByRole('button', { name: /역 앞/ }));
  const detail = await screen.findByRole('dialog', { name: '역 앞' });
  await user.click(within(detail).getByRole('button', { name: '편집' }));
  await user.click(await screen.findByRole('switch', { name: '모이는 곳으로 표시' }));
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(async () => expect((await itemRepo.get(it0.id))?.meetup).toBe(true));
  updateSettings({ meetup: false });
});

describe('손동작 (docs/16 C4·C5, 2026-10-26 정식)', () => {
  it('C5: 하루 보기에서 왼쪽으로 밀면 다음 날, 오른쪽이면 이전 날 (첫날에서 더 뒤로는 안 감)', async () => {
    const router = await renderPlan('?day=1');
    const list = (await screen.findByRole('region', { name: '1일차 · 10.24 (토)' })).parentElement!;
    const swipe = (dx: number) => {
      fireEvent.touchStart(list, { touches: [{ clientX: 200, clientY: 300 }] });
      fireEvent.touchEnd(list, { changedTouches: [{ clientX: 200 + dx, clientY: 305 }] });
    };
    swipe(80);
    expect(router.state.location.search).toBe('?day=1');
    swipe(-80);
    await waitFor(() => expect(router.state.location.search).toBe('?day=2'));
  });

  it('C4: 일정 줄을 꾹 누르면 편집 모드 (상세는 열리지 않음)', async () => {
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'food', title: '이치란 라멘' });
    await renderPlan('?day=1');
    const row = await screen.findByRole('button', { name: /이치란 라멘/ });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    fireEvent.pointerDown(row, { clientX: 10, clientY: 10 });
    act(() => vi.advanceTimersByTime(600));
    vi.useFakeTimers({ toFake: ['Date'] });
    fireEvent.pointerUp(row);
    fireEvent.click(row);
    expect(await screen.findByRole('button', { name: '완료' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

it('일정 상세 오른쪽 위에서 방문 시간을 바로 적는다 (열 때 키보드는 안 뜸)', async () => {
  const user = userEvent.setup();
  const item = await itemRepo.create({
    tripId,
    date: '2026-10-24',
    kind: 'food',
    title: '이치란 라멘',
  });
  await renderPlan('?day=1');
  await user.click(await screen.findByRole('button', { name: /이치란 라멘/ }));
  const sheet = await screen.findByRole('dialog', { name: '이치란 라멘' });
  const input = within(sheet).getByRole('textbox', { name: '방문 시간' });
  expect(input).not.toHaveFocus();
  await typeTime(user, input, '1130');
  // 전체 테스트를 함께 돌리면 저장이 늦게 끝날 수 있어 기다리는 시간을 넉넉히
  const slow = { timeout: 5000 };
  await waitFor(async () => expect((await itemRepo.get(item.id))?.startTime).toBe('11:30'), slow);
  await user.clear(input);
  await waitFor(async () => expect((await itemRepo.get(item.id))?.startTime).toBeUndefined(), slow);
});

it('일정이 하나도 없는 여행: 장소 찾기·AI 추천 버튼 (docs/20 U5)', async () => {
  const user = userEvent.setup();
  const router = await renderPlan();
  expect(screen.getByText('어디부터 가 볼까요?')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '장소 찾기' }));
  // 장소 화면은 지연 로딩 — 다 불러온 뒤 주소가 바뀐다
  await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${tripId}/places`));
});

it('일정에 메모가 있으면 첫 줄을 일정 줄에 보여 준다 (2026-10-27)', async () => {
  await itemRepo.create({
    tripId,
    date: '2026-10-24',
    kind: 'food',
    title: '이치란',
    memo: '줄 서기 전에 식권 사기\n현금만',
  });
  await renderPlan('?day=1');
  const row = await screen.findByRole('button', { name: '1번째 일정, 이치란' });
  expect(row).toHaveTextContent('줄 서기 전에 식권 사기');
  expect(row).not.toHaveTextContent('현금만');
});

it('기존 장소에 연결한 티켓은 사라지지 않고 그 장소 카드 바로 밑에 보인다 (2026-12-01 사용자 요청)', async () => {
  const { attachBooking } = await import('../../data/bookingAttach');
  const stop = await itemRepo.create({
    tripId,
    date: '2026-10-24',
    kind: 'place',
    title: '센소지',
    startTime: '10:00',
  });
  await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '스카이트리' });
  const ticket = await bookingRepo.create({
    tripId,
    kind: 'ticket',
    title: '센소지 가이드 투어',
    start: { date: '2026-10-24', time: '10:30' },
    confirmationNo: 'TK123',
  });
  await attachBooking(ticket.id, stop.id);
  await renderPlan('?day=1');
  const row = await screen.findByRole('button', { name: '센소지 가이드 투어 예약 보기' });
  // 장소 카드와 같은 줄(li) 안, 카드 밑
  const li = row.closest('li')!;
  expect(within(li).getByRole('button', { name: /1번째 일정, 센소지/ })).toBeInTheDocument();
  expect(row).toHaveTextContent('티켓 예약 · 10:30');
  expect(row).toHaveTextContent('TK123');
  // 위쪽 "이날 예약" 줄에는 따로 없다
  expect(screen.queryByRole('list', { name: '이날 예약' })).toBeNull();
});

describe('3단계 실험실 (docs/35)', () => {
  afterEach(async () => {
    updateSettings({ bookingDrift: false, dayDistance: false });
  });

  it('예약 시각 맞추기 (B5): 연결한 예약 시각이 다르면 알리고 [맞추기]로 일정 시각을 바꾼다', async () => {
    updateSettings({ bookingDrift: true });
    const item = await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'activity',
      title: '인력거 투어',
      startTime: '10:00',
    });
    const b = await bookingRepo.create({
      tripId,
      kind: 'tour',
      title: '인력거 투어',
      start: { date: '2026-10-24', time: '14:00' },
      attachedItemId: item.id,
    });
    await itemRepo.update(item.id, { bookingId: b.id });
    await renderPlan('?day=all');
    expect(await screen.findByText('예약은 14:00이에요')).toBeInTheDocument();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: '맞추기' }));
    await waitFor(async () => expect((await itemRepo.get(item.id))?.startTime).toBe('14:00'));
    await waitFor(() => expect(screen.queryByText('예약은 14:00이에요')).not.toBeInTheDocument());
  });

  it('예약 시각 맞추기: [맞추기]·[그대로 두기]는 소유자만, 함께 고치는 사람은 안내만 (2026-12-18)', async () => {
    updateSettings({ bookingDrift: true });
    setTripRoles({ [tripId]: 'editor' });
    const item = await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'activity',
      title: '인력거 투어',
      startTime: '10:00',
    });
    const b = await bookingRepo.create({
      tripId,
      kind: 'tour',
      title: '인력거 투어',
      start: { date: '2026-10-24', time: '14:00' },
      attachedItemId: item.id,
    });
    await itemRepo.update(item.id, { bookingId: b.id });
    await renderPlan('?day=all');
    expect(await screen.findByText('예약은 14:00이에요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '맞추기' })).toBeNull();
    expect(screen.queryByRole('button', { name: '그대로 두기' })).toBeNull();
    act(() => setTripRoles({ [tripId]: 'owner' }));
    expect(await screen.findByRole('button', { name: '맞추기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '그대로 두기' })).toBeInTheDocument();
  });

  it('하루 이동 거리 (B6): 날짜 아래 걷는 거리 한 줄', async () => {
    updateSettings({ dayDistance: true });
    for (const [title, lat] of [
      ['A', 35.68],
      ['B', 35.7],
    ] as const)
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'place',
        title,
        place: { name: title, coords: { lat, lng: 139.7 } },
      });
    await renderPlan('?day=all');
    expect(
      await within(day('1일차 · 10.24 (토)')).findByText(/^2\.\dkm \(\d+분\)$/),
    ).toBeInTheDocument();
  });

  it('일정 사이 [?]를 눌러 이동 수단을 고르면 그 아이콘만, 잰 시간, 하루 이동 거리는 수단별 (2026-12-06)', async () => {
    const user = userEvent.setup();
    useLegEtas.setState({ results: {}, busy: {} });
    localStorage.removeItem('tp-leg-eta');
    const legCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/routes/leg') {
        legCalls.push(String(init?.body));
        return Response.json({
          min: 32,
          km: 9.4,
          stops: 5,
          stations: 7,
          source: 'google',
          left: 49,
        });
      }
      return Response.json({}, { status: 404 });
    });
    try {
      await updateSettings({ dayDistance: true });
      const place = (title: string, lat: number, lng: number) =>
        itemRepo.create({
          tripId,
          date: '2026-10-24',
          kind: 'place',
          title,
          place: { name: title, coords: { lat, lng } },
        });
      await place('숙소', 35.69, 139.7);
      await place('센소지', 35.7148, 139.7967);
      await renderPlan('?day=all');
      const d1 = day('1일차 · 10.24 (토)');
      const chip = await within(d1).findByRole('button', { name: '1→2번 이동 수단: 안 고름' });
      expect(chip).toHaveTextContent('?');
      expect(within(d1).getByText(/^9\.\d ?km \(\d+시간 \d+분\)$/)).toBeInTheDocument();
      expect(within(d1).getByRole('img', { name: '도보' })).toBeInTheDocument();
      await user.click(chip);
      const sheet = await screen.findByRole('dialog', { name: '이동 수단' });
      for (const n of [
        '비행기',
        '기차',
        '자차',
        '택시',
        '셔틀(무료)',
        '오토바이',
        '지하철',
        '트램',
        '버스',
        '페리',
        '케이블카',
        '자전거',
        '도보',
        '기타',
        '없음',
      ])
        expect(within(sheet).getByRole('button', { name: n })).toBeInTheDocument();
      // 빠른 수단 먼저, 렌터카는 그날 렌터카 예약이 있을 때만 (2026-12-17)
      expect(
        within(sheet)
          .getAllByRole('button')
          .slice(0, 3)
          .map((b) => b.textContent),
      ).toEqual(['비행기', '기차', '자차']);
      expect(within(sheet).queryByRole('button', { name: /렌터카/ })).toBeNull();
      // 버스·지하철은 함께 고르고 [확인] (2026-12-07)
      await user.click(within(sheet).getByRole('button', { name: '지하철' }));
      await user.click(within(sheet).getByRole('button', { name: '버스' }));
      await user.click(within(sheet).getByRole('button', { name: '확인' }));
      const picked = await within(d1).findByRole('button', {
        name: '1→2번 이동 수단: 지하철+버스',
      });
      expect(picked).not.toHaveTextContent('?');
      expect(picked.querySelectorAll('svg')).toHaveLength(2);
      expect((await itemRepo.listByTrip(tripId))[1]).toMatchObject({
        legModes: ['subway', 'bus'],
        legMode: 'subway',
      });
      // 고른 뒤 한 번만 잰다 — 시간·정류장·역·거리
      expect(await within(d1).findByText('32분 · 정류장 5개 · 역 7개 · 9.4km')).toBeInTheDocument();
      expect(legCalls).toHaveLength(1);
      expect(JSON.parse(legCalls[0]!)).toMatchObject({ modes: ['subway', 'bus'], google: false });
      // [다시 재기]로만 다시
      await user.click(within(d1).getByRole('button', { name: '다시 재기' }));
      await waitFor(() => expect(legCalls).toHaveLength(2));
      // 대중교통 조합 거리는 걷기에서 빠지고 "대중교통"으로
      // 수단은 글자 없이 아이콘만 (2026-12-11)
      await waitFor(() =>
        expect(within(d1).getByRole('img', { name: '대중교통' })).toBeInTheDocument(),
      );
      expect(within(d1).getByText(/^9\.\d ?km \(32분\)$/)).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('주소만 있는 숙소 예약 일정은 주소로 좌표를 한 번 찾아 이동 시간을 잰다 (2026-12-10)', async () => {
    useLegEtas.setState({ results: {}, busy: {} });
    localStorage.removeItem('tp-leg-eta');
    resetPlaceCoordsFill();
    const searched: string[] = [];
    const legCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/places/search') {
        searched.push(JSON.parse(String(init?.body)).q);
        return Response.json({
          places: [
            {
              source: 'kakao',
              id: 'k-home',
              name: '봉영로 1432-36',
              address: '경기 수원시 영통구 봉영로 1432-36',
              coords: { lat: 37.25, lng: 127.07 },
            },
          ],
          google: false,
        });
      }
      if (url === '/api/routes/leg') {
        legCalls.push(String(init?.body));
        return Response.json({ min: 18, km: 13.9, source: 'osm' });
      }
      return Response.json({}, { status: 404 });
    });
    try {
      const b = await bookingRepo.create({
        tripId,
        kind: 'lodging',
        title: '우리집',
        start: { date: '2026-10-24', time: '10:00' },
        details: { address: '경기 수원시 영통구 봉영로 1432-36' },
      });
      const home = await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'lodging',
        title: '우리집',
        bookingId: b.id,
        place: { name: '우리집', address: '경기 수원시 영통구 봉영로 1432-36' },
      });
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'place',
        title: '아트센터',
        place: { name: '아트센터', coords: { lat: 37.4, lng: 127.13 } },
        legModes: ['car'],
        legMode: 'car',
      });
      await renderPlan('?day=all');
      const d1 = day('1일차 · 10.24 (토)');
      // 차 구간은 교통을 못 잰 값(18분)에 출발 시각별 혼잡 어림 (2026-12-15)
      expect(await within(d1).findByText(/^\d+분 · 혼잡 예상 · 13\.9km$/)).toBeInTheDocument();
      expect(searched).toEqual(['경기 수원시 영통구 봉영로 1432-36']);
      expect(legCalls).toHaveLength(1);
      expect((await itemRepo.get(home.id))?.place).toMatchObject({
        coords: { lat: 37.25, lng: 127.07 },
        coordsSource: 'kakao',
      });
      // 예약에도 — 예약을 고쳐도 좌표가 남게
      expect((await bookingRepo.get(b.id))?.start.coords).toEqual({ lat: 37.25, lng: 127.07 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('기차 예약 도착역 좌표가 비었으면 역 이름으로 한 번 찾아 도착역 → 다음 장소를 잰다 (2026-12-10)', async () => {
    useLegEtas.setState({ results: {}, busy: {} });
    localStorage.removeItem('tp-leg-eta');
    resetPlaceCoordsFill();
    const searched: string[] = [];
    const legCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/places/search') {
        searched.push(JSON.parse(String(init?.body)).q);
        return Response.json({
          places: [
            { source: 'kakao', id: 'k-suwon', name: '수원역', coords: { lat: 37.266, lng: 127.0 } },
          ],
          google: false,
        });
      }
      if (url === '/api/routes/leg') {
        legCalls.push(String(init?.body));
        return Response.json({ min: 21, km: 8.2, source: 'osm' });
      }
      return Response.json({}, { status: 404 });
    });
    try {
      const b = await bookingRepo.create({
        tripId,
        kind: 'train',
        title: 'KTX',
        start: {
          date: '2026-10-24',
          time: '20:41',
          place: '동대구역',
          coords: { lat: 35.877, lng: 128.628 },
        },
        end: { date: '2026-10-24', time: '22:09', place: '수원역' },
      });
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'transport',
        title: 'KTX',
        bookingId: b.id,
        place: { name: '동대구역', coords: { lat: 35.877, lng: 128.628 } },
      });
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'lodging',
        title: '우리집',
        place: { name: '우리집', coords: { lat: 37.25, lng: 127.07 } },
        legModes: ['taxi'],
        legMode: 'taxi',
      });
      await renderPlan('?day=all');
      const d1 = day('1일차 · 10.24 (토)');
      expect(await within(d1).findByText(/^\d+분 (· 혼잡 예상 )?· 8\.2km$/)).toBeInTheDocument();
      expect(searched).toEqual(['수원역']);
      expect(JSON.parse(legCalls[0]!)).toMatchObject({ from: { lat: 37.266, lng: 127.0 } });
      expect((await bookingRepo.get(b.id))?.end?.coords).toEqual({ lat: 37.266, lng: 127.0 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('기차 표: 출발역 → 도착역 직선거리는 점선 위에 "212km(직선거리)"처럼 (2026-12-10)', async () => {
    await updateSettings({ legDistance: true });
    try {
      const b = await bookingRepo.create({
        tripId,
        kind: 'train',
        title: 'KTX',
        start: {
          date: '2026-10-24',
          time: '20:41',
          place: '동대구역',
          coords: { lat: 35.877, lng: 128.628 },
        },
        end: {
          date: '2026-10-24',
          time: '22:09',
          place: '수원역',
          coords: { lat: 37.266, lng: 127.0 },
        },
      });
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'transport',
        title: 'KTX',
        bookingId: b.id,
        transport: { mode: 'train', from: '동대구역', to: '수원역' },
        place: { name: '동대구역', coords: { lat: 35.877, lng: 128.628 } },
      });
      await renderPlan('?day=all');
      const ticket = await within(day('1일차 · 10.24 (토)')).findByText(/^\d+km\(직선거리\)$/);
      expect(ticket.closest('[data-item-row]')).not.toBeNull();
    } finally {
      await updateSettings({ legDistance: false });
    }
  });

  it('메모 앞뒤에는 이동 수단 줄이 없고, 장소 → 메모 → 장소면 장소끼리 한 줄 (2026-12-11)', async () => {
    const place = (title: string, lat: number) => ({
      tripId,
      date: '2026-10-24' as const,
      kind: 'place' as const,
      title,
      place: { name: title, coords: { lat, lng: 139.79 } },
    });
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'note', title: '케이크 픽업' });
    await itemRepo.create(place('센소지', 35.71));
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'note', title: '점심 메모' });
    await itemRepo.create(place('우에노', 35.72));
    await renderPlan('?day=all');
    const d1 = day('1일차 · 10.24 (토)');
    await within(d1).findByRole('button', { name: /^2→4번 이동 수단/ });
    expect(within(d1).queryByRole('button', { name: /^1→2번 이동 수단/ })).toBeNull();
    expect(within(d1).queryByRole('button', { name: /^2→3번 이동 수단/ })).toBeNull();
    expect(within(d1).queryByRole('button', { name: /^3→4번 이동 수단/ })).toBeNull();
  });

  it('공항 도착 → 공항 픽업 사이엔 이동 수단 줄이 없고, 픽업 → 숙소는 있다 (2026-12-17)', async () => {
    const at = (title: string, lat: number) => ({
      tripId,
      date: '2026-10-24' as const,
      kind: 'place' as const,
      title,
      place: { name: title, coords: { lat, lng: 139.79 } },
    });
    await itemRepo.create(at('하네다 공항', 35.55));
    const b = await bookingRepo.create({
      tripId,
      kind: 'transfer',
      title: '공항 픽업',
      start: { date: '2026-10-24', time: '18:00', place: '하네다 공항' },
      end: { date: '2026-10-24', place: '호텔' },
      details: { direction: 'pickup' },
    });
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      startTime: '18:00',
      kind: 'transport',
      title: '공항 픽업',
      bookingId: b.id,
    });
    await itemRepo.create({ ...at('호텔', 35.69), startTime: '19:00' });
    await renderPlan('?day=all');
    const d1 = day('1일차 · 10.24 (토)');
    await within(d1).findByRole('button', { name: /^2→3번 이동 수단/ });
    expect(within(d1).queryByRole('button', { name: /^1→2번 이동 수단/ })).toBeNull();
  });

  it('날짜·지도 줄을 접어도 노선도를 누르면 여행 전체 노선도가 열린다 (2026-12-17)', async () => {
    await itemRepo.create({ tripId, date: '2026-10-24', kind: 'place', title: '센소지' });
    const user = userEvent.setup();
    await renderPlan('?day=all');
    await user.click(await screen.findByRole('button', { name: '날짜·지도 줄 접기' }));
    await user.click((await screen.findAllByRole('button', { name: '여행 전체 노선도 보기' }))[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    // 접힘은 이 기기에 남는다 — 다음 시험에 새지 않게
    localStorage.removeItem('tp-plan-tools-folded');
  });

  it('렌터카 예약이 있는 날만 [렌터카 (차종)], 페리는 거리로 어림 시간 (2026-12-17)', async () => {
    await bookingRepo.create({
      tripId,
      kind: 'car',
      title: '렌터카',
      start: { date: '2026-10-24' },
      end: { date: '2026-10-25' },
      details: { carModel: '아쿠아' },
    });
    const at = (title: string, lat: number) => ({
      tripId,
      date: '2026-10-24' as const,
      kind: 'place' as const,
      title,
      place: { name: title, coords: { lat, lng: 139.79 } },
    });
    await itemRepo.create(at('항구', 35.0));
    await itemRepo.create({ ...at('섬', 35.135), legModes: ['ferry'], legMode: 'ferry' });
    const user = userEvent.setup();
    await renderPlan('?day=all');
    const d1 = day('1일차 · 10.24 (토)');
    // 15km ÷ 시속 30km = 약 30분
    expect(await within(d1).findByText('약 30분 · 15.0km')).toBeInTheDocument();
    await user.click(within(d1).getByRole('button', { name: '1→2번 이동 수단: 페리' }));
    const sheet = await screen.findByRole('dialog', { name: '이동 수단' });
    // 예약은 시트가 열린 뒤 읽힌다 — 나타날 때까지 기다린다
    expect(
      await within(sheet).findByRole('button', { name: '렌터카 (아쿠아)' }),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: '자차' })).toBeInTheDocument();
  });

  it('잴 수 있는 수단을 골랐는데 앞 일정에 위치가 없으면 "위치가 없어 못 재요" (2026-12-10)', async () => {
    useLegEtas.setState({ results: {}, busy: {} });
    const legCalls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (url === '/api/routes/leg') legCalls.push(url);
      return Response.json({}, { status: 404 });
    });
    try {
      await itemRepo.create({ tripId, date: '2026-10-24', kind: 'activity', title: '케이크 픽업' });
      await itemRepo.create({
        tripId,
        date: '2026-10-24',
        kind: 'place',
        title: '센소지',
        place: { name: '센소지', coords: { lat: 35.7148, lng: 139.7967 } },
        legModes: ['car'],
        legMode: 'car',
      });
      await renderPlan('?day=all');
      const d1 = day('1일차 · 10.24 (토)');
      await within(d1).findByRole('button', { name: '1→2번 이동 수단: 자차' });
      expect(within(d1).getByText('위치가 없어 못 재요')).toBeInTheDocument();
      expect(within(d1).queryByRole('button', { name: '다시 재기' })).toBeNull();
      expect(legCalls).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('가고 싶은 곳 메뉴 (2026-12-17)', () => {
  it('날짜 메뉴 4개 대신 나눠 넣기·저장 탭 가져오기·지도·저장 탭에 담기', async () => {
    const at = (lat: number) => ({ coords: { lat, lng: 139.7 } });
    await itemRepo.create({
      tripId,
      date: '2026-10-24',
      kind: 'place',
      title: '센소지',
      place: { name: '센소지', ...at(35.71) },
    });
    await itemRepo.create({
      tripId,
      date: '2026-10-25',
      kind: 'place',
      title: '시부야',
      place: { name: '시부야', ...at(35.66) },
    });
    const wish = await itemRepo.create({
      tripId,
      date: null,
      kind: 'place',
      title: '우에노',
      place: { name: '우에노', ...at(35.71) },
    });
    await savedPlaceRepo.create({ name: '긴자', kind: 'place', countryCode: 'JP' });
    await renderPlan('?day=wish');
    await userEvent.click(await screen.findByRole('button', { name: '가고 싶은 곳 메뉴' }));
    const menu = await screen.findByRole('dialog', { name: '가고 싶은 곳 메뉴' });
    expect(within(menu).queryByText('일정 글로 복사')).toBeNull();
    expect(within(menu).queryByText('시간순 정렬')).toBeNull();
    expect(within(menu).getByText('지도에서 모두 보기')).toBeInTheDocument();
    expect(within(menu).getByText('저장 탭에 모두 담기')).toBeInTheDocument();

    // 저장 탭에서 가져오기: 이 나라 저장 장소를 골라 넣는다
    await userEvent.click(within(menu).getByText('저장 탭에서 가져오기'));
    const saved = await screen.findByRole('dialog', { name: '저장 탭에서 가져오기' });
    await userEvent.click(await within(saved).findByRole('checkbox', { name: /긴자/ }));
    await userEvent.click(within(saved).getByRole('button', { name: '1곳 넣기' }));
    await waitFor(async () =>
      expect((await itemRepo.listByDay(tripId, null)).map((i) => i.title)).toContain('긴자'),
    );

    // 가까운 날에 나눠 넣기: 우에노 → 센소지 있는 1일차 (긴자는 위치가 없어 그대로)
    await userEvent.click(await screen.findByRole('button', { name: '가고 싶은 곳 메뉴' }));
    await userEvent.click(await screen.findByText('가까운 날에 나눠 넣기'));
    const spread = await screen.findByRole('dialog', { name: '가까운 날에 나눠 넣기' });
    expect(within(spread).getByText(/1일차 · 센소지에서/)).toBeInTheDocument();
    expect(within(spread).getByText('위치 없는 1곳은 그대로 둬요')).toBeInTheDocument();
    await userEvent.click(within(spread).getByRole('button', { name: '1곳 옮기기' }));
    await waitFor(async () => expect((await itemRepo.get(wish.id))?.date).toBe('2026-10-24'));
  });
});

describe('기간 밖 일정 (2026-12-30)', () => {
  it('가고 싶은 곳 칸에 날짜와 함께 보이고, 날짜는 그대로 남는다', async () => {
    const out = await itemRepo.create({
      tripId,
      date: '2026-10-30',
      kind: 'place',
      title: '하코네',
    });
    await renderPlan('?day=all');
    const wish = await screen.findByRole('region', { name: '가고 싶은 곳' });
    expect(await within(wish).findByText('하코네')).toBeInTheDocument();
    expect(within(wish).getByText(/기간 밖 10/)).toBeInTheDocument();
    expect((await itemRepo.get(out.id))?.date).toBe('2026-10-30');
  });
});
