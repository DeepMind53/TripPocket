import type { Coords, LegEta, LegMode } from '@trippocket/shared';
import { create } from 'zustand';
import { api } from './client';

/**
 * 일정 사이 이동 수단으로 잰 시간 (사용자 요청 2026-12-07): 이 기기에만 (사용자 결정 — Google 결과를 서버·일행에 남기지 않는다).
 * 고른 뒤 한 번만 재고, [다시 재기]로만 다시. 30일 지나면 버리고 한 번 더 잰다 (약관상 오래 두지 않게)
 */
const KEY = 'tp-leg-eta';
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const MAX = 500;

/** none = 길이 없었음 (다시 재기 전까지 그대로) */
export type LegResult = { at: number; eta: LegEta | null };
type Store = Record<string, LegResult>;

export const legKey = (itemId: string, modes: readonly LegMode[], from: Coords, to: Coords) =>
  `${itemId}|${modes.join('+')}|${[from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(4)).join(',')}`;

function load(): Store {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
    return Object.fromEntries(
      Object.entries(all).filter(
        ([k, v]) =>
          Date.now() - v.at < KEEP_MS &&
          // 수단별 몫(parts)이 없던 예전 조합 측정은 버리고 한 번 더 잰다 (2026-12-12)
          !(v.eta?.source === 'google' && k.split('|')[1]?.includes('+') && !v.eta.parts),
      ),
    );
  } catch {
    return {};
  }
}

export const useLegEtas = create<{ results: Store; busy: Record<string, true> }>(() => ({
  results: load(),
  busy: {},
}));

function save(): void {
  const entries = Object.entries(useLegEtas.getState().results)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // 저장 못 해도 이번 실행에서는 보인다
  }
}

/**
 * 잰다 (같은 칸을 재는 중이면 건너뜀). 오프라인·서버 오류면 남기지 않아 다음에 다시 잰다.
 * 오늘 한도를 다 썼으면(429) 남기지 않는다 — 화면은 직선거리
 */
export async function measureLeg(
  key: string,
  body: { from: Coords; to: Coords; google: boolean; modes: LegMode[] },
): Promise<void> {
  if (useLegEtas.getState().busy[key]) return;
  useLegEtas.setState((s) => ({ busy: { ...s.busy, [key]: true } }));
  try {
    const res = await api<LegEta>('/api/routes/leg', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (!res.ok) return;
    const eta = res.data.min === undefined ? null : res.data;
    useLegEtas.setState((s) => ({ results: { ...s.results, [key]: { at: Date.now(), eta } } }));
    save();
  } finally {
    useLegEtas.setState((s) => {
      const { [key]: _done, ...busy } = s.busy;
      return { busy };
    });
  }
}
