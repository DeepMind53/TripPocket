import { diffDays, todayIn } from '@trippocket/shared';
import { tripRepo } from '../repositories/tripRepo';
import { createBackup } from './backupService';
import { localBackupName, saveLocalBackup } from './localBackups';

/**
 * 여행이 끝난 뒤 이 기기에 자동 백업 (docs/35 B20, 2026-12-04 사용자 결정 "바로 적용").
 * 귀국 다음 날부터 7일 안에 앱을 처음 열 때 한 번, 사진은 빼고 데이터만 기기 파일 공간(OPFS)에 남긴다 — 서버로 보내지 않는다.
 * 같은 여행은 한 번만. 끄기는 백업 화면 스위치(AUTO_BACKUP_KEY = '0')
 */
export const AUTO_BACKUP_KEY = 'tp-auto-backup';
const DONE_KEY = 'tp-auto-backup-done';

function doneIds(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** 남겼으면 그 여행 이름, 아니면 null */
export async function autoBackupEndedTrips(now = new Date()): Promise<string | null> {
  try {
    if (localStorage.getItem(AUTO_BACKUP_KEY) === '0') return null;
  } catch {
    return null;
  }
  const done = new Set(doneIds());
  const ended = (await tripRepo.listActive()).filter((trip) => {
    if (done.has(trip.id)) return false;
    const since = diffDays(trip.endDate, todayIn(trip.timezone, now));
    return since >= 1 && since <= 7;
  });
  if (ended.length === 0) return null;
  const file = await createBackup();
  const saved = await saveLocalBackup(localBackupName(file.exportedAt), JSON.stringify(file));
  // 저장 공간이 없거나 OPFS를 못 써도 다시 묻지 않는다 (앱을 열 때마다 시도하지 않게)
  const next = [...done, ...ended.map((t) => t.id)].slice(-100);
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify(next));
  } catch {
    // 못 적으면 다음에 한 번 더 남길 뿐
  }
  if (!saved) return null;
  return [...ended].sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0]!.title;
}
