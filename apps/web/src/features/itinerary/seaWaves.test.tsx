import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { todayIn, type ItineraryItem } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { krBeaches } from '../../domain/krBeach';
import { dailyWaves, getForecast } from '../../data/services/travelInfo';
import { SeaNote } from './SeaNote';
import { useSeaWaves } from './useSeaWaves';
import { resetKrBeachMemo, useKrBeaches } from './useKrBeaches';

const item = (id: string, title: string, lat: number, lng: number) =>
  ({
    id,
    kind: 'place',
    title,
    place: { name: title, coords: { lat, lng } },
  }) as unknown as ItineraryItem;

let urls: string[] = [];
beforeEach(async () => {
  await resetLocalDb();
  urls = [];
  resetKrBeachMemo();
  vi.stubGlobal('fetch', (url: string) => {
    if (url.startsWith('/api/info/beach-kr')) {
      urls.push(url);
      return Promise.resolve(
        Response.json({
          beach: { wave: 0.5, waterTemp: 10.6, tides: [{ time: '09:11', type: 'high' }] },
        }),
      );
    }
    if (url.startsWith('/api/')) return Promise.resolve(Response.json({}));
    urls.push(url);
    // 바다 좌표만 값이 있고 내륙은 빈 값 (실제 Marine API와 같게)
    const sea = url.includes('latitude=7.90');
    return Promise.resolve(
      Response.json({
        daily: {
          time: ['2026-12-20', '2026-12-21'],
          wave_height_max: sea ? [1.84, null] : [null, null],
          weather_code: [0, 0],
          temperature_2m_min: [25, 25],
          temperature_2m_max: [31, 31],
          uv_index_max: [10.6, 9.2],
        },
      }),
    );
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('해변 파도·자외선 (docs/34 §4.3)', () => {
  it('바다 일정만 부르고, 바다 예보 값이 있는 곳만 남는다 (내륙 바닷가 이름은 빠짐)', async () => {
    const items = [
      item('a', '파통 비치', 7.8961, 98.2964),
      item('b', '바다 횟집', 37.57, 126.98), // 이름은 바다지만 내륙 좌표
      item('c', '센소지', 35.71, 139.79), // 바다 말 없음 → 부르지 않음
    ];
    const { result } = renderHook(() => useSeaWaves(items, '2026-12-20', 'Asia/Bangkok', true));
    await waitFor(() => expect(result.current.size).toBe(1));
    expect(result.current.get('7.90,98.30')).toBe(1.8);
    expect(urls.filter((u) => u.includes('marine-api'))).toHaveLength(2);
    expect(urls.some((u) => u.includes('latitude=35.71'))).toBe(false);
  });

  it('꺼져 있으면 아무것도 부르지 않는다', async () => {
    const { result } = renderHook(() =>
      useSeaWaves([item('a', '파통 비치', 7.9, 98.3)], '2026-12-20', 'Asia/Bangkok', false),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.size).toBe(0);
    expect(urls).toEqual([]);
  });

  it('빈 값은 빼고 소수 첫째 자리로, 예보에는 하루 최고 자외선', async () => {
    expect(
      dailyWaves({ daily: { time: ['2026-12-20', '2026-12-21'], wave_height_max: [0.66, null] } }),
    ).toEqual({ '2026-12-20': 0.7 });
    expect(dailyWaves(null)).toEqual({});
    const f = await getForecast(7.9, 98.3, 'Asia/Bangkok');
    expect(f['2026-12-20']?.uvMax).toBe(11);
  });

  it('줄: 파도와 자외선, 출처만 (판단 문구 없음)', () => {
    render(<SeaNote wave={1.8} uv={11} />);
    expect(screen.getByText('파도 1.8m · 자외선 11 (Open-Meteo)')).toBeInTheDocument();
  });

  it('국내 공식 해수욕장: 기상청 값(번호·날짜만 보냄), 해외·이름 없는 곳은 묻지 않음', async () => {
    const eul = krBeaches().find((b) => b.name === '을왕리 해수욕장')!;
    const today = todayIn('Asia/Seoul');
    const items = [
      item('k', '을왕리 해수욕장', eul.lat, eul.lng),
      item('p', '파통 비치', 7.8961, 98.2964),
    ];
    const { result } = renderHook(() => useKrBeaches(items, today, true));
    await waitFor(() => expect(result.current.size).toBe(1));
    expect(result.current.get('k')?.waterTemp).toBe(10.6);
    const kr = urls.filter((u) => u.startsWith('/api/info/beach-kr'));
    expect(kr).toEqual([`/api/info/beach-kr?num=${eul.num}&date=${today}`]);
  });

  it('꺼져 있으면 기상청도 부르지 않는다', async () => {
    const eul = krBeaches().find((b) => b.name === '을왕리 해수욕장')!;
    renderHook(() =>
      useKrBeaches([item('k', '을왕리 해수욕장', eul.lat, eul.lng)], todayIn('Asia/Seoul'), false),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(urls).toEqual([]);
  });

  it('줄: 기상청 파도·수온이 먼저, 자외선은 Open-Meteo, 물때 한 줄', () => {
    render(
      <SeaNote
        wave={1.8}
        uv={11}
        kr={{
          wave: 0.5,
          waterTemp: 10.6,
          tides: [
            { time: '02:52', type: 'low' },
            { time: '09:11', type: 'high' },
          ],
        }}
      />,
    );
    expect(
      screen.getByText('파도 0.5m · 수온 10.6℃ (기상청) · 자외선 11 (Open-Meteo)'),
    ).toBeInTheDocument();
    expect(screen.getByText('간조 02:52 · 만조 09:11 (기상청 물때)')).toBeInTheDocument();
  });
});
