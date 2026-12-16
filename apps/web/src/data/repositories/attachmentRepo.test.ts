import { db, type AttachmentRow } from '../db';
import { resetLocalDb } from '../dev';
import { attachmentRepo } from './attachmentRepo';

const trip = { id: 't', endDate: '2999-12-31', timezone: 'Asia/Seoul' };
const row = (id: string, remote: 0 | 1): AttachmentRow => ({
  id,
  tripId: 't',
  bookingId: 'b',
  name: `${id}.pdf`,
  mime: 'application/pdf',
  size: 3,
  blob: new Blob(['abc']),
  createdAt: '2026-12-01T00:00:00.000Z',
  remote,
});

beforeEach(async () => {
  await resetLocalDb();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('예약 문서 서버와 맞추기', () => {
  it('오프라인에서 지운 문서는 다시 받지 않고, 연결되면 서버에서도 지운다', async () => {
    await db.attachments.add(row('a', 1));
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    await attachmentRepo.remove(row('a', 1));

    const deletes: string[] = [];
    let serverHas = true;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        deletes.push(url);
        serverHas = false;
        return Response.json({ ok: true });
      }
      if (url.endsWith('/attachments'))
        return Response.json({
          attachments: serverHas
            ? [
                {
                  id: 'a',
                  tripId: 't',
                  bookingId: 'b',
                  name: 'a.pdf',
                  mime: 'application/pdf',
                  size: 3,
                  createdAt: 'x',
                },
              ]
            : [],
        });
      return new Response('abc');
    });
    await attachmentRepo.syncTrip(trip, { force: true });
    expect(deletes).toEqual(['/api/attachments/a']);
    expect(await db.attachments.get('a')).toBeUndefined();
  });

  it('서버 목록을 묻는 사이 막 올린 문서는 지우지 않는다', async () => {
    await db.attachments.add(row('n', 0));
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return Response.json({ id: 'n' });
      if (url.endsWith('/attachments')) {
        // 목록을 받는 사이 다른 곳(붙이기)이 올려 remote가 됨 — 목록에는 아직 없음
        await db.attachments.update('n', { remote: 1 });
        return Response.json({ attachments: [] });
      }
      return new Response('abc');
    });
    await attachmentRepo.syncTrip(trip, { force: true });
    expect(await db.attachments.get('n')).toBeDefined();
  });

  it('오프라인에서 바꾼 이름은 기억했다가 연결되면 서버에도 바꾼다 (docs/35 A8)', async () => {
    await db.attachments.add(row('a', 1));
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    await attachmentRepo.rename(row('a', 1), '첫 이름');
    await attachmentRepo.rename(row('a', 1), '1일차 바우처');
    expect((await db.attachments.get('a'))?.name).toBe('1일차 바우처');

    const patches: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        patches.push(`${url} ${String(init.body)}`);
        return Response.json({ ok: true });
      }
      if (url.endsWith('/attachments'))
        return Response.json({
          attachments: [
            {
              id: 'a',
              tripId: 't',
              bookingId: 'b',
              name: 'a.pdf',
              mime: 'application/pdf',
              size: 3,
              createdAt: 'x',
            },
          ],
        });
      return new Response('abc');
    });
    await attachmentRepo.syncTrip(trip, { force: true });
    // 마지막 이름만 한 번
    expect(patches).toEqual(['/api/attachments/a {"name":"1일차 바우처"}']);
    expect((await db.attachments.get('a'))?.name).toBe('1일차 바우처');
    await attachmentRepo.syncTrip(trip, { force: true });
    expect(patches).toHaveLength(1);
  });

  it('받은 문서는 서버에 알리고, 서버에만 있는 문서 수를 센다 (docs/35 B10)', async () => {
    await db.attachments.add(row('a', 1));
    const posts: string[] = [];
    const list = (ids: string[]) =>
      Response.json({
        attachments: ids.map((id) => ({
          id,
          tripId: 't',
          bookingId: 'b',
          name: `${id}.pdf`,
          mime: 'application/pdf',
          size: 3,
          createdAt: 'x',
        })),
      });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.endsWith('/received')) {
        posts.push(String(init?.body));
        return Response.json({ ok: true });
      }
      if (url.endsWith('/attachments')) return list(['a', 'b']);
      return Response.error();
    });
    expect(await attachmentRepo.missingRemote({ id: 't' })).toBe(1);
    await attachmentRepo.syncTrip(trip, { force: true });
    expect(posts[0]).toBe('{"ids":["a"]}');
  });

  it('서버가 끝난 여행이라 정리한 문서는 지우지 않고, 동행이 지운 문서는 지운다 (2026-12-16 F06)', async () => {
    await db.attachments.add(row('kept', 1));
    await db.attachments.add(row('gone', 1));
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/attachments')) return Response.json({ attachments: [], purged: ['kept'] });
      return Response.json({});
    });
    await attachmentRepo.syncTrip(trip, { force: true });
    expect(await db.attachments.get('kept')).toBeDefined();
    expect(await db.attachments.get('gone')).toBeUndefined();
  });
  it('탭을 오가며 여러 번 불러도 한 번만 묻고, 30초 안에는 다시 묻지 않는다 (점검 O3)', async () => {
    let lists = 0;
    vi.stubGlobal('fetch', async () => {
      lists++;
      return Response.json({ attachments: [] });
    });
    const t2 = { ...trip, id: 'once' };
    await Promise.all([attachmentRepo.syncTrip(t2), attachmentRepo.syncTrip(t2)]);
    await attachmentRepo.syncTrip(t2);
    expect(lists).toBe(1);
    await attachmentRepo.syncTrip(t2, { force: true });
    expect(lists).toBe(2);
  });
});
