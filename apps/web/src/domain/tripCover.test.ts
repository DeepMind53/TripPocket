import { describe, expect, it } from 'vitest';
import {
  conceptColor,
  conceptMark,
  parseConcept,
  routeShape,
  stampDate,
  stampShape,
  TRIP_CONCEPTS,
} from './tripCover';

describe('여행 카드 표지 (실험실 tripCover)', () => {
  it('컨셉: 저장값을 읽고, 모르는 값·다른 표시는 null', () => {
    expect(parseConcept(conceptMark('food'))).toBe('food');
    expect(parseConcept('concept:x')).toBeNull();
    expect(parseConcept('icon:plane')).toBeNull();
    expect(parseConcept(undefined)).toBeNull();
    expect(conceptColor('rest')).toBe('#12B5A5');
    // 저장 칸(16자) 안에 들어가야 한다
    expect(TRIP_CONCEPTS.every((c) => conceptMark(c.id).length <= 16)).toBe(true);
  });

  it('노선 그림: 칸 안에 맞추고 처음·끝 점을 돌려준다', () => {
    const s = routeShape([
      { lat: 35.68, lng: 139.76 },
      { lat: 35.71, lng: 139.8 },
      { lat: 35.66, lng: 139.7 },
    ])!;
    expect(s.d.startsWith('M')).toBe(true);
    expect(s.d.split('L')).toHaveLength(3);
    const nums = s.d.match(/[\d.]+/g)!.map(Number);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(9);
    expect(Math.max(...nums)).toBeLessThanOrEqual(47);
    expect(s.end).not.toEqual(s.start);
  });

  it('노선 그림: 점이 하나뿐이거나 거의 한자리면 그리지 않는다, 많으면 덜어 낸다', () => {
    expect(routeShape([])).toBeNull();
    expect(
      routeShape([
        { lat: 1, lng: 1 },
        { lat: 1, lng: 1 },
      ]),
    ).toBeNull();
    expect(
      routeShape([
        { lat: 1, lng: 1 },
        { lat: 1.0001, lng: 1.0001 },
      ]),
    ).toBeNull();
    const many = Array.from({ length: 200 }, (_, i) => ({ lat: i / 100, lng: (i % 7) / 100 }));
    expect(routeShape(many)!.d.split('L')).toHaveLength(40);
  });

  it('도장: 나라마다 늘 같은 모양, 날짜는 연·월', () => {
    expect(stampShape('JP')).toBe(stampShape('jp'));
    expect(stampShape(undefined)).toBe('circle');
    expect(
      new Set(['JP', 'FR', 'US', 'TH', 'VN', 'KR', 'IT'].map(stampShape)).size,
    ).toBeGreaterThan(1);
    expect(stampDate('2024-03-05')).toBe('24.03');
  });
});
