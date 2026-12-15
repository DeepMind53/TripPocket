import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { addDays, todayIn, type ItineraryItem } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { FxTrend } from '../fx/FxTrend';
import { fxTone } from '../../domain/labTrend';
import { CrowdNote } from '../itinerary/CrowdNote';
import { resetKrCrowdMemo, useKrCrowdDays } from '../itinerary/useKrCrowd';
import { FxTrendSample, QuietDaySample } from './samples/TrendSamples';

/** 실험실 2차: 환율 2주 흐름·더 한산한 날 (2026-12-14) */
let urls: string[] = [];
let reply: (url: string) => unknown = () => ({});
beforeEach(async () => {
  await resetLocalDb();
  resetKrCrowdMemo();
  urls = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return Response.json(reply(String(u)));
  });
});
afterEach(() => {
  setLab('fxTrend', false, { silent: true });
  setLab('quietDay', false, { silent: true });
  vi.unstubAllGlobals();
});

it('환율 2주 흐름: 끄면 묻지 않고, 켜면 표시 단위(엔 100)로 첫날 대비 ▲', async () => {
  reply = () => ({
    days: [
      { date: '2026-12-01', rate: 9.1 },
      { date: '2026-12-02', rate: 9.3 },
    ],
  });
  const { rerender, container } = render(<FxTrend currency="JPY" />);
  expect(container).toBeEmptyDOMElement();
  expect(urls).toEqual([]);
  setLab('fxTrend', true, { silent: true });
  rerender(<FxTrend currency="JPY" />);
  const day = await screen.findByText('100엔 어제보다 +20.0원 (+2.2%)');
  // 2.2% 오름 → 파랑 20%
  expect(day.getAttribute('style')).toContain('var(--color-primary) 20%');
  expect(screen.getByText('2주 최고대비 0.0원(0.0%)').getAttribute('style')).toBeNull();
  expect(screen.getByText('2주 최저대비 +20.0원(+2.2%)')).toBeInTheDocument();
  expect(screen.queryByText(/2주일 통계치/)).toBeNull();
  expect(urls).toEqual(['/api/labs/fx-trend/JPY']);
  // 원화는 없음
  urls = [];
  rerender(<FxTrend currency="KRW" />);
  expect(urls).toEqual([]);
});

it('환율 2주 흐름: 하루치뿐이면 그리지 않는다', async () => {
  setLab('fxTrend', true, { silent: true });
  reply = () => ({ days: [{ date: '2026-12-01', rate: 1400 }] });
  const { container } = render(<FxTrend currency="USD" />);
  await waitFor(() => expect(urls).toHaveLength(1));
  expect(container.querySelector('section')).toBeNull();
});

const spot = {
  id: 'a',
  kind: 'place',
  title: '경복궁',
  place: { name: '경복궁', address: '서울특별시 종로구 사직로 161' },
} as unknown as ItineraryItem;

it('더 한산한 날: 여행 기간 안 이날 말고 15 이상 낮은 날, 기간을 안 주면 없음', async () => {
  const today = todayIn('Asia/Seoul');
  const d1 = addDays(today, 1);
  const d2 = addDays(today, 2);
  const d9 = addDays(today, 9);
  reply = () => ({
    crowd: { days: [today, d1, d2, d9], spots: [{ name: '경복궁', rates: [90, 60, 45, 5] }] },
  });
  const { result } = renderHook(() =>
    useKrCrowdDays([spot], today, '서울', true, { from: today, to: d2 }),
  );
  await waitFor(() => expect(result.current.rates.get('a')).toBe(90));
  expect(result.current.quiet.get('a')).toEqual({ date: d2, rate: 45 });
  const plain = renderHook(() => useKrCrowdDays([spot], today, '서울', true));
  await waitFor(() => expect(plain.result.current.rates.get('a')).toBe(90));
  expect(plain.result.current.quiet.size).toBe(0);
});

it('더 한산한 날 한 줄과 샘플', () => {
  render(<CrowdNote rate={80} quiet={{ date: '2026-12-18', rate: 40 }} />);
  expect(screen.getByText('12월 18일이 더 한산해요 (40%)')).toBeInTheDocument();
  render(<QuietDaySample />);
  render(<FxTrendSample />);
  expect(screen.getByText(/100엔 어제보다/)).toBeInTheDocument();
});

it('환율 글자색: 내리면 빨강·오르면 파랑, 1%마다 10%씩 진하게, 10%부터 가장 진함', () => {
  expect(fxTone(-1, 0.9, 'B')).toBeUndefined();
  expect(fxTone(-1, 3.4, 'B')).toBe('color-mix(in srgb, var(--color-danger) 30%, B)');
  expect(fxTone(1, 7, 'B')).toBe('color-mix(in srgb, var(--color-primary) 70%, B)');
  expect(fxTone(-1, 15, 'B')).toBe('color-mix(in srgb, var(--color-danger) 100%, B)');
});
