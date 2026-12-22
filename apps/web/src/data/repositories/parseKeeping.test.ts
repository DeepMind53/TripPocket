import { resetLocalDb, seedSampleTrip } from '../dev';
import { db } from '../db';
import { itemRepo } from './itemRepo';
import { tripRepo } from './tripRepo';
import { parseKeeping } from './parseKeeping';
import { ItineraryItemSchema } from '@trippocket/shared';

beforeEach(async () => {
  await resetLocalDb();
});

it('아는 칸은 검사하고, 모르는 칸은 남기고, undefined는 뺀다', () => {
  const base = {
    id: '0190a0a0-0000-7000-8000-000000000001',
    tripId: '0190a0a0-0000-7000-8000-000000000002',
    date: null,
    order: 'a0',
    kind: 'place',
    title: '센소지',
    createdAt: '2026-12-22T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z',
  };
  const out = parseKeeping(ItineraryItemSchema, { ...base, future: 1, memo: undefined }) as Record<
    string,
    unknown
  >;
  expect(out.future).toBe(1);
  expect('memo' in out).toBe(false);
  expect(() => parseKeeping(ItineraryItemSchema, { ...base, title: '' })).toThrow();
});

it('옛 앱이 고쳐도 새 버전에서 추가된 칸(예: 예약 완료)이 지워지지 않는다 (2026-12-22)', async () => {
  const tripId = await seedSampleTrip();
  const item = (await itemRepo.listByTrip(tripId))[0]!;
  // 이 앱 스키마가 모르는 칸이 서버에서 내려온 행
  await db.items.update(item.id, { futureField: 'keep' } as never);
  await db.trips.update(tripId, { futureField: 'keep' } as never);
  await itemRepo.update(item.id, { memo: '메모' });
  await tripRepo.update(tripId, { title: '새 이름' });
  expect(((await db.items.get(item.id)) as unknown as Record<string, unknown>).futureField).toBe(
    'keep',
  );
  expect(((await db.trips.get(tripId)) as unknown as Record<string, unknown>).futureField).toBe(
    'keep',
  );
});
