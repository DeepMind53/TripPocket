import { create } from 'zustand';
import { settingsRepo } from './repositories/settingsRepo';

/**
 * 실험실 "이동 예약 확인" (2026-12-15): [괜찮아요]로 넘긴 날 (여행 id|날짜). 이 기기에만 둔다
 */
const KEY = 'transferGap:dismissed';
const MAX = 200;

export const useTransferGapDismissed = create<{ keys: readonly string[] }>(() => ({ keys: [] }));

let loaded: Promise<void> | null = null;
/** 처음 쓸 때 한 번 읽는다 */
export function loadTransferGapDismissed(): Promise<void> {
  loaded ??= settingsRepo.get<string[]>(KEY, []).then((keys) => {
    const now = useTransferGapDismissed.getState().keys;
    useTransferGapDismissed.setState({ keys: [...new Set([...keys, ...now])] });
  });
  return loaded;
}

export const transferGapKey = (tripId: string, date: string) => `${tripId}|${date}`;

export function dismissTransferGap(tripId: string, date: string): void {
  const keys = [...useTransferGapDismissed.getState().keys, transferGapKey(tripId, date)].slice(
    -MAX,
  );
  useTransferGapDismissed.setState({ keys });
  void settingsRepo.set(KEY, keys);
}
