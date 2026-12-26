import type { ItineraryItem } from '@trippocket/shared';
import { describe, expect, it } from 'vitest';
import {
  modeFor,
  replayAt,
  replaySoFar,
  replaySky,
  replayStops,
  replaySummary,
  replayTimeline,
  REPLAY_CAPTION,
  REPLAY_STAY,
} from './routeReplay';

const item = (id: string, date: string, order: string, lat: number, lng: number, extra = {}) =>
  ({
    id,
    tripId: 't',
    date,
    order,
    kind: 'place',
    title: id,
    place: { name: id, coords: { lat, lng } },
    ...extra,
  }) as unknown as ItineraryItem;

const days = ['2026-10-24', '2026-10-25'];
const items = [
  item('a', '2026-10-24', 'a', 37.5665, 126.978),
  item('b', '2026-10-24', 'b', 37.5705, 126.982), // 약 0.5km → 걷기
  item('c', '2026-10-25', 'a', 37.2636, 127.0286), // 수원 약 35km → 차
  item('d', '2026-10-25', 'b', 35.1796, 129.0756), // 부산 → 비행기 아님(약 290km 기차)
  item('x', '2026-10-25', 'c', 35.0, 129.0, { visit: 'skipped' }),
];

describe('경로 다시 보기 (지도 재생)', () => {
  it('장소 종류·메모 첫 줄, 요약에 종류별 곳 수 (많은 것 먼저)', () => {
    const s = replayStops(
      [
        item('f', '2026-10-24', 'a', 37.5665, 126.978, {
          kind: 'food',
          memo: '\n  줄 서서 먹음 \n둘째 줄',
        }),
        item('g', '2026-10-24', 'b', 37.5705, 126.982),
        item('h', '2026-10-24', 'c', 37.571, 126.983, { kind: 'food' }),
      ],
      days,
    );
    expect(s.map((x) => x.kind)).toEqual(['food', 'place', 'food']);
    expect(s[0]!.memo).toBe('줄 서서 먹음');
    expect(s[1]!.memo).toBeUndefined();
    expect(replaySummary(s).kinds).toEqual([
      { kind: 'food', n: 2 },
      { kind: 'place', n: 1 },
    ]);
  });
  it('장소 순서·이동수단·거리', () => {
    const s = replayStops(items, days);
    expect(s.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(s.map((x) => x.mode)).toEqual(['walk', 'walk', 'car', 'train']);
    expect(s[0]!.km).toBe(0);
    expect(modeFor(500)).toBe('plane');
  });

  it('요약: 총 거리·장소 수·가장 많이 걸은 날', () => {
    const sum = replaySummary(replayStops(items, days));
    expect(sum.places).toBe(4);
    expect(sum.km).toBeGreaterThan(300);
    expect(sum.days.map((d) => d.places)).toEqual([2, 2]);
    expect(sum.walkiestDay).toBe(0);
  });

  it('시간표: 날 바뀜에 자막, 이동 → 머무름, 끝', () => {
    const stops = replayStops(items, days);
    const { steps, total } = replayTimeline(stops);
    expect(steps[0]!.dayStart).toBe(true);
    expect(steps[1]!.dayStart).toBe(false);
    expect(steps[2]!.dayStart).toBe(true);
    expect(replayAt(steps, 0)).toEqual({ i: 0, phase: 'caption', f: 0 });
    expect(replayAt(steps, REPLAY_CAPTION + 10).phase).toBe('stay');
    const s1 = steps[1]!;
    expect(replayAt(steps, (s1.moveStart + s1.arrive) / 2)).toMatchObject({ i: 1, phase: 'move' });
    expect(replayAt(steps, total).phase).toBe('end');
    expect(steps[0]!.leave).toBe(REPLAY_CAPTION + REPLAY_STAY);
  });

  it('날씨 코드 → 비·눈', () => {
    expect(replaySky(61)).toBe('rain');
    expect(replaySky(95)).toBe('rain');
    expect(replaySky(73)).toBe('snow');
    expect(replaySky(2)).toBeNull();
    expect(replaySky(undefined)).toBeNull();
  });
});

describe('replaySoFar (여행 중 다시 보기, 2026-12-25)', () => {
  it('지난 날 + 오늘 지난 일정·방문한 일정까지만', () => {
    const list = [
      item('어제', '2026-12-24', 'a', 37, 127, { startTime: '10:00' }),
      item('오전', '2026-12-25', 'a', 37.1, 127, { startTime: '09:00' }),
      item('지금 방문', '2026-12-25', 'b', 37.2, 127, { startTime: '15:00', visit: 'visited' }),
      item('저녁', '2026-12-25', 'c', 37.3, 127, { startTime: '18:30' }),
      item('내일', '2026-12-26', 'a', 37.4, 127, { startTime: '10:00' }),
    ];
    expect(replaySoFar(list, '2026-12-25', '14:00').map((i) => i.id)).toEqual([
      '어제',
      '오전',
      '지금 방문',
    ]);
  });
});
