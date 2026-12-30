import * as z from 'zod/mini';
import { uuidv7 } from '../id/uuidv7';
import {
  BookingSchema,
  ChecklistItemSchema,
  DayNoteSchema,
  ItemMarkSchema,
  ChecklistTemplateSchema,
  ItineraryItemSchema,
  SavedPlaceSchema,
  TripSchema,
} from '../schema/entities';

/**
 * 백업 파일 형식 (docs/06 §3). 형식이 바뀌면 BACKUP_SCHEMA_VERSION을 올리고 migrateBackup에 변환을 더한다
 * — 예전 백업은 항상 가져올 수 있어야 한다 (CLAUDE.md). 서버 동기화도 같은 스키마를 쓴다.
 */
export const BACKUP_FORMAT = 'trippocket-backup';
/** 2 (2026-12-30): 내용은 1과 같다. 못 읽는 행을 건너뛰지 못하는 예전 앱이 "손상"이 아니라 "업데이트"를 안내하게 올렸다 */
export const BACKUP_SCHEMA_VERSION = 2;

export const BACKUP_TABLES = {
  trips: TripSchema,
  items: ItineraryItemSchema,
  bookings: BookingSchema,
  checklistItems: ChecklistItemSchema,
  savedPlaces: SavedPlaceSchema,
  checklistTemplates: ChecklistTemplateSchema,
  // 내 기록 (2026-11-25): 방문·다녀옴 표시, 하루 한 줄 — 공유 여행이어도 나만. 예전 백업에는 없음
  itemMarks: ItemMarkSchema,
  dayNotes: DayNoteSchema,
} as const;
export type BackupTable = keyof typeof BACKUP_TABLES;
export const BACKUP_TABLE_NAMES = Object.keys(BACKUP_TABLES) as BackupTable[];

/**
 * 사진·영수증 (사용자 결정 2026-11-13, ADR-0012 보완): [사진도 넣기]를 켰을 때만 data.photos에.
 * 기기 전용 사진이 기기를 바꿀 때 사라지지 않게 — 사용자가 고른 파일에만 담기고 서버·동기화로는 안 간다.
 * 빠진 예전 파일도, 이 칸을 모르는 예전 앱도 그대로 읽는다 (schemaVersion 그대로)
 */
const PhotoBackupSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  itemId: z.string(),
  kind: z.enum(['photo', 'receipt']),
  createdAt: z.string(),
  /** data:image/...;base64, */
  image: z.string().check(z.startsWith('data:image/')),
  text: z.optional(z.string()),
  textSource: z.optional(z.enum(['google', 'azure', 'device'])),
  tag: z.optional(z.enum(['food', 'scenery', 'building', 'people', 'other'])),
  /** 멤버와 공유한 때 (2026-12-30) — 없으면 복원한 기기에서 공유를 끌 수 없었다 */
  sharedAt: z.optional(z.string()),
  /** 사용자가 고친 영수증 글 */
  textEdited: z.optional(z.literal(true)),
  /** 영수증 줄 자리·번역 (2026-11-25) — 예전 파일에는 없음 */
  rows: z.optional(
    z.pipe(
      z.array(
        z.object({
          text: z.string(),
          ko: z.optional(z.nullable(z.string())),
          box: z.optional(
            z.object({
              cx: z.number(),
              cy: z.number(),
              w: z.number(),
              h: z.number(),
              a: z.number(),
            }),
          ),
        }),
      ),
      // 긴 영수증 한 장 때문에 파일 전체가 "손상"이 되지 않게 넘는 줄만 버린다
      z.transform((rows) => rows.slice(0, 300)),
    ),
  ),
});
export type PhotoBackup = z.infer<typeof PhotoBackupSchema>;

export interface KeyValue {
  key: string;
  value: unknown;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  /**
   * 내보낸 계정 id (2026-12-16 점검 Q4). 다른 계정이 합치면 새 id로 사본을 만든다.
   * 선택 칸 — 없는 예전 파일·로그아웃 상태 파일은 예전처럼 그대로 합친다 (schemaVersion 그대로)
   */
  exportedBy?: string;
  data: Record<string, unknown[]>;
}

export type ParsedBackup =
  | {
      ok: true;
      exportedAt: string;
      /** 내보낸 계정 id (없을 수 있음) */
      exportedBy?: string;
      data: Record<BackupTable, { id: string; updatedAt?: string; deletedAt?: unknown }[]>;
      settings: KeyValue[];
      /** 사진·영수증 (넣지 않은 파일은 빈 배열) */
      photos: PhotoBackup[];
      /** 지워지지 않은 행 수 (미리보기용) */
      counts: Record<BackupTable, number>;
      /** 형식이 틀려 빼고 읽은 행 수 */
      skipped: number;
    }
  | { ok: false; reason: 'notJson' | 'notBackup' | 'tooNew' | 'invalid' };

/** 예전 형식 → 지금 형식 (v1과 v2는 내용이 같다) */
function migrateBackup(
  schemaVersion: number,
  data: Record<string, unknown>,
): Record<string, unknown> {
  void schemaVersion;
  return data;
}

/**
 * 예전 백업(2026-11-25 이전)의 방문·다녀옴(일정 visit·done)과 하루 한 줄(여행 dayNotes)을 내 기록 표로 옮긴다.
 * 백업을 가져오는 사람의 기록이 된다. 같은 일정에 이미 내 표시가 있으면 그것을 쓴다
 */
function splitPersonal(data: Record<BackupTable, Record<string, unknown>[]>): void {
  const marked = new Set(data.itemMarks.map((m) => m.itemId));
  for (const item of data.items) {
    const { visit, done } = item;
    if (visit === undefined && done === undefined) continue;
    delete item.visit;
    delete item.done;
    if (marked.has(item.id) || item.deletedAt || (!visit && done !== true)) continue;
    data.itemMarks.push({
      // 일정 id를 그대로 — 가져올 때 계정마다 다른 id로 바꾼다 (웹 backupService, 일행끼리 겹치지 않게)
      id: item.id,
      tripId: item.tripId,
      itemId: item.id,
      ...(visit ? { visit } : {}),
      ...(done === true ? { done: true } : {}),
      createdAt: item.updatedAt,
      updatedAt: item.updatedAt,
    });
  }
  for (const trip of data.trips) {
    const notes = trip.dayNotes as { date: string; text: string }[] | undefined;
    if (!notes) continue;
    delete trip.dayNotes;
    const have = new Set(data.dayNotes.filter((n) => n.tripId === trip.id).map((n) => n.date));
    if (trip.deletedAt) continue;
    for (const n of notes) {
      if (have.has(n.date)) continue;
      // 같은 날짜가 두 번 있어도 한 줄만 (먼저 나온 것)
      have.add(n.date);
      data.dayNotes.push({
        id: uuidv7(),
        tripId: trip.id,
        date: n.date,
        text: n.text,
        createdAt: trip.updatedAt,
        updatedAt: trip.updatedAt,
      });
    }
  }
}

const Head = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number(),
  exportedAt: z.string(),
  exportedBy: z.optional(z.string()),
});
const Setting = z.object({ key: z.string(), value: z.unknown() });

/** 줄마다 확인해 맞는 것만. 하나가 틀렸다고 나머지까지 못 쓰지 않게 (2026-12-30 사용자 결정) */
function readRows<T>(
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } },
  raw: unknown,
): { rows: T[]; bad: unknown[] } | null {
  if (raw === undefined) return { rows: [], bad: [] };
  if (!Array.isArray(raw)) return null;
  const rows: T[] = [];
  const bad: unknown[] = [];
  for (const r of raw as unknown[]) {
    const p = schema.safeParse(r);
    if (p.success) rows.push(p.data);
    else bad.push(r);
  }
  return { rows, bad };
}

/** 파일 내용을 확인한다. 못 읽는 행은 빼고 그 수를 알려 준다. 읽을 것이 하나도 없으면 거부 */
export function parseBackup(text: string): ParsedBackup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notJson' };
  }
  const head = Head.safeParse(json);
  if (!head.success) return { ok: false, reason: 'notBackup' };
  if (head.data.schemaVersion > BACKUP_SCHEMA_VERSION) return { ok: false, reason: 'tooNew' };
  const rawData = (json as { data?: unknown }).data;
  const raw = migrateBackup(
    head.data.schemaVersion,
    typeof rawData === 'object' && rawData !== null ? (rawData as Record<string, unknown>) : {},
  );

  const data = {} as Extract<ParsedBackup, { ok: true }>['data'];
  let skipped = 0;
  let read = 0;
  const lostTrips = new Set<unknown>();
  for (const t of BACKUP_TABLE_NAMES) {
    const parsed = readRows<{ id: string; tripId?: unknown }>(BACKUP_TABLES[t], raw[t] ?? []);
    if (!parsed) return { ok: false, reason: 'invalid' };
    if (t === 'trips')
      for (const r of parsed.bad) lostTrips.add((r as { id?: unknown } | null)?.id ?? null);
    // 여행을 못 읽었으면 그 안의 것도 — 어느 화면에도 안 보이는 기록이 된다
    data[t] = parsed.rows.filter((r) => !r.tripId || !lostTrips.has(r.tripId));
    skipped += parsed.bad.length + parsed.rows.length - data[t].length;
    read += data[t].length;
  }
  splitPersonal(data as unknown as Record<BackupTable, Record<string, unknown>[]>);
  const counts = {} as Record<BackupTable, number>;
  for (const t of BACKUP_TABLE_NAMES) counts[t] = data[t].filter((r) => !r.deletedAt).length;
  const settings = readRows(Setting, raw.settings ?? []);
  const photos = readRows(PhotoBackupSchema, raw.photos ?? []);
  if (!settings || !photos) return { ok: false, reason: 'invalid' };
  skipped += settings.bad.length + photos.bad.length;
  if (skipped > 0 && read + settings.rows.length + photos.rows.length === 0)
    return { ok: false, reason: 'invalid' };
  return {
    ok: true,
    exportedAt: head.data.exportedAt,
    ...(head.data.exportedBy ? { exportedBy: head.data.exportedBy } : {}),
    data,
    settings: settings.rows,
    photos: photos.rows,
    counts,
    skipped,
  };
}
