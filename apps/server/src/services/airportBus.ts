import { DATA_GO_KR, getDataGoKr, memo, okItems, str } from './dataGoKr';

/**
 * 국내 공항 버스 노선 (실험실 "공항 버스", 2026-12-12) — 공항 코드만 받는다 (내 위치·사용자 정보 없음).
 * - 인천: 인천국제공항공사 버스정보 (15095045 getBusInfo) — 노선 185개 한 번에
 * - 그 밖 14곳: 한국공항공사 전국공항 버스노선 (15158690 airport-bus/info?schAirport=GMP …)
 * 노선은 거의 안 바뀐다 → 공항마다 7일 보관 (실패하면 30일 안 지난 값)
 */
export interface BusRoute {
  /** 노선 번호·이름 ("6009(가락1동주민센터)", "111") */
  no: string;
  /** 종류 ("우등", "리무진버스", "①급행버스(표선·성산·남원)") */
  kind: string;
  /** 요금 원문 숫자 ("17000", "3,000") */
  fare?: string;
  /** 첫차·막차 (HH:mm). 인천은 T1·T2 따로 */
  times: { label?: string; first: string; last: string }[];
  /** 타는 곳 */
  stop?: string;
  /** 지나는 곳 (원문, 400자까지) */
  route?: string;
}

export const KAC_AIRPORTS = [
  'GMP',
  'PUS',
  'CJU',
  'TAE',
  'KWJ',
  'CJJ',
  'MWX',
  'USN',
  'RSU',
  'YNY',
  'KPO',
  'HIN',
  'WJU',
  'KUV',
] as const;
export const BUS_AIRPORTS: readonly string[] = ['ICN', ...KAC_AIRPORTS];

/** "0450" · "4:50" · "07:20" → "04:50" (모르면 '') */
export function hhmm(v: unknown): string {
  const s = str(v).replace(/\s/g, '');
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s);
  if (!m) return '';
  const h = Number(m[1]);
  return h <= 24 && Number(m[2]) < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : '';
}

const clip = (v: unknown, n: number) => str(v).replace(/\s+/g, ' ').slice(0, n);
const opt = <K extends string>(k: K, v: string): Partial<Record<K, string>> =>
  v ? ({ [k]: v } as Partial<Record<K, string>>) : {};

export function parseIcnBus(raw: unknown): BusRoute[] {
  return okItems(raw).flatMap((i) => {
    const no = clip(i.busnumber, 60);
    if (!no) return [];
    const times = (
      [
        ['T1', i.t1endfirst, i.t1endlast],
        ['T2', i.t2endfirst, i.t2endlast],
      ] as const
    ).flatMap(([label, f, l]) => {
      const first = hhmm(f);
      const last = hhmm(l);
      return first && last ? [{ label, first, last }] : [];
    });
    return [
      {
        no,
        kind: clip(i.busclass, 40),
        ...opt('fare', clip(i.adultfare, 40).split(',')[0]!.trim()),
        times,
        ...opt('stop', clip(i.t1ridelo, 120)),
        ...opt('route', clip(i.routeinfo, 400)),
      },
    ];
  });
}

export function parseKacBus(raw: unknown): BusRoute[] {
  return okItems(raw).flatMap((i) => {
    const no = clip(i.BUS_DATA_BUS_NUM, 60);
    const kind = clip(i.BUS_CATEGORY_KOR_NAME, 40);
    if (!no && !kind) return [];
    const first = hhmm(i.BUS_DATA_FIRST_TIME);
    const last = hhmm(i.BUS_DATA_END_TIME);
    return [
      {
        no: no || kind,
        kind,
        ...opt('fare', clip(i.BUS_DATA_MONEY, 40)),
        times: first && last ? [{ first, last }] : [],
        ...opt('stop', clip(i.BUS_DATA_GETON_KOR, 120)),
        ...opt('route', clip(i.BUS_DATA_ROUTE_KOR, 400)),
      },
    ];
  });
}

const WEEK_MIN = 7 * 1440;

export function airportBus(iata: string, key: string): Promise<BusRoute[]> {
  const k = encodeURIComponent(key);
  return memo(
    `bus:${iata}`,
    WEEK_MIN,
    async () =>
      iata === 'ICN'
        ? parseIcnBus(
            await getDataGoKr(
              'icn_bus',
              `${DATA_GO_KR}/B551177/BusInformation/getBusInfo?serviceKey=${k}&type=json&numOfRows=300&pageNo=1`,
            ),
          )
        : parseKacBus(
            await getDataGoKr(
              'kac_bus',
              `${DATA_GO_KR}/B551178/airport-bus/info?serviceKey=${k}&type=json&numOfRows=100&pageNo=1&schAirport=${iata}`,
            ),
          ),
    30 * 1440,
  );
}
