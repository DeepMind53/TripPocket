import { todayIn, uuidv7, type Trip } from '@trippocket/shared';
import { api } from '../api/client';
import { db, type AttachmentRow } from '../db';

/**
 * 일정 메모에 붙인 사진·문서 (사용자 요청 2026-12-03): 예약 문서와 같은 곳에, 붙인 곳 칸(bookingId)에 "item:<일정 id>".
 * 서버도 같은 값으로 저장한다 (routes/attachments.ts)
 */
export const itemDocKey = (itemId: string) => `item:${itemId}`;
const ITEM_PREFIX = 'item:';

/** 올릴 주소: 예약 문서 / 일정 문서 */
const uploadPath = (row: Pick<AttachmentRow, 'tripId' | 'bookingId'>) => {
  const trip = `/api/trips/${encodeURIComponent(row.tripId)}`;
  return row.bookingId.startsWith(ITEM_PREFIX)
    ? `${trip}/items/${encodeURIComponent(row.bookingId.slice(ITEM_PREFIX.length))}/attachments`
    : `${trip}/bookings/${encodeURIComponent(row.bookingId)}/attachments`;
};

/** 1개 상한 (사용자 결정 2026-10-25) — 서버와 같게 */
export const ATTACHMENT_MAX = 10 * 1024 * 1024;
const TYPES = /^(image\/(jpeg|png|webp|heic|heif|gif)|application\/pdf)$/;

const ended = (trip: Pick<Trip, 'endDate' | 'timezone'>) => trip.endDate < todayIn(trip.timezone);

interface RemoteAttachment {
  id: string;
  tripId: string;
  bookingId: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

/** 올리기 결과: 'full' = 서버 용량(여행 250MB·계정 500MB)이 다 참 → 기기에만 */
async function uploadRow(row: AttachmentRow): Promise<boolean | 'full'> {
  if (!row.blob) return false;
  // 용량이 차서 못 올린 것은 하루에 한 번만 다시
  if (row.serverFullAt && Date.now() - Date.parse(row.serverFullAt) < 86_400_000) return 'full';
  const res = await api<RemoteAttachment>(uploadPath(row), {
    method: 'POST',
    body: row.blob,
    headers: {
      'content-type': row.mime,
      'x-file-name': encodeURIComponent(row.name),
      'x-attachment-id': row.id,
    },
  });
  if (res.ok) await db.attachments.update(row.id, { remote: 1, serverFullAt: undefined });
  else if (res.status === 507) {
    await db.attachments.update(row.id, { serverFullAt: new Date().toISOString() });
    return 'full';
  }
  return res.ok;
}

/** 서버에서 지우기 — 지웠거나 이미 없으면 true (서버 JSON 404·403), 닿지 않으면 false */
async function deleteRemote(id: string): Promise<boolean> {
  const res = await api(`/api/attachments/${encodeURIComponent(id)}`, { method: 'DELETE' });
  return res.ok || ((res.status === 404 || res.status === 403) && !!res.code);
}

/** 오프라인에서 지워 서버에서는 아직 못 지운 문서 id (기기 동기화 상태 표에) */
const PENDING_DELETES = 'attachmentDeletes';
async function pendingDeletes(): Promise<string[]> {
  const v = (await db.syncState.get(PENDING_DELETES))?.value;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}
async function setPendingDeletes(ids: readonly string[]): Promise<void> {
  if (ids.length) await db.syncState.put({ key: PENDING_DELETES, value: [...new Set(ids)] });
  else await db.syncState.delete(PENDING_DELETES);
}

/** 오프라인에서 바꿔 서버에는 아직 못 올린 문서 이름 {id: 새 이름} (docs/35 A8) — 같은 문서는 마지막 이름만 */
const PENDING_RENAMES = 'attachmentRenames';
async function pendingRenames(): Promise<Record<string, string>> {
  const v = (await db.syncState.get(PENDING_RENAMES))?.value;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string',
    ),
  );
}
async function setPendingRenames(map: Record<string, string>): Promise<void> {
  if (Object.keys(map).length) await db.syncState.put({ key: PENDING_RENAMES, value: map });
  else await db.syncState.delete(PENDING_RENAMES);
}
/** 서버 이름 바꾸기 — 성공했거나 서버에 그 문서가 없으면(지워짐) 끝난 것으로 본다 */
async function renameRemote(id: string, name: string): Promise<boolean> {
  const res = await api(`/api/attachments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return res.ok || ((res.status === 404 || res.status === 403) && !!res.code);
}

/**
 * 예약 문서 (docs/20 G2): 기기에 파일째 저장하고, 여행이 끝나기 전이면 서버에도 올려 동행·다른 기기와 나눈다.
 * 여행이 끝나면 서버는 지우고(services/attachments.ts) 기기에 받아 둔 것만 남는다
 */
const RESYNC_MS = 30_000;
const inFlight = new Map<string, Promise<void>>();
const syncedAt = new Map<string, number>();

export const attachmentRepo = {
  /** 여행의 모든 예약 문서 (빠른 메뉴 바우처 목록) */
  listByTrip(tripId: string): Promise<AttachmentRow[]> {
    return db.attachments.where('tripId').equals(tripId).sortBy('createdAt');
  },

  /** 예약(id) 또는 일정(itemDocKey)에 붙인 문서 */
  listByBooking(bookingId: string): Promise<AttachmentRow[]> {
    return db.attachments.where('bookingId').equals(bookingId).sortBy('createdAt');
  },

  /** 붙이기 — 너무 크거나 형식이 아니면 이유를 돌려준다 */
  async add(
    trip: Pick<Trip, 'id' | 'endDate' | 'timezone'>,
    bookingId: string,
    file: File,
  ): Promise<'too_large' | 'bad_type' | (AttachmentRow & { full?: boolean })> {
    if (file.size > ATTACHMENT_MAX) return 'too_large';
    if (!TYPES.test(file.type)) return 'bad_type';
    const row: AttachmentRow = {
      id: uuidv7(),
      tripId: trip.id,
      bookingId,
      name: file.name.slice(0, 120) || 'file',
      mime: file.type,
      size: file.size,
      blob: file,
      createdAt: new Date().toISOString(),
      remote: 0,
    };
    await db.attachments.add(row);
    const up = ended(trip) ? false : await uploadRow(row).catch(() => false);
    if (up === 'full') return { ...row, full: true };
    return { ...row, remote: up ? 1 : 0 };
  },

  /**
   * 이름 바꾸기 (사용자 요청 2026-11-04) — 서버에 있으면 서버도.
   * 서버에 못 올렸으면(오프라인 등) 기억해 두고 다음 맞추기 때 다시 (docs/35 A8)
   */
  async rename(row: AttachmentRow, name: string): Promise<void> {
    const next = name.trim().slice(0, 120);
    if (!next) return;
    await db.attachments.update(row.id, { name: next });
    if (!row.remote) return;
    const ok = await renameRemote(row.id, next).catch(() => false);
    const pending = await pendingRenames();
    if (ok) delete pending[row.id];
    else pending[row.id] = next;
    await setPendingRenames(pending);
  },

  async remove(row: AttachmentRow): Promise<void> {
    await db.attachments.delete(row.id);
    // 서버에서 못 지웠으면(오프라인 등) 기억해 두고 다음 맞추기 때 다시 — 안 그러면 서버 것을 도로 받아 되살아난다
    if (row.remote && !(await deleteRemote(row.id)))
      await setPendingDeletes([...(await pendingDeletes()), row.id]);
  },

  /**
   * 서버와 맞추기 (예약 화면을 열 때): 서버에만 있는 것은 받아 두고, 기기에만 있는 것은 올린다.
   * 여행 중에 서버에서 사라진 것은 동행이 지운 것 → 기기에서도 지운다. 끝난 여행은 서버 목록이 비므로 건드리지 않는다.
   * 일정·예약 탭을 오갈 때마다 불리므로 같은 여행은 도는 중이면 그것을 기다리고, 30초 안에 또 부르면 건너뛴다
   * (force: 오프라인 준비·문서 정리처럼 꼭 지금 맞춰야 할 때, 2026-12-16 점검 O3)
   */
  syncTrip(
    trip: Pick<Trip, 'id' | 'endDate' | 'timezone'>,
    { force = false }: { force?: boolean } = {},
  ): Promise<void> {
    const running = inFlight.get(trip.id);
    if (running) return running;
    if (!force && Date.now() - (syncedAt.get(trip.id) ?? 0) < RESYNC_MS) return Promise.resolve();
    const job = attachmentRepo.syncTripNow(trip).finally(() => {
      inFlight.delete(trip.id);
      syncedAt.set(trip.id, Date.now());
    });
    inFlight.set(trip.id, job);
    return job;
  },

  /** syncTrip의 실제 작업 (바로 부르지 말 것 — 중복 막기를 건너뛴다) */
  async syncTripNow(trip: Pick<Trip, 'id' | 'endDate' | 'timezone'>): Promise<void> {
    if (ended(trip)) return;
    // 오프라인에서 지운 것부터 서버에서도 지운다
    const pending = await pendingDeletes();
    if (pending.length) {
      const left: string[] = [];
      for (const id of pending) if (!(await deleteRemote(id))) left.push(id);
      await setPendingDeletes(left);
    }
    // 오프라인에서 바꾼 이름도 다시 (지운 문서는 버린다)
    const renames = await pendingRenames();
    if (Object.keys(renames).length) {
      const left: Record<string, string> = {};
      for (const [id, name] of Object.entries(renames)) {
        if (!(await db.attachments.get(id))) continue;
        if (!(await renameRemote(id, name).catch(() => false))) left[id] = name;
      }
      await setPendingRenames(left);
    }
    const skip = new Set(await pendingDeletes());
    // 서버 목록을 묻기 전의 기기 목록 — 묻는 사이 막 올린 문서를 "동행이 지운 것"으로 잘못 지우지 않게
    const before = await db.attachments.where('tripId').equals(trip.id).toArray();
    const res = await api<{ attachments: RemoteAttachment[]; purged?: string[] }>(
      `/api/trips/${encodeURIComponent(trip.id)}/attachments`,
    );
    if (!res.ok) return;
    // 끝난 여행이라 서버가 정리한 문서 — 받아 둔 것은 이 기기에 남긴다 (2026-12-16 점검 F06)
    const purged = new Set(Array.isArray(res.data.purged) ? res.data.purged : []);
    // 응답 모양이 다르면(예전 서버 등) 아무것도 지우지 않는다
    if (!Array.isArray(res.data.attachments)) return;
    const local = new Map(before.map((l) => [l.id, l]));
    const remoteIds = new Set(res.data.attachments.map((a) => a.id));
    for (const r of res.data.attachments) {
      if (local.get(r.id)?.blob || skip.has(r.id)) continue;
      // 묻는 사이 기기에서 지웠으면 다시 받지 않는다
      if (local.has(r.id) && !(await db.attachments.get(r.id))) continue;
      try {
        const file = await fetch(`/api/attachments/${encodeURIComponent(r.id)}`, {
          credentials: 'same-origin',
        });
        if (!file.ok) continue;
        await db.attachments.put({ ...r, blob: await file.blob(), remote: 1 });
      } catch {
        // 다음에 다시
      }
    }
    // 기기에 받아 둔 문서를 서버에 알린다 — 여행 끝 날 "아직 안 받은 문서" 알림에서 빠지게 (docs/35 B10)
    const got = (await db.attachments.where('tripId').equals(trip.id).toArray())
      .filter((a) => a.remote && a.blob && remoteIds.has(a.id))
      .map((a) => a.id)
      .slice(0, 500);
    if (got.length)
      await api('/api/attachments/received', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: got }),
      });
    for (const l of before) {
      if (l.remote && !remoteIds.has(l.id)) {
        if (!purged.has(l.id)) await db.attachments.delete(l.id);
      } else if (!l.remote) {
        // 그사이 붙이기(add)가 이미 올렸으면 다시 보내지 않는다
        const cur = await db.attachments.get(l.id);
        if (cur && !cur.remote) await uploadRow(cur).catch(() => false);
      }
    }
  },

  /** 서버에만 있고 이 기기에 아직 없는 문서 수 (여행 끝 날 홈 카드, docs/35 B10) — 서버에 못 닿으면 0 */
  async missingRemote(trip: Pick<Trip, 'id'>): Promise<number> {
    const res = await api<{ attachments: RemoteAttachment[] }>(
      `/api/trips/${encodeURIComponent(trip.id)}/attachments`,
    );
    if (!res.ok || !Array.isArray(res.data.attachments)) return 0;
    const local = new Set(
      (await db.attachments.where('tripId').equals(trip.id).toArray())
        .filter((a) => a.blob)
        .map((a) => a.id),
    );
    return res.data.attachments.filter((a) => !local.has(a.id)).length;
  },

  /** 기기 데이터 정리: 끝난 여행의 문서 (기기에만 있는 것) — 개수·용량 */
  async pastTripDocs(
    trips: readonly Pick<Trip, 'id' | 'endDate' | 'timezone'>[],
  ): Promise<AttachmentRow[]> {
    const past = new Set(trips.filter(ended).map((t) => t.id));
    const known = new Set(trips.map((t) => t.id));
    // 여행 자체를 지웠는데 남은 문서도 함께
    return (await db.attachments.toArray()).filter(
      (a) => past.has(a.tripId) || !known.has(a.tripId),
    );
  },

  async removeLocal(ids: readonly string[]): Promise<void> {
    await db.attachments.bulkDelete([...ids]);
  },
};
