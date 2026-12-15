import { render, screen, waitFor } from '@testing-library/react';
import { addDays, todayIn } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { LABS, setLab } from '../../data/labsStore';
import { resetUsageFlags } from '../../data/api/usage';
import { FxYearRangeLine } from '../fx/FxYearRange';
import { ClimateOddsLine } from '../weather/ClimateOddsLine';
import { ClimateOddsSample } from './samples/ClimateOddsSample';
import { FxYearRangeSample } from './samples/FxYearRangeSample';

/** 실험실 3차: 먼 날 비 확률·1년 중 지금 환율 (2026-12-15) */
let urls: string[] = [];
let reply: (url: string) => unknown = () => ({});
beforeEach(async () => {
  await resetLocalDb();
  resetUsageFlags();
  urls = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return Response.json(reply(String(u)));
  });
});
afterEach(() => {
  for (const id of LABS) setLab(id, false, { silent: true });
  vi.unstubAllGlobals();
});

const external = (host: string) => urls.filter((u) => u.includes(host));

/** 해마다 7일: 앞 2일은 비(5mm), 낮 24° 밤 17° */
const archive = (url: string) => {
  const start = new URL(url).searchParams.get('start_date') ?? '';
  return {
    daily: {
      time: Array(7).fill(start),
      precipitation_sum: [5, 5, 0, 0, 0, 0.5, 0],
      temperature_2m_max: Array(7).fill(24),
      temperature_2m_min: Array(7).fill(17),
    },
  };
};

it('먼 날 비 확률: 끄면 묻지 않고, 켜면 먼 날만 지난 10년 요약 (좌표는 소수 둘째 자리)', async () => {
  reply = (u) => (u.includes('archive-api') ? archive(u) : {});
  const tz = 'Asia/Tokyo';
  const today = todayIn(tz);
  const far = [addDays(today, 40), addDays(today, 41)];
  const coords = { lat: 35.68123, lng: 139.76712 };
  const { rerender, container } = render(<ClimateOddsLine coords={coords} tz={tz} dates={far} />);
  expect(container).toBeEmptyDOMElement();
  expect(external('open-meteo')).toEqual([]);

  setLab('climateOdds', true, { silent: true });
  rerender(<ClimateOddsLine coords={coords} tz={tz} dates={far} />);
  expect(await screen.findByText('비 온 날 29% · 낮 24° 밤 17°')).toBeInTheDocument();
  expect(screen.getByText('지난 10년 같은 때')).toBeInTheDocument();
  const asked = external('archive-api');
  expect(asked).toHaveLength(10);
  expect(asked[0]).toContain('latitude=35.68&longitude=139.77');
  expect(asked[0]).toContain('precipitation_sum');

  // 기기에 저장해 다시 묻지 않는다
  urls = [];
  const again = render(<ClimateOddsLine coords={coords} tz={tz} dates={far} />);
  await waitFor(() => expect(again.getAllByText('비 온 날 29% · 낮 24° 밤 17°')).toHaveLength(1));
  expect(external('archive-api')).toEqual([]);
});

it('먼 날 비 확률: 예보 안쪽 날뿐이면 아무것도 묻지 않는다', async () => {
  setLab('climateOdds', true, { silent: true });
  const today = todayIn('Asia/Seoul');
  const { container } = render(
    <ClimateOddsLine
      coords={{ lat: 37.5, lng: 127 }}
      tz="Asia/Seoul"
      dates={[today, addDays(today, 3)]}
    />,
  );
  await new Promise((r) => setTimeout(r, 30));
  expect(container).toBeEmptyDOMElement();
  expect(external('open-meteo')).toEqual([]);
});

it('1년 중 지금 환율: 끄면 숨기고, 켜면 100엔 기준 자리 · 없는 통화는 묻지 않는다', async () => {
  // 40일 동안 오르기만 함 → 마지막 날이 1년 중 가장 높음
  const rates: Record<string, { JPY: number }> = {};
  for (let i = 0; i < 40; i++) rates[addDays('2026-01-01', i)] = { JPY: 1 / (9 + i * 0.01) };
  reply = (u) => (u.includes('frankfurter') ? { rates } : {});
  const { rerender, container } = render(<FxYearRangeLine currency="JPY" />);
  expect(container).toBeEmptyDOMElement();
  expect(external('frankfurter')).toEqual([]);

  setLab('fxYearRange', true, { silent: true });
  rerender(<FxYearRangeLine currency="JPY" />);
  expect(await screen.findByText('지난 1년 중 높은 편 · 상위 3%')).toBeInTheDocument();
  expect(screen.getByText('최저 900원')).toBeInTheDocument();
  expect(screen.getByText('최고 939원')).toBeInTheDocument();
  expect(external('frankfurter')[0]).toMatch(/v1\/\d{4}-\d{2}-\d{2}\.\.\?base=KRW&symbols=JPY$/);

  urls = [];
  rerender(<FxYearRangeLine currency="TWD" />);
  await new Promise((r) => setTimeout(r, 30));
  expect(container).toBeEmptyDOMElement();
  expect(external('frankfurter')).toEqual([]);
});

it('샘플: 네트워크 없이 예시를 그린다', () => {
  render(
    <>
      <ClimateOddsSample />
      <FxYearRangeSample />
    </>,
  );
  expect(screen.getByText('비 온 날 30% · 낮 24° 밤 17°')).toBeInTheDocument();
  expect(screen.getByText('지난 1년 중 낮은 편 · 하위 20%')).toBeInTheDocument();
  expect(urls).toEqual([]);
});
