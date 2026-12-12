import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { startArrow } from '../../domain/miniMapArrow';
import { DayMiniMap } from './DayMiniMap';

const at = (lat: number, lng = 127) => ({ kind: 'place', place: { coords: { lat, lng } } });

describe('DayMiniMap', () => {
  it('시작점만 채운 점, 맨 위(마지막)에 그린다 (2026-12-10, 2026-12-13)', () => {
    const { container } = render(<DayMiniMap items={[at(37.1), at(37.2), at(37.3)]} />);
    const circles = [...container.querySelectorAll('circle')];
    expect(circles.map((c) => c.getAttribute('fill'))).toEqual([
      'var(--tp-surface)',
      'var(--tp-surface)',
      'var(--route-ink)',
    ]);
    expect(circles.at(-1)).toHaveAttribute('data-start');
  });

  it('출발 방향 화살표는 하나, 시작점에서 다음 점 쪽 (2026-12-13)', () => {
    const { container } = render(<DayMiniMap items={[at(37.1), at(37.2), at(37.3)]} />);
    expect(container.querySelectorAll('[data-start-arrow]')).toHaveLength(1);
    // 아래(남) → 위(북)로 가면 화살 끝이 시작점보다 위
    const d = startArrow([
      [10, 20],
      [10, 4],
    ])!;
    const tipY = Number(/^M[\d.]+ ([\d.]+)/.exec(d)![1]);
    expect(tipY).toBeLessThan(20);
    // 모든 점이 겹치면 없음
    expect(
      startArrow([
        [10, 10],
        [11, 10],
      ]),
    ).toBeNull();
  });
});
