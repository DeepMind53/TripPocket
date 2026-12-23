import { useEffect, useRef } from 'react';
import { useParams } from 'react-router';
import { useTrip } from '../../data/hooks';
import { usePhotoAttach } from './usePhotoAttach';

/**
 * ⚡ 버튼 꾹 누르기로 찍은 사진 붙이기 (2026-12-23 사용자 요청): 찍은 사진(files)이 바뀔 때마다
 * 붙일 일정을 고르는 시트를 띄운다. 여행 화면이면 그 여행, 아니면 지금 여행 중인 여행. 찍을 때만 불러온다
 */
export function QuickShotAttach({ files }: { files: File[] }) {
  const { tripId = '' } = useParams();
  const trip = useTrip(tripId);
  const { ask, sheet, ready: tripsReady } = usePhotoAttach(trip ?? undefined);
  const done = useRef<File[] | null>(null);
  const ready = trip !== undefined && tripsReady;
  useEffect(() => {
    if (!ready || done.current === files) return;
    done.current = files;
    void ask(files, 'photo');
  }, [files, ready, ask]);
  return sheet;
}
