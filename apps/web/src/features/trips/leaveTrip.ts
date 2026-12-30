import type { Trip } from '@trippocket/shared';
import { shareApi } from '../../data/api/share';
import { forgetTrip } from '../../data/services/forgetTrip';
import i18n from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { confirmAction, toast } from '../../shared/ui';

/** 일행이 스스로 나간다 — 서버에서 빠진 뒤 이 기기에서도 지운다 (2026-12-16 점검 Q2). onLeft: 지우기 전에 화면을 옮긴다 */
export async function leaveTrip(trip: Trip, myId: string, onLeft: () => void): Promise<void> {
  const t = i18n.t;
  const sure = await confirmAction({
    title: t('share.leave'),
    message: t('share.leaveAsk'),
    ok: t('share.leave'),
    danger: true,
  });
  if (!sure) return;
  const r = await runWithToast(() => shareApi.remove(trip.id, myId), t('share.leaveFailed'));
  if (!r?.ok) return;
  onLeft();
  await forgetTrip(trip.id);
  toast(t('share.left', { trip: trip.title }));
}
