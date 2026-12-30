import * as z from 'zod/mini';
import { BACKUP_TABLES, type BackupTable } from '../backup/backup';

/**
 * 동기화 프로토콜 (docs/09 §6.3). 웹·서버 공용.
 * - push: 기기에서 바뀐 행들 → 서버 (권한 확인 후 적용, 서버가 rev 부여)
 * - pull: since 이후 서버 rev 순으로 받기
 * 엔티티 형식은 백업과 같은 Zod 스키마로 검사한다
 */
export type SyncTable = BackupTable;
export const SYNC_TABLES = Object.keys(BACKUP_TABLES) as SyncTable[];
/** 여행에 딸린 표 (여행 멤버만 접근) */
export const TRIP_SCOPED: readonly SyncTable[] = ['items', 'bookings', 'checklistItems'];
/** 사람에게 딸린 표 (본인만) */
export const USER_SCOPED: readonly SyncTable[] = ['savedPlaces', 'checklistTemplates'];
/**
 * 여행 안의 내 기록 (2026-11-25 사용자 요청): 여행 멤버(보기 전용 포함)면 자기 것만 쓰고, **자기 것만 받는다**.
 * 일행에게는 내려주지 않는다 — 방문 표시·방문 횟수·하루 한 줄이 사람마다 따로
 */
export const PERSONAL_TRIP_SCOPED: readonly SyncTable[] = ['itemMarks', 'dayNotes'];

export const SYNC_BATCH = 500;

export interface SyncRecord {
  id: string;
  updatedAt: string;
  deletedAt?: string | undefined;
  rev?: number | undefined;
  tripId?: string | undefined;
}

const PushBody = z.object({
  changes: z
    .array(
      z.object({
        table: z.enum(SYNC_TABLES as [SyncTable, ...SyncTable[]]),
        record: z.record(z.string(), z.unknown()),
        baseRev: z.nullable(z.number()),
      }),
    )
    .check(z.maxLength(SYNC_BATCH)),
});

/** push 요청 확인. 표 이름·개수만 여기서, 각 행은 parseRecord로 따로 (행 하나가 틀려도 나머지는 적용) */
export function parsePush(
  body: unknown,
): { table: SyncTable; record: Record<string, unknown>; baseRev: number | null }[] | null {
  const r = PushBody.safeParse(body);
  return r.success ? r.data.changes : null;
}

export function parseRecord(
  table: SyncTable,
  record: unknown,
): (SyncRecord & Record<string, unknown>) | null {
  const r = BACKUP_TABLES[table].safeParse(record);
  return r.success ? (r.data as SyncRecord & Record<string, unknown>) : null;
}

export interface PushResult {
  applied: { table: SyncTable; id: string; rev: number }[];
  /**
   * 받지 않은 행. deleted = 그사이 지워진 것 (삭제를 못 본 기기의 수정, 2026-12-30).
   * current = 지금 서버 내용 (볼 수 있을 때만) → 기기가 이것으로 되돌린다. 예전 서버는 없음
   */
  rejected: {
    table: SyncTable;
    id: string;
    reason: 'invalid' | 'forbidden' | 'limit' | 'deleted';
    current?: SyncRecord & Record<string, unknown>;
  }[];
}

export type TripRole = 'owner' | 'editor' | 'viewer';

export interface PullResult {
  changes: { table: SyncTable; record: SyncRecord & Record<string, unknown>; rev: number }[];
  nextRev: number;
  hasMore: boolean;
  /** 내가 멤버인 여행마다 내 역할 (보기 전용이면 앱이 수정을 막는다). 예전 서버는 없음 */
  roles?: Record<string, TripRole>;
  /** 그 여행의 멤버 수 (나 포함) — 여행 제목 옆 "👥 3" */
  memberCounts?: Record<string, number>;
  /**
   * 한 번만 보여 줄 안내 — ownerLeft: 주인이 탈퇴해 내가 새 주인이 됨 (docs/35 A7),
   * removed: 주인이 나를 여행에서 내보냄 → 기기에서 그 여행을 지운다 (2026-12-16 점검 Q2). 예전 앱은 removed를 모름
   */
  notices?: MemberNotice[];
  /**
   * 내가 허용·거절할 요청(내 여행 참여 요청, 관리자면 가입 요청) 중 가장 늦게 온 시각 — 없으면 빠짐.
   * 바뀌면 앱이 요청 창을 바로 다시 띄운다 (2026-12-16 사용자 요청 "가입하면 소유자에게 팝업 바로")
   */
  approvalsAt?: string;
  /** 서버를 백업으로 되돌린 시각 (ms) — 바뀌면 기기가 백업 뒤에 올렸던 기록을 비교해 다시 올린다 (2026-12-30) */
  restoredAt?: number;
}

export interface MemberNotice {
  kind: 'ownerLeft' | 'removed';
  tripId: string;
  from: string;
}
