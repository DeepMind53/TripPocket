import Dexie from 'dexie';

/**
 * 기기 DB에 쓰지 못한 오류인가 (저장공간 부족·묶음 취소 등). 화면이 기다리지 않고 부른 저장이 실패하면
 * App이 한 번 알린다. 로그아웃하며 DB를 닫을 때 끊긴 것은 뺀다
 */
export function isSaveError(reason: unknown): boolean {
  return reason instanceof Dexie.DexieError && reason.name !== Dexie.errnames.DatabaseClosed;
}
