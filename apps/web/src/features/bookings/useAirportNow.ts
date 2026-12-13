import { isAirportNowAirport, todayIn, type AirportNow } from '@trippocket/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { flightsApi } from '../../data/api/flights';
import { useSettings } from '../../data/settingsStore';

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

/**
 * 출발 날 공항 지금 정보 (실험실 "출발 날 공항 지금", docs/33 §2.1 K1).
 * 실험이 켜져 있고, 출발 날짜가 한국 오늘이고, 인터넷이 될 때만 한 번 부른다.
 * 저장하지 않는다 — 끊기거나 실패하면 null (카드에서 숨김)
 */
export function useAirportNow(
  airport: string | undefined,
  flightNo: string | undefined,
  date: string,
): AirportNow | null {
  const on = useSettings((s) => s.airportNow);
  const online = useOnline();
  const [data, setData] = useState<AirportNow | null>(null);
  const want = on && !!airport && isAirportNowAirport(airport) && date === todayIn('Asia/Seoul');
  useEffect(() => {
    if (!want || !online || !airport) return;
    let alive = true;
    void flightsApi.now(airport, flightNo).then((res) => {
      if (alive) setData(res.ok ? res.data : null);
    });
    return () => {
      alive = false;
    };
  }, [want, online, airport, flightNo]);
  return want && online ? data : null;
}
