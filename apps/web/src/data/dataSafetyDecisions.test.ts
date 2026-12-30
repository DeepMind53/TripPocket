import { parseBackup, type Trip } from '@trippocket/shared';
import { deleteAccount, logout, useAuth } from './authStore';
import { db, type PhotoRow } from './db';
import { resetLocalDb } from './dev';
import { placeBookingsInPlan } from './bookingPlanner';
import { bookingRepo } from './repositories/bookingRepo';
import { checklistRepo } from './repositories/checklistRepo';
import { dayNoteRepo } from './repositories/dayNoteRepo';
import { itemRepo } from './repositories/itemRepo';
import { trashRepo } from './repositories/trashRepo';
import { tripRepo } from './repositories/tripRepo';
import { createBackup, deletedInFile, restoreBackup } from './services/backupService';
import { collectTripFiles } from './services/photoDownload';
import { chooseAccountData, foreignOwner, pendingCount, syncNow } from './sync/syncEngine';
import { medsChunks, updateTravelProfile, useTravelProfile } from './travelProfile';
import { setTripRoles } from './tripRoles';
import { useToastStore } from '../shared/ui/toastStore';

/** 전수검사 묶음 1의 보류 항목을 추천대로 적용한 것 (2026-12-30 사용자 결정) */
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const U1 = '11111111-1111-7111-8111-111111111111';
const U2 = '22222222-2222-7222-8222-222222222222';
const tokyo = {
  title: '도쿄',
  destinations: [],
  startDate: '2026-11-01',
  endDate: '2026-11-03',
  timezone: 'Asia/Tokyo',
  cover: {},
};
const mk = (over = {}): Promise<Trip> => tripRepo.create({ ...tokyo, ...over });
const ok = (text: string) => {
  const p = parseBackup(text);
  if (!p.ok) throw new Error(p.reason);
  return p;
};
const signIn = (id: string) =>
  useAuth.setState({ status: 'user', me: { id, nickname: 'n', createdAt: '', providers: [] } });

beforeEach(async () => {
  localStorage.clear();
  await resetLocalDb();
  setTripRoles({});
  signIn(U1);
  await db.syncState.put({ key: 'userId', value: U1 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAuth.setState({ status: 'unknown', me: null });
});

interface Sent {
  table: string;
  record: { id: string; title?: string; deletedAt?: string };
  baseRev: number | null;
}
/** 가짜 서버 */
function server(o: {
  changes?: { table: string; record: object }[];
  roles?: Record<string, string>;
  restoredAt?: number;
  reject?: (c: Sent) => object | undefined;
}) {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/push')) {
      const applied: object[] = [];
      const rejected: object[] = [];
      for (const c of (JSON.parse(String(init?.body)) as { changes: Sent[] }).changes) {
        sent.push(c);
        const no = o.reject?.(c);
        if (no) rejected.push({ table: c.table, id: c.record.id, ...no });
        else {
          applied.push({ table: c.table, id: c.record.id, rev: 99 });
          // 새 여행을 올리면 주인이 된다
          if (c.table === 'trips' && o.roles) o.roles[c.record.id] ??= 'owner';
        }
      }
      return Response.json({ applied, rejected });
    }
    if (url.includes('/pull')) {
      const since = new URL(url, 'http://x').searchParams.get('since');
      return Response.json({
        changes: since === '0' ? (o.changes ?? []) : [],
        nextRev: 50,
        hasMore: false,
        ...(o.roles ? { roles: o.roles } : {}),
        ...(o.restoredAt ? { restoredAt: o.restoredAt } : {}),
      });
    }
    return Response.json({});
  });
  return sent;
}
const synced = (id: string, over = {}) =>
  db.trips.update(id, { dirty: 0, rev: 5, ...over } as never);

describe('동기화', () => {
  it('서버가 거부하며 지금 내용을 주면 그것으로 되돌리고 한 번 알린다', async () => {
    const trip = await mk();
    server({
      reject: (c) => ({ reason: 'forbidden', current: { ...c.record, title: '서버 것', rev: 8 } }),
    });
    await syncNow();
    expect(await db.trips.get(trip.id)).toMatchObject({ title: '서버 것', rev: 8, dirty: 0 });
    expect(JSON.stringify(useToastStore.getState().items)).toContain('서버 내용으로 되돌렸어요');
  });

  it('내 역할 표에 없는 남의 여행은 정리하고, 이 기기에서 만든 여행은 남긴다', async () => {
    const left = await mk();
    await synced(left.id);
    const mine = await mk({ title: '새 여행' });
    server({ roles: {} });
    await syncNow();
    expect(await db.trips.get(left.id)).toBeUndefined();
    expect(await db.trips.get(mine.id)).toBeDefined();
  });

  it('서버를 백업으로 되돌리면 이미 올린 것도 비교해 다시 올린다 — 남의 여행은 지우지도 올리지도 않는다', async () => {
    const mine = await mk();
    const theirs = await mk({ title: '남의 여행' });
    await synced(mine.id);
    await synced(theirs.id);
    setTripRoles({ [mine.id]: 'owner', [theirs.id]: 'editor' } as never);
    await db.syncState.put({ key: 'lastRev', value: 40 });
    const sent = server({ roles: {}, restoredAt: 123 });
    await syncNow();
    expect(sent.map((c) => [c.record.id, c.baseRev])).toEqual([[mine.id, 5]]);
    expect(await db.trips.get(theirs.id)).toBeDefined();
    expect(await pendingCount()).toBe(0);
  });

  it('앱이 채운 좌표는 서버 쪽이 바뀌었으면 양보한다', async () => {
    const trip = await mk();
    await synced(trip.id);
    const item = await itemRepo.create({
      tripId: trip.id,
      date: null,
      kind: 'place',
      title: '센소지',
    });
    await db.items.update(item.id, { dirty: 0, rev: 5 } as never);
    await itemRepo.fill(item.id, { place: { coords: { lat: 1, lng: 2 } } });
    const { dirty: _d, ...row } = (await db.items.get(item.id))!;
    const sent = server({
      changes: [{ table: 'items', record: { ...row, title: '일행이 고침', rev: 9 } }],
      roles: { [trip.id]: 'owner' },
    });
    await syncNow();
    expect((await db.items.get(item.id))?.title).toBe('일행이 고침');
    expect(sent).toEqual([]);
  });

  it('앱이 채운 좌표는 서버가 그대로면 올라간다', async () => {
    const trip = await mk();
    await synced(trip.id);
    const item = await itemRepo.create({
      tripId: trip.id,
      date: null,
      kind: 'place',
      title: '센소지',
    });
    await db.items.update(item.id, { dirty: 0, rev: 5 } as never);
    await itemRepo.fill(item.id, { place: { coords: { lat: 1, lng: 2 } } });
    const sent = server({ roles: { [trip.id]: 'owner' } });
    await syncNow();
    expect(sent.map((c) => c.record.id)).toEqual([item.id]);
    expect(await pendingCount()).toBe(0);
  });
});

describe('계정', () => {
  it('다른 계정에서 받은 여행은 새 id 사본으로 올린다 — 내가 멤버인 여행은 그대로', async () => {
    const theirs = await mk();
    const both = await mk({ title: '함께' });
    await synced(theirs.id);
    await synced(both.id);
    await itemRepo.create({ tripId: theirs.id, date: null, kind: 'place', title: '센소지' });
    await db.photos.add({
      id: 'p',
      tripId: theirs.id,
      itemId: 'i',
      kind: 'photo',
      blob: new Blob(['a']),
      createdAt: '',
      sharedAt: 'x',
    } as PhotoRow);
    await logout(false);
    signIn(U2);
    expect(await foreignOwner(U2)).toBe(U1);
    expect(await foreignOwner(U1)).toBeNull();
    server({ roles: { [both.id]: 'editor' } });
    await chooseAccountData(U2, 'upload');
    const trips = await db.trips.toArray();
    const copy = trips.find((x) => x.title === '도쿄')!;
    expect(trips).toHaveLength(2);
    expect(copy.id).not.toBe(theirs.id);
    expect(trips.some((x) => x.id === both.id)).toBe(true);
    expect((await db.items.toArray()).map((i) => i.tripId)).toEqual([copy.id]);
    const photo = (await db.photos.get('p'))!;
    expect(photo.tripId).toBe(copy.id);
    expect(photo.sharedAt).toBeUndefined();
  });

  it('[지우기]로 로그아웃·탈퇴하면 개인정보와 여행 기기 값도 지운다', async () => {
    vi.stubGlobal('fetch', async () => Response.json({}));
    for (const leave of [() => logout(true), () => deleteAccount(true)]) {
      signIn(U1);
      await mk();
      updateTravelProfile({ meds: '타이레놀' });
      localStorage.setItem('tp-lodging-recent', '[]');
      await leave();
      expect(await db.trips.count()).toBe(0);
      expect(useTravelProfile.getState().meds).toBe('');
      expect(localStorage.getItem('tp-travel-profile')).toBeNull();
      expect(localStorage.getItem('tp-lodging-recent')).toBeNull();
    }
  });
});

describe('백업', () => {
  it('못 읽는 행은 빼고 수를 알린다. 여행을 못 읽으면 그 안의 것도', async () => {
    const good = await mk();
    const bad = await mk({ title: '오사카' });
    await itemRepo.create({ tripId: good.id, date: null, kind: 'place', title: '센소지' });
    await itemRepo.create({ tripId: bad.id, date: null, kind: 'place', title: '오사카성' });
    const file = JSON.parse(JSON.stringify(await createBackup())) as {
      data: { trips: { id: string; title: unknown }[] };
    };
    file.data.trips.find((x) => x.id === bad.id)!.title = 1;
    const p = ok(JSON.stringify(file));
    expect(p.data.trips.map((x) => x.id)).toEqual([good.id]);
    expect(p.data.items).toHaveLength(1);
    expect(p.skipped).toBe(2);
  });

  it('전체 바꾸기: 지운 여행을 되살리면 서버의 삭제를 이기고, 지운 채로면 삭제가 남는다', async () => {
    const trip = await mk();
    const p = ok(JSON.stringify(await createBackup()));
    await tripRepo.softDelete(trip.id);
    const ids = await deletedInFile(p);
    expect(ids).toEqual([trip.id]);

    await restoreBackup(p, 'replace', { ids, revive: false });
    expect((await db.trips.get(trip.id))?.deletedAt).toBeDefined();

    await restoreBackup(p, 'replace', { ids, revive: true });
    const gone = {
      ...tokyo,
      id: trip.id,
      createdAt: ago(1),
      updatedAt: new Date(Date.now() + DAY).toISOString(),
      deletedAt: ago(0),
      rev: 9,
    };
    const sent = server({
      changes: [{ table: 'trips', record: gone }],
      roles: { [trip.id]: 'owner' },
    });
    await syncNow();
    expect(sent).toMatchObject([{ record: { id: trip.id }, baseRev: null }]);
    expect(sent[0]!.record).not.toHaveProperty('revive');
    expect((await db.trips.get(trip.id))?.deletedAt).toBeUndefined();
  });

  it('다른 계정 파일은 전체 바꾸기에서도 새 id 사본', async () => {
    const trip = await mk();
    const p = ok(JSON.stringify(await createBackup()));
    signIn(U2);
    await restoreBackup(p, 'replace');
    const [copy] = await db.trips.toArray();
    expect(copy?.title).toBe('도쿄');
    expect(copy?.id).not.toBe(trip.id);
  });

  it('예전 백업의 방문 표시는 계정마다 다른 id, 같은 계정은 늘 같은 id', async () => {
    const trip = await mk();
    const item = await itemRepo.create({
      tripId: trip.id,
      date: null,
      kind: 'place',
      title: '센소지',
    });
    const file = JSON.parse(JSON.stringify(await createBackup())) as {
      exportedBy?: string;
      data: { items: { visit?: string }[] };
    };
    delete file.exportedBy;
    file.data.items[0]!.visit = 'visited';
    const ids: string[] = [];
    for (const u of [U1, U1, U2]) {
      signIn(u);
      await db.itemMarks.clear();
      await restoreBackup(ok(JSON.stringify(file)), 'merge');
      ids.push((await db.itemMarks.toArray())[0]!.id);
    }
    expect(ids[0]).toBe(ids[1]);
    expect(new Set([...ids, item.id]).size).toBe(3);
    // 다시 백업해도 형식이 맞는다
    expect(ok(JSON.stringify(await createBackup())).skipped).toBe(0);
  });
});

describe('기록', () => {
  it('7일은 서버가 삭제를 받은 때부터 센다', async () => {
    const trip = await mk();
    await synced(trip.id, { deletedAt: ago(10), deletedSeenAt: ago(1) });
    await trashRepo.purge();
    expect(await db.trips.get(trip.id)).toBeDefined();
    await synced(trip.id, { deletedSeenAt: ago(8) });
    await trashRepo.purge();
    expect(await db.trips.get(trip.id)).toBeUndefined();
  });

  it('하루 한 줄: 두 기기가 따로 쓴 글을 이어 보이고, 고치면 하나로 모은다', async () => {
    const trip = await mk();
    const base = { tripId: trip.id, date: '2026-11-01', updatedAt: ago(1), dirty: 0 as const };
    await db.dayNotes.bulkAdd([
      { ...base, id: U2, text: '저녁은 라멘', createdAt: ago(1) },
      { ...base, id: U1, text: '비가 왔다', createdAt: ago(2) },
    ]);
    expect((await dayNoteRepo.listByTrip(trip.id)).map((n) => n.text)).toEqual([
      '비가 왔다 저녁은 라멘',
    ]);
    await dayNoteRepo.set(trip.id, '2026-11-01', '비가 왔다 저녁은 우동');
    expect(await db.dayNotes.filter((n) => !n.deletedAt).count()).toBe(1);
    const long = '가'.repeat(100);
    await dayNoteRepo.set(trip.id, '2026-11-01', `${long} ${'나'.repeat(100)}`);
    const [joined] = await dayNoteRepo.listByTrip(trip.id);
    expect(joined?.text).toBe(`${long} ${'나'.repeat(100)}`);
  });

  it('준비물 편집을 연 사이 들어온 항목은 저장해도 남는다', async () => {
    const trip = await mk();
    const [old] = await checklistRepo.applyDraft(trip.id, 'packing', [
      { text: '여권', group: '서류', checked: false } as never,
    ]);
    const [late] = await checklistRepo
      .applyDraft(trip.id, 'packing', [
        { id: old, text: '여권', group: '서류', checked: false } as never,
        { text: '우산', group: '기타', checked: false } as never,
      ])
      .then((ids) => ids.slice(1));
    await checklistRepo.applyDraft(trip.id, 'packing', [], new Set([old!]));
    const left = await db.checklistItems.filter((r) => !r.deletedAt).primaryKeys();
    expect(left).toEqual([late]);
  });

  it('예약 메모만 고치면 일정에서 바꾼 시각을 되돌리지 않는다', async () => {
    const trip = await mk();
    const label = (s: string) => s;
    const b = await bookingRepo.create({
      tripId: trip.id,
      kind: 'restaurant',
      title: '스시',
      start: { date: '2026-11-01', time: '18:00' },
    });
    await placeBookingsInPlan(trip.id, label, label, label);
    const [item] = await itemRepo.listByTrip(trip.id);
    await itemRepo.update(item!.id, { startTime: '19:00' });
    const { syncBookingToPlan } = await import('./bookingPlanner');
    const memo = await bookingRepo.update(b.id, { memo: '창가' });
    await syncBookingToPlan(memo.id, label, label, label, false, b);
    expect((await itemRepo.get(item!.id))?.startTime).toBe('19:00');
    await bookingRepo.update(b.id, { start: { date: '2026-11-02', time: '18:30' } });
    await syncBookingToPlan(b.id, label, label, label, false, memo);
    expect((await itemRepo.get(item!.id))?.date).toBe('2026-11-02');
  });

  it('받지 못한 공유 사진은 수를 알린다', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('bad') ? new Response('', { status: 500 }) : new Response('x'),
    );
    const r = await collectTripFiles('t', '도쿄', [
      { id: 'good', mine: false } as never,
      { id: 'bad', mine: false } as never,
    ]);
    expect([r.files.length, r.missed]).toEqual([1, 1]);
  });

  it('긴 약 목록은 빠짐없이 100자 안쪽 토막으로 나뉜다', () => {
    const meds = Array.from({ length: 20 }, (_, i) => `약이름${i} 500mg`).join(', ');
    const parts = medsChunks(meds);
    expect(parts.every((p) => p.length <= 100)).toBe(true);
    expect(parts.join(' ')).toBe(meds);
  });
});
