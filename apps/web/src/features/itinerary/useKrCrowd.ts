import { addDays, todayIn, type ItineraryItem, type LocalDate } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { api } from '../../data/api/client';
import type { CrowdData } from '../../domain/krCrowd';

/** 같은 시군구는 이번 실행에서 6시간 안에 다시 묻지 않는다 (서버도 하루 보관) */
const memo = new Map<string, { at: number; p: Promise<CrowdData | null> }>();
export const resetKrCrowdMemo = () => memo.clear();

function fetchCrowd(signgu: string): Promise<CrowdData | null> {
  const hit = memo.get(signgu);
  if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.p;
  const p = api<{ crowd: CrowdData }>(`/api/info/crowd-kr?signgu=${signgu}`).then((r) =>
    r.ok ? r.data.crowd : null,
  );
  memo.set(signgu, { at: Date.now(), p });
  return p;
}

/** 관광지가 될 만한 일정만 (식당·카페·숙소·이동은 뺀다) */
const KINDS: readonly ItineraryItem['kind'][] = ['place', 'activity'];

/**
 * 국내 관광지 일정마다 그날 방문 집중률 예측 (실험실 "관광지 방문 집중률", 한국관광공사 15128555).
 * 장소 주소(없으면 여행지 이름)로 시군구 코드를 이 기기에서 찾고, 서버에는 그 코드만 보낸다.
 * 예측은 오늘부터 30일. 결과: 일정 id → 집중률(%)
 */
export function useKrCrowd(
  items: readonly ItineraryItem[],
  date: LocalDate | null,
  /** 국내 여행이면 여행지 이름(없으면 ''), 해외면 null — 해외는 아무것도 부르지 않는다 */
  region: string | null,
  on: boolean,
): ReadonlyMap<string, number> {
  return useKrCrowdDays(items, date, region, on).rates;
}

/** 여행 기간 중 더 한산한 날 (실험실 "더 한산한 날", 2026-12-14) */
export interface QuietDay {
  date: string;
  rate: number;
}

/**
 * useKrCrowd + 실험실 "더 한산한 날": range(여행 기간)를 주면 일정마다 기간 안에서
 * 이날보다 QUIET_GAP 이상 낮은 가장 한산한 날도 (domain/labTrend.quietestDay)
 */
export function useKrCrowdDays(
  items: readonly ItineraryItem[],
  date: LocalDate | null,
  region: string | null,
  on: boolean,
  range?: { from: string; to: string } | undefined,
): { rates: ReadonlyMap<string, number>; quiet: ReadonlyMap<string, QuietDay> } {
  const [out, setOut] = useState<{
    key: string;
    map: ReadonlyMap<string, number>;
    quiet: ReadonlyMap<string, QuietDay>;
  }>({
    key: '',
    map: EMPTY,
    quiet: EMPTY_QUIET,
  });
  const today = todayIn('Asia/Seoul');
  const inRange = !!date && date >= today && date <= addDays(today, 29);
  const spots =
    on && inRange && region !== null
      ? items.flatMap((it) =>
          KINDS.includes(it.kind)
            ? [
                {
                  id: it.id,
                  name: (it.place?.name ?? it.title).replace(/[|@]/g, ' '),
                  address: (it.place?.address ?? '').replace(/[|@]/g, ' '),
                },
              ]
            : [],
        )
      : [];
  const key = spots.length
    ? `${date}~${range ? `${range.from}~${range.to}` : ''}|${(region ?? '').replace(/[|@]/g, ' ')}|${spots.map((s) => `${s.id}@${s.name}@${s.address}`).join('|')}`
    : '';
  useEffect(() => {
    if (!key || !date) return;
    let alive = true;
    const [head, dest, ...rest] = key.split('|');
    const [, from, to] = head!.split('~');
    const list = rest.map((s) => {
      const [id, name, address] = s.split('@');
      return { id: id!, name: name ?? '', address: address ?? '' };
    });
    void Promise.all([import('../../domain/krCrowd'), import('../../domain/labTrend')]).then(
      async ([{ crowdRateOf, sigunguOf, sigunguOfName }, { quietestDay }]) => {
        const fallback = dest ? sigunguOfName(dest) : null;
        const withCode = list.flatMap((s) => {
          const code = sigunguOf(s.address) ?? fallback;
          return code ? [{ ...s, code }] : [];
        });
        const codes = [...new Set(withCode.map((s) => s.code))].slice(0, 5);
        const data = new Map(
          await Promise.all(codes.map(async (c) => [c, await fetchCrowd(c)] as const)),
        );
        if (!alive) return;
        const map = new Map<string, number>();
        const quiet = new Map<string, QuietDay>();
        for (const s of withCode) {
          const d = data.get(s.code);
          const rate = d ? crowdRateOf(s.name, date, d) : null;
          if (rate === null || !d) continue;
          map.set(s.id, rate);
          if (from && to) {
            const q = quietestDay(
              (day) => crowdRateOf(s.name, day, d),
              d.days,
              from,
              to,
              date,
              rate,
            );
            if (q) quiet.set(s.id, q);
          }
        }
        setOut({ key, map, quiet });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, date]);
  return key && out.key === key
    ? { rates: out.map, quiet: out.quiet }
    : { rates: EMPTY, quiet: EMPTY_QUIET };
}

const EMPTY: ReadonlyMap<string, number> = new Map();
const EMPTY_QUIET: ReadonlyMap<string, QuietDay> = new Map();
