import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  BACKUP_TABLE_NAMES,
  type BackupFile,
  type ParsedBackup,
  type PhotoBackup,
  SAVED_PLACES_MAX,
} from '@trippocket/shared';
import { db, toDomain, type PhotoRow } from '../db';
// 설정 표에서 백업하지 않는 것: 다시 받을 수 있는 캐시와 백업 시각 (data/cacheKeys.ts)
import { isCacheKey } from '../cacheKeys';
import { canEditTrip } from '../tripRoles';
import { useAuth } from '../authStore';
import { LAST_REV, PREV_USER_ID, RESTORE_MERGE, USER_ID } from '../sync/syncKeys';
import { SETTINGS_META_KEY, SETTINGS_OWNER_KEY } from '../settingsStore';
import { asCopy } from './backupCopy';

/** 백업 만들기·복원 (docs/06 §3). 파일 형식 확인은 shared의 parseBackup */

/**
 * 복원한 행의 동기화 표시: 보기 전용으로 공유받은 여행(의 일정·예약)은 이 기기에서 고친 것으로 두지 않는다 —
 * db.ts의 쓰기 확인이 막아 복원 전체가 실패하고, 올려도 서버가 거부한다
 */
function restoredDirty(t: string, row: { id: string; tripId?: unknown }): 0 | 1 {
  const tripId = t === 'trips' ? row.id : t === 'items' || t === 'bookings' ? row.tripId : null;
  return typeof tripId === 'string' && !canEditTrip(tripId) ? 0 : 1;
}

/** 설정을 계정과 맞추는 데 쓰는 표시 (settingsStore·settingsSync) */
const SETTINGS_SYNC_KEYS: readonly string[] = [SETTINGS_META_KEY, SETTINGS_OWNER_KEY];

const tables = () => [...BACKUP_TABLE_NAMES.map((t) => db[t]), db.settings];

/** 바이트 ⇄ base64 (사진을 백업 JSON에 넣을 때) */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  // 한 번에 넘기면 큰 사진에서 호출 스택이 넘친다 — 32KB씩
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await new Response(blob).arrayBuffer());
  return `data:${blob.type || 'image/jpeg'};base64,${bytesToBase64(bytes)}`;
}

/** data: 주소 → Blob (CSP connect-src 때문에 fetch(data:) 대신 직접 푼다) */
function dataUrlToBlob(url: string): Blob {
  const type = /^data:([^;,]+)/.exec(url)?.[1] ?? 'image/jpeg';
  return new Blob([base64ToBytes(url.slice(url.indexOf(',') + 1))], { type });
}

async function photosForBackup(): Promise<PhotoBackup[]> {
  const rows = await db.photos.toArray();
  const out: PhotoBackup[] = [];
  for (const { blob, ...rest } of rows) {
    const p: PhotoBackup = {
      id: rest.id,
      tripId: rest.tripId,
      itemId: rest.itemId,
      kind: rest.kind,
      createdAt: rest.createdAt,
      image: await blobToDataUrl(blob),
    };
    if (rest.text !== undefined) p.text = rest.text;
    if (rest.textSource !== undefined) p.textSource = rest.textSource;
    if (rest.tag !== undefined) p.tag = rest.tag;
    if (rest.rows !== undefined) p.rows = rest.rows;
    if (rest.sharedAt !== undefined) p.sharedAt = rest.sharedAt;
    if (rest.textEdited) p.textEdited = true;
    out.push(p);
  }
  return out;
}

/** 사진·영수증 수와 크기 (백업 화면의 [사진도 넣기] 옆) */
export async function photoStats(): Promise<{ count: number; bytes: number }> {
  const rows = await db.photos.toArray();
  return { count: rows.length, bytes: rows.reduce((n, r) => n + r.blob.size, 0) };
}

/** photos: 사진·영수증도 넣기 (사용자 결정 2026-11-13 — 기본은 빼서 파일을 작게) */
export async function createBackup({
  photos = false,
}: { photos?: boolean } = {}): Promise<BackupFile> {
  const data: BackupFile['data'] = {};
  await db.transaction('r', tables(), async () => {
    for (const t of BACKUP_TABLE_NAMES) data[t] = (await db[t].toArray()).map((r) => toDomain(r));
    data.settings = (await db.settings.toArray()).filter((r) => !isCacheKey(r.key));
  });
  // 사진 읽기는 트랜잭션 밖에서 (기다리는 동안 트랜잭션이 닫힌다)
  if (photos) {
    const list = await photosForBackup();
    if (list.length > 0) data.photos = list;
  }
  const by = await accountId();
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...(by ? { exportedBy: by } : {}),
    data,
  };
}

/** 여행 1건만, 지운 것은 빼고 — 남에게 보내는 파일이다 (S-25 파일로 내보내기) — 받은 사람은 백업·복원의 "합치기"로 가져온다 */
export async function createTripBackup(tripId: string): Promise<BackupFile> {
  const file = await createBackup();
  const own = (rows: unknown[] | undefined) =>
    (rows ?? []).filter((r) => {
      const row = r as { tripId?: string; deletedAt?: string };
      return row.tripId === tripId && !row.deletedAt;
    });
  file.data = {
    trips: (file.data.trips ?? []).filter((t) => (t as { id: string }).id === tripId),
    items: own(file.data.items),
    bookings: own(file.data.bookings),
    checklistItems: own(file.data.checklistItems),
  };
  return file;
}

/** 파일 이름: trippocket-backup-2026-10-23.json */
/** 백업 파일 이름 — 만든 시각(UTC)을 기기 날짜로 (한국 0~9시에 전날로 찍히지 않게, 2026-12-04) */
export function backupFileNameAt(exportedAt: string): string {
  const at = new Date(exportedAt);
  const day = Number.isNaN(at.getTime())
    ? exportedAt.slice(0, 10)
    : `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return `trippocket-backup-${day}.json`;
}

export function backupFileName(file: BackupFile): string {
  return backupFileNameAt(file.exportedAt);
}

export { lastBackupAt, markBackedUp } from '../repositories/backupMeta';

export type RestoreMode = 'merge' | 'replace';

/** 지금 계정 (로그인 중이 아니면 이 기기가 마지막으로 동기화한 계정) */
async function accountId(): Promise<string | undefined> {
  const me = useAuth.getState().me?.id;
  if (me) return me;
  const last = ((await db.syncState.get(USER_ID)) ?? (await db.syncState.get(PREV_USER_ID)))?.value;
  return typeof last === 'string' ? last : undefined;
}

type Parsed = Extract<ParsedBackup, { ok: true }>;

/** 다른 계정이 내보낸 파일인가 — 새 id 사본으로 가져온다 (점검 Q4) */
export async function isForeignBackup(parsed: Parsed): Promise<boolean> {
  if (!parsed.exportedBy) return false;
  const me = await accountId();
  return !!me && me !== parsed.exportedBy;
}

/**
 * [전체 바꾸기]로 되살아날 수 있는 지운 여행 id: 파일에는 있는데 이 기기에서 지웠거나, 동기화하는 기기에 없는 여행.
 * 서버에는 지운 것으로 남아 있어 되살릴지 물어본다 (2026-12-30 사용자 결정)
 */
export async function deletedInFile(parsed: Parsed): Promise<string[]> {
  if (await isForeignBackup(parsed)) return [];
  const synced = (await db.syncState.get(LAST_REV)) !== undefined;
  const live = parsed.data.trips.filter((t) => !t.deletedAt);
  const here = await db.trips.bulkGet(live.map((t) => t.id));
  return live.filter((_, i) => (here[i] ? !!here[i].deletedAt : synced)).map((t) => t.id);
}

/** 일정 id와 계정 id를 섞은 id — 같은 계정은 늘 같고, 일행끼리는 다르다 */
function markIdFor(itemId: string, userId: string): string {
  const [a, b] = [itemId.replace(/-/g, ''), userId.replace(/-/g, '')];
  if (!/^[0-9a-f]{32}$/i.test(a) || !/^[0-9a-f]{32}$/i.test(b)) return itemId;
  const mixed = [...a].map((c, i) => (parseInt(c, 16) ^ parseInt(b[i]!, 16)).toString(16));
  // 판·갈래 자리는 일정 id 것 그대로 (UUID 형식 확인을 통과하게)
  mixed[12] = a[12]!;
  mixed[16] = a[16]!;
  return mixed.join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** 예전 백업의 방문 표시는 id가 일정 id다 — 일행이 저마다 가져오면 서버에서 겹쳐 한 사람 것만 남는다 */
async function ownMarkIds(parsed: Parsed): Promise<Parsed> {
  const me = await accountId();
  const marks = parsed.data.itemMarks as { id: string; itemId?: string }[];
  if (!me || !marks.some((m) => m.id === m.itemId)) return parsed;
  // 고치기 전에 가져온 표시가 이 기기에 있으면 그 줄을 이어 쓴다
  const have = await db.itemMarks.bulkGet(marks.map((m) => m.id));
  return {
    ...parsed,
    data: {
      ...parsed.data,
      itemMarks: marks.map((m, i) =>
        m.id !== m.itemId || have[i] ? m : { ...m, id: markIdFor(m.id, me) },
      ),
    },
  };
}

interface Table {
  toArray(): Promise<{ id: string; tripId?: unknown }[]>;
  clear(): Promise<void>;
  bulkGet(ids: string[]): Promise<({ updatedAt?: string } | undefined)[]>;
  bulkPut(rows: unknown[]): Promise<unknown>;
}

/**
 * 복원. 한 번의 트랜잭션 — 실패하면 아무것도 바뀌지 않는다.
 * - merge: 같은 id는 updatedAt이 더 최근인 쪽, 없는 건 추가. 설정은 이 기기에 없는 것만
 * - replace: 지금 데이터를 지우고 백업으로 (캐시는 남김)
 * 들어온 행은 동기화 대상으로 표시 (dirty — 보기 전용 여행 것은 빼고)
 * 사진: 파일에 있을 때만 — merge는 없는 것만 더하고, replace는 이 기기 사진을 파일 것으로 바꾼다.
 * 파일에 사진이 없으면 이 기기 사진은 그대로 둔다 (기기 전용이라 다른 곳에 사본이 없다)
 */
export async function restoreBackup(
  parsed: Parsed,
  mode: RestoreMode,
  /** 전체 바꾸기에서 지운 여행(deletedInFile)을 어떻게 할지: 되살리기 또는 지운 채로 */
  deleted?: { ids: readonly string[]; revive: boolean },
): Promise<{ overPlaces: number }> {
  // 다른 계정이 내보낸 파일은 새 id 사본으로 (점검 Q4) — 같은 id는 서버가 남의 것으로 보고 거부
  if (await isForeignBackup(parsed)) parsed = asCopy(parsed);
  parsed = await ownMarkIds(parsed);
  const gone = new Set(mode === 'replace' ? deleted?.ids : []);
  const inGone = (t: string, r: { id: string; tripId?: unknown }) =>
    gone.has(t === 'trips' ? r.id : String(r.tripId));
  // Blob 만들기는 트랜잭션 밖에서 (안에서 기다리면 트랜잭션이 닫힌다)
  const photos: PhotoRow[] = parsed.photos.map(({ image, ...p }) => ({
    ...p,
    blob: dataUrlToBlob(image),
  }));
  await db.transaction('rw', [...tables(), db.photos, db.syncState], async () => {
    if (photos.length > 0) {
      if (mode === 'replace') {
        await db.photos.clear();
        await db.photos.bulkPut(photos);
      } else {
        const have = await db.photos.bulkGet(photos.map((p) => p.id));
        await db.photos.bulkPut(photos.filter((_, i) => !have[i]));
      }
    }
    for (const t of BACKUP_TABLE_NAMES) {
      const table = db[t] as unknown as Table;
      const rows = parsed.data[t];
      let put = rows;
      if (mode === 'replace') {
        // 지운 채로 두기로 한 여행: 파일 것은 빼고 이 기기의 지운 기록을 그대로 (아직 안 올린 삭제도 지킨다)
        const stay =
          gone.size && !deleted?.revive ? (await table.toArray()).filter((r) => inGone(t, r)) : [];
        await table.clear();
        await table.bulkPut(stay);
        if (gone.size && !deleted?.revive) put = rows.filter((r) => !inGone(t, r));
      } else {
        const existing = await table.bulkGet(rows.map((r) => r.id));
        put = rows.filter((r, i) => (r.updatedAt ?? '') > (existing[i]?.updatedAt ?? ''));
        if (t === 'dayNotes') {
          // 예전 백업의 하루 한 줄은 읽을 때마다 id가 새로 붙는다 — 같은 날 같은 글이 이미 있으면 더하지 않는다
          const key = (n: { tripId?: unknown; date?: unknown; text?: unknown }) =>
            JSON.stringify([n.tripId, n.date, n.text]);
          const have = new Set(
            (await db.dayNotes.filter((n) => !n.deletedAt).toArray()).map((n) => key(n)),
          );
          put = put.filter(
            (r) => existing[rows.indexOf(r)] || !have.has(key(r as Parameters<typeof key>[0])),
          );
        }
      }
      // 전체 바꾸기: 계정 것과 비교 전(2) — 다음 동기화가 처음부터 받아 서버 것이 더 새로우면 그것을 쓴다 (점검 Q1)
      await table.bulkPut(
        put.map((r) => {
          const dirty = restoredDirty(t, r);
          const revive = deleted?.revive && inGone(t, r) ? { revive: 1 } : {};
          return { ...r, ...revive, dirty: mode === 'replace' && dirty === 1 ? 2 : dirty };
        }),
      );
    }
    if (mode === 'replace') {
      await db.syncState.delete(LAST_REV);
      await db.syncState.put({ key: RESTORE_MERGE, value: true });
      const keep = (await db.settings.toArray()).filter((r) => isCacheKey(r.key));
      await db.settings.clear();
      await db.settings.bulkPut(keep);
    }
    let settings = parsed.settings.filter((r) => !isCacheKey(r.key));
    if (mode === 'merge') {
      // 합치기는 지금 쓰는 설정을 덮지 않는다. 설정이 어느 계정 것인지·언제 바꿨는지도 파일 것을 쓰지 않는다 —
      // 남의 파일이면 내 설정이 "다른 계정 것"이 되어 다음 동기화 때 버려진다
      const own = new Set((await db.settings.toCollection().primaryKeys()) as string[]);
      settings = settings.filter((r) => !own.has(r.key) && !SETTINGS_SYNC_KEYS.includes(r.key));
    }
    await db.settings.bulkPut(settings);
  });
  const places = await db.savedPlaces.filter((p) => !p.deletedAt).count();
  return { overPlaces: Math.max(0, places - SAVED_PLACES_MAX) };
}
