import { expect, it } from 'vitest';
import { videoScene, videoTimes } from './replayVideo';
import { replayTimeline, REPLAY_ZOOM, type ReplayStop } from './routeReplay';

const stop = (id: string, lng: number, day: number, mode: ReplayStop['mode']): ReplayStop => ({
  id,
  title: id,
  lat: 37,
  lng,
  day,
  date: '2026-10-24',
  mode,
  km: 1,
  kind: 'place',
});
const stops = [stop('a', 127, 0, 'walk'), stop('b', 127.01, 0, 'walk'), stop('c', 140, 1, 'plane')];
const { steps, total } = replayTimeline(stops);
const all = { lng: 133, lat: 37, zoom: 4 };

it('동영상 시각: 0부터 겹치지 않고 늘어나며 끝까지 이어진다', () => {
  const { times, length } = videoTimes(steps, total);
  expect(times[0]).toBe(0);
  expect(times.every((t, i) => i === 0 || t > times[i - 1]!)).toBe(true);
  expect(times.at(-1)!).toBeLessThan(length);
  expect(length - times.at(-1)!).toBeLessThanOrEqual(200);
  expect(length).toBeGreaterThan(total);
});

it('동영상 지도 위치: 머무는 곳 → 비행 중엔 멀리 → 마지막엔 전체 동선', () => {
  const scene = (t: number) => videoScene(stops, steps, t, all, 360);
  expect(scene(0).camera).toEqual({ lng: 127, lat: 37, zoom: REPLAY_ZOOM.walk });
  const fly = steps[2]!;
  // 다음 날 자막 동안은 앞 장소에 머문다
  expect(scene(fly.captionStart).camera.lng).toBe(127.01);
  const mid = scene((fly.moveStart + fly.arrive) / 2);
  expect(mid.now.f).toBeCloseTo(0.5);
  expect(mid.camera.zoom).toBeLessThan(6);
  expect(scene(fly.arrive).camera).toEqual({ lng: 140, lat: 37, zoom: REPLAY_ZOOM.plane });
  expect(scene(total + 5000).camera).toEqual(all);
});
