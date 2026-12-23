import type { Trip } from '@trippocket/shared';
import { CaptureTile } from './CaptureTile';
import { usePhotoAttach } from './usePhotoAttach';

/**
 * 빠른 메뉴 [사진]·[영수증] (ADR-0012 — 2026-11-11): 휴대폰 카메라를 열거나 사진을 고른 뒤,
 * 붙일 일정을 여행 일정에서 고른다 (2026-11-13 사용자 요청, 지금 일정에 [지금] 표시).
 * 사진은 이 기기에만 (서버·동기화 없음, 백업 파일은 켰을 때만). trip이 없으면 지금 여행 중인 여행을 쓴다
 */
export function PhotoCaptureButtons({ trip }: { trip?: Trip | undefined }) {
  const { ask, sheet } = usePhotoAttach(trip);
  return (
    <>
      <CaptureTile kind="photo" onFiles={(f) => void ask(f, 'photo')} />
      <CaptureTile kind="receipt" onFiles={(f) => void ask(f, 'receipt')} />
      {sheet}
    </>
  );
}
