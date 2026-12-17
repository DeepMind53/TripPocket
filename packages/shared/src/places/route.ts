import * as z from 'zod/mini';
import { CoordsSchema } from '../schema/common';
import { LEG_MODES, type LegMode } from '../schema/constants';

export type Coords = z.infer<typeof CoordsSchema>;

/** 두 장소 사이 소요 시간(분) — 길이 없으면 비움. source: google = Google Routes, osm = Geoapify */
export interface RouteEta {
  walk?: number | undefined;
  transit?: number | undefined;
  /** 자동차(분)·거리(km) — drive 요청에만 (사용자 요청 2026-11-13, [자동차]를 고를 때만 조회) */
  drive?: number | undefined;
  driveKm?: number | undefined;
  source: 'google' | 'osm';
  /** 오늘 남은 길 조회 수 (한 사람 하루 50번, 2026-11-10) — 기기에 보관한 결과에는 없다 */
  left?: number | undefined;
}

/**
 * POST /api/routes/eta 본문 (실험실 "출발 시각", 2026-10-26).
 * google = 둘 중 하나라도 Google에서 받은 좌표 → 서버가 Google Routes만 쓴다 (Google 약관)
 */
export const RouteEtaBody = z.object({
  from: CoordsSchema,
  to: CoordsSchema,
  google: z.boolean(),
  /** 출발점이 지금 내 위치 — 서버는 이 요청을 어디에도 보관하지 않는다 (CLAUDE.md 위치 규칙) */
  live: z.optional(z.boolean()),
  /** 자동차 길만 (사용자가 [자동차]를 고를 때, 2026-11-13) — 걷기·대중교통은 부르지 않는다 */
  drive: z.optional(z.boolean()),
});

/** 함께 고를 수 있는 대중교통 (사용자 결정 2026-12-07 "대중교통끼리만 조합") — 나머지는 하나만 */
export const TRANSIT_LEG_MODES = ['bus', 'subway', 'train', 'tram'] as const;

/**
 * 일정 사이 이동 수단으로 재는 시간 (사용자 요청 2026-12-07): 고른 뒤 한 번, [다시 재기]로 다시.
 * modes = 고른 이동 수단(대중교통은 여러 개 = 그 조합으로 가장 빠른 길)
 */
export const LegEtaBody = z.object({
  from: CoordsSchema,
  to: CoordsSchema,
  google: z.boolean(),
  modes: z.array(z.enum(LEG_MODES)).check(z.minLength(1), z.maxLength(3)),
  /** 출발 예정 시각 (UTC ms, 앞 일정 시각) — 차 길을 그 시각 교통 예측으로 (2026-12-15). 지났거나 없으면 지금 */
  depart: z.optional(z.number().check(z.gte(0))),
});
export type LegEtaBody = z.infer<typeof LegEtaBody>;

/** 잰 결과 — 길이 없으면 min 없음. stops = 버스 정류장 수, stations = 지하철·기차 역 수 (탄 구간의 정차 수) */
export interface LegEta {
  min?: number | undefined;
  km?: number | undefined;
  stops?: number | undefined;
  stations?: number | undefined;
  source: 'google' | 'osm';
  /** 차 길을 실제·예측 교통으로 잼 (Google 교통 반영, 무료량 안에서만, 2026-12-15). 없으면 막힘 없는 시간 */
  traffic?: boolean | undefined;
  /**
   * 대중교통으로 잰 길의 수단별 몫 (Google 단계 정보, 2026-12-12 사용자 요청): 버스 3km·지하철 10km처럼
   * 하루 이동 거리에서 수단마다 나눠 더한다. 갈아타며 걷는 길은 walk. 기다리는 시간은 가장 오래 탄 수단에
   */
  parts?: LegPart[] | undefined;
  /** 오늘 남은 측정 수 (한 사람 하루 50번, 길 조회와 따로) */
  left?: number | undefined;
}

export interface LegPart {
  mode: 'walk' | (typeof TRANSIT_LEG_MODES)[number];
  km: number;
  min: number;
}

/** 어떻게 잴지: 걷기·자전거·차 / 대중교통(고른 종류만) / 재지 않음(비행기·기타·없음, 섞인 조합) */
export type LegMeasure =
  | { kind: 'walk' | 'bike' | 'drive' }
  | { kind: 'transit'; via: (typeof TRANSIT_LEG_MODES)[number][] }
  | null;

export function legMeasure(modes: readonly LegMode[]): LegMeasure {
  if (modes.length === 0) return null;
  const transit = modes.filter((m): m is (typeof TRANSIT_LEG_MODES)[number] =>
    (TRANSIT_LEG_MODES as readonly string[]).includes(m),
  );
  if (transit.length === modes.length) return { kind: 'transit', via: transit };
  if (modes.length > 1) return null;
  const m = modes[0];
  if (m === 'walk') return { kind: 'walk' };
  if (m === 'bike') return { kind: 'bike' };
  // 렌터카·셔틀·오토바이도 차 길로 (2026-12-17). 페리·케이블카는 길찾기가 없어 웹이 거리로 어림
  if (m === 'car' || m === 'taxi' || m === 'rental' || m === 'shuttle' || m === 'moto')
    return { kind: 'drive' };
  return null;
}
