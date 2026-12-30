import { parseBackup, parseSettings, type Trip } from '@trippocket/shared';
import { api } from './api/client';
import { useAuth } from './authStore';
import { db, type AttachmentRow, type PhotoRow } from './db';
import { resetLocalDb } from './dev';
import { attachmentRepo } from './repositories/attachmentRepo';
import { checklistRepo } from './repositories/checklistRepo';
import { dayNoteRepo } from './repositories/dayNoteRepo';
import { itemRepo } from './repositories/itemRepo';
import { tripRepo } from './repositories/tripRepo';
import { queueReview, queuedReviews } from './reviewQueue';
import { syncSpotsTrip, useSavedSpots } from './savedSpots';
import { asCopy } from './services/backupCopy';
import { createBackup, createTripBackup, restoreBackup } from './services/backupService';
import { saveChecklistDraft } from './services/checklistService';
import { saveLocalBackup } from './services/localBackups';
import { runOfflinePrep } from './services/offlinePrep';
import { flushUnshares, movePhoto } from './services/photoShare';
import { countUnsaved } from './unsaved';

/** 2026-12-30 전수검사 묶음 1 (데이터 안전) — 문서·사진·백업이 조용히 사라지거나 되살아나지 않는지 */
beforeEach(async () => {
  localStorage.clear();
  await resetLocalDb();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAuth.setState({ status: 'unknown', me: null });
});

const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const mkTrip = (start = day(1), end = day(3)): Promise<Trip> =>
  tripRepo.create({
    title: '서울',
    destinations: [{ name: '서울', kind: 'city', countryCode: 'KR' }],
    startDate: start,
    endDate: end,
    timezone: 'Asia/Seoul',
    cover: {},
  });
const trip = { id: 't', endDate: '2999-12-31', timezone: 'Asia/Seoul' };
const doc = (over: Partial<AttachmentRow> = {}): AttachmentRow => ({
  id: 'a',
  tripId: 't',
  bookingId: 'b',
  name: 'a.pdf',
  mime: 'application/pdf',
  size: 3,
  blob: new Blob(['abc']),
  createdAt: '2026-12-01T00:00:00.000Z',
  remote: 0,
  ...over,
});
const ok = (text: string) => {
  const p = parseBackup(text);
  if (!p.ok) throw new Error(p.reason);
  return p;
};

describe('예약 문서', () => {
  /** 올리기(POST)는 풀어 줄 때까지 멈춘다 */
  function slowUpload() {
    const calls: { method: string; url: string; body: unknown }[] = [];
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? init.body : undefined });
      if (method === 'POST' && url.endsWith('/bookings/b/attachments')) await gate;
      return Response.json(method === 'GET' ? { attachments: [] } : { ok: true });
    });
    return { calls, release: () => release() };
  }

  it('올리는 사이 지우면 다 올라간 뒤 서버에서도 지운다', async () => {
    const { calls, release } = slowUpload();
    await db.attachments.add(doc());
    const job = attachmentRepo.syncTripNow(trip);
    await vi.waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    await attachmentRepo.remove(doc());
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    release();
    await job;
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([
      '/api/attachments/a',
    ]);
    expect(await db.attachments.count()).toBe(0);
    expect(await db.syncState.get('attachmentDeletes')).toBeUndefined();
  });

  it('올리는 사이 바꾼 이름도 서버에 보낸다', async () => {
    const { calls, release } = slowUpload();
    await db.attachments.add(doc());
    const job = attachmentRepo.syncTripNow(trip);
    await vi.waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    await attachmentRepo.rename(doc(), '여권.pdf');
    release();
    await job;
    expect(calls.find((c) => c.method === 'PATCH')?.body).toBe('{"name":"여권.pdf"}');
  });

  it('오프라인에서 지운 문서는 끝난 여행을 열어도 서버에서 지운다', async () => {
    await db.syncState.put({ key: 'attachmentDeletes', value: ['gone'] });
    const deletes: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') deletes.push(url);
      return Response.json({ ok: true });
    });
    await attachmentRepo.syncTripNow({ ...trip, endDate: '2020-01-01' });
    expect(deletes).toEqual(['/api/attachments/gone']);
  });

  it('서버에 못 물었으면 오프라인 준비를 끝났다고 하지 않는다', async () => {
    const t = await mkTrip();
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    expect(await attachmentRepo.countMissing(t)).toBeNull();
    expect((await runOfflinePrep(t, () => {})).ok).toBe(false);
  });

  it('문서 올리기는 20초에 끊지 않는다', async () => {
    const limits: number[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      limits.push(ms);
      return new AbortController().signal;
    });
    vi.stubGlobal('fetch', async () => Response.json({}));
    await api('/api/trips/t/bookings/b/attachments', { method: 'POST', body: new Blob(['x']) });
    await api('/api/trips/t', { method: 'POST', body: '{}' });
    expect(limits).toEqual([95_000, 20_000]);
  });
});

describe('사진', () => {
  const photo = (over: Partial<PhotoRow> = {}): PhotoRow => ({
    id: 'p',
    tripId: 't',
    itemId: 'i1',
    kind: 'photo',
    blob: new Blob(['x']),
    createdAt: '2026-12-01T00:00:00.000Z',
    ...over,
  });

  it('공유 사진 옮기기를 서버가 못 받으면 공유 표시는 두고 다음에 다시 보낸다', async () => {
    const p = photo({ sharedAt: '2026-12-01T00:00:00.000Z' });
    await db.photos.add(p);
    let up = false;
    const sent: unknown[] = [];
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      if (!up) return Response.json({ code: 'x' }, { status: 400 });
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({});
    });
    await movePhoto(p, 'i2');
    expect(await db.photos.get('p')).toMatchObject({ itemId: 'i2', sharedAt: p.sharedAt });
    up = true;
    await flushUnshares();
    await flushUnshares();
    expect(sent).toEqual([{ itemId: 'i2' }]);
  });

  it('서버 보관이 끝난 여행의 공유 사진은 "이 기기에만 있음"으로 센다', async () => {
    const now = await mkTrip();
    const old = await mkTrip(day(-60), day(-40));
    const sharedAt = '2026-12-01T00:00:00.000Z';
    await db.photos.bulkAdd([
      photo({ id: 'p1', tripId: now.id, sharedAt }),
      photo({ id: 'p2', tripId: old.id, sharedAt }),
    ]);
    expect((await countUnsaved()).photos).toBe(1);
  });
});

describe('백업', () => {
  it('사본으로 합칠 때 따옴표·줄바꿈이 있는 글, "item:" 참조, 여행별 설정도 새 id로 잇는다', async () => {
    const t = await mkTrip();
    const i = await itemRepo.create({
      tripId: t.id,
      date: null,
      kind: 'place',
      title: '"인용"',
      memo: `${t.id}\n둘째 "줄"`,
    });
    await db.settings.put({ key: `checklistCategories:${t.id}`, value: ['서류'] });
    const parsed = ok(JSON.stringify(await createBackup()));
    let n = 0;
    const copy = asCopy(
      {
        ...parsed,
        photos: [{ id: 'p', itemId: i.id, ref: `item:${i.id}` } as never],
      },
      () => `new${n++}`,
    );
    const [trip2, item2] = [copy.data.trips[0]!, copy.data.items[0]! as Record<string, unknown>];
    expect(item2).toMatchObject({
      tripId: trip2.id,
      title: '"인용"',
      memo: `${t.id}\n둘째 "줄"`,
    });
    expect(copy.photos[0]).toMatchObject({ itemId: item2.id, ref: `item:${String(item2.id)}` });
    expect(copy.settings.map((s) => s.key)).toContain(`checklistCategories:${trip2.id}`);
  });

  it('합치기는 지금 설정과 설정 주인을 덮지 않고, 없는 설정만 더한다', async () => {
    await db.settings.bulkPut([
      { key: 'mine', value: '지금' },
      { key: 'settingsOwner', value: 'me' },
    ]);
    const parsed = {
      ...ok(JSON.stringify(await createBackup())),
      settings: [
        { key: 'mine', value: '예전' },
        { key: 'settingsOwner', value: 'other' },
        { key: 'settingsMeta', value: { updatedAt: '2020-01-01', dirty: true } },
        { key: 'added', value: 1 },
      ],
    };
    await restoreBackup(parsed, 'merge');
    const all = Object.fromEntries((await db.settings.toArray()).map((r) => [r.key, r.value]));
    expect(all).toEqual({ mine: '지금', settingsOwner: 'me', added: 1 });
  });

  it('같은 하루 한 줄이 id만 다르면 합치기로 두 번 생기지 않는다', async () => {
    const t = await mkTrip();
    await dayNoteRepo.set(t.id, day(1), '좋았다');
    const file = JSON.parse(JSON.stringify(await createBackup())) as {
      data: { dayNotes: { id: string }[] };
    };
    file.data.dayNotes[0]!.id = '01900000-0000-7000-8000-000000000099';
    await restoreBackup(ok(JSON.stringify(file)), 'merge');
    expect(await db.dayNotes.count()).toBe(1);
  });

  it('여행 파일로 내보낼 때 지운 일정은 넣지 않는다', async () => {
    const t = await mkTrip();
    await itemRepo.create({ tripId: t.id, date: null, kind: 'place', title: '남긴 곳' });
    const del = await itemRepo.create({ tripId: t.id, date: null, kind: 'place', title: '비밀' });
    await itemRepo.softDelete(del.id);
    const file = await createTripBackup(t.id);
    expect((file.data.items as { title: string }[]).map((i) => i.title)).toEqual(['남긴 곳']);
  });

  it('최근 백업을 쓰다 실패하면 빈 파일을 남기지 않는다', async () => {
    const files = new Set(['old.json']);
    const d = {
      getFileHandle: async (name: string, o?: { create?: boolean }) => {
        if (!files.has(name) && !o?.create) throw new DOMException('x', 'NotFoundError');
        files.add(name);
        return {
          createWritable: async () => {
            throw new DOMException('full', 'QuotaExceededError');
          },
        };
      },
      removeEntry: async (name: string) => void files.delete(name),
    };
    vi.stubGlobal('navigator', {
      storage: { getDirectory: async () => ({ getDirectoryHandle: async () => d }) },
    });
    expect(await saveLocalBackup('new.json', '{}')).toBe(false);
    expect(await saveLocalBackup('old.json', '{}')).toBe(false);
    expect([...files]).toEqual(['old.json']);
  });
});

it('끝난 여행을 열어 봐도 지금 여행의 저장 위치는 지우지 않는다', () => {
  const spot = { id: 's' } as never;
  useSavedSpots.setState({ tripId: 'now', spots: [spot] });
  syncSpotsTrip({ id: 'old', startDate: '2026-01-01', endDate: '2026-01-03' }, '2026-06-01');
  expect(useSavedSpots.getState().spots).toEqual([spot]);
  syncSpotsTrip({ id: 'next', startDate: '2026-05-31', endDate: '2026-06-03' }, '2026-06-01');
  expect(useSavedSpots.getState()).toMatchObject({ tripId: 'next', spots: [] });
});

it('저장공간이 차서 후기를 못 적으면 false (화면이 글을 닫지 않게)', () => {
  const input = { itemId: 'i' } as never;
  expect(queueReview(input)).toBe(true);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  expect(queueReview({ itemId: 'j' } as never)).toBe(false);
  expect(queuedReviews()).toHaveLength(1);
});

it('여행 기록을 끄면 옛 설정값 때문에 다시 켜지지 않는다', () => {
  const first = parseSettings({ planPromptV: 1, dayRecap: true });
  expect(first.dayNote).toBe(true);
  expect(parseSettings({ ...first, dayNote: false }).dayNote).toBe(false);
});

it('준비물 저장은 저장된 id를 초안 순서대로 돌려준다 (저장 중 더 고쳐도 두 번 생기지 않게)', async () => {
  const t = await mkTrip();
  const a = await checklistRepo.add(t.id, 'packing', { text: '여권' });
  const { packing } = await saveChecklistDraft(t.id, {
    packing: [
      { text: '새 것', checked: false },
      { id: a.id, text: '여권', checked: true },
    ],
    todo: [],
    categories: [],
  });
  expect(packing[1]).toBe(a.id);
  expect((await db.checklistItems.get(packing[0]!))?.text).toBe('새 것');
});
