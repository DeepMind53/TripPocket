import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { todayIn, type Booking, type Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { resetLocalDb } from '../../data/dev';
import { LABS, setLab } from '../../data/labsStore';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { AssigneeSheet } from '../checklist/AssigneeSheet';
import { BagWeightSheet } from '../checklist/BagWeightSheet';
import FxTargetCheck from '../fx/FxTargetCheck';
import { FxTargetSection } from '../fx/FxTargetSection';
import { FlightLabLines } from './FlightLabLines';
import { HeatJpSection } from './HeatJpSection';
import { HkBusEta } from './HkBusEta';
import { NpsSection } from './NpsSection';
import { PollenSection } from './PollenSection';

/** 실험실 아이디어 10개 (2026-12-14) — 꺼져 있으면 아무것도, 켜면 받은 값만 */
let calls: { url: string; body?: unknown }[] = [];
let reply: (url: string) => unknown = () => ({});

beforeEach(async () => {
  await resetLocalDb();
  localStorage.clear();
  calls = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    calls.push({
      url: String(u),
      ...(typeof init?.body === 'string' ? { body: JSON.parse(init.body) as unknown } : {}),
    });
    return Response.json(reply(String(u)));
  });
});
afterEach(() => {
  for (const id of LABS) setLab(id, false, { silent: true });
  vi.unstubAllGlobals();
});

const trip = (cc: string, lat: number, lng: number): Trip =>
  ({
    id: 't1',
    title: '여행',
    destinations: [{ name: '도시', kind: 'city', countryCode: cc, coords: { lat, lng } }],
    startDate: '2026-07-20',
    endDate: '2026-07-24',
    timezone: 'Asia/Tokyo',
    cover: {},
  }) as unknown as Trip;

it('일본 더위 지수: 끄면 없음, 켜면 여행지 좌표만 보내고 날마다 단계', async () => {
  reply = () => ({
    heat: { station: '東京', days: [{ date: '2026-07-21', max: 31.2 }] },
  });
  const { rerender } = render(<HeatJpSection trip={trip('JP', 35.68, 139.76)} />);
  expect(screen.queryByRole('region')).toBeNull();
  setLab('heatJp', true, { silent: true });
  rerender(<HeatJpSection trip={trip('JP', 35.68, 139.76)} />);
  expect(await screen.findByText(/최고 31\.2 · 위험/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '東京 지점 예측' })).toBeInTheDocument();
  expect(calls).toEqual([{ url: '/api/labs/heat-jp', body: { lat: 35.68, lng: 139.76 } }]);
  // 일본이 아니면 묻지 않는다
  calls = [];
  rerender(<HeatJpSection trip={trip('TH', 13.75, 100.5)} />);
  expect(calls).toEqual([]);
});

it('유럽 꽃가루: 보통 이상만 이름, Open-Meteo에 도시 좌표만', async () => {
  setLab('pollenEu', true, { silent: true });
  reply = (u) =>
    u.includes('/api/usage')
      ? {}
      : {
          hourly: {
            time: ['2026-04-12T00:00', '2026-04-13T00:00'],
            birch_pollen: [120, 1],
            grass_pollen: [6, 0],
          },
        };
  render(<PollenSection trip={trip('FR', 48.8566, 2.3522)} />);
  expect(await screen.findByText(/자작나무 높음, 풀 보통/)).toBeInTheDocument();
  expect(screen.getByText(/꽃가루 낮음/)).toBeInTheDocument();
  const om = calls.find((c) => c.url.includes('air-quality-api'))!;
  expect(om.url).toContain('latitude=48.86&longitude=2.35');
});

it('미국 국립공원 알림: 여행지·일정 좌표를 본문으로, 알림 원문과 분류', async () => {
  setLab('npsAlerts', true, { silent: true });
  reply = () => ({
    alerts: [{ park: 'Yosemite', category: 'Park Closure', title: 'Tioga Road closed' }],
  });
  render(<NpsSection trip={trip('US', 37.7456, -119.5936)} />);
  expect(await screen.findByText('Yosemite · 폐쇄')).toBeInTheDocument();
  expect(screen.getByText('Tioga Road closed')).toBeInTheDocument();
  expect(calls[0]).toEqual({
    url: '/api/labs/nps',
    body: { points: [{ lat: 37.746, lng: -119.594 }] },
  });
});

const flight = (over: Partial<Booking>): Booking =>
  ({
    id: 'b1',
    tripId: 't1',
    kind: 'flight',
    title: 'KE',
    start: { date: todayIn('Asia/Seoul'), place: 'ICN 인천' },
    end: { date: todayIn('Asia/Seoul'), place: 'SFO 샌프란시스코' },
    ...over,
  }) as unknown as Booking;

it('항공 예약: 미국 공항 지연·국내 공항 주차장 (켤 때만, 그날만)', async () => {
  reply = (u) =>
    u.includes('us-airports')
      ? {
          delays: [
            { airport: 'SFO', kind: 'groundDelay', avgMin: 65 },
            { airport: 'JFK', kind: 'groundStop' },
          ],
        }
      : {
          lots: [
            { name: 'T1 단기주차장', total: 900, used: 400 },
            { name: 'T2 장기', total: 10, used: 10 },
          ],
        };
  const { rerender } = render(<FlightLabLines booking={flight({})} />);
  expect(calls).toEqual([]);
  setLab('usAirportDelay', true, { silent: true });
  setLab('airportParking', true, { silent: true });
  rerender(<FlightLabLines booking={flight({})} />);
  expect(await screen.findByText('SFO 지상 대기 평균 65분')).toBeInTheDocument();
  expect(screen.queryByText(/JFK/)).toBeNull();
  expect(await screen.findByText('T1 단기주차장 500자리')).toBeInTheDocument();
  expect(screen.getByText('T2 장기 꽉 참')).toBeInTheDocument();
  expect(calls.map((c) => c.url).sort()).toEqual([
    '/api/labs/parking/ICN',
    '/api/labs/us-airports',
  ]);
  // 먼 날 예약은 묻지 않는다
  calls = [];
  rerender(
    <FlightLabLines
      booking={flight({
        start: { date: '2020-01-01', place: 'ICN' },
        end: { date: '2020-01-01', place: 'SFO' },
      })}
    />,
  );
  expect(calls).toEqual([]);
});

it('홍콩 버스: 누를 때만 장소 좌표(약 100m)를 보내고 노선마다 다음 버스', async () => {
  const user = userEvent.setup();
  setLab('hkBus', true, { silent: true });
  reply = () => ({
    eta: {
      stop: '竹園邨總站',
      meters: 120,
      arrivals: [
        { route: '3C', dest: '中港碼頭', min: 0 },
        { route: '1', dest: '尖沙咀碼頭', min: 3 },
      ],
    },
  });
  const { rerender } = render(
    <HkBusEta countryCode="JP" coords={{ lat: 22.34567, lng: 114.19281 }} />,
  );
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<HkBusEta countryCode="HK" coords={{ lat: 22.34567, lng: 114.19281 }} />);
  expect(calls).toEqual([]);
  await user.click(screen.getByRole('button', { name: '근처 버스 도착 보기' }));
  expect(await screen.findByText('竹園邨總站 정류장 · 120m')).toBeInTheDocument();
  expect(screen.getByText('3C번 中港碼頭 · 곧')).toBeInTheDocument();
  expect(screen.getByText('1번 尖沙咀碼頭 · 3분')).toBeInTheDocument();
  expect(calls).toEqual([{ url: '/api/labs/hk-bus', body: { lat: 22.346, lng: 114.193 } }]);
});

/** 준비물 시트는 실제 화면처럼 기기 DB를 읽어 다시 그린다 */
function Packing({ which, tripId }: { which: 'bag' | 'assign'; tripId: string }) {
  const items = useLiveQuery(() => checklistRepo.list(tripId, 'packing'), [tripId]) ?? [];
  return which === 'bag' ? (
    <BagWeightSheet open onOpenChange={() => {}} tripId={tripId} items={items} />
  ) : (
    <AssigneeSheet open onOpenChange={() => {}} tripId={tripId} items={items} shared={false} />
  );
}

async function packingTrip() {
  const t = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-07-20',
    endDate: '2026-07-24',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  await checklistRepo.add(t.id, 'packing', { text: '카메라' });
  await checklistRepo.add(t.id, 'packing', { text: '우산' });
  return t.id;
}

it('짐 무게: 적은 무게를 준비물에 저장하고 모두 더해 한도와 비교', async () => {
  const user = userEvent.setup();
  const tripId = await packingTrip();
  render(<Packing which="bag" tripId={tripId} />);
  await user.type(await screen.findByRole('textbox', { name: '카메라 무게' }), '1.2{Enter}');
  await user.type(screen.getByRole('textbox', { name: '우산 무게' }), '350g{Enter}');
  expect(await screen.findByText('모두 1.6kg · 한도 23kg')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '7kg' }));
  expect(screen.getByText('모두 1.6kg · 한도 7kg')).toBeInTheDocument();
  const rows = await checklistRepo.list(tripId, 'packing');
  expect(rows.map((r) => r.weightG)).toEqual([1200, 350]);
  expect(JSON.parse(localStorage.getItem('tp-bag-limit')!)).toEqual({ [tripId]: 7 });
});

it('준비물 담당: 나·직접 더한 이름으로 정하고 사람마다 개수', async () => {
  const user = userEvent.setup();
  const tripId = await packingTrip();
  render(<Packing which="assign" tripId={tripId} />);
  await user.type(await screen.findByRole('textbox', { name: '다른 이름' }), '민지');
  await user.click(screen.getByRole('button', { name: '이름 더하기' }));
  await user.selectOptions(screen.getByRole('combobox', { name: '카메라 담당' }), '나');
  await user.selectOptions(screen.getByRole('combobox', { name: '우산 담당' }), '민지');
  expect(await screen.findByText('나 1개, 민지 1개')).toBeInTheDocument();
  const rows = await checklistRepo.list(tripId, 'packing');
  expect(rows.map((r) => r.assignee)).toEqual(['나', '민지']);
});

it('환율 목표: 목표 환율만 이 기기에, 앱을 열 때 닿았으면 하루 한 번 알림', async () => {
  const user = userEvent.setup();
  setLab('fxTarget', true, { silent: true });
  render(<FxTargetSection currency="JPY" rate={9.2} />);
  await user.type(screen.getByRole('textbox', { name: '100 JPY당 원' }), '930');
  await user.click(screen.getByRole('button', { name: '알림 저장' }));
  expect(screen.getByText('일본 엔 100 930원 이하')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('tp-fx-targets')!)).toEqual([
    { currency: 'JPY', rate: 930, below: true },
  ]);

  reply = () => ({
    source: 'koreaexim',
    date: '2026-12-14',
    fetchedAt: '2026-12-14T00:00:00.000Z',
    rates: { JPY: 9.2 },
  });
  const { unmount } = render(
    <>
      <FxTargetCheck />
      <Toaster />
    </>,
  );
  expect(await screen.findByText('일본 엔 100 930원 이하가 됐어요')).toBeInTheDocument();
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem('tp-fx-targets')!)[0].notified).toBeTruthy(),
  );
  unmount();
});
