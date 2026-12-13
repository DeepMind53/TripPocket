import type { Coords } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { api } from './client';

/** 국내 축제·행사 (한국관광공사, 서버 `POST /api/info/festivals` — 좌표 30km 안, 최대 10개) */
export interface DomesticFestival {
  id: string;
  title: string;
  address: string;
  start: string;
  end: string;
  coords: Coords;
}

/** 같은 좌표·기간은 앱을 켠 동안 한 번만 묻는다 (여행 카드가 여럿이어도) */
const cache = new Map<string, Promise<DomesticFestival[]>>();

export function fetchFestivals(
  near: Coords,
  from: string,
  to: string,
): Promise<DomesticFestival[]> {
  const key = `${near.lat.toFixed(3)},${near.lng.toFixed(3)},${from},${to}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = api<{ festivals: DomesticFestival[] }>('/api/info/festivals', {
      method: 'POST',
      body: JSON.stringify({ near, from, to }),
    }).then((r) => {
      // 실패(오프라인·서버 꺼짐)는 기억하지 않고 다음에 다시
      if (!r.ok) cache.delete(key);
      return r.ok ? r.data.festivals : [];
    });
    cache.set(key, hit);
  }
  return hit;
}

/** 꺼져 있거나 좌표가 없으면 null. 받기 전에도 null */
export function useFestivals(
  near: Coords | undefined,
  from: string,
  to: string,
  on: boolean,
): DomesticFestival[] | null {
  const [list, setList] = useState<{ key: string; items: DomesticFestival[] } | null>(null);
  const key = near ? `${near.lat},${near.lng},${from},${to}` : '';
  useEffect(() => {
    if (!on || !near) return;
    let alive = true;
    void fetchFestivals(near, from, to).then((items) => alive && setList({ key, items }));
    return () => {
      alive = false;
    };
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return on && near && list?.key === key ? list.items : null;
}
