import userEvent from '@testing-library/user-event';
import { useToastStore } from '../../shared/ui/toastStore';
import { render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { tripRepo } from '../../data/repositories/tripRepo';

beforeEach(async () => {
  await resetLocalDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('날씨 정보: 여행 앞뒤 하루까지 목적지 날씨, 항공편 출발·도착 공항 날씨', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    const days = ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'];
    return Response.json({
      daily: {
        time: days,
        weather_code: days.map(() => 0),
        temperature_2m_max: days.map(() => (url.includes('latitude=37') ? 18 : 22)),
        temperature_2m_min: days.map(() => 10),
      },
    });
  });
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: 'KE703',
    start: { date: '2026-10-24', time: '09:10', place: 'ICN' },
    end: { date: '2026-10-24', time: '11:30', place: 'NRT' },
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  const dest = await screen.findByRole('region', { name: '여행지 · 도쿄' });
  const rows = within(dest).getAllByRole('listitem');
  expect(rows).toHaveLength(5);
  expect(rows[0]).toHaveTextContent('여행 전날');
  expect(rows[4]).toHaveTextContent('여행 다음 날');
  // 전광판이 폭을 잡으려고 겹쳐 둔 숨은 복사본(aria-hidden)은 빼고 센다
  expect(
    await within(dest).findAllByText('10°/22°', { ignore: '[aria-hidden="true"] *' }),
  ).toHaveLength(5);
  // 편명·공항 코드는 자르지 않고, 출발 공항(출발일)·도착 공항(도착일) 둘 다
  const air = screen.getByRole('region', { name: '공항 날씨' });
  expect(within(air).getByText('ICN → NRT')).toBeInTheDocument();
  expect(within(air).getByText(/KE703/)).not.toHaveClass('truncate');
  expect(within(air).getByText(/\(ICN\)/)).toBeInTheDocument();
  expect(within(air).getByText(/\(NRT\)/)).toBeInTheDocument();
  // 일별 줄과 같은 전광판(흐림 ↔ 기온, 폭 잡는 복사본 포함) — 누르면 시간대별 날씨 (2026-12-17)
  expect((await within(air).findAllByText('10°/18°')).length).toBeGreaterThan(0);
  expect((await within(air).findAllByText('10°/22°')).length).toBeGreaterThan(0);
  expect(
    within(air).getByRole('button', { name: /인천.*\(ICN\).*시간대별 날씨 보기/ }),
  ).toBeInTheDocument();
  // 2주 안이라 예보
  expect(within(air).getAllByText('예보').length).toBeGreaterThan(0);
});

it('여행지 특이사항: 나라 코드만 보내고, 특보와 그 나라 기상청 링크를 보여 준다', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    if (url.includes('/api/alerts'))
      return Response.json({
        alerts: [
          {
            id: 'gdacs-TC-1-JP',
            country: 'JP',
            kind: 'cyclone',
            level: 'red',
            title: 'Tropical Cyclone CHAMPI-26',
            source: 'gdacs',
            url: 'https://www.gdacs.org/report.aspx?eventid=1',
          },
          {
            id: 'mofa-JP-3',
            country: 'JP',
            kind: 'travel',
            level: 'red',
            title: '일본',
            step: 3,
            area: '후쿠시마 원전 반경 30km 이내',
            whole: false,
            source: 'mofa',
            url: 'https://www.0404.go.kr/',
          },
          {
            id: 'jma-130010-x',
            country: 'JP',
            kind: 'weather',
            level: 'orange',
            title: '大雨警報を発表します。',
            names: ['大雨警報'],
            source: 'jma',
            url: 'https://www.jma.go.jp/bosai/warning/',
          },
        ],
        checkedAt: '2026-10-22T03:00:00Z',
        missing: [],
      });
    return Response.json({});
  });
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  const box = await screen.findByRole('region', { name: '여행지 특이사항' });
  expect(await within(box).findByText('태풍 · 빨강 경보')).toBeInTheDocument();
  expect(within(box).getByText('Tropical Cyclone CHAMPI-26')).toBeInTheDocument();
  expect(within(box).getByText('여행경보 3단계')).toBeInTheDocument();
  expect(within(box).getByText('후쿠시마 원전 반경 30km 이내')).toBeInTheDocument();
  expect(within(box).getByRole('link', { name: /일본 기상청 경보·주의보/ })).toHaveAttribute(
    'href',
    'https://www.jma.go.jp/bosai/warning/',
  );
  expect(within(box).getByText('일본 기상청 · 大雨警報')).toBeInTheDocument();
  expect(within(box).getByText('大雨警報を発表します。')).toBeInTheDocument();
  const alertUrl = decodeURIComponent(urls.find((u) => u.includes('/api/alerts'))!);
  expect(alertUrl).toContain('countries=JP');
  // 일본은 그 지역 기상청 특보를 고르려고 목적지 도시 좌표를 약 10km로 줄여 보낸다
  expect(alertUrl).toContain('points=JP:35.7:139.7');
  expect(alertUrl).not.toContain('35.68');
});

it('오늘 출발이면 여행 전날(어제)은 지난 날씨로 보인다 (2026-10-27)', async () => {
  vi.setSystemTime(new Date('2026-10-24T03:00:00Z')); // 도쿄 10.24 = 출발일
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    if (url.includes('/api/alerts'))
      return Response.json({ alerts: [], checkedAt: 'x', missing: [] });
    const days = ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'];
    return Response.json({
      daily: {
        time: days,
        weather_code: days.map(() => 0),
        temperature_2m_max: days.map(() => 21),
        temperature_2m_min: days.map(() => 11),
      },
    });
  });
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  const dest = await screen.findByRole('region', { name: '여행지 · 도쿄' });
  const before = within(dest).getAllByRole('listitem')[0]!;
  expect(before).toHaveTextContent('여행 전날');
  // 넓은 화면용·좁은 화면용(날짜 아래) 두 벌 — 화면 폭에 따라 CSS로 하나만 보인다
  expect((await within(before).findAllByText('지난 날씨'))[0]).toBeInTheDocument();
  expect(before).toHaveTextContent('11°/21°');
  expect(urls.some((u) => u.includes('past_days=7'))).toBe(true);
});

it('공항 날씨도 2주보다 먼 날은 "과거 날씨"(작년 같은 날)로 표시 (2026-10-27)', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/api/alerts'))
      return Response.json({ alerts: [], checkedAt: 'x', missing: [] });
    // 작년 같은 날 기록 (archive)
    const days = ['2025-12-01', '2025-12-02', '2025-12-03', '2025-12-04'];
    return Response.json({
      daily: {
        time: days,
        weather_code: days.map(() => 3),
        temperature_2m_max: days.map(() => 9),
        temperature_2m_min: days.map(() => 1),
      },
    });
  });
  const trip = await tripRepo.create({
    title: '도쿄 겨울',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
    ],
    startDate: '2026-12-02',
    endDate: '2026-12-03',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: 'KE703 ICN→NRT',
    start: { date: '2026-12-02', time: '09:10', place: 'ICN' },
    end: { date: '2026-12-02', time: '11:30', place: 'NRT' },
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  const air = await screen.findByRole('region', { name: '공항 날씨' });
  // 출발·도착 공항 날씨는 따로 받아 하나씩 그려진다 → 둘 다 나올 때까지 기다린다
  await waitFor(() => expect(within(air).getAllByText('작년 기록')).toHaveLength(2));
  // 제목에 공항 코드가 있으면 경로를 두 번 쓰지 않는다
  expect(within(air).queryByText('ICN → NRT')).toBeNull();
});

// 좌표는 앞 시험과 다르게 (날씨 저장본이 겹치지 않게)
it('날짜를 누르면 그날 시간대별 날씨 (비 오는 시간 표시), 시간별 예보가 없으면 안내', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
  const days = ['2026-10-23', '2026-10-24', '2026-10-25'];
  const time: string[] = [];
  const code: number[] = [];
  const temp: number[] = [];
  for (const d of ['2026-10-24'])
    for (let h = 0; h < 24; h++) {
      time.push(`${d}T${String(h).padStart(2, '0')}:00`);
      code.push(h >= 10 && h < 15 ? 61 : 0);
      temp.push(15);
    }
  vi.stubGlobal('fetch', async () =>
    Response.json({
      daily: {
        time: days,
        weather_code: [0, 61, 0],
        temperature_2m_max: [20, 20, 20],
        temperature_2m_min: [10, 10, 10],
      },
      hourly: { time, weather_code: code, temperature_2m: temp },
    }),
  );
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 34.69, lng: 135.5 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-24',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const user = userEvent.setup();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  // 날씨를 받은 뒤에 누른다
  await screen.findAllByText('10°/20°');
  await user.click(await screen.findByRole('button', { name: /10.24 \(토\) 시간대별 날씨 보기/ }));
  const list = await screen.findByRole('list', { name: '시간대별 날씨' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows).toHaveLength(24);
  expect(rows[10]).toHaveTextContent('10시');
  expect(rows[10]).toHaveTextContent('비');
  expect(rows[15]).toHaveTextContent('맑음');
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: /10.23 \(금\) 시간대별 날씨 보기/ }));
  expect(
    useToastStore
      .getState()
      .items.map((x) => x.message)
      .join(),
  ).toMatch(/16일 안쪽/);
  vi.useRealTimers();
});

// 좌표는 앞 시험들과 다르게 (날씨 저장본이 겹치지 않게)
it('일정 화면: 일차 머리 날씨를 누르면 그날 시간대별 날씨 (2026-12-03)', async () => {
  const time: string[] = [];
  const code: number[] = [];
  const temp: number[] = [];
  for (let h = 0; h < 24; h++) {
    time.push(`2026-10-24T${String(h).padStart(2, '0')}:00`);
    code.push(h === 9 ? 61 : 0);
    temp.push(12);
  }
  vi.stubGlobal('fetch', async () =>
    Response.json({
      daily: {
        time: ['2026-10-24', '2026-10-25'],
        weather_code: [61, 0],
        temperature_2m_max: [19, 21],
        temperature_2m_min: [9, 11],
      },
      hourly: { time, weather_code: code, temperature_2m: temp },
    }),
  );
  const trip = await tripRepo.create({
    title: '오사카',
    destinations: [
      { name: '오사카', kind: 'city', countryCode: 'JP', coords: { lat: 34.69, lng: 135.5 } },
    ],
    startDate: '2026-10-24',
    endDate: '2026-10-25',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const user = userEvent.setup();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan`] })}
    />,
  );
  await user.click(await screen.findByRole('button', { name: /10.24 \(토\) 시간대별 날씨 보기/ }));
  const list = await screen.findByRole('list', { name: '시간대별 날씨' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows).toHaveLength(24);
  expect(rows[9]).toHaveTextContent('비');
  await user.keyboard('{Escape}');
  // 시간별 예보가 없는 날은 안내
  await user.click(screen.getByRole('button', { name: /10.25 \(일\) 시간대별 날씨 보기/ }));
  expect(
    useToastStore
      .getState()
      .items.map((x) => x.message)
      .join(),
  ).toMatch(/16일 안쪽/);
});

it('날씨 특이사항: 일별 줄에 강풍·미세먼지, 시간대별 줄에 그 시각 것만 (2026-12-23)', async () => {
  const days = ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24'];
  const hours = Array.from({ length: 24 }, (_, h) => `2026-10-22T${String(h).padStart(2, '0')}:00`);
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('air-quality'))
      return Response.json({
        hourly: {
          time: hours,
          pm2_5: hours.map((_, h) => (h === 9 ? 90 : 40)),
          uv_index: hours.map(() => 1),
        },
      });
    if (url.includes('/api/alerts'))
      return Response.json({ alerts: [], checkedAt: '2026-10-22T00:00:00Z', missing: [] });
    return Response.json({
      daily: {
        time: days,
        weather_code: days.map(() => 2),
        temperature_2m_max: days.map(() => 18),
        temperature_2m_min: days.map(() => 10),
        wind_speed_10m_max: days.map((d) => (d === '2026-10-22' ? 60 : 10)),
      },
      hourly: {
        time: hours,
        weather_code: hours.map(() => 2),
        temperature_2m: hours.map(() => 15),
        wind_speed_10m: hours.map((_, h) => (h === 14 ? 60 : 10)),
      },
    });
  });
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [
      { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
    ],
    startDate: '2026-10-22',
    endDate: '2026-10-23',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/weather`] })}
    />,
  );
  const dest = await screen.findByRole('region', { name: '여행지 · 도쿄' });
  // 1일차(10-22): 강풍 + 미세먼지 둘 다 (전광판이라 하나는 화면 읽기용으로만)
  const day1 = within(dest).getAllByRole('listitem')[1]!;
  await waitFor(() => expect(day1).toHaveTextContent('강풍 17m/s'));
  expect(day1).toHaveTextContent('미세먼지 나쁨');
  // 2일차는 특이사항 없음
  expect(within(dest).getAllByRole('listitem')[2]).not.toHaveTextContent('강풍');

  await userEvent.click(within(day1).getByRole('button'));
  const list = await screen.findByRole('list', { name: '시간대별 날씨' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows[9]).toHaveTextContent('미세먼지 매우 나쁨');
  expect(rows[14]).toHaveTextContent('강풍 17m/s');
  expect(rows[14]).toHaveTextContent('미세먼지 나쁨');
  expect(rows[3]).not.toHaveTextContent('강풍');
});
