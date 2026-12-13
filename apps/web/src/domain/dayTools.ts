import {
  distanceKm,
  walkMinutes,
  type Booking,
  type Coords,
  type ItineraryItem,
  type LegMode,
  type LegPart,
} from '@trippocket/shared';
import { legModesOf } from './legModes';

/** 이보다 먼 구간은 걷거나 대중교통으로 가는 거리가 아니다 (비행기·다른 나라) — 거리·이동 시간 표시에서 뺀다 (km) */
export const FAR_LEG_KM = 200;

/**
 * 거리를 잴 기준 장소인지: 좌표가 있는 장소 일정. 이동(항공·기차·버스 등)·메모, 좌표 없는 일정(티켓 등)은 건너뛴다
 * (사용자 요청 2026-11-26 "중간에 예약 티켓이나 항공이 있으면 빼고 전 장소 기준으로")
 */
const isLegAnchor = (i: Pick<ItineraryItem, 'kind' | 'place'>) =>
  !!i.place?.coords && i.kind !== 'transport' && i.kind !== 'note';

/**
 * 장소마다 거리를 잴 앞 장소: 일정 id → 바로 앞의 기준 장소. 사이에 낀 예약·이동·메모는 건너뛴다.
 * 거리 줄은 그 장소 바로 위에 보인다
 */
export function legSources<T extends Pick<ItineraryItem, 'id' | 'kind' | 'place'>>(
  items: readonly T[],
): Map<string, T> {
  const out = new Map<string, T>();
  let prev: T | undefined;
  for (const i of items) {
    if (!isLegAnchor(i)) continue;
    if (prev) out.set(i.id, prev);
    prev = i;
  }
  return out;
}

/** 역·터미널 예약 일정의 타는 곳·내리는 곳 (둘 중 모르는 쪽은 없음) */
export interface StationEnds {
  enter?: Coords | undefined;
  exit?: Coords | undefined;
}

/**
 * 기차·버스·픽업(드랍) 예약에서 들어온 일정이면 출발역·도착역 좌표 (사용자 요청 2026-12-03
 * "이전 일정 → 출발역, 도착역 → 다음 일정"). 그 밖(항공·직접 넣은 이동 등)은 null
 */
export function stationEnds(
  item: Pick<ItineraryItem, 'kind' | 'place' | 'transport' | 'bookingId'>,
  booking: Pick<Booking, 'kind' | 'start' | 'end' | 'attachedItemId'> | undefined,
): StationEnds | null {
  if (item.kind !== 'transport' || item.transport?.mode === 'flight' || !booking) return null;
  if (booking.kind !== 'train' && booking.kind !== 'transfer') return null;
  const enter = item.place?.coords ?? booking.start.coords;
  const exit = booking.end?.coords;
  if (!enter && !exit) return null;
  return { enter, exit };
}

/**
 * 일정 사이 구간의 기준 장소 (2026-12-10 사용자 신고 — 공항 도착 → 숙소가 안 재졌다): 좌표가 있는 장소 일정,
 * 그리고 비행·기차 정보 없이 장소만 있는 이동 일정(공항 도착·출발 공항 등)
 */
const isStop = (i: Pick<ItineraryItem, 'kind' | 'place' | 'transport'>) =>
  !!i.place?.coords && i.kind !== 'note' && (i.kind !== 'transport' || !i.transport);

/** 한 구간: 앞 일정에서 나온 곳 → 이 일정에 들어가는 곳 */
export interface Leg {
  from: Coords;
  to: Coords;
}

/**
 * 장소 사이 구간 (일정 id → 그 일정으로 오는 구간). legSources에 역·터미널 예약을 더한 것 (2026-12-03):
 * 이전 장소 → 출발역, 도착역 → 다음 장소. 도착역을 모르면 다음 장소 구간은 없다 (그 사이는 기차로 이동)
 */
/** 항공 일정(비행 구간 또는 공항 도착) — 이것끼리는 이동 수단이 필요 없다 (사용자 요청 2026-12-13) */
export function isAirItem(i: Pick<ItineraryItem, 'kind' | 'transport' | 'bookingId'>): boolean {
  return (
    i.transport?.mode === 'flight' || (i.kind === 'transport' && !!i.bookingId && !i.transport)
  );
}

export function dayLegs<
  T extends Pick<ItineraryItem, 'id' | 'kind' | 'place' | 'transport' | 'bookingId'>,
>(items: readonly T[], endsOf: (item: T) => StationEnds | null): Map<string, Leg> {
  const out = new Map<string, Leg>();
  // 앞에서 나온 곳 (null = 기차로 이동 중이라 모름)
  let prev: Coords | null | undefined;
  // 바로 앞(메모 빼고)이 비행·공항 도착이었나 — 일행이 다른 비행기를 타면 표가 여럿 이어진다 (2026-12-13)
  let prevAir = false;
  for (const i of items) {
    const ends = endsOf(i);
    if (ends) {
      if (prev && ends.enter) out.set(i.id, { from: prev, to: ends.enter });
      prev = ends.exit ?? null;
      prevAir = false;
      continue;
    }
    // 비행: 앞 장소 → 출발 공항까지 (귀국 날 장소 → 공항), 그 뒤는 하늘이라 끊는다 (다음 구간은 도착 공항부터).
    // 비행·도착 다음 비행이면 구간 없음
    if (i.transport?.mode === 'flight') {
      const at = i.place?.coords;
      if (prev && at && !prevAir) out.set(i.id, { from: prev, to: at });
      prev = null;
      prevAir = true;
      continue;
    }
    if (!isStop(i)) continue;
    const here = i.place!.coords!;
    // 공항 도착끼리는 구간 없음 — 여행 가는 날은 마지막 도착 공항 → 다음 장소만
    const air = isAirItem(i);
    if (prev && !(air && prevAir)) out.set(i.id, { from: prev, to: here });
    prev = here;
    prevAir = air;
  }
  return out;
}

/**
 * 지도 순서선·동선에 쓸 점: 장소 좌표, 역·터미널 예약이면 출발역 다음에 도착역도 (2026-12-03)
 */
export function routePoints<T extends Pick<ItineraryItem, 'place'>>(
  items: readonly T[],
  endsOf: (item: T) => StationEnds | null,
): Coords[] {
  return items.flatMap((i) => {
    const ends = endsOf(i);
    const start = ends?.enter ?? i.place?.coords;
    const pts = start ? [start] : [];
    if (ends?.exit) pts.push(ends.exit);
    return pts;
  });
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** 실험실 "하루 일정 글로 복사": 카톡 등에 붙여 넣을 글 (제목 줄 + 한 줄에 일정 하나) */
export function dayText(
  heading: string,
  items: readonly Pick<ItineraryItem, 'kind' | 'title' | 'memo' | 'startTime' | 'place'>[],
  time: (t: string | undefined) => string | null | undefined,
): string {
  const lines = items.map((i, n) => {
    const name = i.kind === 'note' ? (i.memo ?? i.title).split('\n')[0]! : i.title;
    const at = time(i.startTime);
    const addr = i.kind !== 'note' && i.place?.address ? ` (${i.place.address})` : '';
    return `${n + 1}. ${at ? `${at} ` : ''}${name}${addr}`;
  });
  return [heading, ...lines].join('\n');
}

/** 끝 시각도 다음 일정도 없는 마지막 일정은 시작부터 이만큼 진행 중으로 본다 (분) */
const LAST_ITEM_MINUTES = 120;

/**
 * 시각 있는 일정마다 [시작, 끝) 분 — 끝 = 끝 시각, 없으면 다음 일정 시작, 그것도 없으면 2시간 뒤.
 * 진행 중·지난 일정 판단에 같이 쓴다
 */
function timeWindows(
  items: readonly Pick<ItineraryItem, 'id' | 'startTime' | 'endTime'>[],
): Map<string, { start: number; end: number }> {
  const timed = items
    .filter((i): i is typeof i & { startTime: string } => i.startTime !== undefined)
    .sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
  const out = new Map<string, { start: number; end: number }>();
  timed.forEach((item, n) => {
    const start = minutes(item.startTime);
    const next = timed.slice(n + 1).find((i) => minutes(i.startTime) > start);
    const end = item.endTime
      ? minutes(item.endTime)
      : next
        ? minutes(next.startTime)
        : start + LAST_ITEM_MINUTES;
    out.set(item.id, { start, end });
  });
  return out;
}

/**
 * 여행 당일 현지 시각 now("HH:mm")에 진행 중인 일정 (사용자 요청 2026-10-26).
 * 시작 시각 ≤ now < 끝. 시각 없는 일정은 건너뛴다. 여러 개면 가장 늦게 시작한 것
 */
export function currentItemId(
  items: readonly Pick<ItineraryItem, 'id' | 'startTime' | 'endTime'>[],
  now: string,
): string | null {
  const t = minutes(now);
  let found: string | null = null;
  for (const [id, w] of timeWindows(items)) if (w.start <= t && t < w.end) found = id;
  return found;
}

/**
 * 방문·미방문을 고를 수 있는 지난 일정 (실험실 "방문 기록", 2026-10-26).
 * 지난 날의 일정은 모두, 오늘은 끝난 일정만(시각 없는 일정은 오늘이 지나야). 가고 싶은 곳(날짜 없음)은 아님
 */
export function pastItemIds(
  items: readonly (Pick<ItineraryItem, 'id' | 'date' | 'startTime' | 'endTime'> & {
    kind?: ItineraryItem['kind'];
  })[],
  today: string,
  now: string,
): Set<string> {
  const out = new Set<string>();
  const todays = items.filter((i) => i.date === today);
  const windows = timeWindows(todays);
  const t = minutes(now);
  for (const i of items) {
    // 메모는 방문 기록이 필요 없다 (사용자 요청 2026-10-27)
    if (!i.date || i.date > today || i.kind === 'note') continue;
    if (i.date < today) out.add(i.id);
    else if ((windows.get(i.id)?.end ?? Infinity) <= t) out.add(i.id);
  }
  return out;
}

/**
 * 방문·미방문 버튼을 보여 줄 일정 (사용자 요청 2026-11-17 "현재 장소 포함 이전 장소들").
 * 지난 일정(pastItemIds)에 더해, 오늘 지금 진행 중인 일정, 그리고 일정표에서 지났거나 진행 중인 일정 앞의 일정(시각 없는 것 포함).
 * items는 화면 순서대로. 메모·가고 싶은 곳은 아님
 */
export function visitableItemIds(
  items: readonly (Pick<ItineraryItem, 'id' | 'date' | 'startTime' | 'endTime'> & {
    kind?: ItineraryItem['kind'];
  })[],
  today: string,
  now: string,
): Set<string> {
  const out = pastItemIds(items, today, now);
  const todays = items.filter((i) => i.date === today);
  const current = currentItemId(todays, now);
  // 오늘 일정 중 마지막으로 "지났거나 진행 중"인 것까지 앞의 일정은 모두
  let last = -1;
  todays.forEach((i, k) => {
    if (i.id === current || out.has(i.id)) last = k;
  });
  for (const i of todays.slice(0, last + 1)) if (i.kind !== 'note') out.add(i.id);
  return out;
}

/** 일정 화면 "다음 일정" 줄: 지금 시각 뒤에 시작하는 첫 일정 (메모 빼고, 시각 있는 것만) */
export function nextStop<T extends Pick<ItineraryItem, 'startTime' | 'kind'>>(
  items: readonly T[],
  now: string,
): T | null {
  return (
    [...items]
      .filter((i) => i.kind !== 'note' && !!i.startTime && i.startTime > now)
      .sort((a, b) => (a.startTime! < b.startTime! ? -1 : 1))[0] ?? null
  );
}

/** 출발 시각 여유 (분) — 길 찾기·환승·입장 대기 (사용자 요청 2026-10-27 "마진을 조금 더") */
export const LEAVE_MARGIN_MIN = 10;

/** 많이 걷는 날 기준 (직선거리 합, docs/35 B6) */
export const HEAVY_WALK_KM = 10;

/** 하루 이동 거리를 나누는 칸 — 고른 이동 수단, 안 고른 구간은 unset (2026-12-06) */
export type LegBucket = LegMode | 'unset' | 'transit';

/**
 * 하루 이동 거리 (설정 "하루 이동 거리", docs/35 B6): 일정 사이 구간을 고른 이동 수단별로 더한다 (모두 직선거리, 2026-12-06).
 * 기차·버스 예약 구간(출발역 → 도착역)은 기차로. 안 고른 구간·도보는 다른 나라로 건너가는 먼 구간(FAR_LEG_KM 넘음)을 뺀다.
 * walkKm = 도보 + 안 고른 구간 (많이 걷는 날 판단 — 예전처럼 안 고르면 걷는다고 본다)
 */
export function dayDistance<
  T extends Pick<
    ItineraryItem,
    'id' | 'kind' | 'place' | 'transport' | 'bookingId' | 'legMode' | 'legModes'
  >,
>(
  items: readonly T[],
  endsOf: (item: T) => StationEnds | null,
  /** 대중교통 조합으로 잰 구간의 수단별 몫 (2026-12-12) — 있으면 "대중교통" 한 칸 대신 수단마다 */
  partsOf?: (item: T, leg: Leg) => readonly LegPart[] | undefined,
  /** 잰 길의 실제 거리 (2026-12-13 사용자 요청 "직선거리는 오차가 커") — 있으면 직선거리 대신 */
  kmOf?: (item: T, leg: Leg) => number | undefined,
): { byMode: Partial<Record<LegBucket, number>>; walkKm: number } {
  const byMode: Partial<Record<LegBucket, number>> = {};
  const add = (k: LegBucket, km: number) => {
    byMode[k] = (byMode[k] ?? 0) + km;
  };
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const [id, leg] of dayLegs(items, endsOf)) {
    const it = byId.get(id);
    const km = (it && kmOf?.(it, leg)) ?? distanceKm(leg.from, leg.to);
    const modes = it ? legModesOf(it) : [];
    // 대중교통(버스·지하철·기차, 하나든 여럿이든): 잰 길이 있으면 실제로 탄 수단마다 + 역까지 걷기 (사용자 요청 2026-12-12·12-13),
    // 아직 안 쟀으면 "대중교통" 한 칸에 직선거리 (2026-12-07)
    const parts = it ? partsOf?.(it, leg) : undefined;
    if (parts?.length) {
      for (const p of parts) add(p.mode, p.km);
      continue;
    }
    const mode: LegBucket | undefined = modes.length > 1 ? 'transit' : modes[0];
    if (mode === 'none') continue;
    if (!mode || mode === 'walk') {
      if (km <= FAR_LEG_KM) add(mode ?? 'unset', km);
    } else add(mode, km);
  }
  for (const i of items) {
    const ends = endsOf(i);
    if (ends?.enter && ends.exit) add('train', distanceKm(ends.enter, ends.exit));
  }
  return { byMode, walkKm: (byMode.walk ?? 0) + (byMode.unset ?? 0) };
}

/**
 * 하루 이동 거리 옆 수단별 시간 (사용자 요청 2026-12-11 "각 이동 수단마다 () 안에 몇 분"):
 * 잰 구간 시간(minOf)을 dayDistance와 같은 칸으로 더한다. 걷기·안 고른 구간은 안 쟀으면 걷는 시간 어림.
 * 탈것인데 안 잰 구간이 하나라도 있거나 기차 표 구간(시간 없음)이면 그 칸은 null — 일부만 더한 시간은 보이지 않는다
 */
export function dayModeMinutes<
  T extends Pick<
    ItineraryItem,
    'id' | 'kind' | 'place' | 'transport' | 'bookingId' | 'legMode' | 'legModes'
  >,
>(
  items: readonly T[],
  endsOf: (item: T) => StationEnds | null,
  minOf: (item: T, leg: Leg) => number | undefined,
  partsOf?: (item: T, leg: Leg) => readonly LegPart[] | undefined,
): Partial<Record<LegBucket, number | null>> {
  const out: Partial<Record<LegBucket, number | null>> = {};
  const add = (k: LegBucket, min: number | undefined) => {
    const cur = out[k];
    out[k] = cur === null || min === undefined ? null : (cur ?? 0) + min;
  };
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const [id, leg] of dayLegs(items, endsOf)) {
    const km = distanceKm(leg.from, leg.to);
    const it = byId.get(id);
    if (!it || km < 0.05) continue;
    const modes = legModesOf(it);
    // 조합으로 잰 길은 수단마다 (dayDistance와 같게)
    const parts = partsOf?.(it, leg);
    if (parts?.length) {
      for (const p of parts) add(p.mode, p.min);
      continue;
    }
    const mode: LegBucket | undefined = modes.length > 1 ? 'transit' : modes[0];
    if (mode === 'none') continue;
    if (!mode || mode === 'walk') {
      if (km <= FAR_LEG_KM) add(mode ?? 'unset', minOf(it, leg) ?? walkMinutes(km));
    } else add(mode, minOf(it, leg));
  }
  for (const i of items) {
    const ends = endsOf(i);
    if (ends?.enter && ends.exit) add('train', undefined);
  }
  return out;
}
