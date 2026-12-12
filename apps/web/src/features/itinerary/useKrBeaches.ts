import { addDays, todayIn, type ItineraryItem, type LocalDate } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { api } from '../../data/api/client';
import { seaSpotCoords } from '../../domain/beachSpot';

/** 기상청 해수욕장 값 (서버 /api/info/beach-kr) */
export interface KrBeachDay {
  wave?: number;
  waterTemp?: number;
  tides: { time: string; type: 'high' | 'low' }[];
}

/** 같은 해수욕장·날짜는 이번 실행에서 1시간 안에 다시 묻지 않는다 */
const memo = new Map<string, { at: number; p: Promise<KrBeachDay | null> }>();
const HOUR = 3_600_000;
export const resetKrBeachMemo = () => memo.clear();

function fetchBeach(num: number, date: LocalDate): Promise<KrBeachDay | null> {
  const k = `${num}:${date}`;
  const hit = memo.get(k);
  if (hit && Date.now() - hit.at < HOUR) return hit.p;
  const p = api<{ beach: KrBeachDay }>(`/api/info/beach-kr?num=${num}&date=${date}`).then((r) =>
    r.ok ? r.data.beach : null,
  );
  memo.set(k, { at: Date.now(), p });
  return p;
}

/** 기상청이 값을 주는 날: 오늘~3일 뒤(파고·수온), 6~8월(물때) */
const krDateOk = (date: LocalDate) => {
  const today = todayIn('Asia/Seoul');
  const m = date.slice(5, 7);
  return (date >= today && date <= addDays(today, 3)) || (m >= '06' && m <= '08');
};

/**
 * 국내 공식 해수욕장 일정이면 기상청 파고·수온·물때 (실험실 "해변 파도·자외선", 15102239).
 * 해수욕장 표(약 18KB)는 켜져 있을 때만 따로 불러온다. 서버에는 해수욕장 번호와 날짜만 보낸다.
 * 결과: 일정 id → 기상청 값 (없거나 실패하면 빠짐 → 화면은 Open-Meteo 값)
 */
export function useKrBeaches(
  items: readonly ItineraryItem[],
  date: LocalDate | null,
  on: boolean,
): ReadonlyMap<string, KrBeachDay> {
  const [out, setOut] = useState<{ key: string; map: ReadonlyMap<string, KrBeachDay> }>({
    key: '',
    map: EMPTY,
  });
  const spots =
    on && date && krDateOk(date)
      ? items.flatMap((it) => {
          const c = seaSpotCoords(it);
          // 키에 넣어 다시 나누므로 구분 글자(| @)는 뺀다
          const text = `${it.title} ${it.place?.name ?? ''}`.replace(/[|@]/g, ' ');
          return c ? [{ id: it.id, text, c }] : [];
        })
      : [];
  const key = spots.length
    ? `${date}|${spots.map((s) => `${s.id}@${s.c.lat},${s.c.lng}@${s.text}`).join('|')}`
    : '';
  useEffect(() => {
    if (!key || !date) return;
    let alive = true;
    const list = key
      .split('|')
      .slice(1)
      .map((s) => {
        const [id, ll, text] = s.split('@');
        const [lat, lng] = (ll ?? '').split(',').map(Number);
        return { id: id!, text: text ?? '', c: { lat: lat ?? 0, lng: lng ?? 0 } };
      });
    void import('../../domain/krBeach').then(async ({ krBeachOf }) => {
      const found = list.flatMap((s) => {
        const b = krBeachOf(s.text, s.c);
        return b ? [{ id: s.id, num: b.num }] : [];
      });
      const results = await Promise.all(found.map((f) => fetchBeach(f.num, date)));
      if (!alive) return;
      const map = new Map<string, KrBeachDay>();
      found.forEach((f, i) => {
        const r = results[i];
        if (r && (r.wave !== undefined || r.waterTemp !== undefined || r.tides.length > 0))
          map.set(f.id, r);
      });
      setOut({ key, map });
    });
    return () => {
      alive = false;
    };
  }, [key, date]);
  return key && out.key === key ? out.map : EMPTY;
}

const EMPTY: ReadonlyMap<string, KrBeachDay> = new Map();
