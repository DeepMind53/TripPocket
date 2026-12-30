/**
 * 백업 복원 전 미리보기 (docs/35 B12, 2026-12-04): 파일에 든 여행 목록과 지금 기기 비교.
 * 전체 바꾸기를 하면 "이 기기에만 있는 여행"이 사라진다는 것을 미리 보여 준다
 */
export interface TripLike {
  id: string;
  title?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  deletedAt?: unknown;
  updatedAt?: unknown;
  /** 서버에 올라가 있음 — 전체 바꾸기를 해도 다시 받아 온다 */
  onServer?: boolean;
}

export interface BackupTrip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
}

export function compareBackup(
  fileTrips: readonly TripLike[],
  /** 지운 여행도 넣어서 (지운 것은 합치기에서 빠진다고 알린다) */
  deviceTrips: readonly TripLike[],
  /** 다른 계정 파일 — 모두 새 사본으로 들어온다 */
  foreign = false,
): {
  inFile: BackupTrip[];
  /** 전체 바꾸기를 하면 사라지는 여행 */
  onlyHere: BackupTrip[];
  /** 합치면 새로 들어오는 여행 */
  added: BackupTrip[];
  /** 이 기기에서 지워서 합쳐도 안 들어오는 여행 */
  deleted: BackupTrip[];
} {
  const live = (list: readonly TripLike[]): BackupTrip[] =>
    list
      .filter((t) => !t.deletedAt)
      .map((t) => ({
        id: t.id,
        title: typeof t.title === 'string' ? t.title : '',
        startDate: typeof t.startDate === 'string' ? t.startDate : '',
        endDate: typeof t.endDate === 'string' ? t.endDate : '',
      }))
      .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  const inFile = live(fileTrips);
  const fileIds = new Set(foreign ? [] : inFile.map((t) => t.id));
  const at = (t: TripLike | undefined) => String(t?.updatedAt ?? '');
  const inFileById = new Map(fileTrips.map((t) => [t.id, t]));
  const hereById = new Map(foreign ? [] : deviceTrips.map((t) => [t.id, t]));
  // 합치기 규칙과 같게: 파일 것이 더 최근이면 지운 여행도 들어온다
  const stays = (id: string) => {
    const h = hereById.get(id);
    return !!h?.deletedAt && at(inFileById.get(id)) <= at(h);
  };
  return {
    inFile,
    onlyHere: live(deviceTrips.filter((t) => !t.onServer)).filter((t) => !fileIds.has(t.id)),
    added: inFile.filter(
      (t) => !hereById.has(t.id) || (!!hereById.get(t.id)!.deletedAt && !stays(t.id)),
    ),
    deleted: inFile.filter((t) => stays(t.id)),
  };
}
