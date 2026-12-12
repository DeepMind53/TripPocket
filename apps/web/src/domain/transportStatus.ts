import {
  addDays,
  diffDays,
  type Booking,
  type ItineraryItem,
  type TrainRun,
} from '@trippocket/shared';

/**
 * 국내 교통 운행 상태 (실험실 "열차 운행 정보"·"여객선 운항 상태", 2026-12-12) — 화면 없는 함수.
 * 어떤 예약·일정을 물을지 고르고, 받은 코레일 값을 한 줄로 정리한다 (판단 문구 없음)
 */
export type TransportTarget =
  | { kind: 'train'; no: string; date: string; from?: string | undefined; to?: string | undefined }
  | { kind: 'ferry'; date: string; text: string; time?: string | undefined };

/** 코레일 열차 이름 + 번호 ("KTX 101", "KTX-산천 105호", "무궁화호 1203"). SRT(에스알)는 코레일 자료가 아니라 뺀다 */
const KORAIL =
  /(?:KTX(?:[-\s]?(?:산천|이음|청룡))?|ITX(?:[-\s]?(?:새마을|청춘|마음))?|새마을호?|무궁화호?|누리로|코레일)\s*[-#]?\s*0*(\d{1,5})(?!\d)/i;

export function korailTrainNo(text: string): string | undefined {
  const no = KORAIL.exec(text)?.[1];
  return no && Number(no) > 0 ? String(Number(no)) : undefined;
}

/** 배를 타는 일정으로 보이는 글 */
const FERRY = /여객선|페리|훼리|카페리|배편|쾌속선|여객터미널|연안여객|선착장|뱃길|ferry/i;

const KOREA = 'Asia/Seoul';
const inKorea = (tz: string | undefined) => !tz || tz === KOREA;
const join = (parts: (string | undefined)[]) =>
  parts
    .filter((x): x is string => !!x?.trim())
    .join(' ')
    .slice(0, 300);

/** 예약 → 물어볼 대상. 항공·숙소·식당·렌터카는 없음 */
export function bookingTransport(b: Booking): TransportTarget | null {
  if (!inKorea(b.start.timezone)) return null;
  if (b.kind === 'train') {
    const no = korailTrainNo(b.title);
    return no
      ? { kind: 'train', no, date: b.start.date, from: b.start.place, to: b.end?.place }
      : null;
  }
  if (['flight', 'lodging', 'restaurant', 'car'].includes(b.kind)) return null;
  const text = join([b.title, b.provider, b.start.place, b.end?.place]);
  return FERRY.test(text) ? { kind: 'ferry', date: b.start.date, text, time: b.start.time } : null;
}

/** 일정 → 물어볼 대상. 연결한 예약이 있으면 그 예약으로 */
export function itemTransport(
  item: ItineraryItem,
  booking: Booking | undefined,
  timezone: string | undefined,
): TransportTarget | null {
  if (booking) return bookingTransport(booking);
  if (!item.date || !inKorea(item.timezone ?? timezone)) return null;
  const t = item.transport;
  if (item.kind === 'transport' || t?.mode === 'train') {
    const no = korailTrainNo(item.title);
    if (no) return { kind: 'train', no, date: item.date, from: t?.from, to: t?.to };
  }
  const text = join([item.title, item.place?.name, t?.from, t?.to]);
  return t?.mode === 'ferry' || FERRY.test(text)
    ? { kind: 'ferry', date: item.date, text, time: item.startTime }
    : null;
}

/**
 * 물어볼 날짜인지 — 여객선은 오늘(한국)만 운항 상태가 있고,
 * 열차는 계획이 앞으로 한 달쯤, 운행 기록은 다음 날 올라온다 (2026-12-12 확인)
 */
export function shouldAsk(target: TransportTarget, todayKr: string): boolean {
  if (target.kind === 'ferry') return target.date === todayKr;
  const d = diffDays(todayKr, target.date);
  return d >= -2 && target.date <= addDays(todayKr, 30);
}

export interface TrainPoint {
  station: string;
  time: string;
  /** 같은 역의 코레일 계획 시각 (출발역·종착역만 있음) */
  plan?: string | undefined;
}
export interface TrainView {
  /** true = 운행 기록, false = 계획만 */
  actual: boolean;
  dep?: TrainPoint | undefined;
  arr?: TrainPoint | undefined;
}

const norm = (s: string | undefined) =>
  (s ?? '')
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, '')
    .replace(/역$/, '');

/** 받은 값 → 탈 역 출발·내릴 역 도착. 역을 못 찾으면 첫 역·마지막 역 */
export function trainView(
  run: TrainRun,
  from: string | undefined,
  to: string | undefined,
): TrainView | null {
  const { plan, stops } = run;
  if (stops.length) {
    const find = (name: string | undefined) =>
      name ? stops.find((s) => norm(s.station) === norm(name)) : undefined;
    const d = find(from) ?? stops[0]!;
    const a = find(to) ?? stops[stops.length - 1]!;
    const same = (x: string | undefined, y: string) => !!x && norm(x) === norm(y);
    const dep: TrainPoint | undefined = d.dep
      ? {
          station: d.station,
          time: d.dep,
          plan: same(plan?.from, d.station) ? plan?.dep : undefined,
        }
      : undefined;
    const arr: TrainPoint | undefined =
      a.arr && a !== d
        ? {
            station: a.station,
            time: a.arr,
            plan: same(plan?.to, a.station) ? plan?.arr : undefined,
          }
        : undefined;
    return dep || arr ? { actual: true, dep, arr } : null;
  }
  if (!plan || (!plan.dep && !plan.arr)) return null;
  return {
    actual: false,
    dep: plan.dep ? { station: plan.from, time: plan.dep } : undefined,
    arr: plan.arr ? { station: plan.to, time: plan.arr } : undefined,
  };
}
