import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DayMiniMap } from './DayMiniMap';

describe('DayMiniMap', () => {
  it('시작점만 채운 점으로 그린다 (2026-12-10)', () => {
    const at = (lat: number) => ({ kind: 'place', place: { coords: { lat, lng: 127 } } });
    const { container } = render(<DayMiniMap items={[at(37.1), at(37.2), at(37.3)]} />);
    const fills = [...container.querySelectorAll('circle')].map((c) => c.getAttribute('fill'));
    expect(fills).toEqual(['var(--route-ink)', 'var(--tp-surface)', 'var(--tp-surface)']);
  });
});
