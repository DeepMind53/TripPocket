import { assertEditable } from './tripRoles';
import Dexie, { type EntityTable } from 'dexie';
import { upgradeToV2 } from './migrations/v2';
import { upgradeToV6 } from './migrations/v6';
import { upgradeToV17 } from './migrations/v17';
import { upgradeToV21 } from './migrations/v21';
import type {
  Booking,
  ChecklistItem,
  ChecklistTemplate,
  ItineraryItem,
  SavedPlace,
  Trip,
  OcrBox,
  ItemMark,
  DayNote,
} from '@trippocket/shared';

/**
 * 서버에 아직 보내지 않은 변경 표시 (로컬 전용, 15단계 동기화에서 사용).
 * 2 = 서버 것과 비교 전이라 아직 올리지 않는 행 — 백업 "전체 바꾸기"로 넣은 것(2026-12-16 점검 Q1),
 *     앱이 스스로 채운 좌표(서버 쪽이 바뀌었으면 양보, 2026-12-30). data/sync/syncEngine pull
 */
export type Dirty = 0 | 1 | 2;
export type Stored<T> = T & { dirty: Dirty };

/**
 * 예약 문서 (이티켓·바우처 PDF·사진, docs/20 G2) — 기기에 파일째 저장.
 * remote = 서버에도 있음 (여행이 끝나면 서버에서는 지워지고 기기에만 남는다)
 */
export interface AttachmentRow {
  id: string;
  tripId: string;
  bookingId: string;
  name: string;
  mime: string;
  size: number;
  /** 파일 내용 (아직 안 받았으면 없음) */
  blob?: Blob;
  createdAt: string;
  remote: 0 | 1;
  /** 서버 용량이 다 차서 못 올린 시각 (색인 없음, 하루 뒤 다시 시도 — 2026-11-04) */
  serverFullAt?: string | undefined;
}

/**
 * 일정 사진·영수증 (실험실 "사진·영수증", ADR-0012 — 2026-11-11). **이 기기에만**: 서버·동기화·백업 JSON 어디에도 넣지 않는다.
 * 영수증은 읽은 글(text)만 저장하고 품목·금액은 볼 때 계산한다 (금액 저장 안 함 규칙)
 */
/** 사진 속 글자 줄: 글·한국어(번역 못 했으면 null, 안 했으면 없음)·자리 */
export interface PhotoTextRow {
  text: string;
  ko?: string | null | undefined;
  box?: OcrBox | undefined;
}

export interface PhotoRow {
  id: string;
  tripId: string;
  /** 붙은 일정 — 편집에서 다른 일정으로 옮길 수 있다 */
  itemId: string;
  kind: 'photo' | 'receipt';
  /** 약 1600px JPEG */
  blob: Blob;
  /** 목록용 축소판 (짧은 변 약 320px, docs/35 A2) — 예전 사진은 목록을 열 때 만든다. 백업 파일에는 넣지 않는다 */
  thumb?: Blob | undefined;
  createdAt: string;
  /** 영수증에서 읽은 글 (분석 전이면 없음, 사용자가 고칠 수 있다) */
  text?: string | undefined;
  /** 읽은 글을 사용자가 고침 — [다시 분석]이 덮기 전에 묻는다 */
  textEdited?: true | undefined;
  /** 글을 읽은 곳 */
  textSource?: 'google' | 'azure' | 'device' | undefined;
  /** 사진 분류 묶음 (실험실 photoLabels — 누른 사진만, domain/photoTags.ts) */
  tag?: 'food' | 'scenery' | 'building' | 'people' | 'other' | undefined;
  /** 영수증 줄마다 사진 속 자리와 한국어 (사진 위에 번역 덮기, 2026-11-25). 분석 전·예전 영수증은 없음 */
  rows?: PhotoTextRow[] | undefined;
  /** 멤버와 공유함 — 홈 서버에 올린 시각 (2026-12-23, ADR-0016). 서버 사진 id = 이 사진 id. 영수증은 공유하지 않는다 */
  sharedAt?: string | undefined;
}

export interface KeyValueRow {
  key: string;
  value: unknown;
}

/**
 * 기기 저장소 (IndexedDB). 스키마: docs/04-data-model.md §4
 * - 기존 version 블록은 절대 수정하지 않는다. 바꿀 때는 version(N+1) + 마이그레이션 + 테스트 (CLAUDE.md)
 * - date가 null인 일정('가고 싶은 곳')은 [tripId+date] 인덱스에 들어가지 않으므로 tripId로 조회한다.
 * - 이 모듈은 repositories만 import 한다. 컴포넌트에서 직접 쓰지 않는다.
 */
export class TripPocketDB extends Dexie {
  trips!: EntityTable<Stored<Trip>, 'id'>;
  items!: EntityTable<Stored<ItineraryItem>, 'id'>;
  bookings!: EntityTable<Stored<Booking>, 'id'>;
  checklistItems!: EntityTable<Stored<ChecklistItem>, 'id'>;
  savedPlaces!: EntityTable<Stored<SavedPlace>, 'id'>;
  checklistTemplates!: EntityTable<Stored<ChecklistTemplate>, 'id'>;
  settings!: EntityTable<KeyValueRow, 'key'>;
  syncState!: EntityTable<KeyValueRow, 'key'>;
  attachments!: EntityTable<AttachmentRow, 'id'>;
  photos!: EntityTable<PhotoRow, 'id'>;
  /** 내 기록 (2026-11-25): 방문·다녀옴 표시 — 공유 여행이어도 나만 */
  itemMarks!: EntityTable<Stored<ItemMark>, 'id'>;
  /** 내 하루 한 줄 기록 (2026-11-25, 예전에는 여행의 dayNotes) */
  dayNotes!: EntityTable<Stored<DayNote>, 'id'>;

  constructor(name = 'trippocket') {
    super(name);
    this.version(1).stores({
      trips: 'id, startDate, updatedAt, dirty',
      items: 'id, tripId, [tripId+date], updatedAt, dirty',
      bookings: 'id, tripId, [tripId+kind], updatedAt, dirty',
      checklistItems: 'id, tripId, [tripId+list], updatedAt, dirty',
      savedPlaces: 'id, cityTag, updatedAt, dirty',
      settings: 'key',
      syncState: 'key',
    });
    // v2 (9단계): 여행 목적지를 문자열 → 객체(이름·종류·국가·좌표·시간대). 인덱스는 그대로
    this.version(2).stores({}).upgrade(upgradeToV2);
    // v3 (9단계): 사용자가 고칠 수 있는 준비물·할 일 템플릿
    this.version(3).stores({ checklistTemplates: 'id, list, updatedAt, dirty' });
    // v4 (2026-10-25): 준비 목록 종류에 essentials(나라별 필수 항목) 추가 — 인덱스·기존 행은 그대로
    this.version(4).stores({});
    // v5 (2026-10-25): 예약 문서 파일 (동기화·백업 대상 아님 — 서버 API로 따로 주고받음)
    this.version(5).stores({ attachments: 'id, tripId, bookingId' });
    // v6 (2026-10-26): 일정 방문 기록(visit) — 인덱스는 그대로, 다녀옴 일정은 방문으로
    this.version(6).stores({}).upgrade(upgradeToV6);
    // v7 (2026-10-26): 저장한 장소에 나라 코드(countryCode) — 인덱스 없음, 예전 행은 저장 탭을 열 때 도시 이름으로 채운다
    this.version(7).stores({});
    // v8 (2026-10-27): 준비 목록 개인별 — 만든 사람(ownerId)·공유(shared·sharedAt). 인덱스 없음, 예전 행은 내 것으로 본다
    this.version(8).stores({});
    // v9 (2026-11-02): 샘플로 만든 여행·저장 장소 표시(sample) — 인덱스 없음, 예전 행은 사용자가 만든 것으로 본다
    this.version(9).stores({});
    // v10 (2026-11-02): 예약 장소 좌표(start·end.coords)·렌터카 차종·차량번호 — 인덱스 없음, 예전 행은 그대로
    this.version(10).stores({});
    // v11 (2026-11-03): Plan B — 일정의 대안 플랜(planId)·여행의 날짜별 플랜(dayPlans). 인덱스 없음, 예전 행은 기본 일정
    this.version(11).stores({});
    // v12 (2026-11-03): 예약 출발·도착 지점 주소(start·end.address) — 인덱스 없음, 예전 행은 그대로
    this.version(12).stores({});
    // v13 (2026-11-11): 일정 사진·영수증 — 이 기기 전용 표 (동기화·백업 대상 아님, ADR-0012)
    this.version(13).stores({ photos: 'id, tripId, itemId' });
    // v14 (2026-11-11): 사진 분류 묶음(tag) — 인덱스 없음, 예전 사진은 분류 전으로 본다
    this.version(14).stores({});
    // v15 (2026-11-25): 일정 모이기 표시(meetup, docs/27 E2) — 인덱스 없음, 예전 행은 표시 없음
    this.version(15).stores({});
    // v16 (2026-11-25): 영수증 줄 자리·번역(rows) — 사진 위에 번역 덮기. 인덱스 없음, 예전 영수증은 다시 분석하면 생김
    this.version(16).stores({});
    // v17 (2026-11-25): 내 기록 — 방문·다녀옴(itemMarks)·하루 한 줄(dayNotes)을 일정·여행에서 떼어 계정마다 따로 (migrations/v17)
    this.version(17)
      .stores({
        itemMarks: 'id, tripId, itemId, updatedAt, dirty',
        dayNotes: 'id, tripId, [tripId+date], updatedAt, dirty',
      })
      .upgrade(upgradeToV17);
    // v18 (2026-11-26): 투어·티켓 예약을 기존 일정에 연결(attachedItemId) — 인덱스 없음, 예전 예약은 연결 없음
    this.version(18).stores({});
    // v19 (2026-12-04): 사진 축소판(photos.thumb, docs/35 A2)·일정 음식점 예약 링크(reserveLinks)·
    // 예약 시각 그대로 두기(bookingDriftOk)·받은 필수 항목 원본(checklistItems.sourceId)·날짜 미정 여행(trips.undated, docs/35 B19②)
    // — 모두 인덱스 없음, 예전 행은 그대로
    this.version(19).stores({});
    // v20 (2026-12-06): 일정 사이 이동 수단(items.legMode) — 인덱스 없음, 예전 일정은 안 고름(?)
    this.version(20).stores({});
    // v21 (2026-12-07): 이동 수단 여러 개(items.legModes) — 예전 legMode를 목록으로
    this.version(21).stores({}).upgrade(upgradeToV21);
    // v22 (2026-12-14): 준비물 무게(checklistItems.weightG)·담당(assignee) — 실험실. 인덱스 없음, 예전 행은 그대로
    this.version(22).stores({});
    // v23 (2026-12-23): 사진 멤버 공유(photos.sharedAt, ADR-0016). 인덱스 없음, 예전 사진은 공유 안 함
    this.version(23).stores({});
    // v24 (2026-12-30): 영수증 글을 직접 고쳤다는 표시(photos.textEdited), 서버가 삭제를 받은 시각(deletedSeenAt). 인덱스 없음, 예전 행은 그대로
    this.version(24).stores({});
  }
}

export const db = new TripPocketDB();

/**
 * 보기 전용으로 공유받은 여행은 이 기기에서도 고치지 못한다 (data/tripRoles.ts).
 * 기기에서 고친 행(dirty = 1)만 확인 — 동기화로 받은 행(dirty = 0)은 그대로 저장
 */
const tripScoped = {
  trips: (key: unknown) => String(key),
  items: (_: unknown, row?: { tripId?: string }) => row?.tripId,
  bookings: (_: unknown, row?: { tripId?: string }) => row?.tripId,
} as const;
for (const [name, tripOf] of Object.entries(tripScoped)) {
  const table = db.table(name);
  table.hook('creating', (key, row: { id?: string; dirty?: number; tripId?: string }) => {
    if (row.dirty === 1) assertEditable(tripOf(key ?? row.id, row));
  });
  table.hook(
    'updating',
    (mods: { dirty?: number }, key, row: { dirty?: number; tripId?: string }) => {
      if ((mods.dirty ?? row.dirty) === 1) assertEditable(tripOf(key, row));
      return undefined;
    },
  );
}

/** 저장 레코드에서 로컬 전용 필드를 떼어 도메인 객체로 */
export function toDomain<T>(row: Stored<T>): T {
  const { dirty, ...rest } = row;
  return rest as T;
}
