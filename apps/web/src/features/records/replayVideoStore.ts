import type { Trip } from '@trippocket/shared';
import { create } from 'zustand';
import { markTripSaved } from '../../data/photoSaved';
import type { ReplayStop } from '../../domain/routeReplay';
import i18n from '../../i18n';
import { toast } from '../../shared/ui';

/** 지금 만드는 경로 동영상 (한 번에 하나) — 카드를 접거나 다른 화면으로 가도 이어서 만들고 저장한다 */
interface ReplayVideoState {
  tripId: string | null;
  /** 만든 정도 0~100 */
  percent: number;
}
export const useReplayVideo = create<ReplayVideoState>(() => ({ tripId: null, percent: 0 }));

export const canSaveVideo = () =>
  typeof VideoEncoder !== 'undefined' ||
  (typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype);

/** 재생 화면과 따로 동영상을 만들어 바로 내려받는다 (2026-12-28 사용자 요청) */
export async function saveReplayVideo(trip: Trip, stops: readonly ReplayStop[]): Promise<void> {
  if (useReplayVideo.getState().tripId) return;
  useReplayVideo.setState({ tripId: trip.id, percent: 0 });
  // 만드는 동안 휴대폰 화면이 꺼지면 멈추므로 켜 둔다 (안 되는 기기는 그냥)
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    const [video, files] = await Promise.all([
      import('./replayVideo'),
      import('../backup/backupUtils'),
    ]);
    const blob = await video.makeReplayVideo(trip.title, stops, (f) => {
      const percent = Math.floor(f * 100);
      if (percent !== useReplayVideo.getState().percent) useReplayVideo.setState({ percent });
    });
    if (!blob) {
      toast(i18n.t('routeReplay.noVideo'));
      return;
    }
    files.downloadFile(
      new File([blob], `trippocket-route.${blob.type === 'video/mp4' ? 'mp4' : 'webm'}`, {
        type: blob.type,
      }),
    );
    markTripSaved(trip.id);
    toast(i18n.t('routeReplay.videoSaved'));
  } catch {
    toast(i18n.t('common.failed'));
  } finally {
    void lock?.release().catch(() => undefined);
    useReplayVideo.setState({ tripId: null, percent: 0 });
  }
}
