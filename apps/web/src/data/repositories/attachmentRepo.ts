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

/**
 * 예약 문서 (docs/20 G2): 기기에 파일째 저장하고, 여행이 끝나기 전이면 서버에도 올려 동행·다른 기기와 나눈다.
 * 여행이 끝나면 서버는 지우고(services/attachments.ts) 기기에 받아 둔 것만 남는다
 */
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

  /** 이름 바꾸기 (사용자 요청 2026-11-04) — 서버에 있으면 서버도 */
  async rename(row: AttachmentRow, name: string): Promise<void> {
    const next = name.trim().slice(0, 120);
    if (!next) return;
    await db.attachments.update(row.id, { name: next });
    if (row.remote)
      await api(`/api/attachments/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: next }),
      });
  },

  async remove(row: AttachmentRow): Promise<void> {
    await db.attachments.delete(row.id);
    if (row.remote)
      await api(`/api/attachments/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
  },

  /**
   * 서버와 맞추기 (예약 화면을 열 때): 서버에만 있는 것은 받아 두고, 기기에만 있는 것은 올린다.
   * 여행 중에 서버에서 사라진 것은 동행이 지운 것 → 기기에서도 지운다. 끝난 여행은 서버 목록이 비므로 건드리지 않는다
   */
  async syncTrip(trip: Pick<Trip, 'id' | 'endDate' | 'timezone'>): Promise<void> {
    if (ended(trip)) return;
    const res = await api<{ attachments: RemoteAttachment[] }>(
      `/api/trips/${encodeURIComponent(trip.id)}/attachments`,
    );
    if (!res.ok) return;
    const local = await db.attachments.where('tripId').equals(trip.id).toArray();
    // 응답 모양이 다르면(예전 서버 등) 아무것도 지우지 않는다
    if (!Array.isArray(res.data.attachments)) return;
    const remoteIds = new Set(res.data.attachments.map((a) => a.id));
    for (const r of res.data.attachments) {
      const have = local.find((l) => l.id === r.id);
      if (have?.blob) continue;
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
    for (const l of local) {
      if (l.remote && !remoteIds.has(l.id)) await db.attachments.delete(l.id);
      else if (!l.remote) await uploadRow(l).catch(() => false);
    }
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
