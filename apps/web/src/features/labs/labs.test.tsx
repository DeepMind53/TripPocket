import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { useAuth } from '../../data/authStore';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { LABS, setLab } from '../../data/labsStore';
import { updateSettings, useSettings } from '../../data/settingsStore';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { trashRepo } from '../../data/repositories/trashRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { Toaster } from '../../shared/ui';

beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
  // 일정 기능은 처음엔 모두 끔(2026-11-02) — 이 파일은 켠 상태의 화면을 본다
  updateSettings({
    dimPastItems: true,
    sunTimes: true,
    legDistance: true,
    nearbyWish: true,
    checkoutNotice: true,
    dayRecap: true,
    nowScroll: true,
    weatherMark: true,
    jetLag: true,
    localHoliday: true,
    lateNight: true,
  });
});

describe('실험실', () => {
  afterEach(() => {
    for (const id of LABS) setLab(id, false, { silent: true });
  });

  it('마이 → 실험실: LABS 수만큼 (여러 작업이 함께 늘려서 개수는 LABS로 센다), 모두 [샘플], 켜면 이 기기에 저장', async () => {
    const user = userEvent.setup();
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/me'] })} />);
    await user.click(await screen.findByRole('link', { name: '실험실' }));
    expect(LABS).toContain('trainRun');
    expect(LABS).toContain('ferryStatus');
    expect(LABS).toContain('quarantineRegion');
    expect(LABS).toContain('airportNow');
    expect(LABS).toContain('embassyContacts');
    expect(LABS).toContain('crowdForecast');
    expect(LABS).toContain('airportBus');
    const sw = await screen.findByRole('switch', { name: /최근 장소/ });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await user.click(sw);
    expect(JSON.parse(localStorage.getItem('tp-labs')!)).toEqual({ recentPlaces: true });
    expect(screen.getAllByRole('switch')).toHaveLength(LABS.length);
    expect(screen.getByText(`${LABS.length}.`)).toBeInTheDocument();
    // 실험마다 [샘플] (사용자 요청 2026-11-10) — 눌러 보면 그림이 뜬다
    const samples = screen.getAllByRole('button', { name: / 샘플$/ });
    expect(samples).toHaveLength(LABS.length);
    for (const b of samples) {
      await user.click(b);
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(screen.getByRole('button', { name: '샘플 테스트' })).toBeInTheDocument();
    // 정식이 됐거나 뺀 것은 실험실에 없다
    for (const name of [
      /현지 공휴일/,
      /늦은 귀가/,
      /공항 도착/,
      /골든아워/,
      /메모 체크박스/,
      /교통카드/,
      /바우처 모아보기/,
      /좌측 통행/,
      /수돗물/,
      /연차/,
      /이른 출발/,
      /대중교통 안내/,
      /Plan B/,
      // 2026-11-24 정식
      /캡처로 예약/,
      // 2026-11-13 정식
      /하루 한 줄 기록/,
      /사진으로 번역/,
      /해 질 녘/,
      /소리로 듣기/,
      /숙소 방향/,
      /빈 시간/,
      /여행기/,
      /크게 보여/,
      // 2026-11-13 2차: 4개는 설정 "일정"으로, 7개는 뺐다
      /오늘의 한마디/,
      /걷기 좋은 시간/,
      /해 지기까지/,
      /더 짧은 순서/,
      /예약 날짜 점검/,
      /몇 년 전 오늘/,
      // 2026-12-10 뺐다
      /타이머/,
      /단위 바꾸기/,
      /미루기/,
      /캘린더/,
      // 2026-12-12 정식 (설정 "일정")
      /예약 글 붙여 넣기/,
      /새로 바뀐 일정/,
      /이동 수단 추천/,
      /위치 없을 때/,
      /도움말 검색/,
      /첫 여행 시작/,
      /영업시간 OSM/,
    ])
      expect(screen.queryByRole('switch', { name })).toBeNull();
  });

  it('정식: 날씨 주의 그림·현지 공휴일·늦은 귀가 + 실험: 장소 맞춤 팁', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    vi.stubGlobal('fetch', async () =>
      Response.json({
        daily: {
          time: ['2026-10-23', '2026-10-24'],
          weather_code: [61, 0],
          temperature_2m_max: [14, 31],
          temperature_2m_min: [8, 24],
        },
      }),
    );
    updateSettings({ placeTips: true });
    try {
      const trip = await tripRepo.create({
        title: '방콕',
        destinations: [
          { name: '방콕', kind: 'city', countryCode: 'TH', coords: { lat: 13.75, lng: 100.5 } },
        ],
        startDate: '2026-10-23',
        endDate: '2026-10-24',
        timezone: 'Asia/Bangkok',
        cover: {},
      });
      const add = (date: string, title: string, startTime: string) =>
        itemRepo.create({ tripId: trip.id, date, kind: 'place', title, startTime });
      await add('2026-10-23', '왓 아룬 사원', '05:40');
      await add('2026-10-23', '아이콘시암', '10:00');
      await add('2026-10-23', '야시장', '22:30');
      await add('2026-10-24', '짜뚜짝 시장', '10:00');
      render(
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] })}
        />,
      );
      const day = (n: number) => screen.getByRole('region', { name: new RegExp(`^${n}일차`) });
      await screen.findByRole('region', { name: /^1일차/ });
      // 비 + 최저 8° → 우산·셔츠 그림 (일정마다), 2일차 최고 31° → 온도계
      await waitFor(() =>
        expect(
          within(day(1)).getAllByRole('img', { name: '날씨 주의: 비, 쌀쌀함(겉옷)' }),
        ).toHaveLength(3),
      );
      expect(within(day(2)).getByRole('img', { name: '날씨 주의: 더움' })).toBeInTheDocument();
      // 현지 공휴일(태국 10.23 쭐랄롱꼰 대왕 기념일)은 날짜 아래 작은 한 줄
      await waitFor(() => expect(within(day(1)).getByText(/^현지 공휴일 · /)).toBeInTheDocument());
      expect(within(day(1)).getByText(/22:30까지 일정이 있어요/)).toBeInTheDocument();
      expect(within(day(1)).getByText(/어깨·무릎을 가리는 옷/)).toBeInTheDocument();
      expect(within(day(2)).queryByText(/어깨·무릎/)).toBeNull();
    } finally {
      updateSettings({ placeTips: false });
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('날씨 주의는 일정 시각마다 시간별 예보로: 11시 비 → 우산, 12시 맑음 → 없음', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    const hours = Array.from(
      { length: 24 },
      (_, h) => `2026-10-23T${String(h).padStart(2, '0')}:00`,
    );
    vi.stubGlobal('fetch', async () =>
      Response.json({
        daily: {
          time: ['2026-10-23'],
          weather_code: [61],
          temperature_2m_max: [24],
          temperature_2m_min: [18],
        },
        hourly: {
          time: hours,
          weather_code: hours.map((_, h) => (h === 11 ? 61 : 0)),
          temperature_2m: hours.map(() => 20),
        },
      }),
    );
    try {
      const trip = await tripRepo.create({
        title: '방콕',
        destinations: [
          { name: '방콕', kind: 'city', countryCode: 'TH', coords: { lat: 13.75, lng: 100.5 } },
        ],
        startDate: '2026-10-23',
        endDate: '2026-10-23',
        timezone: 'Asia/Bangkok',
        cover: {},
      });
      for (const [title, startTime] of [
        ['왓 아룬', '11:00'],
        ['점심', '12:00'],
      ] as const)
        await itemRepo.create({
          tripId: trip.id,
          date: '2026-10-23',
          kind: 'place',
          title,
          startTime,
        });
      render(
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] })}
        />,
      );
      const row = (name: string) =>
        screen.getByRole('button', { name: new RegExp(`일정, ${name}`) });
      await waitFor(() =>
        expect(
          within(row('왓 아룬')).getByRole('img', { name: '날씨 주의: 비' }),
        ).toBeInTheDocument(),
      );
      expect(within(row('점심')).queryByRole('img', { name: /날씨 주의/ })).toBeNull();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('설정에서 날씨 주의를 끄면 그림이 사라진다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    vi.stubGlobal('fetch', async () =>
      Response.json({
        daily: {
          time: ['2026-10-23'],
          weather_code: [61],
          temperature_2m_max: [14],
          temperature_2m_min: [8],
        },
      }),
    );
    try {
      await updateSettings({ weatherMark: false });
      const trip = await tripRepo.create({
        title: '방콕',
        destinations: [
          { name: '방콕', kind: 'city', countryCode: 'TH', coords: { lat: 13.75, lng: 100.5 } },
        ],
        startDate: '2026-10-23',
        endDate: '2026-10-23',
        timezone: 'Asia/Bangkok',
        cover: {},
      });
      await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-23',
        kind: 'place',
        title: '왓 아룬',
        startTime: '10:00',
      });
      render(
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] })}
        />,
      );
      await screen.findByRole('button', { name: '1번째 일정, 왓 아룬' });
      expect(screen.queryByRole('img', { name: /날씨 주의/ })).toBeNull();
    } finally {
      await updateSettings({ weatherMark: true });
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('실험: 오늘 진행률 · 하루 일정 글로 복사 (2026-10-26)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-24T03:00:00Z')); // 서울 12:00, 여행 1일차
    try {
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        timezone: 'Asia/Seoul',
        cover: {},
      });
      const at = (lat: number) => ({ name: 'p', coords: { lat, lng: 139.69 }, address: '도쿄' });
      const a = await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-24',
        kind: 'place',
        title: '센소지',
        startTime: '10:00',
        place: at(35.68),
      });
      await itemRepo.update(a.id, { done: true });
      const b = await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-24',
        kind: 'food',
        title: '이치란',
        startTime: '10:10',
        place: at(35.7),
      });
      await itemRepo.setVisit(b.id, 'skipped');
      const user = userEvent.setup();
      render(
        <>
          <RouterProvider
            router={createMemoryRouter(routes, {
              initialEntries: [`/trips/${trip.id}/plan?day=1`],
            })}
          />
          <Toaster />
        </>,
      );
      const day = await screen.findByRole('region', { name: /^1일차/ });
      // 진행률(정식): 방문 1(파랑) · 미방문 1(빨강) / 2
      const bar = await within(day).findByLabelText(/^오늘 일정 2개 중\s방문 1 · 미방문 1$/);
      expect(bar.querySelector('.bg-primary')).toHaveStyle({ width: '50%' });
      expect(bar.querySelector('.bg-danger')).toHaveStyle({ width: '50%' });
      await user.click(within(day).getByRole('button', { name: /날짜 메뉴|메뉴/ }));
      await user.click(await screen.findByRole('button', { name: /일정 글로 복사/ }));
      // userEvent.setup()이 클립보드 흉내를 넣는다
      expect(await screen.findByText('하루 일정을 복사했어요')).toBeInTheDocument();
      expect(await navigator.clipboard.readText()).toMatch(
        /^1일차 · 10\.24 \(토\)\n1\. 10:00 센소지 \(도쿄\)\n2\. 10:10 이치란/,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('일출·일몰 줄(정식) · 실험: 하루 동선 지도 (2026-10-27)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    vi.stubGlobal('fetch', async () =>
      Response.json({
        daily: {
          time: ['2026-10-24', '2026-10-25'],
          weather_code: [61, 0],
          temperature_2m_max: [20, 22],
          temperature_2m_min: [12, 13],
        },
      }),
    );
    try {
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [
          { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
        ],
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        timezone: 'Asia/Tokyo',
        cover: {},
      });
      const at = (lat: number) => ({ name: 'p', coords: { lat, lng: 139.69 } });
      for (const [title, lat] of [
        ['센소지', 35.71],
        ['스카이트리', 35.71],
        ['신주쿠', 35.69],
      ] as const)
        await itemRepo.create({
          tripId: trip.id,
          date: '2026-10-24',
          kind: 'place',
          title,
          place: at(lat),
        });
      const user = userEvent.setup();
      render(
        <>
          <RouterProvider
            router={createMemoryRouter(routes, {
              initialEntries: [`/trips/${trip.id}/plan?day=1`],
            })}
          />
          <Toaster />
        </>,
      );
      const day = await screen.findByRole('region', { name: /^1일차/ });
      // 일출·일몰은 정식(설정 기본 켬): 시각 없는 일정 뒤 맨 아래에 한 줄씩
      expect(within(day).getByLabelText(/^일출 0[56]:\d\d$/)).toBeInTheDocument();
      expect(within(day).getByLabelText(/^일몰 1[67]:\d\d$/)).toBeInTheDocument();
      await user.click(within(day).getByRole('button', { name: /날짜 메뉴|메뉴/ }));
      const route = await screen.findByRole('link', { name: /하루 동선 지도로 보기/ });
      expect(route.getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?/);
      expect(route.getAttribute('target')).toBe('_blank');
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('실험: 날씨 맞춤 준비물 — 비 예보면 [우산] 제안, 누르면 초안에 들어간다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    vi.stubGlobal('fetch', async () =>
      Response.json({
        daily: {
          time: ['2026-10-24', '2026-10-25'],
          weather_code: [61, 0],
          temperature_2m_max: [20, 22],
          temperature_2m_min: [12, 13],
        },
      }),
    );
    try {
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [
          { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
        ],
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        timezone: 'Asia/Tokyo',
        cover: {},
      });
      const user = userEvent.setup();
      render(
        <>
          <RouterProvider
            router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/checklist`] })}
          />
          <Toaster />
        </>,
      );
      const box = await screen.findByRole('region', { name: '날씨 보고 챙길 것' });
      await user.click(within(box).getByRole('button', { name: '우산 추가' }));
      expect(await screen.findByText(/우산 넣었어요/)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: '날씨 보고 챙길 것' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('정식 (2026-10-27): 메모 외화 → 원화 · 촘촘히 보기(설정) · 숙소까지 거리', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    try {
      await settingsRepo.set('fxCache', {
        source: 'koreaexim',
        date: '2026-10-22',
        fetchedAt: '2026-10-22T00:00:00Z',
        rates: { JPY: 9.2 },
      });
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        timezone: 'Asia/Tokyo',
        cover: {},
      });
      const hotel = await bookingRepo.create({
        tripId: trip.id,
        kind: 'lodging',
        title: '신주쿠 호텔',
        start: { date: '2026-10-24', time: '15:00' },
        end: { date: '2026-10-25', time: '11:00' },
      });
      const at = (lat: number, lng: number) => ({ name: 'p', coords: { lat, lng } });
      await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-24',
        kind: 'lodging',
        title: '신주쿠 호텔',
        bookingId: hotel.id,
        place: at(35.69, 139.7),
      });
      await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-24',
        kind: 'place',
        title: '센소지',
        memo: '입장 무료, 오미쿠지 ¥200',
        place: at(35.7148, 139.7967),
      });
      await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-24',
        kind: 'place',
        title: '요코하마',
        place: at(35.45, 139.63),
      });
      // 메모 외화·숙소까지 거리·촘촘히 보기는 늘 켜짐 (촘촘히 보기 2026-12-12)
      const user = userEvent.setup();
      render(
        <>
          <RouterProvider
            router={createMemoryRouter(routes, {
              initialEntries: [`/trips/${trip.id}/plan?day=1`],
            })}
          />
          <Toaster />
        </>,
      );
      const day = await screen.findByRole('region', { name: /^1일차/ });
      // "빠듯해요" 표시는 뺐다 (사용자 요청 2026-10-27)
      expect(within(day).queryByText('빠듯해요')).toBeNull();
      // 마지막 장소(요코하마) → 숙소
      expect(
        within(day).getByText(/^숙소까지 \d+(\.\d)?km · 걸어서 약 \d+분$/),
      ).toBeInTheDocument();
      // 촘촘히 보기
      expect(day.querySelector('ol')?.className).toContain('gap-0.5');
      // 메모 외화 → 원화 (상세)
      await user.click(within(day).getByRole('button', { name: /센소지/ }));
      expect(await screen.findByText('¥200 (≈ 1,840원)', { exact: false })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('정식(설정에서 켠 상태, 2026-10-27): 근처 가고 싶은 곳 · 오늘 체크아웃 · 하루 돌아보기', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-25T09:00:00Z')); // 도쿄 10.25 18:00 = 2일차
    try {
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        timezone: 'Asia/Tokyo',
        cover: {},
      });
      await bookingRepo.create({
        tripId: trip.id,
        kind: 'lodging',
        title: '신주쿠 호텔',
        start: { date: '2026-10-24', time: '15:00' },
        end: { date: '2026-10-25', time: '11:00' },
      });
      const at = (lat: number, lng: number) => ({ name: 'p', coords: { lat, lng } });
      const a = await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-25',
        kind: 'place',
        title: '센소지',
        startTime: '09:00',
        endTime: '10:00',
        place: at(35.7148, 139.7967),
      });
      const b = await itemRepo.create({
        tripId: trip.id,
        date: '2026-10-25',
        kind: 'shopping',
        title: '스카이트리',
        startTime: '13:00',
        place: at(35.7101, 139.8107),
      });
      await itemRepo.setVisit(a.id, 'visited');
      await itemRepo.setVisit(b.id, 'visited');
      await itemRepo.create({
        tripId: trip.id,
        date: null,
        kind: 'food',
        title: '아사쿠사 멘치',
        place: at(35.7128, 139.7951),
      });
      render(
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan?day=2`] })}
        />,
      );
      const day = await screen.findByRole('region', { name: /^2일차/ });
      await waitFor(() =>
        expect(
          within(screen.getByRole('region', { name: /^2일차/ })).getByText(/근처 가고 싶은 곳/),
        ).toBeInTheDocument(),
      );
      expect(screen.queryByText(/빈 시간/)).toBeNull();
      const now = screen.getByRole('region', { name: /^2일차/ });
      expect(within(now).getByText(/근처 가고 싶은 곳: 아사쿠사 멘치/)).toBeInTheDocument();
      expect(within(now).getByText('오늘 11:00 체크아웃 · 신주쿠 호텔')).toBeInTheDocument();
      expect(
        within(now).getByText(/^오늘 돌아보기 · 방문 2곳 · 약 1\.4km 이동$/),
      ).toBeInTheDocument();
      expect(day).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('설정 → 일정 항목마다 [샘플]: 미리보기, 시트에서 바로 끄기 (2026-10-27)', async () => {
    const user = userEvent.setup();
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/settings/notice'] })}
      />,
    );
    await user.click(
      await screen.findByRole('button', { name: '체크아웃 날 시각 보여 주기 샘플' }),
    );
    const sheet = await screen.findByRole('dialog', { name: '체크아웃 날 시각 보여 주기 샘플' });
    expect(within(sheet).getByText('오늘 11:00 체크아웃 · 신주쿠 호텔')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: '이 기능 끄기' }));
    expect(useSettings.getState().checkoutNotice).toBe(false);
    // 설정 "일정" 항목 모두 샘플 버튼 (2026-12-05 실험실 22개 정식 → 56, 2026-12-12 일곱 개 더 → 63, 19개 늘 켜짐 → 44, 5개 더 → 39) — 6묶음 화면의 합
    let samples = screen.getAllByRole('button', { name: / 샘플$/ }).length;
    for (const id of ['view', 'plan', 'prep', 'trip', 'local']) {
      cleanup();
      render(
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/settings/${id}`] })}
        />,
      );
      await screen.findAllByRole('switch');
      samples += screen.getAllByRole('button', { name: / 샘플$/ }).length;
    }
    expect(samples).toBe(39);
    updateSettings({ checkoutNotice: true });
  });

  it('시차(정식) · 교통카드·결제·바우처(정식) · 실험: 오프라인 준비·숙소 없는 밤·대중교통 안내·근처 찾기·공항 → 숙소', async () => {
    updateSettings({
      offlineReady: true,
      missingStay: true,
    });
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('nager')
        ? Response.json([])
        : new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    try {
      const day = (n: number) =>
        new Intl.DateTimeFormat('en-CA').format(Date.now() + n * 86_400_000);
      const trip = await tripRepo.create({
        title: '도쿄',
        destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
        startDate: day(3),
        endDate: day(6),
        timezone: 'Asia/Tokyo',
        cover: {},
      });
      await bookingRepo.create({
        tripId: trip.id,
        kind: 'flight',
        title: 'KE703',
        start: { date: day(3), place: 'ICN 인천' },
        end: { date: day(3), place: 'NRT 나리타' },
      });
      await bookingRepo.create({
        tripId: trip.id,
        kind: 'lodging',
        title: '신주쿠 호텔',
        start: { date: day(3) },
        end: { date: day(5) },
        details: { address: '도쿄 신주쿠 3-1' },
      });
      await bookingRepo.create({
        tripId: trip.id,
        kind: 'tour',
        title: '후지산 투어',
        start: { date: day(4) },
        details: { voucherUrl: 'https://v.example/fuji' },
      });
      const user = userEvent.setup();
      const router = createMemoryRouter(routes, { initialEntries: ['/'] });
      render(
        <>
          <RouterProvider router={router} />
          <Toaster />
        </>,
      );
      expect(await screen.findByText('여행지는 한국과 같은 시간이에요')).toBeInTheDocument();
      // 오프라인 준비: 출발 7일 안
      expect(await screen.findByText(/바우처 1개가 링크로만 있어요/)).toBeInTheDocument();
      expect(screen.getByText(/오프라인 지도를/)).toBeInTheDocument();
      // 예약 탭: 숙소 없는 밤 (5일 밤)
      await act(() => router.navigate(`/trips/${trip.id}/bookings`));
      expect(await screen.findByText(/숙소 예약이 없는 밤이 있어요/)).toBeInTheDocument();
      // 빠른 메뉴: 교통카드·결제·바우처(정식) + 대중교통 안내·공항 → 숙소·근처 찾기
      await act(() => router.navigate(`/trips/${trip.id}/plan`));
      await user.click(await screen.findByRole('button', { name: '빠른 메뉴' }));
      // 도쿄는 도시 정보 (한국인이 많이 찾는 도시, 2026-11-03)
      expect(await screen.findByText(/Suica·PASMO \(아이폰 지갑에도\)/)).toBeInTheDocument();
      expect(screen.getByText(/작은 식당·신사는 현금/)).toBeInTheDocument();
      expect(
        await screen.findByRole('link', { name: '후지산 투어 바우처 링크 열기' }),
      ).toHaveAttribute('href', 'https://v.example/fuji');
      await user.click(screen.getByRole('button', { name: /도쿄 대중교통 안내/ }));
      expect(await screen.findByText(/도쿄 메트로↔도에이/)).toBeInTheDocument();
      const route = screen.getByRole('link', { name: /공항에서 숙소 가는 길/ });
      expect(route.getAttribute('href')).toContain('travelmode=transit');
      expect(route.getAttribute('href')).toContain(encodeURIComponent('도쿄 신주쿠 3-1'));
      expect(screen.getByRole('link', { name: /약국/ }).getAttribute('href')).toContain(
        'google.com/maps/search',
      );
    } finally {
      updateSettings({
        offlineReady: false,
        missingStay: false,
      });
      vi.unstubAllGlobals();
    }
  });

  it('실험: 미세먼지·자외선(나쁜 날만) · 여행지 소개(위키백과, 접어 둠)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
    updateSettings({ airQuality: true });
    updateSettings({ cityIntro: true });
    const hours = (d: string) =>
      Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`);
    vi.stubGlobal('fetch', async (url: string) => {
      const u = String(url);
      if (u.includes('air-quality-api'))
        return Response.json({
          hourly: {
            time: [...hours('2026-10-23'), ...hours('2026-10-24')],
            pm2_5: [...hours('').map(() => 50), ...hours('').map(() => 10)],
            uv_index: [...hours('').map(() => 3), ...hours('').map((_, h) => (h === 12 ? 9 : 2))],
          },
        });
      if (u.includes('api.open-meteo'))
        return Response.json({
          daily: {
            time: ['2026-10-23', '2026-10-24'],
            weather_code: [0, 0],
            temperature_2m_max: [20, 20],
            temperature_2m_min: [12, 12],
          },
        });
      if (u.includes('/api/info/summary'))
        return Response.json({
          summary: {
            title: '방콕',
            extract: '방콕은 태국의 수도이다.',
            url: 'https://ko.m.wikipedia.org/wiki/방콕',
          },
        });
      return new Response('<html>', { headers: { 'content-type': 'text/html' } });
    });
    try {
      const trip = await tripRepo.create({
        title: '방콕',
        destinations: [
          { name: '방콕', kind: 'city', countryCode: 'TH', coords: { lat: 13.75, lng: 100.5 } },
        ],
        startDate: '2026-10-23',
        endDate: '2026-10-24',
        timezone: 'Asia/Bangkok',
        cover: {},
      });
      for (const date of ['2026-10-23', '2026-10-24'])
        await itemRepo.create({ tripId: trip.id, date, kind: 'place', title: '시장' });
      const user = userEvent.setup();
      const router = createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] });
      render(<RouterProvider router={router} />);
      const day = (n: number) => screen.getByRole('region', { name: new RegExp(`^${n}일차`) });
      await waitFor(() =>
        expect(within(day(1)).getByText(/미세먼지 나쁨 \(하루 평균 50/)).toBeInTheDocument(),
      );
      expect(within(day(1)).queryByText(/자외선/)).toBeNull();
      expect(within(day(2)).getByText(/자외선 매우 높음 \(최고 9\)/)).toBeInTheDocument();
      expect(within(day(2)).queryByText(/미세먼지/)).toBeNull();
      // 홈: 여행지 소개는 접어 두고, 펼치면 출처 링크
      await act(() => router.navigate('/'));
      await user.click(await screen.findByRole('button', { name: /방콕 소개/ }));
      expect(screen.getByText('방콕은 태국의 수도이다.')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /위키백과에서 더 보기/ })).toHaveAttribute(
        'href',
        'https://ko.m.wikipedia.org/wiki/방콕',
      );
    } finally {
      updateSettings({ airQuality: false });
      updateSettings({ cityIntro: false });
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('긴급 연락처 카드: 켜면 ⚡ 메뉴 맨 위, 여행 나라 번호를 누르면 전화', async () => {
    const user = userEvent.setup();
    const trip = await tripRepo.create({
      title: '도쿄',
      destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
      startDate: '2026-11-12',
      endDate: '2026-11-14',
      timezone: 'Asia/Tokyo',
      cover: { emoji: '🗼' },
    });
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] })}
      />,
    );
    await user.click(await screen.findByRole('button', { name: '빠른 메뉴' }));
    await user.click(await screen.findByRole('button', { name: /긴급 연락처/ }));
    const sheet = await screen.findByRole('dialog', { name: '긴급 연락처' });
    expect(within(sheet).getByRole('link', { name: /경찰\s*110/ })).toHaveAttribute(
      'href',
      'tel:110',
    );
    expect(within(sheet).getByRole('link', { name: /\+82-2-3210-0404/ })).toHaveAttribute(
      'href',
      'tel:+82232100404',
    );
  });

  it('여행 안 검색: ⋯ 메뉴에서 열어 일정·예약을 찾고, 누르면 그날 일정으로', async () => {
    const user = userEvent.setup();
    const trip = await tripRepo.create({
      title: '도쿄',
      destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
      startDate: '2026-11-12',
      endDate: '2026-11-14',
      timezone: 'Asia/Tokyo',
      cover: { emoji: '🗼' },
    });
    await itemRepo.create({
      tripId: trip.id,
      date: '2026-11-13',
      kind: 'food',
      title: '이치란 라멘',
    });
    const router = createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] });
    render(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('button', { name: '더보기' }));
    await user.click(await screen.findByRole('button', { name: '여행 안 검색' }));
    const sheet = await screen.findByRole('dialog', { name: '여행 안 검색' });
    await user.type(within(sheet).getByRole('searchbox'), '라멘');
    await user.click(await within(sheet).findByRole('button', { name: /이치란 라멘/ }));
    expect(router.state.location.search).toBe('?day=2');
  });

  it('하루 일정 복제: 날짜 메뉴에서 다른 날로, 예약 연결·다녀옴은 빼고', async () => {
    const user = userEvent.setup();
    const trip = await tripRepo.create({
      title: '도쿄',
      destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
      startDate: '2026-11-12',
      endDate: '2026-11-14',
      timezone: 'Asia/Tokyo',
      cover: { emoji: '🗼' },
    });
    await itemRepo.create({
      tripId: trip.id,
      date: '2026-11-12',
      kind: 'food',
      title: '라멘',
      startTime: '12:00',
      done: true,
      bookingId: '01890000-0000-7000-8000-000000000000',
    });
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan?day=all`] })}
      />,
    );
    await user.click(await screen.findByRole('button', { name: /1일차.*메뉴/ }));
    await user.click(await screen.findByRole('button', { name: /다른 날로 복제/ }));
    const sheet = await screen.findByRole('dialog', { name: '다른 날로 복제' });
    await user.click(within(sheet).getByRole('button', { name: /3일차/ }));
    let copies: Awaited<ReturnType<typeof itemRepo.listByTrip>> = [];
    await waitFor(async () => {
      copies = (await itemRepo.listByTrip(trip.id)).filter((i) => i.date === '2026-11-14');
      expect(copies).toHaveLength(1);
    });
    expect(copies[0]).toMatchObject({ title: '라멘', startTime: '12:00' });
    expect(copies[0]!.bookingId).toBeUndefined();
    expect(copies[0]!.done).toBeUndefined();
  });

  it('인쇄용 일정표: 여행 메뉴에서 열면 날짜별 일정·예약번호, 버튼은 브라우저 인쇄', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const trip = await tripRepo.create({
      title: '도쿄',
      destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
      startDate: '2026-11-12',
      endDate: '2026-11-13',
      timezone: 'Asia/Tokyo',
      cover: { emoji: '🗼' },
    });
    await itemRepo.create({
      tripId: trip.id,
      date: '2026-11-13',
      kind: 'place',
      title: '센소지',
      startTime: '09:30',
      place: { address: '아사쿠사 2-3-1' },
    });
    const router = createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] });
    render(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('button', { name: '더보기' }));
    await user.click(await screen.findByRole('button', { name: '인쇄용 일정표' }));
    // 주소는 일정 화면에도 있으니, 인쇄 화면으로 옮긴 뒤에 확인한다 (느린 CI에서 먼저 찾히던 문제)
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${trip.id}/print`));
    expect(await screen.findByRole('button', { name: '인쇄 · PDF로 저장' })).toBeInTheDocument();
    expect(await screen.findByText('아사쿠사 2-3-1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '인쇄 · PDF로 저장' }));
    expect(print).toHaveBeenCalled();
    print.mockRestore();
  });

  it('일정표 간단·상세 (2026-11-25): 상세는 일차 지도(목록 번호)·해 뜨고 지는 시각·시간 범위·예약번호·체크인', async () => {
    const user = userEvent.setup();
    const trip = await tripRepo.create({
      title: '도쿄',
      destinations: [
        { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
      ],
      startDate: '2026-11-12',
      endDate: '2026-11-13',
      timezone: 'Asia/Tokyo',
      cover: {},
    });
    const { bookingRepo } = await import('../../data/repositories/bookingRepo');
    await bookingRepo.create({
      tripId: trip.id,
      kind: 'lodging',
      title: '신주쿠 호텔',
      confirmationNo: 'H123',
      start: { date: '2026-11-12', time: '15:00' },
      end: { date: '2026-11-13', time: '11:00' },
      details: { address: '신주쿠 1-1' },
    });
    for (const [order, title, coords] of [
      ['a', '센소지', { lat: 35.7148, lng: 139.7967 }],
      ['b', '액티비티', undefined],
      ['c', '스카이트리', { lat: 35.7101, lng: 139.8107 }],
    ] as const)
      await itemRepo.create({
        tripId: trip.id,
        date: '2026-11-12',
        kind: 'place',
        title,
        startTime: order === 'a' ? '09:00' : undefined,
        endTime: order === 'a' ? '10:30' : undefined,
        ...(coords ? { place: { name: title, coords } } : {}),
      });
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/print`] })}
      />,
    );
    // 간단: 지도 없음
    expect(await screen.findByText('센소지')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /지도/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '상세' }));
    const map = await screen.findByRole('img', { name: '1일차 · 11.12 (목) 지도' });
    // 핀 번호는 일정 목록과 같게 — 좌표 없는 2번은 건너뛰고 1·3
    expect(decodeURIComponent(map.getAttribute('src')!)).toContain(
      'p=35.71480,139.79670,1;35.71010,139.81070,3',
    );
    // 이틀 여행이라 날마다 한 줄
    expect(screen.getAllByText(/^해 뜸 \d{2}:\d{2} · 해 짐 \d{2}:\d{2}$/)).toHaveLength(2);
    expect(screen.getByText('09:00–10:30')).toBeInTheDocument();
    expect(screen.getByText(/숙소 · 신주쿠 호텔 · 신주쿠 1-1 · 체크인 15:00/)).toBeInTheDocument();
  });

  it('샘플 테스트: 모든 사용자, 누르면 일본·한국·대만·지난 한국 샘플을 만들어 오사카(여행 중)를 열고 지울 수 있다 · 24시간 지나면 자동 삭제', async () => {
    const user = userEvent.setup();
    const me = { id: 'u', nickname: '사용자', createdAt: '', providers: [] };
    useAuth.setState({ status: 'user', me: { ...me, isAdmin: false } });
    const admin = createMemoryRouter(routes, { initialEntries: ['/labs'] });
    render(<RouterProvider router={admin} />);
    await user.click(await screen.findByRole('button', { name: '샘플 테스트' }));
    await waitFor(() => expect(admin.state.location.pathname).toMatch(/^\/trips\/.+\/plan$/));
    const trips = await tripRepo.listActive();
    // 일본(여행 중)·대만(다가오는 여행)·한국(지난 여행) 하나씩 (사용자 요청 2026-11-23)
    expect(trips.map((t) => t.title).sort()).toEqual([
      '[샘플] 오사카·교토 5일',
      '[샘플] 제주 3일 (배로 가기)',
      '[샘플] 지난 부산 3일',
      '[샘플] 타이베이·지우펀 4일',
    ]);
    expect(trips.map((t) => t.destinations[0]?.countryCode).sort()).toEqual([
      'JP',
      'KR',
      'KR',
      'TW',
    ]);
    // 예약 종류를 고루 (항공·숙소·기차·픽업·식당·입장권·투어·렌터카)
    const kinds = new Set(
      (await Promise.all(trips.map((t) => bookingRepo.listByTrip(t.id)))).flat().map((b) => b.kind),
    );
    expect([...kinds].sort()).toEqual(
      [
        'car',
        'flight',
        'lodging',
        'other',
        'restaurant',
        'ticket',
        'tour',
        'train',
        'transfer',
      ].sort(),
    );
    // 삭제 기록 복원에서 볼 지운 일정
    expect((await trashRepo.list()).some((e) => e.title === '헵파이브 관람차')).toBe(true);
    const tokyo = trips.find((t) => t.title === '[샘플] 오사카·교토 5일')!;
    expect(tokyo.startDate).toBe(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date()),
    );

    await act(() => admin.navigate('/labs'));
    await user.click(await screen.findByRole('button', { name: '샘플 지우기' }));
    await waitFor(async () => expect(await tripRepo.listActive()).toEqual([]));
    // 24시간: 만든 지 하루가 안 된 샘플은 남기고, 지난 것만 지운다
    const { createLabSample, removeLabSample } = await import('../../data/labSample');
    await createLabSample();
    expect(await removeLabSample({ expiredOnly: true })).toBe(0);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 25 * 3_600_000);
    expect(await removeLabSample({ expiredOnly: true })).toBe(4);
    vi.useRealTimers();
    useAuth.setState({ status: 'unknown', me: null });
  });
});
