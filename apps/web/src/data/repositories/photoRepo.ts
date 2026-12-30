import { uuidv7 } from '@trippocket/shared';
import { nowIso } from '../clock';
import { db, type PhotoRow } from '../db';
import { makeThumb } from '../../shared/lib/imageThumb';

/**
 * 일정 사진·영수증 저장소 (ADR-0012): 이 기기에만. 동기화(dirty)는 없다 — 일부러.
 * 멤버와 공유를 켠 사진만 홈 서버에 올린다 (ADR-0016, data/services/photoShare.ts). 백업 파일에는 [사진도 넣기]를 켰을 때만 (2026-11-13)
 * 아예 지운 일정의 사진은 휴지통 정리(trashRepo.purge) 때 함께 지운다
 */
export const photoRepo = {
  async add(input: Pick<PhotoRow, 'tripId' | 'itemId' | 'kind' | 'blob'>): Promise<PhotoRow> {
    // 목록용 축소판을 함께 (만들 수 없으면 원본만, docs/35 A2)
    const thumb = await makeThumb(input.blob);
    const row: PhotoRow = {
      ...input,
      id: uuidv7(),
      createdAt: nowIso(),
      ...(thumb ? { thumb } : {}),
    };
    await db.photos.add(row);
    return row;
  },

  listByItem(itemId: string): Promise<PhotoRow[]> {
    return db.photos.where('itemId').equals(itemId).sortBy('createdAt');
  },

  /**
   * 축소판이 없는 사진(예전 사진·백업에서 복원)에 하나씩 만들어 둔다 — 목록을 열 때 한가한 틈에 (docs/35 A2).
   * 화면을 닫으면(alive false) 멈춘다
   */
  async fillThumbs(rows: readonly PhotoRow[], alive: () => boolean = () => true): Promise<void> {
    for (const row of rows) {
      if (row.thumb || !alive()) continue;
      await new Promise((ok) => setTimeout(ok, 0));
      const thumb = await makeThumb(row.blob);
      if (!thumb || !alive()) continue;
      await db.photos.update(row.id, { thumb });
    }
  },

  /** 여행의 사진 (영수증 빼고, 찍은 순서) — 경로 다시 보기의 추억 카드 (2026-12-23) */
  listPhotosByTrip(tripId: string): Promise<PhotoRow[]> {
    return db.photos
      .where('tripId')
      .equals(tripId)
      .filter((p) => p.kind === 'photo')
      .sortBy('createdAt');
  },

  /** 여행의 사진 수 (회고 카드, 영수증 빼고) */
  countByTrip(tripId: string): Promise<number> {
    return db.photos
      .where('tripId')
      .equals(tripId)
      .filter((p) => p.kind === 'photo')
      .count();
  },

  /** 다른 일정으로 옮기기 (편집에서 날짜·일정 고르기) */
  async moveTo(id: string, itemId: string): Promise<void> {
    await db.photos.update(id, { itemId });
  },

  /** 영수증에서 읽은 글 (분석 결과 또는 사용자가 고친 글) */
  async setText(
    id: string,
    text: string,
    source: PhotoRow['textSource'],
    /** 사용자가 고친 글 — [다시 분석]이 덮기 전에 묻는다 */
    edited = false,
  ): Promise<void> {
    await db.photos.update(id, { text, textSource: source, textEdited: edited || undefined });
  },

  /** 영수증 줄 자리·번역 (사진 위에 번역 덮기) */
  async setRows(id: string, rows: PhotoRow['rows']): Promise<void> {
    await db.photos.update(id, { rows });
  },

  /** 멤버 공유 표시 (ADR-0016) — 서버에 올렸으면 시각, 껐으면 undefined */
  async setShared(id: string, at: string | undefined): Promise<void> {
    await db.photos.update(id, { sharedAt: at });
  },

  /** 사진 ↔ 영수증 (기록 탭에서 바꾸기, 2026-12-23) */
  async setKind(id: string, kind: PhotoRow['kind']): Promise<void> {
    await db.photos.update(id, { kind });
  },

  /** 사진 분류 묶음 */
  async setTag(id: string, tag: NonNullable<PhotoRow['tag']>): Promise<void> {
    await db.photos.update(id, { tag });
  },

  /** 기록 탭 사진 모아보기 — 찍은 순 */
  listAll(): Promise<PhotoRow[]> {
    return db.photos.orderBy('id').toArray();
  },

  async remove(id: string): Promise<void> {
    await db.photos.delete(id);
  },
};
