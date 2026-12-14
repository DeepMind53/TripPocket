import { settingsRepo } from '../repositories/settingsRepo';
import { api } from './client';

/**
 * 실험실 공개 정보 (2026-12-14, 서버 routes/labInfo.ts). 좌표는 여행지·일정 장소뿐(현재 위치 아님)이고 본문으로만 보낸다.
 * 더위 지수·국립공원 알림은 기기에 저장해 오프라인에서도 마지막 값을 보여 준다. 공항·버스처럼 지금 값은 저장하지 않는다
 */
export interface HeatJp {
  station: string;
  days: { date: string; max: number }[];
}
export interface UsAirportDelay {
  airport: string;
  kind: 'groundStop' | 'groundDelay' | 'departure' | 'arrival';
  avgMin?: number;
  maxMin?: number;
  until?: string;
}
export interface ParkingLot {
  name: string;
  total: number;
  used: number;
}
export interface NpsAlert {
  park: string;
  category: string;
  title: string;
  url?: string;
}
export interface HkBusEta {
  stop: string;
  meters: number;
  arrivals: { route: string; dest: string; min: number }[];
}

/** 근처 추천 (실험실 2차 tourNear·wikiNear): 관광공사 관광지·음식점·문화시설 / 위키백과 문서 */
export interface NearPick {
  title: string;
  kind: 'spot' | 'food' | 'culture' | 'wiki';
  meters: number;
  lat: number;
  lng: number;
  address?: string;
  url?: string;
}

interface LatLng {
  lat: number;
  lng: number;
}
const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });
/** 장소 좌표는 약 100m로 줄여 보낸다 (정류장·공원 찾기엔 충분) */
const round = (p: LatLng): LatLng => ({
  lat: Math.round(p.lat * 1000) / 1000,
  lng: Math.round(p.lng * 1000) / 1000,
});

interface Cached<T> {
  at: number;
  value: T;
}
/** 저장해 둔 값이 ttl 안이면 그것, 아니면 새로 받는다. 실패·오프라인이면 저장해 둔 값, 그것도 없으면 fallback */
async function kept<T>(key: string, ttl: number, load: () => Promise<T | undefined>, fallback: T) {
  const hit = await settingsRepo.get<Cached<T> | null>(key, null);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return hit?.value ?? fallback;
  const value = await load();
  if (value === undefined) return hit?.value ?? fallback;
  await settingsRepo.set(key, { at: Date.now(), value } satisfies Cached<T>);
  return value;
}

const HOUR = 3_600_000;

export const labInfoApi = {
  heatJp: (at: LatLng) => {
    const p = round(at);
    return kept<HeatJp | null>(
      `heatJp1:${p.lat},${p.lng}`,
      3 * HOUR,
      async () => {
        const r = await api<{ heat: HeatJp | null }>('/api/labs/heat-jp', post(p));
        return r.ok ? r.data.heat : undefined;
      },
      null,
    );
  },
  usAirports: async (): Promise<UsAirportDelay[] | null> => {
    const r = await api<{ delays: UsAirportDelay[] }>('/api/labs/us-airports');
    return r.ok ? r.data.delays : null;
  },
  parking: async (airport: string): Promise<ParkingLot[] | null> => {
    const r = await api<{ lots: ParkingLot[] }>(`/api/labs/parking/${encodeURIComponent(airport)}`);
    return r.ok ? r.data.lots : null;
  },
  nps: (points: readonly LatLng[]) => {
    const ps = [...new Map(points.map(round).map((p) => [`${p.lat},${p.lng}`, p])).values()]
      .sort((a, b) => a.lat - b.lat || a.lng - b.lng)
      .slice(0, 30);
    return kept<NpsAlert[]>(
      `nps1:${ps.map((p) => `${p.lat},${p.lng}`).join('|')}`,
      HOUR,
      async () => {
        if (!ps.length) return [];
        const r = await api<{ alerts: NpsAlert[] }>('/api/labs/nps', post({ points: ps }));
        return r.ok ? r.data.alerts : undefined;
      },
      [],
    );
  },
  /** 누를 때만 — 실패·오프라인이면 undefined */
  tourNear: async (at: LatLng): Promise<NearPick[] | undefined> => {
    const r = await api<{ picks: NearPick[] }>('/api/labs/tour-near', post(round(at)));
    return r.ok ? r.data.picks : undefined;
  },
  wikiNear: async (at: LatLng): Promise<NearPick[] | undefined> => {
    const r = await api<{ picks: NearPick[] }>('/api/labs/wiki-near', post(round(at)));
    return r.ok ? r.data.picks : undefined;
  },
  hkBus: async (at: LatLng): Promise<HkBusEta | null | undefined> => {
    const r = await api<{ eta: HkBusEta | null }>('/api/labs/hk-bus', post(round(at)));
    return r.ok ? r.data.eta : undefined;
  },
};

/** 실험실 "환율 2주 흐름" (2026-12-14): 서버에 쌓인 고시 환율. 기기에 하루 두고 오프라인에서도 마지막 값 */
export const fetchFxTrend = (currency: string) =>
  kept<{ date: string; rate: number }[]>(
    `fxTrend1:${currency}`,
    6 * HOUR,
    async () => {
      const r = await api<{ days: { date: string; rate: number }[] }>(
        `/api/labs/fx-trend/${encodeURIComponent(currency)}`,
      );
      return r.ok ? r.data.days : undefined;
    },
    [],
  );
