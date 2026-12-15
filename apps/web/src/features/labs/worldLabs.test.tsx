import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { todayIn, type Booking } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { resetLocalDb } from '../../data/dev';
import { LABS, setLab } from '../../data/labsStore';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { AssigneeSheet } from '../checklist/AssigneeSheet';
import FxTargetCheck from '../fx/FxTargetCheck';
import { FxTargetSection } from '../fx/FxTargetSection';
import { FlightLabLines } from './FlightLabLines';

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

it('항공 예약: 국내 공항 주차장 (늘 켜짐, 그날만)', async () => {
  reply = () => ({
    lots: [
      { name: 'T1 단기주차장', total: 900, used: 400 },
      { name: 'T2 장기', total: 10, used: 10 },
    ],
  });
  const { rerender } = render(<FlightLabLines booking={flight({})} />);
  expect(await screen.findByText('T1 단기주차장 500자리')).toBeInTheDocument();
  expect(screen.getByText('T2 장기 꽉 참')).toBeInTheDocument();
  expect(calls.map((c) => c.url)).toEqual(['/api/labs/parking/ICN']);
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

/** 준비물 시트는 실제 화면처럼 기기 DB를 읽어 다시 그린다 */
function Packing({ tripId }: { tripId: string }) {
  const items = useLiveQuery(() => checklistRepo.list(tripId, 'packing'), [tripId]) ?? [];
  return (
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

it('준비물 담당: 나·직접 더한 이름으로 정하고 사람마다 개수', async () => {
  const user = userEvent.setup();
  const tripId = await packingTrip();
  render(<Packing tripId={tripId} />);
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
  // 이하/이상은 한 버튼 토글 (2026-12-14)
  await user.click(screen.getByRole('button', { name: '이하, 눌러서 바꾸기' }));
  await user.click(screen.getByRole('button', { name: '이상, 눌러서 바꾸기' }));
  await user.click(screen.getByRole('button', { name: '저장' }));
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
