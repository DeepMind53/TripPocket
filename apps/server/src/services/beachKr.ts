import { DATA_GO_KR, getDataGoKr, kstParts, memo, okItems, str } from './dataGoKr';

/**
 * 기상청 전국 해수욕장 날씨 (공공데이터포털 15102239, 실험실 "해변 파도·자외선" 국내 공식 값).
 * 받는 값: 해수욕장 번호(beach_num)와 날짜뿐 — 장소 좌표·사용자 정보는 받지도 보내지도 않는다.
 * - 파고: 단기예보(getVilageFcstBeach) WAV 그날 시간별 값 중 최대 (오늘~3일 뒤)
 * - 수온: 부이 관측(getTwBuoyBeach) — 오늘 날짜일 때만
 * - 물때: 조석(getTideInfoBeach) — 기상청이 6~8월만 준다
 * 개발 계정 하루 10,000건. 해수욕장마다 예보 3시간·수온 1시간·물때 하루 보관
 */
const BASE = `${DATA_GO_KR}/1360000/BeachInfoservice`;

export interface BeachKr {
  /** 그날 최대 파고 (m) */
  wave?: number;
  /** 지금 수온 (℃, 오늘만) */
  waterTemp?: number;
  /** 만조(high)·간조(low) 시각 HH:mm, 시간 순 */
  tides: { time: string; type: 'high' | 'low' }[];
}

const q = (key: string, extra: string) =>
  `serviceKey=${encodeURIComponent(key)}&dataType=JSON&pageNo=1&${extra}`;

/** 단기예보 → 날짜(YYYYMMDD)별 최대 WAV */
export function parseBeachWaves(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of okItems(raw)) {
    if (str(i.category) !== 'WAV') continue;
    const v = Number(str(i.fcstValue));
    const d = str(i.fcstDate);
    if (!/^\d{8}$/.test(d) || !Number.isFinite(v) || v < 0) continue;
    out[d] = Math.max(out[d] ?? 0, v);
  }
  return out;
}

/** 부이 수온 (가장 최근 값, 없으면 undefined) */
export function parseBeachTemp(raw: unknown): number | undefined {
  const list = okItems(raw)
    .map((i) => ({ tm: str(i.tm), tw: Number(str(i.tw)) }))
    .filter((i) => i.tm && str(i.tw) !== '' && Number.isFinite(i.tw) && i.tw > -5 && i.tw < 40)
    .sort((a, b) => b.tm.localeCompare(a.tm));
  return list[0]?.tw;
}

/** 조석: tiType ET(간조)·FT(만조) + 번호, tiTime "HH:mm" (자료 없는 철에는 "-"·빈 칸) */
export function parseBeachTides(raw: unknown): BeachKr['tides'] {
  return okItems(raw)
    .flatMap((i) => {
      const type = str(i.tiType);
      const time = str(i.tiTime);
      if (!/^\d{1,2}:\d{2}$/.test(time) || !/^(ET|FT)/.test(type)) return [];
      return [
        { time: time.padStart(5, '0'), type: type.startsWith('FT') ? 'high' : 'low' } as const,
      ];
    })
    .sort((a, b) => a.time.localeCompare(b.time));
}

const plusDays = (ymd: string, n: number) => {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6) + n));
  return d.toISOString().slice(0, 10).replace(/-/g, '');
};

/** 해수욕장 하나·날짜 하나 (date = YYYY-MM-DD). 셋 중 받은 것만 채운다, 모두 실패면 throw */
export async function beachKr(num: number, date: string, key: string): Promise<BeachKr> {
  const day = date.replace(/-/g, '');
  const now = kstParts();
  // 05시 발표는 05:10 뒤에 나온다 — 그 전이면 어제 05시 발표 (오늘~3일 뒤를 덮는다)
  const base = now.hm >= '0515' ? now.ymd : plusDays(now.ymd, -1);
  const jobs: Promise<Partial<BeachKr>>[] = [];
  if (day >= now.ymd && day <= plusDays(now.ymd, 3))
    jobs.push(
      memo(`beach-fcst:${num}:${base}`, 180, async () =>
        parseBeachWaves(
          await getDataGoKr(
            'kma_beach',
            `${BASE}/getVilageFcstBeach?${q(key, `numOfRows=1000&base_date=${base}&base_time=0500&beach_num=${num}`)}`,
          ),
        ),
      ).then((w) => (w[day] !== undefined ? { wave: w[day] } : {})),
    );
  if (day === now.ymd)
    jobs.push(
      memo(`beach-tw:${num}`, 60, async () =>
        parseBeachTemp(
          await getDataGoKr(
            'kma_beach',
            `${BASE}/getTwBuoyBeach?${q(key, `numOfRows=10&searchTime=${now.ymd}${now.hm}&beach_num=${num}`)}`,
          ),
        ),
      ).then((t) => (t !== undefined ? { waterTemp: t } : {})),
    );
  const month = day.slice(4, 6);
  if (month >= '06' && month <= '08')
    jobs.push(
      memo(`beach-tide:${num}:${day}`, 1440, async () =>
        parseBeachTides(
          await getDataGoKr(
            'kma_beach',
            `${BASE}/getTideInfoBeach?${q(key, `numOfRows=10&base_date=${day}&beach_num=${num}`)}`,
          ),
        ),
      ).then((tides) => ({ tides })),
    );
  const settled = await Promise.allSettled(jobs);
  if (jobs.length > 0 && settled.every((s) => s.status === 'rejected'))
    throw (settled[0] as PromiseRejectedResult).reason;
  const out: BeachKr = { tides: [] };
  for (const s of settled) if (s.status === 'fulfilled') Object.assign(out, s.value);
  return out;
}
