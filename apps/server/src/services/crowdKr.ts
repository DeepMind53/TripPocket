import { DATA_GO_KR, getDataGoKr, kstParts, memo, okItems, str } from './dataGoKr';

/**
 * 한국관광공사 관광지 집중률 방문자 추이 예측 (공공데이터포털 15128555, 실험실 "관광지 붐빔 예측").
 * 받는 값: 시군구 코드뿐 (시도 코드는 앞 두 자리) — 장소 이름·좌표·사용자 정보는 보내지 않는다.
 * 한 번에 그 시군구 관광지 전부 × 앞으로 30일. 개발 계정 하루 1,000건 → 시군구마다 하루 한 번만 받는다
 */
export interface CrowdKr {
  /** YYYY-MM-DD, 오름차순 */
  days: string[];
  /** 관광지 이름(원문) · 날짜별 집중률(%, days와 같은 순서, 없으면 null) */
  spots: { name: string; rates: (number | null)[] }[];
}

const dashed = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

export function parseCrowd(raw: unknown): CrowdKr {
  const rows = okItems(raw).flatMap((i) => {
    const day = str(i.baseYmd);
    const name = str(i.tAtsNm).slice(0, 80);
    const rate = Number(str(i.cnctrRate));
    return /^\d{8}$/.test(day) && name && Number.isFinite(rate)
      ? [{ day: dashed(day), name, rate: Math.round(rate) }]
      : [];
  });
  const days = [...new Set(rows.map((r) => r.day))].sort();
  const at = new Map(days.map((d, i) => [d, i]));
  const byName = new Map<string, (number | null)[]>();
  for (const r of rows) {
    const rates = byName.get(r.name) ?? days.map(() => null);
    rates[at.get(r.day)!] = r.rate;
    byName.set(r.name, rates);
  }
  return { days, spots: [...byName].map(([name, rates]) => ({ name, rates })) };
}

export function crowdKr(signgu: string, key: string): Promise<CrowdKr> {
  const { ymd } = kstParts();
  return memo(`crowd:${signgu}:${ymd}`, 1440, async () => {
    const q = `serviceKey=${encodeURIComponent(key)}&MobileOS=ETC&MobileApp=TripPocket&_type=json&numOfRows=10000&pageNo=1&areaCd=${signgu.slice(0, 2)}&signguCd=${signgu}`;
    return parseCrowd(
      await getDataGoKr(
        'kto_crowd',
        `${DATA_GO_KR}/B551011/TatsCnctrRateService/tatsCnctrRatedList?${q}`,
      ),
    );
  });
}
