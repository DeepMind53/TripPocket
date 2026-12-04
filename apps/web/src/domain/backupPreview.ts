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
}

export interface BackupTrip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
}

export function compareBackup(
  fileTrips: readonly TripLike[],
  deviceTrips: readonly TripLike[],
): { inFile: BackupTrip[]; onlyHere: BackupTrip[]; comeBack: BackupTrip[] } {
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
  const here = live(deviceTrips);
  const fileIds = new Set(inFile.map((t) => t.id));
  const hereIds = new Set(here.map((t) => t.id));
  return {
    inFile,
    onlyHere: here.filter((t) => !fileIds.has(t.id)),
    comeBack: inFile.filter((t) => !hereIds.has(t.id)),
  };
}
