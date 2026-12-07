import type { ItineraryItem, LegMode } from '@trippocket/shared';

/** 일정에 고른 이동 수단 목록 — 예전 legMode 하나만 있는 일정도 (2026-12-07) */
export function legModesOf(item: Pick<ItineraryItem, 'legMode' | 'legModes'>): LegMode[] {
  return item.legModes ?? (item.legMode ? [item.legMode] : []);
}

/** 저장할 값: 목록 + 예전 앱용 첫 수단 (비우면 둘 다 지움) */
export function legModesPatch(
  modes: readonly LegMode[],
): Pick<ItineraryItem, 'legMode' | 'legModes'> {
  return modes.length
    ? { legModes: [...modes], legMode: modes[0] }
    : { legModes: undefined, legMode: undefined };
}
