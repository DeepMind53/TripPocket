import { db } from './db';
import { clearReviewQueue } from './reviewQueue';
import { clearSpots } from './savedSpots';
import { clearLocalBackups, listLocalBackups } from './services/localBackups';
import { clearTravelProfile, hasTravelProfile, useTravelProfile } from './travelProfile';

/** 여행 내용이나 다닌 곳이 담긴 기기 값 (localStorage). 화면 취향 값은 남긴다 */
const PERSONAL_KEYS = [
  'tp-airport-bus',
  'tp-alerts',
  'tp-auto-backup-done',
  'tp-changed-items',
  'tp-dayplan',
  'tp-flight-airport',
  'tp-flight-notice',
  'tp-flight-ok',
  'tp-last-path',
  'tp-leg-eta',
  'tp-lodging-recent',
  'tp-observe',
  'tp-photo-hidden',
  'tp-photo-moves',
  'tp-photo-unshare',
  'tp-route-eta',
  'tp-route-left',
  'tp-travel-mode',
];

/** 여행 표 말고 이 기기에만 있는 개인 자료: 백업 파일·개인정보·저장한 위치·못 올린 후기 (2026-12-30 사용자 결정) */
export async function wipePersonal(): Promise<void> {
  clearTravelProfile();
  clearSpots();
  // 남으면 다음에 로그인한 사람 이름으로 올라간다
  clearReviewQueue();
  for (const key of PERSONAL_KEYS)
    try {
      localStorage.removeItem(key);
    } catch {
      // 저장소를 못 쓰면 남은 것도 없다
    }
  await clearLocalBackups();
}

/** 이 기기의 사진·문서까지 — 다른 계정으로 바꾸며 [함께 지우기]를 고를 때 */
export async function wipeFiles(): Promise<void> {
  await db.photos.clear();
  await db.attachments.clear();
  await wipePersonal();
}

/** 이 기기에 남은 앞 사람 자료: 사진 수와, 그 밖(문서·백업·개인정보)이 있는지 */
export async function leftovers(): Promise<{ photos: number; other: boolean }> {
  const [photos, docs, backups] = await Promise.all([
    db.photos.count(),
    db.attachments.count(),
    listLocalBackups(),
  ]);
  return {
    photos,
    other: docs > 0 || backups.length > 0 || hasTravelProfile(useTravelProfile.getState()),
  };
}

/** 이 기기를 처음 상태로 (로그아웃·탈퇴 때 [지우기]) */
export async function wipeDevice(): Promise<void> {
  // 기기 저장소 비우기 (data/dev의 resetLocalDb와 같음 — 샘플 여행 코드를 첫 화면에 싣지 않으려고 직접)
  await db.delete();
  await db.open();
  await wipePersonal();
  // 화면이 들고 있던 앞 사람 설정도 — 남으면 다음 계정 설정으로 올라간다
  await (await import('./settingsStore')).loadSettings();
}
