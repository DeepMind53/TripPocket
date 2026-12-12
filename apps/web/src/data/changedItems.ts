import { create } from 'zustand';
import { useSettings } from './settingsStore';

/**
 * 실험실 "새로 바뀐 일정 표시" (2026-12-11): 동기화로 받은 일정(일행·내 다른 기기에서 바뀜) id를 이 기기에 둔다.
 * 일정을 열어 보면 지운다. 서버·백업에는 남기지 않는다 (누가 바꿨는지는 저장하지 않음 — 스키마 변경 없음)
 */
const KEY = 'tp-changed-items';
const MAX = 300;

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const useChanged = create<{ ids: string[] }>(() => ({ ids: load() }));

function save(ids: string[]): void {
  useChanged.setState({ ids });
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // 저장 못 해도 이번 실행에서는 보인다
  }
}

/** 동기화가 받은 일정 — 실험을 켰을 때만 남긴다 (처음 받기·지운 일정은 빼고 부른다) */
export function markChanged(ids: readonly string[]): void {
  if (ids.length === 0 || useSettings.getState().groupChanges !== true) return;
  const cur = useChanged.getState().ids.filter((id) => !ids.includes(id));
  save([...ids, ...cur].slice(0, MAX));
}

export function clearChanged(id: string): void {
  const cur = useChanged.getState().ids;
  if (cur.includes(id)) save(cur.filter((x) => x !== id));
}

const EMPTY: ReadonlySet<string> = new Set();

/** on = 실험을 켰는지 — 끄면 빈 목록 */
export function useChangedItems(on: boolean): ReadonlySet<string> {
  const ids = useChanged((s) => s.ids);
  return on && ids.length ? new Set(ids) : EMPTY;
}
