import { useEffect, useState } from 'react';
import type * as CityEventsModule from './cityEvents.data';

/** 도시 행사 자료를 마지막으로 확인한 날 (월간 갱신 A2-2) — 자료 파일과 따로 두어 이 날짜만 쓰는 곳이 자료를 받지 않게 */
export const CITY_EVENTS_CHECKED_AT = '2026-12-13';

/** 실험실 cityEvents: 도시 100곳 행사 자료는 처음 쓸 때 따로 받는다 (첫 화면 크기에 안 들어감) */
export type CityEventsData = typeof CityEventsModule;

let loading: Promise<CityEventsData> | null = null;
let loaded: CityEventsData | null = null;

export function loadCityEvents(): Promise<CityEventsData> {
  loading ??= import('./cityEvents.data').then((m) => (loaded = m));
  return loading;
}

/** 켜져 있을 때만 받는다. 받기 전·꺼짐은 null */
export function useCityEvents(on: boolean): CityEventsData | null {
  const [data, setData] = useState<CityEventsData | null>(loaded);
  useEffect(() => {
    if (!on || data) return;
    let alive = true;
    void loadCityEvents().then((m) => alive && setData(m));
    return () => {
      alive = false;
    };
  }, [on, data]);
  return on ? data : null;
}
