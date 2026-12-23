import type { KeepStage } from '../domain/photoKeep';
import { useAuth } from './authStore';

/**
 * 여행 사진·영상을 이 기기에 받았는지, 받기 안내를 어느 단계까지 보여 줬는지 (2026-12-23 사용자 요청).
 * 계정마다 이 기기에 적는다 (서버에 보내지 않음)
 */
const key = (kind: 'saved' | 'shown', tripId: string) =>
  `tp-photo-${kind}:${useAuth.getState().me?.id ?? 'local'}:${tripId}`;

function read<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // 못 적으면 다음에 한 번 더 안내될 뿐
  }
}

/** 사진 모두 받기·경로 영상·그림 저장을 한 번이라도 했으면 */
export const markTripSaved = (tripId: string) => write(key('saved', tripId), true);
export const tripSaved = (tripId: string) => read(key('saved', tripId), false);
export const shownStages = (tripId: string) => read<KeepStage[]>(key('shown', tripId), []);
export const markStageShown = (tripId: string, stage: KeepStage) =>
  write(key('shown', tripId), [...new Set([...shownStages(tripId), stage])]);

/** 내 화면에서 숨긴 멤버 사진 */
const HIDDEN = 'tp-photo-hidden';
export const hiddenPhotos = () => new Set(read<string[]>(HIDDEN, []));
export const hidePhoto = (id: string) => write(HIDDEN, [...hiddenPhotos(), id].slice(-1000));
