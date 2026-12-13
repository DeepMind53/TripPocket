import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { tripRepo } from '../../data/repositories/tripRepo';

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

const urls: string[] = [];

/** 날씨 흉내: 삿포로는 눈·자외선 낮음, 방콕은 맑음·자외선 높음·미세먼지 나쁨 */
function stubWeather() {
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    const snow = url.includes('latitude=43.06');
    if (url.includes('air-quality-api')) {
      return Response.json({
        hourly: {
          time: ['2026-12-13T12:00', '2026-12-20T12:00'],
          pm2_5: [snow ? 5 : 60, snow ? 5 : 60],
          uv_index: [snow ? 1 : 10, snow ? 1 : 10],
        },
      });
    }
    if (url.includes('api.open-meteo.com/v1/forecast')) {
      return Response.json({
        daily: {
          time: ['2026-12-13', '2026-12-20'],
          weather_code: [snow ? 73 : 0, snow ? 73 : 0],
          temperature_2m_max: [0, 0],
          temperature_2m_min: [-5, -5],
          uv_index_max: [snow ? 1 : 10, snow ? 1 : 10],
        },
      });
    }
    return Response.json({}, { status: 404 });
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T01:00:00Z'));
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
  stubWeather();
});
afterEach(() => {
  cleanup();
  setLab('weatherBackdrop', false, { silent: true });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const trip = (title: string, lat: number, lng: number, startDate: string, endDate: string) => ({
  title,
  destinations: [{ name: title, kind: 'city' as const, coords: { lat, lng } }],
  timezone: 'Asia/Seoul',
  cover: { emoji: '🧳' },
  startDate,
  endDate,
});

it('날씨 배경: 켜면 홈은 가장 가까운 여행, 여행 안은 그 여행의 날씨를 맨 뒤에', async () => {
  await tripRepo.create(trip('삿포로', 43.062, 141.354, '2026-12-20', '2026-12-22'));
  const bkk = await tripRepo.create(trip('방콕', 13.756, 100.502, '2026-12-28', '2026-12-30'));
  renderAt('/');
  expect(screen.queryByTestId('weather-backdrop')).not.toBeInTheDocument();
  cleanup();

  setLab('weatherBackdrop', true, { silent: true });
  renderAt('/');
  // 홈: 가장 먼저 떠나는 삿포로 (첫날 12/20 예보) — 눈
  const home = await screen.findByTestId('weather-backdrop');
  expect(home).toHaveAttribute('data-weather', 'snow');
  expect(home).toHaveAttribute('aria-hidden', 'true');
  expect(home.className).toContain('z-[-10]');
  expect(home.className).toContain('pointer-events-none');
  cleanup();

  // 방콕 여행 안: 그 여행 (12/28 — 16일 예보 안이지만 흉내 자료에 없는 날이라 안 그림)
  renderAt(`/trips/${bkk.id}/plan`);
  await waitFor(() => expect(urls.some((u) => u.includes('latitude=13.76'))).toBe(true));
  expect(screen.queryByTestId('weather-backdrop')).not.toBeInTheDocument();
});

it('날씨 배경: 여행 중이면 오늘 날씨 — 맑아도 자외선·미세먼지 주의는 그린다', async () => {
  setLab('weatherBackdrop', true, { silent: true });
  const bkk = await tripRepo.create(trip('방콕', 13.756, 100.502, '2026-12-12', '2026-12-15'));
  renderAt(`/trips/${bkk.id}/plan`);
  expect(await screen.findByTestId('weather-backdrop')).toHaveAttribute(
    'data-weather',
    'clear uv dust',
  );
});
