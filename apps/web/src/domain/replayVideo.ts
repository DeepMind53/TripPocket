import {
  REPLAY_ZOOM,
  replayAt,
  type ReplayPhase,
  type ReplayStep,
  type ReplayStop,
} from './routeReplay';

/** 여행 경로 동영상 장면 계산 (2026-12-28): 화면 재생과 같은 시간표를 한 장씩 그리기 위한 시각·지도 위치 */
export interface ReplayCamera {
  lng: number;
  lat: number;
  zoom: number;
}

const MOVE_GAP = 1000 / 30;
/** 멈춰 있는 장면은 드문드문 */
const STILL_GAP = 200;
/** 마지막에 전체 동선으로 물러나는 시간, 그대로 보여 주는 시간 */
export const FIT_MS = 1500;
const HOLD_MS = 1500;

const smooth = (f: number) => f * f * (3 - 2 * f);
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

/** 그릴 시각(ms, 정수)들과 영상 전체 길이 */
export function videoTimes(
  steps: readonly ReplayStep[],
  total: number,
): { times: number[]; length: number } {
  const times: number[] = [];
  const fill = (from: number, to: number, gap: number) => {
    for (let k = 0; from + k * gap < to - 1; k++) times.push(Math.round(from + k * gap));
  };
  for (const s of steps) {
    fill(s.captionStart, s.moveStart, STILL_GAP);
    fill(s.moveStart, s.arrive, MOVE_GAP);
    fill(s.arrive, s.leave, STILL_GAP);
  }
  fill(total, total + FIT_MS, MOVE_GAP);
  const length = total + FIT_MS + HOLD_MS;
  fill(total + FIT_MS, length, STILL_GAP);
  return { times, length };
}

/** t 시각의 장면: 어디까지 갔는지(f는 부드럽게)와 지도 위치. all = 전체 동선이 보이는 위치, width = 지도 폭(px) */
export function videoScene(
  stops: readonly ReplayStop[],
  steps: readonly ReplayStep[],
  t: number,
  all: ReplayCamera,
  width: number,
): { now: { i: number; phase: ReplayPhase; f: number }; camera: ReplayCamera } {
  const at = replayAt(steps, t);
  const now = { ...at, f: smooth(at.f) };
  const cur = stops[now.i]!;
  const prev = stops[now.i - 1];
  const camOf = (s: ReplayStop): ReplayCamera => ({
    lng: s.lng,
    lat: s.lat,
    zoom: REPLAY_ZOOM[s.mode],
  });
  const between = (a: ReplayCamera, b: ReplayCamera, f: number): ReplayCamera => ({
    lng: mix(a.lng, b.lng, f),
    lat: mix(a.lat, b.lat, f),
    zoom: mix(a.zoom, b.zoom, f),
  });
  const here = camOf(cur);
  if (now.phase === 'end') {
    const f = smooth(Math.min(1, (t - steps[steps.length - 1]!.leave) / FIT_MS));
    return { now, camera: between(here, all, f) };
  }
  if (!prev || now.phase === 'stay') return { now, camera: here };
  if (now.phase === 'caption') return { now, camera: camOf(prev) };
  const camera = between(camOf(prev), here, now.f);
  if (cur.mode === 'plane') {
    // 비행기 구간은 두 도시가 함께 보일 만큼 멀어졌다가 다가간다
    const span = Math.max(Math.abs(cur.lng - prev.lng), Math.abs(cur.lat - prev.lat), 0.01);
    const far = Math.min(camera.zoom, Math.max(1, Math.log2((360 * width) / (512 * span)) - 0.5));
    camera.zoom = mix(camera.zoom, far, Math.sin(Math.PI * now.f));
  }
  return { now, camera };
}
