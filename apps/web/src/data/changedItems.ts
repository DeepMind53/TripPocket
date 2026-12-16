import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { useSettings } from './settingsStore';

/**
 * 실험실 "새로 바뀐 일정 표시" (2026-12-11): 동기화로 받은 일정(일행·내 다른 기기에서 바뀜) id를 이 기기에 둔다.
 * 일정을 열어 보면 지운다. 서버·백업에는 남기지 않는다 (누가 바꿨는지는 저장하지 않음 — 스키마 변경 없음)
 */
const KEY = 'tp-changed-items';
const MAX = 300;
/** 표시를 두는 시간 — 지나면 저절로 사라진다 (2026-12-16 사용자 요청 "24시간 지나거나 누르면 없어지게") */
export const CHANGED_TTL_MS = 24 * 60 * 60 * 1000;

/** [일정 id, 받은 시각(ms)] — 예전에는 id만 저장했다 (그건 지금 받은 것으로) */
type Entry = [string, number];

function load(): Entry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    const now = Date.now();
    return v.flatMap((x): Entry[] => {
      if (typeof x === 'string') return [[x, now]];
      if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'number')
        return [[x[0], x[1]]];
      return [];
    });
  } catch {
    return [];
  }
}

const useChanged = create<{ entries: Entry[] }>(() => ({ entries: load() }));

function save(entries: Entry[]): void {
  useChanged.setState({ entries });
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // 저장 못 해도 이번 실행에서는 보인다
  }
}

const fresh = (entries: readonly Entry[], now: number) =>
  entries.filter(([, at]) => now - at < CHANGED_TTL_MS);

/** 동기화가 받은 일정 — 실험을 켰을 때만 남긴다 (처음 받기·지운 일정은 빼고 부른다) */
export function markChanged(ids: readonly string[]): void {
  if (ids.length === 0 || useSettings.getState().groupChanges !== true) return;
  const now = Date.now();
  const cur = fresh(useChanged.getState().entries, now).filter(([id]) => !ids.includes(id));
  save([...ids.map((id): Entry => [id, now]), ...cur].slice(0, MAX));
}

/** 일정을 열거나 "새로 바뀜"을 누르면 지운다 */
export function clearChanged(id: string): void {
  const cur = useChanged.getState().entries;
  if (cur.some(([x]) => x === id)) save(cur.filter(([x]) => x !== id));
}

const EMPTY: ReadonlySet<string> = new Set();

/** on = 실험을 켰는지 — 끄면 빈 목록. 24시간 지난 것은 빼고, 가장 먼저 지날 때 다시 그린다 */
export function useChangedItems(on: boolean): ReadonlySet<string> {
  const entries = useChanged((s) => s.entries);
  const [now, setNow] = useState(() => Date.now());
  const live = useMemo(() => (on ? fresh(entries, now) : []), [on, entries, now]);
  const nextEnd = live.length ? Math.min(...live.map(([, at]) => at + CHANGED_TTL_MS)) : null;
  useEffect(() => {
    if (nextEnd === null) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextEnd - Date.now()) + 50);
    return () => window.clearTimeout(id);
  }, [nextEnd]);
  return useMemo(() => (live.length ? new Set(live.map(([id]) => id)) : EMPTY), [live]);
}
